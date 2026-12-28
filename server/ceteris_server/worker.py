"""Worker scan: membungkus `ceteris.scan.scan_file` tanpa logika tambahan (F-L01, AC-5).

Worker membaca snapshot dari object store, mengambil artefak dari registry hanya-baca (AC-4),
menjalankan scan, lalu menulis hasil agregat ke metadata store. Data sumber tidak pernah ditulis
(AC-7, BR-70). Antrian: Redis Queue di Docker Compose; antrian sinkron dalam proses untuk
pengembangan dan uji (ADR 0018).

Keandalan (B-05, B-06): job dicoba ulang dua kali bila proses kerja mati atau galat infrastruktur
sementara terjadi saat mengambil artefak dan snapshot; `run_scan` idempoten (scan yang sudah
`done`, `failed`, atau dihapus dilewati); scan macet ditutup oleh `services.reap_stuck_scans`.
Setiap perubahan status bersyarat pada status sebelumnya (`transition`), sehingga worker dan
reaper tidak saling menimpa. `python -m ceteris_server.worker` membangun konteks sekali di proses
induk sebelum `rq` melakukan fork per job; anak fork membuang pool koneksi warisan induk.
"""

from __future__ import annotations

import logging
import os
import tempfile
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath
from typing import Any, Protocol, cast

from sqlalchemy import ColumnElement, CursorResult, update
from sqlalchemy.orm import Session

from ceteris.artifact import ArtifactError
from ceteris.dqprofile import InputContractError
from ceteris.scan import ScanProfile, ScanReport, scan_file_with_profile
from ceteris_server.db import (
    Database,
    Finding,
    ImpactEstimate,
    ModelVersion,
    Scan,
    ScanColumnProfileRow,
    ScanProfileRow,
    new_id,
    now,
)
from ceteris_server.logs import configure_logging
from ceteris_server.objects import ObjectStore, ObjectStoreError, object_store
from ceteris_server.registry import Registry, RegistryError
from ceteris_server.settings import Settings, check_production

log = logging.getLogger("ceteris_server.worker")


class JobQueue(Protocol):
    def enqueue(self, scan_id: str, trace_id: str) -> None: ...

    def enqueue_assessment(self, assessment_id: str, trace_id: str) -> None: ...

    def enqueue_webhook(self, gate_run_id: str) -> None: ...


@dataclass
class ServerContext:
    """Dependensi satu proses (API atau worker)."""

    settings: Settings
    db: Database
    store: ObjectStore
    registry: Registry
    queue: JobQueue = field(init=False)
    pid: int = field(default_factory=os.getpid)


_CONTEXT: ServerContext | None = None


def build_context(settings: Settings | None = None, queue: JobQueue | None = None) -> ServerContext:
    """Buat konteks proses; antrian bawaan dipilih dari `CETERIS_REDIS_URL`."""
    global _CONTEXT
    configure_logging()
    cfg = settings or Settings()
    check_production(cfg)
    store = object_store(cfg)
    db = Database(cfg.database_url)
    if cfg.auto_migrate:
        db.migrate()
    context = ServerContext(cfg, db, store, Registry(store, cfg.artifact_cache))
    context.queue = queue or (RQQueue(cfg.redis_url) if cfg.redis_url else SyncQueue())
    _CONTEXT = context
    return context


def get_context() -> ServerContext:
    if _CONTEXT is None:
        return build_context()
    if _CONTEXT.pid != os.getpid():  # anak fork rq: koneksi induk tidak boleh dipakai bersama
        _CONTEXT.db.engine.dispose(close=False)
        _CONTEXT.pid = os.getpid()
    return _CONTEXT


class SyncQueue:
    """Menjalankan job langsung di dalam proses (pengembangan dan uji)."""

    def enqueue(self, scan_id: str, trace_id: str) -> None:
        run_scan(scan_id, trace_id)

    def enqueue_assessment(self, assessment_id: str, trace_id: str) -> None:
        from ceteris_server.assessments import run_assessment

        run_assessment(assessment_id, trace_id)

    def enqueue_webhook(self, gate_run_id: str) -> None:
        from ceteris_server.gate import deliver_webhook

        deliver_webhook(gate_run_id)


class RecordingQueue:
    """Hanya mencatat job, tanpa menjalankannya (uji API yang tidak butuh hasil scan)."""

    def __init__(self) -> None:
        self.jobs: list[tuple[str, str]] = []

    def enqueue(self, scan_id: str, trace_id: str) -> None:
        self.jobs.append((scan_id, trace_id))

    def enqueue_assessment(self, assessment_id: str, trace_id: str) -> None:
        self.jobs.append((assessment_id, trace_id))

    def enqueue_webhook(self, gate_run_id: str) -> None:
        self.jobs.append((gate_run_id, "webhook"))


class RQQueue:
    """Redis Queue: job `run_scan` dijalankan proses `rq worker scans`."""

    JOB_TIMEOUT = 3600
    WEBHOOK_JOB_TIMEOUT = 60  # di atas 3 percobaan × 5 detik + jeda (`gate.WEBHOOK_DELAYS`)
    FAILURE_TTL = 7 * 24 * 3600
    RESULT_TTL = 24 * 3600

    def __init__(self, redis_url: str, name: str = "scans", connection: Any = None) -> None:
        from redis import Redis
        from rq import Queue

        self.connection = connection or Redis.from_url(redis_url)
        self.queue = Queue(name, connection=self.connection)

    def enqueue(self, scan_id: str, trace_id: str) -> None:
        from rq import Retry

        self.queue.enqueue(
            "ceteris_server.worker.run_scan",
            scan_id,
            trace_id,
            job_id=scan_id,
            job_timeout=self.JOB_TIMEOUT,
            result_ttl=self.RESULT_TTL,
            failure_ttl=self.FAILURE_TTL,
            retry=Retry(max=2, interval=[30, 120]),
            meta={"trace_id": trace_id},
        )

    def enqueue_assessment(self, assessment_id: str, trace_id: str) -> None:
        """Impor ekspor deret waktu (F-L16) memakai antrian dan worker yang sama."""
        from rq import Retry

        self.queue.enqueue(
            "ceteris_server.assessments.run_assessment",
            assessment_id,
            trace_id,
            job_id=assessment_id,
            job_timeout=self.JOB_TIMEOUT,
            result_ttl=self.RESULT_TTL,
            failure_ttl=self.FAILURE_TTL,
            retry=Retry(max=2, interval=[30, 120]),
            meta={"trace_id": trace_id},
        )

    def enqueue_webhook(self, gate_run_id: str) -> None:
        """Webhook gate (F-L06); percobaan ulang ada di `gate.notify`, bukan di RQ."""
        self.queue.enqueue(
            "ceteris_server.gate.deliver_webhook",
            gate_run_id,
            job_id=f"webhook-{gate_run_id}",
            job_timeout=self.WEBHOOK_JOB_TIMEOUT,
            result_ttl=self.RESULT_TTL,
            failure_ttl=self.FAILURE_TTL,
        )

    def ping(self) -> None:
        self.connection.ping()


ACTIVE = ("queued", "running")


class TransientError(Exception):
    """Galat infrastruktur sementara saat mengambil input scan; job dicoba ulang oleh RQ."""


def transition(
    session: Session,
    scan_id: str,
    allowed: tuple[str, ...],
    *where: ColumnElement[bool],
    **values: Any,
) -> bool:
    """Ubah baris scan hanya bila statusnya masih di `allowed` dan belum dihapus.

    Satu `UPDATE … WHERE` atomik: pihak yang kalah balapan (worker atau reaper) mendapat
    `False` dan tidak menimpa hasil pihak lain.
    """
    statement = (
        update(Scan)
        .where(Scan.id == scan_id, Scan.status.in_(allowed), Scan.deleted_at.is_(None), *where)
        .values(**values)
    )
    return cast("CursorResult[Any]", session.execute(statement)).rowcount == 1


def run_scan(scan_id: str, trace_id: str = "") -> str:
    """Job antrian: jalankan satu scan dan simpan hasilnya. Mengembalikan status akhir.

    Setelah scan berakhir, keputusan gate run untuk scan ini ditulis dan webhook
    diantrekan sebagai job terpisah (Phase 22). Job yang dicoba ulang (galat transien) belum
    berakhir, jadi belum diputuskan.
    """
    context = get_context()
    result = _run_scan(context, scan_id, trace_id)
    if result != "missing":
        from ceteris_server.gate import settle_and_notify  # gate mengimpor services → worker

        settle_and_notify(context, scan_id)
    return result


def _run_scan(context: ServerContext, scan_id: str, trace_id: str) -> str:
    extra = {"scan_id": scan_id, "trace_id": trace_id}
    with context.db.session() as session:
        scan = session.get(Scan, scan_id)
        if scan is None:
            log.error("scan tidak ada", extra=extra)
            return "missing"
        if scan.deleted_at is not None:
            log.info("scan dihapus, dilewati", extra=extra)
            return "deleted"
        if scan.status in ("done", "failed"):  # idempoten: job ulang tidak menghitung ulang
            log.info("scan sudah selesai, dilewati", extra={**extra, "status": scan.status})
            return str(scan.status)
        snapshot_key, target = scan.snapshot_key, _target(session, scan)
        if not transition(session, scan_id, ACTIVE, status="running", started_at=now()):
            log.info("scan berubah status, dilewati", extra=extra)
            return "skipped"
    log.info("scan mulai", extra=extra)
    try:
        report, profile = _scan(context, snapshot_key, target, scan_id)
    except InputContractError as err:
        return _fail(context, scan_id, "input_contract", str(err), list(err.reasons), extra)
    except (ArtifactError, RegistryError) as err:
        return _fail(context, scan_id, "artifact", str(err), [], extra)
    except ObjectStoreError as err:
        return _fail(context, scan_id, "snapshot", str(err), [], extra)
    except UNREADABLE as err:  # W5-K4: berkas bukan CSV/Parquet yang sah
        # Teks galat pembaca bisa memuat nilai sel; hanya nama kelasnya yang disimpan (AC-6).
        return _fail(context, scan_id, "unreadable", type(err).__name__, [], extra)
    except TransientError as err:
        if _retries_left() > 0:
            log.warning("job dicoba ulang", extra={**extra, "code": "transient"})
            raise
        log.exception("scan gagal", extra=extra)
        return _fail(context, scan_id, "internal", str(err), [], extra)
    except Exception as err:  # galat tak terduga tetap tercatat, bukan hilang diam-diam
        log.exception("scan gagal", extra=extra)
        return _fail(context, scan_id, "internal", type(err).__name__, [], extra)
    if not _store_report(context, scan_id, report, profile):
        log.warning("scan ditutup atau dihapus selama berjalan; hasil dibuang", extra=extra)
        return "discarded"
    log.info("scan selesai", extra={**extra, "status": report.status.value})
    return "done"


def _retries_left() -> int:
    """Sisa percobaan job RQ yang sedang berjalan; 0 di luar RQ (antrian sinkron)."""
    from rq import get_current_job

    job = get_current_job()
    return int(job.retries_left or 0) if job is not None else 0


def _transient_errors() -> tuple[type[BaseException], ...]:
    """Galat jaringan dan berkas saat mengambil artefak atau snapshot (bukan isi berkas)."""
    errors: list[type[BaseException]] = [OSError]
    try:
        from urllib3.exceptions import HTTPError
    except ImportError:  # pragma: no cover - urllib3 ikut extra server lewat minio
        return tuple(errors)
    errors.append(HTTPError)
    return tuple(errors)


TRANSIENT = _transient_errors()


def _unreadable_errors() -> tuple[type[BaseException], ...]:
    """Galat pembacaan berkas dari pandas dan pyarrow (kode `unreadable`, W5-K4)."""
    import pandas as pd
    import pyarrow as pa

    return (
        pd.errors.ParserError,
        pd.errors.EmptyDataError,
        UnicodeDecodeError,
        pa.ArrowInvalid,
    )


UNREADABLE = _unreadable_errors()


def _target(session: Any, scan: Scan) -> str:
    from ceteris_server.db import Dataset

    dataset = session.get(Dataset, scan.dataset_id)
    return str(dataset.target)


def _scan(
    context: ServerContext, snapshot_key: str, target: str, scan_id: str
) -> tuple[ScanReport, ScanProfile]:
    suffix = PurePosixPath(snapshot_key).suffix
    with tempfile.TemporaryDirectory(prefix="ceteris-scan-") as tmp:
        local = Path(tmp) / f"snapshot{suffix}"
        try:
            artifact_dir = context.registry.fetch(context.settings.artifact_version or None)
            context.store.download(snapshot_key, local)
        except TRANSIENT as err:
            raise TransientError(type(err).__name__) from err
        return scan_file_with_profile(local, target, artifact_dir, scan_id)


def _fail(
    context: ServerContext,
    scan_id: str,
    code: str,
    message: str,
    details: list[str],
    extra: dict[str, str],
) -> str:
    error = {"code": code, "message": message, "details": details}
    with context.db.session() as session:
        written = transition(
            session, scan_id, ACTIVE, status="failed", finished_at=now(), error=error
        )
    if not written:
        log.warning("scan ditutup atau dihapus selama berjalan; galat dibuang", extra=extra)
        return "discarded"
    log.warning("scan ditolak atau gagal", extra={**extra, "code": code})
    return "failed"


def _store_report(
    context: ServerContext, scan_id: str, report: ScanReport, profile: ScanProfile
) -> bool:
    """Simpan hasil bila scan masih `running`; `False` bila reaper atau penghapusan mendahului."""
    from ceteris_server import followups  # `services` mengimpor modul ini

    payload = report.model_dump(mode="json")
    model = report.model
    with context.db.session() as session:
        if session.get(ModelVersion, model.version) is None:
            session.add(
                ModelVersion(
                    version=model.version,
                    profile_schema_version=model.profile_schema_version,
                    experimental=model.experimental,
                )
            )
            session.flush()
        if not transition(
            session,
            scan_id,
            ("running",),
            status="done",
            finished_at=now(),
            model_version=model.version,
            report=payload,
            error=None,
        ):
            return False
        session.add(
            ScanProfileRow(
                scan_id=scan_id,
                profile_schema_version=profile.profile_schema_version,
                features=profile.features,
                leakage_flagged=profile.leakage_flagged,
            )
        )
        if profile.columns is not None:
            session.add(
                ScanColumnProfileRow(
                    scan_id=scan_id,
                    version=profile.columns.version,
                    columns=[c.model_dump(mode="json") for c in profile.columns.columns],
                )
            )
        for rank, item in enumerate(report.findings):
            session.add(
                Finding(
                    id=new_id("fnd"),
                    scan_id=scan_id,
                    issue_type=item.issue_type,
                    column=item.column,
                    rows_affected_pct=item.rows_affected_pct,
                    observed_or_estimated=item.observed_or_estimated,
                    recovery_potential=item.recovery_potential,
                    rank=rank,
                )
            )
        followups.sync_scan(session, scan_id)
        lo, hi = report.estimate.interval_90
        session.add(
            ImpactEstimate(
                id=new_id("est"),
                scan_id=scan_id,
                finding_id=None,
                metric=report.estimate.metric,
                delta=report.estimate.delta,
                lo=lo,
                hi=hi,
                ood_score=report.estimate.ood_score,
                status=report.status.value,
                threshold=report.status.threshold,
                model_version=model.version,
            )
        )
    return True


def main() -> int:
    """`rq worker` dengan konteks dimuat sekali di proses induk (B-06)."""
    from rq import Worker

    context = build_context()
    if not isinstance(context.queue, RQQueue):
        raise SystemExit("CETERIS_REDIS_URL kosong: worker butuh Redis")
    worker = Worker([context.queue.queue], connection=context.queue.connection)
    worker.work(with_scheduler=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
