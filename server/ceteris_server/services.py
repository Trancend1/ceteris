"""Lapisan service server (B-10): logika tulis dan kueri di luar route handler.

Route `/v1` di `api.py` hanya memvalidasi permintaan, memanggil fungsi di sini, dan membentuk
respons. Fungsi pemeliharaan (`reap_stuck_scans`, `purge_snapshots`) dipanggil CLI
`python -m ceteris_server.manage` dari layanan `maintenance` di Docker Compose.

Aturan: AC-6 (metadata store tanpa data mentah), AC-7 dan BR-70 (data sumber tidak ditulis),
D-13 dan ADR 0029 KP-8 (retensi snapshot), B-04 (kompensasi urutan tulis), B-05 (scan macet).
"""

from __future__ import annotations

import logging
import tempfile
from collections.abc import Callable
from dataclasses import dataclass
from datetime import timedelta
from pathlib import Path
from typing import IO, Any

from sqlalchemy import func, select, text, update
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.orm import Session

from ceteris_server import audit
from ceteris_server.audit import Actor
from ceteris_server.db import Dataset, Scan, ScanFeedback, new_id, now
from ceteris_server.objects import ObjectStoreError
from ceteris_server.worker import ACTIVE, ServerContext, transition

log = logging.getLogger("ceteris_server.services")

COPY_CHUNK = 1 << 20
QUEUED_STUCK_FACTOR = 4


class ServiceError(Exception):
    """Galat domain yang dipetakan `api.py` ke amplop `{"error": …}`."""

    def __init__(self, status: int, code: str, message: str, details: list[Any] | None = None):
        super().__init__(message)
        self.status, self.code, self.message, self.details = status, code, message, details or []


@dataclass(frozen=True)
class DatasetRow:
    dataset: Dataset
    last_scan_at: Any


def live_dataset(session: Session, dataset_id: str) -> Dataset | None:
    row = session.get(Dataset, dataset_id)
    return None if row is None or row.deleted_at is not None else row


def live_scan(session: Session, scan_id: str) -> Scan:
    scan = session.get(Scan, scan_id)
    if scan is None or scan.deleted_at is not None:
        raise ServiceError(404, "not_found", f"scan {scan_id} tidak ada")
    return scan


def done_scan(session: Session, scan_id: str) -> tuple[Scan, dict[str, Any]]:
    """Scan selesai beserta laporannya; 409 `not_ready` bila belum selesai."""
    scan = live_scan(session, scan_id)
    if scan.status != "done" or scan.report is None:
        raise ServiceError(409, "not_ready", f"scan berstatus {scan.status}")
    return scan, dict(scan.report)


def dataset_rows(
    session: Session,
    dataset_id: str | None = None,
    limit: int | None = None,
    offset: int = 0,
) -> list[DatasetRow]:
    """Tanpa `dataset_id`: dataset yang punya scan, scan terbaru dulu (ADR 0028 K4).

    Dengan `dataset_id`: satu dataset, boleh tanpa scan.
    """
    last_scan = (
        select(Scan.dataset_id, func.max(Scan.created_at).label("last_scan_at"))
        .where(Scan.deleted_at.is_(None))
        .group_by(Scan.dataset_id)
        .subquery()
    )
    query = select(Dataset, last_scan.c.last_scan_at).where(Dataset.deleted_at.is_(None))
    if dataset_id is None:
        query = query.join(last_scan, last_scan.c.dataset_id == Dataset.id).order_by(
            last_scan.c.last_scan_at.desc(), Dataset.id.desc()
        )
        query = query.offset(offset).limit(limit)
    else:
        query = query.outerjoin(last_scan, last_scan.c.dataset_id == Dataset.id).where(
            Dataset.id == dataset_id
        )
    return [DatasetRow(row, last) for row, last in session.execute(query)]


def create_dataset(session: Session, name: str, target: str, actor: Actor) -> Dataset:
    row = Dataset(id=new_id("ds"), name=name, target=target)
    session.add(row)
    session.flush()
    audit.record(session, actor, "dataset.create", f"dataset:{row.id}")
    return row


def upsert_feedback(
    session: Session, user_id: str, scan_id: str, changed_decision: bool
) -> ScanFeedback:
    """Idempoten per (pengguna, scan): jawaban kedua mengganti yang pertama (ADR 0028 K4).

    Satu `INSERT … ON CONFLICT DO UPDATE`, sehingga dua jawaban pertama yang hampir bersamaan
    (klik ganda, klien yang mengulang) tidak berbenturan di batasan unik.
    """
    scan = live_scan(session, scan_id)
    if scan.status != "done":
        raise ServiceError(409, "not_ready", f"scan berstatus {scan.status}")
    values = {"changed_decision": changed_decision, "answered_at": now()}
    row = {"id": new_id("fbk"), "user_id": user_id, "scan_id": scan_id, **values}
    keys = [ScanFeedback.user_id, ScanFeedback.scan_id]
    if session.get_bind().dialect.name == "postgresql":
        pg = postgresql.insert(ScanFeedback).values(**row)
        session.execute(pg.on_conflict_do_update(index_elements=keys, set_=values))
    else:
        lite = sqlite.insert(ScanFeedback).values(**row)
        session.execute(lite.on_conflict_do_update(index_elements=keys, set_=values))
    return session.execute(
        select(ScanFeedback)
        .where(ScanFeedback.user_id == user_id, ScanFeedback.scan_id == scan_id)
        .execution_options(populate_existing=True)
    ).scalar_one()


def feedback(session: Session, user_id: str, scan_id: str) -> ScanFeedback | None:
    return session.execute(
        select(ScanFeedback).where(ScanFeedback.user_id == user_id, ScanFeedback.scan_id == scan_id)
    ).scalar_one_or_none()


def _copy_limited(source: IO[bytes], target: Path, limit: int) -> None:
    """ADR 0016 K5: salin unggahan ke berkas sementara per potongan, tolak di atas batas."""
    size = 0
    with target.open("wb") as out:
        while chunk := source.read(COPY_CHUNK):
            size += len(chunk)
            if size > limit:
                raise ServiceError(
                    413,
                    "upload_too_large",
                    f"berkas melebihi {limit} byte; pakai SDK/CLI untuk data besar (ADR 0016 K5)",
                )
            out.write(chunk)


def create_scan(
    ctx: ServerContext,
    dataset_id: str,
    upload: IO[bytes],
    suffix: str,
    trace_id: str,
    actor: Actor,
    on_created: Callable[[Session, str], None] | None = None,
) -> str:
    """Simpan snapshot, buat baris scan, lalu antrekan job, dengan kompensasi (B-04).

    `on_created(session, scan_id)` menambah baris lain di transaksi yang sama sebelum job
    diantrekan (gate run Phase 22), sehingga worker selalu melihatnya.

    - Snapshot gagal disimpan: tidak ada baris yang dibuat.
    - Baris gagal disimpan: snapshot dihapus lagi.
    - Antrian gagal: scan ditandai `failed` dengan kode `internal`, snapshot dihapus, dan
      klien menerima 503.
    Berjalan di threadpool (route sinkron), bukan di event loop (B-03).
    """
    with ctx.db.session() as session:
        if live_dataset(session, dataset_id) is None:
            raise ServiceError(404, "not_found", f"dataset {dataset_id} tidak ada")
    scan_id = new_id("scn")
    key = f"snapshots/{scan_id}{'.parquet' if suffix == '.pq' else suffix}"
    with tempfile.TemporaryDirectory(prefix="ceteris-upload-") as tmp:
        local = Path(tmp) / "upload"
        _copy_limited(upload, local, ctx.settings.max_upload_bytes)
        ctx.store.put_file(key, local)
    try:
        with ctx.db.session() as session:
            session.add(
                Scan(
                    id=scan_id,
                    dataset_id=dataset_id,
                    status="queued",
                    snapshot_key=key,
                    snapshot_uri=ctx.store.uri(key),
                    trace_id=trace_id,
                    created_by=actor.user_id,
                )
            )
            audit.record(
                session, actor, "scan.create", f"scan:{scan_id}", after={"dataset_id": dataset_id}
            )
            if on_created is not None:
                session.flush()
                on_created(session, scan_id)
    except Exception:
        _delete_object(ctx, key, scan_id)
        raise
    extra = {"scan_id": scan_id, "trace_id": trace_id}
    log.info("scan dibuat", extra=extra)
    try:
        ctx.queue.enqueue(scan_id, trace_id)
    except Exception as err:
        log.exception("antrian gagal", extra=extra)
        with ctx.db.session() as session:
            scan = session.get(Scan, scan_id)
            if scan is not None:
                scan.status, scan.finished_at = "failed", now()
                scan.error = {
                    "code": "internal",
                    "message": "antrian tidak tersedia",
                    "details": [type(err).__name__],
                }
        _purge_snapshot(ctx, scan_id)
        raise ServiceError(503, "unavailable", "antrian scan tidak tersedia; coba lagi") from err
    return scan_id


def delete_scan(ctx: ServerContext, scan_id: str, actor: Actor) -> None:
    """U-1: soft delete. Snapshot dihapus segera; laporan agregat dibiarkan untuk audit.

    Scan yang sedang berjalan dilewati worker begitu `deleted_at` terisi.
    """
    with ctx.db.session() as session:
        dataset_id = live_scan(session, scan_id).dataset_id
        deleted = session.execute(
            update(Scan)
            .where(Scan.id == scan_id, Scan.deleted_at.is_(None))
            .values(deleted_at=now())
        )
        if deleted.rowcount != 1:  # type: ignore[attr-defined]  # kalah dari permintaan lain
            raise ServiceError(404, "not_found", f"scan {scan_id} tidak ada")
        before = {"dataset_id": dataset_id}
        audit.record(session, actor, "scan.delete", f"scan:{scan_id}", before=before)
    _purge_snapshot(ctx, scan_id)
    from ceteris_server.gate import settle_and_notify  # gate mengimpor modul ini

    settle_and_notify(ctx, scan_id)


def _delete_object(ctx: ServerContext, key: str, scan_id: str) -> bool:
    """Galat apa pun (termasuk koneksi) hanya dicatat; snapshot dicoba lagi oleh housekeeping."""
    try:
        ctx.store.delete(key)
    except Exception as err:
        code = "snapshot" if isinstance(err, ObjectStoreError) else type(err).__name__
        log.warning("snapshot gagal dihapus", extra={"scan_id": scan_id, "code": code})
        return False
    return True


def _purge_snapshot(ctx: ServerContext, scan_id: str) -> None:
    with ctx.db.session() as session:
        scan = session.get(Scan, scan_id)
        if scan is None or scan.snapshot_purged_at is not None:
            return
        key = scan.snapshot_key
    if _delete_object(ctx, key, scan_id):
        with ctx.db.session() as session:
            scan = session.get(Scan, scan_id)
            if scan is not None:
                scan.snapshot_purged_at = now()


def purge_snapshots(ctx: ServerContext, days: int | None = None) -> int:
    """D-13: hapus snapshot scan yang lebih tua dari `days` hari, dan snapshot scan terhapus.

    Laporan, profil agregat, dan estimasi tetap (AC-6). Scan yang masih `queued`/`running`
    tidak disentuh. Mengembalikan jumlah snapshot yang dihapus.
    """
    days = ctx.settings.retention_days if days is None else days
    cutoff = now() - timedelta(days=days)
    with ctx.db.session() as session:
        expired = Scan.created_at < cutoff if days > 0 else Scan.id.is_(None)
        ids = list(
            session.scalars(
                select(Scan.id).where(
                    Scan.snapshot_purged_at.is_(None),
                    Scan.status.in_(("done", "failed")) | Scan.deleted_at.is_not(None),
                    expired | Scan.deleted_at.is_not(None),
                )
            )
        )
    purged = 0
    for scan_id in ids:
        _purge_snapshot(ctx, scan_id)
        with ctx.db.session() as session:
            scan = session.get(Scan, scan_id)
            purged += int(scan is not None and scan.snapshot_purged_at is not None)
    return purged


def reap_stuck_scans(ctx: ServerContext, minutes: int | None = None) -> int:
    """B-05: scan macet ditandai `failed` (`internal`).

    - `running`: berjalan lebih dari `minutes` sejak `started_at` (bawaan 90, di atas batas job
      RQ 60 menit), sehingga scan yang masih dikerjakan worker tidak ditutup.
    - `queued`: menunggu lebih dari `QUEUED_STUCK_FACTOR × minutes` sejak dibuat; antrian yang
      panjang tidak dihitung sebagai macet.
    Penutupan bersyarat (`transition`): scan yang selesai di antara pemilihan dan penulisan tidak
    ditimpa.
    """
    minutes = ctx.settings.stuck_scan_minutes if minutes is None else minutes
    running_cutoff = now() - timedelta(minutes=minutes)
    queued_cutoff = now() - timedelta(minutes=minutes * QUEUED_STUCK_FACTOR)
    started = func.coalesce(Scan.started_at, Scan.created_at)
    stuck = ((Scan.status == "running") & (started < running_cutoff)) | (
        (Scan.status == "queued") & (Scan.created_at < queued_cutoff)
    )
    error = {
        "code": "internal",
        "message": "scan melewati batas waktu",
        "details": [f"lebih dari {minutes} menit"],
    }
    reaped = 0
    with ctx.db.session() as session:
        ids = list(session.scalars(select(Scan.id).where(stuck, Scan.deleted_at.is_(None))))
        for scan_id in ids:
            if transition(
                session, scan_id, ACTIVE, stuck, status="failed", finished_at=now(), error=error
            ):
                log.warning("scan macet ditutup", extra={"scan_id": scan_id, "code": "internal"})
                reaped += 1
    from ceteris_server.gate import settle_and_notify  # gate mengimpor modul ini

    for scan_id in ids:
        settle_and_notify(ctx, scan_id)
    return reaped


def readiness(ctx: ServerContext) -> dict[str, str]:
    """D-05: periksa basis data, object store, dan antrian. Nilai `ok` atau nama galatnya."""
    checks: dict[str, str] = {}
    try:
        with ctx.db.engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception as err:
        checks["database"] = type(err).__name__
    try:
        ctx.store.ping()
        checks["object_store"] = "ok"
    except Exception as err:
        checks["object_store"] = type(err).__name__
    ping = getattr(ctx.queue, "ping", None)
    if ping is not None:
        try:
            ping()
            checks["queue"] = "ok"
        except Exception as err:
            checks["queue"] = type(err).__name__
    return checks
