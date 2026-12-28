"""Impor ekspor deret waktu: service dan job worker (F-L16, Phase 18; ADR 0035 K3).

Pengguna mengunggah satu atau beberapa berkas halaman ekspor Data Explorer dari satu dataset
sumber, beserta isian yang tidak ada di berkas: ID dataset sumber, tanggal data, jeda rilis,
pernyataan cakupan, dan (bila perlu) frekuensi (ADR 0035 K3.3, K3.8). API menyimpan berkas ke
object store dan mengantrekan job; worker membacanya dengan `ceteris.terusan`, mencatat hash dan
ringkasan seri, lalu menghapus berkas (K3.5, AC-6). Penilaian seri (`AssessmentReport`) ditambahkan
di Phase 19; sampai itu `report` kosong.

Unggahan yang ditolak pembaca berakhir `failed` dengan kode `input_contract` dan semua alasannya,
tanpa ringkasan parsial (pola BR-10). Server tidak membuka koneksi ke sistem sumber (ADR 0035 K1).
Paket `ceteris` yang dipakai di sini hanya `ceteris.terusan` dan `ceteris.timeseries` (AC-13).
Konteks server diambil dari `ceteris_server.worker`, yang ikut memuat modul dampak untuk job scan;
AC-13 berlaku untuk paket `ceteris`, bukan proses server.
"""

from __future__ import annotations

import logging
import tempfile
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path, PurePosixPath
from typing import IO, Any, cast

from sqlalchemy import ColumnElement, CursorResult, func, select, update
from sqlalchemy.orm import Session

from ceteris.terusan import (
    ExportRejected,
    Frequency,
    apply_uploader_frequency,
    read_export,
    summarize,
)
from ceteris.timeseries import assess
from ceteris_server import audit, followups
from ceteris_server.audit import Actor
from ceteris_server.db import Assessment, new_id, now
from ceteris_server.objects import ObjectStoreError
from ceteris_server.services import ServiceError, _copy_limited
from ceteris_server.worker import ServerContext, _retries_left, get_context

log = logging.getLogger("ceteris_server.assessments")

SOURCE_SYSTEM = "terusan"  # tidak tampil di Web UI (ADR 0035 K5)
MAX_FILES = 500  # satu seri jarang butuh lebih; ekspor berisi 50 baris per halaman (K4)
MAX_NAME = 200
ACTIVE = ("queued", "running")
QUEUED_STUCK_FACTOR = 4


@dataclass(frozen=True)
class UploadMeta:
    """Isian pengunggah yang tidak ada di berkas ekspor (ADR 0035 K3.3, K3.7, K3.8)."""

    dataset_id: str
    data_as_of: date
    release_lag_days: int | None
    coverage_confirmed: bool
    frequency: Frequency | None
    dataset_name: str | None = None  # opsional, tidak ada di berkas (Phase 20)


@dataclass(frozen=True)
class UploadFile:
    name: str
    content: IO[bytes]


def live_assessment(session: Session, assessment_id: str) -> Assessment:
    row = session.get(Assessment, assessment_id)
    if row is None:
        raise ServiceError(404, "not_found", f"penilaian {assessment_id} tidak ada")
    return row


def assessments_for(
    session: Session, dataset_id: str, limit: int | None = None, offset: int = 0
) -> list[Assessment]:
    """Unggahan untuk satu dataset sumber, terbaru dulu (ADR 0035 K4)."""
    query = (
        select(Assessment)
        .where(Assessment.source_dataset_id == dataset_id)
        .order_by(Assessment.created_at.desc(), Assessment.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return list(session.scalars(query))


def _copy_within(source: IO[bytes], target: Path, remaining: int, total: int) -> None:
    """Salin satu berkas dalam sisa anggaran; pesan 413 menyebut batas seluruh unggahan."""
    try:
        _copy_limited(source, target, remaining)
    except ServiceError as err:
        if err.status != 413:
            raise
        raise ServiceError(
            413, err.code, f"ukuran seluruh berkas melebihi {total // (1024 * 1024)} MB"
        ) from err


def _check_files(files: list[UploadFile]) -> None:
    if not files:
        raise ServiceError(422, "input_contract", "BR-90 no_files: unggahan tidak berisi berkas")
    if len(files) > MAX_FILES:
        raise ServiceError(
            413, "upload_too_large", f"paling banyak {MAX_FILES} berkas per unggahan"
        )
    for item in files:
        suffix = PurePosixPath(item.name).suffix.lower()
        if suffix != ".csv":
            raise ServiceError(
                415, "input_contract", "BR-90 format_unsupported", [item.name[:MAX_NAME]]
            )


def preview_upload(
    ctx: ServerContext, files: list[UploadFile], frequency: Frequency | None
) -> dict[str, Any]:
    """Pratinjau layar 09: baca berkas dan kembalikan ringkasan seri tanpa nilai (AC-6).

    Tidak ada yang disimpan: berkas ditulis ke folder sementara proses ini untuk membatasi ukuran,
    dibaca, lalu folder dihapus. Ringkasan sama dengan CLI `deret-waktu periksa` dan worker.
    Pratinjau berjalan di proses API, jadi ukurannya dibatasi `preview_max_bytes` (20 MB bawaan,
    keputusan pemilik repo G10; pengecualian AC-6 di architecture.md bagian 7). Di atas batas itu
    pratinjau ditolak dengan `preview_too_large`; unggahan biasa tetap bisa dikirim.
    """
    _check_files(files)
    contents: list[tuple[str, bytes]] = []
    limit = ctx.settings.preview_max_bytes
    remaining = limit
    with tempfile.TemporaryDirectory(prefix="ceteris-preview-") as tmp:
        for index, item in enumerate(files):
            local = Path(tmp) / f"{index:03d}.csv"
            try:
                _copy_limited(item.content, local, remaining)
            except ServiceError as err:
                if err.status != 413:
                    raise
                raise ServiceError(
                    413,
                    "preview_too_large",
                    f"pratinjau dibatasi {limit // (1024 * 1024)} MB; unggahan tetap bisa dikirim",
                ) from err
            remaining -= local.stat().st_size
            contents.append((item.name[:MAX_NAME], local.read_bytes()))
    try:
        upload = read_export(contents)
    except ExportRejected as err:
        raise ServiceError(422, "input_contract", str(err), list(err.reasons)) from err
    if frequency is not None:
        upload = apply_uploader_frequency(upload, frequency)
    return {
        "files": [{"name": f.name, "sha256": f.sha256, "rows": f.rows} for f in upload.files],
        **summarize(upload),
    }


def create_assessment(
    ctx: ServerContext,
    files: list[UploadFile],
    meta: UploadMeta,
    trace_id: str,
    actor: Actor,
) -> str:
    """Simpan berkas, buat baris, lalu antrekan job, dengan kompensasi seperti `create_scan` (B-04).

    Batas ukuran berlaku untuk jumlah seluruh berkas satu unggahan (ADR 0016 K5).
    """
    _check_files(files)
    assessment_id = new_id("asm")
    stored: list[dict[str, Any]] = []
    remaining = ctx.settings.max_upload_bytes
    try:
        with tempfile.TemporaryDirectory(prefix="ceteris-assessment-") as tmp:
            for index, item in enumerate(files):
                local = Path(tmp) / f"{index:03d}.csv"
                _copy_within(item.content, local, remaining, ctx.settings.max_upload_bytes)
                remaining -= local.stat().st_size
                key = f"assessments/{assessment_id}/{index:03d}.csv"
                ctx.store.put_file(key, local)
                stored.append({"name": item.name[:MAX_NAME], "key": key})
        with ctx.db.session() as session:
            session.add(
                Assessment(
                    id=assessment_id,
                    source_system=SOURCE_SYSTEM,
                    source_dataset_id=meta.dataset_id,
                    source_dataset_name=meta.dataset_name,
                    data_as_of=meta.data_as_of,
                    release_lag_days=meta.release_lag_days,
                    coverage_confirmed=meta.coverage_confirmed,
                    frequency=meta.frequency,
                    status="queued",
                    files=stored,
                    trace_id=trace_id,
                    created_by=actor.user_id,
                )
            )
            after = {"dataset_id": meta.dataset_id}
            target = f"assessment:{assessment_id}"
            audit.record(session, actor, "assessment.create", target, after=after)
    except Exception:
        for entry in stored:
            _delete_object(ctx, entry["key"], assessment_id)
        raise
    extra = {"assessment_id": assessment_id, "trace_id": trace_id}
    log.info("penilaian dibuat", extra=extra)
    try:
        ctx.queue.enqueue_assessment(assessment_id, trace_id)
    except Exception as err:
        log.exception("antrian gagal", extra=extra)
        with ctx.db.session() as session:
            _transition(
                session,
                assessment_id,
                ACTIVE,
                status="failed",
                finished_at=now(),
                error={
                    "code": "internal",
                    "message": "antrian tidak tersedia",
                    "details": [type(err).__name__],
                },
            )
        purge_files(ctx, assessment_id)
        raise ServiceError(503, "unavailable", "antrian tidak tersedia; coba lagi") from err
    return assessment_id


# --- job worker ---


def _transition(
    session: Session,
    assessment_id: str,
    allowed: tuple[str, ...],
    *where: ColumnElement[bool],
    **values: Any,
) -> bool:
    """Ubah baris hanya bila statusnya masih di `allowed` (pola `worker.transition`)."""
    statement = (
        update(Assessment)
        .where(Assessment.id == assessment_id, Assessment.status.in_(allowed), *where)
        .values(**values)
    )
    return cast("CursorResult[Any]", session.execute(statement)).rowcount == 1


def run_assessment(assessment_id: str, trace_id: str = "") -> str:
    """Job antrian: baca unggahan, nilai seri, simpan jejak dan laporan, lalu hapus berkas.

    Laporan `AssessmentReport` 1.1 (BR-90–BR-97) disusun dari seri di memori; nilai seri tidak
    disimpan (AC-6).
    """
    context = get_context()
    extra = {"assessment_id": assessment_id, "trace_id": trace_id}
    with context.db.session() as session:
        row = session.get(Assessment, assessment_id)
        if row is None:
            log.error("penilaian tidak ada", extra=extra)
            return "missing"
        if row.status in ("done", "failed"):  # idempoten: job ulang tidak membaca ulang
            return str(row.status)
        entries = [dict(entry) for entry in row.files]
        frequency = cast("Frequency | None", row.frequency)
        meta = _ReportMeta(
            dataset_id=row.source_dataset_id,
            data_as_of=row.data_as_of,
            uploaded_at=_aware(row.created_at),
            release_lag_days=row.release_lag_days,
            coverage_confirmed=row.coverage_confirmed,
        )
        if not _transition(session, assessment_id, ACTIVE, status="running", started_at=now()):
            return "skipped"
    try:
        status = _read_and_store(context, assessment_id, entries, frequency, meta, extra)
    except Exception as err:
        # Galat di luar pembacaan (misalnya basis data saat menulis hasil): berkas disimpan agar
        # job ulang bisa membacanya lagi; baru ditutup `failed` bila percobaan habis (audit G10).
        if _retries_left() > 0:
            log.warning("job dicoba ulang", extra={**extra, "code": "transient"})
            raise
        log.exception("penilaian gagal", extra=extra)
        status = _fail(context, assessment_id, "internal", type(err).__name__, [], extra)
    purge_files(context, assessment_id)  # hanya setelah status akhir tersimpan (K3.5)
    return status


@dataclass(frozen=True)
class _ReportMeta:
    """Isian pengunggah yang dibutuhkan laporan (ADR 0035 K3.3, K3.8; BR-94, BR-97)."""

    dataset_id: str
    data_as_of: date
    uploaded_at: datetime
    release_lag_days: int | None
    coverage_confirmed: bool


def _aware(moment: datetime) -> datetime:
    # SQLite mengembalikan waktu tanpa zona; nilai yang disimpan selalu UTC (`db.now`).
    return moment if moment.tzinfo is not None else moment.replace(tzinfo=UTC)


def _read_and_store(
    context: ServerContext,
    assessment_id: str,
    entries: list[dict[str, Any]],
    frequency: Frequency | None,
    meta: _ReportMeta,
    extra: dict[str, str],
) -> str:
    try:
        contents = [(str(e["name"]), context.store.get_bytes(str(e["key"]))) for e in entries]
    except ObjectStoreError as err:
        return _fail(context, assessment_id, "snapshot", str(err), [], extra)
    try:
        upload = read_export(contents)
    except ExportRejected as err:
        return _fail(context, assessment_id, "input_contract", str(err), err.reasons, extra)
    except Exception as err:  # galat tak terduga tetap tercatat, tanpa isi sel (AC-6)
        log.exception("penilaian gagal", extra=extra)
        return _fail(context, assessment_id, "internal", type(err).__name__, [], extra)
    if frequency is not None:
        upload = apply_uploader_frequency(upload, frequency)
    try:
        report = assess(
            upload,
            assessment_id=assessment_id,
            dataset_id=meta.dataset_id,
            data_as_of=meta.data_as_of,
            uploaded_at=meta.uploaded_at,
            release_lag_days=meta.release_lag_days,
            coverage_confirmed=meta.coverage_confirmed,
        )
    except Exception as err:  # galat tak terduga tetap tercatat, tanpa isi sel (AC-6)
        log.exception("penilaian seri gagal", extra=extra)
        return _fail(context, assessment_id, "internal", type(err).__name__, [], extra)
    files = [
        {**entry, "sha256": record.sha256, "rows": record.rows}
        for entry, record in zip(entries, upload.files, strict=True)
    ]
    with context.db.session() as session:
        written = _transition(
            session,
            assessment_id,
            ("running",),
            status="done",
            finished_at=now(),
            files=files,
            summary=summarize(upload),
            report=report.model_dump(mode="json"),
            error=None,
        )
        if written:
            followups.sync_assessment(session, assessment_id)
    if not written:
        log.warning("penilaian ditutup selama berjalan; hasil dibuang", extra=extra)
        return "discarded"
    log.info("penilaian selesai", extra={**extra, "series": str(len(upload.series))})
    return "done"


def _fail(
    context: ServerContext,
    assessment_id: str,
    code: str,
    message: str,
    details: list[str],
    extra: dict[str, str],
) -> str:
    error = {"code": code, "message": message, "details": details}
    with context.db.session() as session:
        written = _transition(
            session, assessment_id, ACTIVE, status="failed", finished_at=now(), error=error
        )
    if not written:
        return "discarded"
    log.warning("penilaian ditolak atau gagal", extra={**extra, "code": code})
    return "failed"


# --- pemeliharaan ---


def _delete_object(ctx: ServerContext, key: str, assessment_id: str) -> bool:
    try:
        ctx.store.delete(key)
    except Exception as err:
        code = "snapshot" if isinstance(err, ObjectStoreError) else type(err).__name__
        log.warning(
            "berkas unggahan gagal dihapus", extra={"assessment_id": assessment_id, "code": code}
        )
        return False
    return True


def purge_files(ctx: ServerContext, assessment_id: str) -> None:
    """Hapus semua berkas unggahan; `files_purged_at` diisi hanya bila semuanya terhapus."""
    with ctx.db.session() as session:
        row = session.get(Assessment, assessment_id)
        if row is None or row.files_purged_at is not None:
            return
        keys = [str(entry["key"]) for entry in row.files]
    if all([_delete_object(ctx, key, assessment_id) for key in keys]):
        with ctx.db.session() as session:
            row = session.get(Assessment, assessment_id)
            if row is not None:
                row.files_purged_at = now()


def purge_finished_files(ctx: ServerContext) -> int:
    """Housekeeping: berkas unggahan yang selesai tetapi gagal dihapus dicoba lagi (K3.5)."""
    with ctx.db.session() as session:
        ids = list(
            session.scalars(
                select(Assessment.id).where(
                    Assessment.files_purged_at.is_(None),
                    Assessment.status.in_(("done", "failed")),
                )
            )
        )
    purged = 0
    for assessment_id in ids:
        purge_files(ctx, assessment_id)
        with ctx.db.session() as session:
            row = session.get(Assessment, assessment_id)
            purged += int(row is not None and row.files_purged_at is not None)
    return purged


def reap_stuck_assessments(ctx: ServerContext, minutes: int | None = None) -> int:
    """Penilaian macet ditandai `failed` (`internal`), dengan batas seperti scan (B-05)."""
    minutes = ctx.settings.stuck_scan_minutes if minutes is None else minutes
    running_cutoff = now() - timedelta(minutes=minutes)
    queued_cutoff = now() - timedelta(minutes=minutes * QUEUED_STUCK_FACTOR)
    started = func.coalesce(Assessment.started_at, Assessment.created_at)
    stuck = ((Assessment.status == "running") & (started < running_cutoff)) | (
        (Assessment.status == "queued") & (Assessment.created_at < queued_cutoff)
    )
    error = {
        "code": "internal",
        "message": "penilaian melewati batas waktu",
        "details": [f"lebih dari {minutes} menit"],
    }
    reaped = 0
    with ctx.db.session() as session:
        ids = list(session.scalars(select(Assessment.id).where(stuck)))
        for assessment_id in ids:
            if _transition(
                session,
                assessment_id,
                ACTIVE,
                stuck,
                status="failed",
                finished_at=now(),
                error=error,
            ):
                reaped += 1
    return reaped
