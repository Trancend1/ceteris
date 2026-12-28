"""Metadata store online (architecture.md 6.3): dataset, scan, finding, impact_estimate,
model_version, scan_profile, app_user, api_token, scan_feedback, assessment, gate_policy,
gate_run, audit_event, followup, followup_event.

Postgres di Docker Compose dan produksi; SQLite untuk pengembangan dan uji. Store ini tidak
menyimpan data mentah yang dipindai (AC-6): snapshot hanya di object store, dirujuk lewat
`snapshot_uri`; yang tersimpan di sini hanya hasil agregat `ScanReport`. Store online terpisah dari
run store riset (AC-11).

Skema dikelola migrasi berversi Alembic (`ceteris_server/migrations`, ADR 0020). Di produksi
migrasi dijalankan sekali oleh layanan `migrate` (`python -m ceteris_server.db migrate`); di
pengembangan proses API dan worker menjalankannya saat mulai (`CETERIS_AUTO_MIGRATE`). Di Postgres
migrasi memegang advisory lock agar dua proses tidak bermigrasi bersamaan (D-11). `scan_profile`
hanya berisi fitur profil agregat untuk estimasi ulang BR-62, bukan data mentah. `assessment`
hanya berisi jejak unggahan ekspor dan ringkasan seri (kunci, jumlah, rentang periode), bukan nilai
seri (BR-97, AC-6).
"""

from __future__ import annotations

import argparse
import uuid
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    create_engine,
    text,
)
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

SCAN_STATUSES = ("queued", "running", "done", "failed")
ASSESSMENT_STATUSES = SCAN_STATUSES
MIGRATION_LOCK_ID = 0x0CE7E215  # kunci advisory Postgres untuk migrasi (D-11)


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex}"


def now() -> datetime:
    return datetime.now(UTC)


def as_utc(value: datetime) -> datetime:
    """SQLite mengembalikan waktu tanpa zona; semua waktu disimpan dalam UTC (`now`)."""
    return value if value.tzinfo else value.replace(tzinfo=UTC)


class Base(DeclarativeBase):
    pass


class Dataset(Base):
    __tablename__ = "dataset"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    target: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ModelVersion(Base):
    __tablename__ = "model_version"

    version: Mapped[str] = mapped_column(String(64), primary_key=True)
    profile_schema_version: Mapped[str] = mapped_column(String(32))
    experimental: Mapped[bool] = mapped_column(Boolean)
    registered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Scan(Base):
    __tablename__ = "scan"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    dataset_id: Mapped[str] = mapped_column(ForeignKey("dataset.id"), index=True)
    status: Mapped[str] = mapped_column(String(16), default="queued")
    snapshot_uri: Mapped[str] = mapped_column(Text)
    snapshot_key: Mapped[str] = mapped_column(Text)
    model_version: Mapped[str | None] = mapped_column(
        ForeignKey("model_version.version"), nullable=True
    )
    report: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    error: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    trace_id: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Pengguna yang membuat scan; kosong untuk scan sebelum Sprint E (KPI aktivasi, U-7).
    created_by: Mapped[str | None] = mapped_column(ForeignKey("app_user.id"), nullable=True)
    # Waktu snapshot dihapus dari object store (retensi D-13 atau hapus scan U-1).
    snapshot_purged_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class Finding(Base):
    __tablename__ = "finding"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    scan_id: Mapped[str] = mapped_column(ForeignKey("scan.id"), index=True)
    issue_type: Mapped[str] = mapped_column(String(64))
    column: Mapped[str | None] = mapped_column(String(200), nullable=True)
    rows_affected_pct: Mapped[float] = mapped_column(Float)
    observed_or_estimated: Mapped[str] = mapped_column(String(16))
    recovery_potential: Mapped[float | None] = mapped_column(Float, nullable=True)
    rank: Mapped[int] = mapped_column()


class ImpactEstimate(Base):
    """`finding_id = null` berarti estimasi total scan (architecture.md 6.3)."""

    __tablename__ = "impact_estimate"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    scan_id: Mapped[str] = mapped_column(ForeignKey("scan.id"), index=True)
    finding_id: Mapped[str | None] = mapped_column(ForeignKey("finding.id"), nullable=True)
    metric: Mapped[str] = mapped_column(String(16))
    delta: Mapped[float] = mapped_column(Float)
    lo: Mapped[float] = mapped_column(Float)
    hi: Mapped[float] = mapped_column(Float)
    ood_score: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(32))
    threshold: Mapped[float] = mapped_column(Float)
    model_version: Mapped[str] = mapped_column(ForeignKey("model_version.version"))


class ScanProfileRow(Base):
    """Profil agregat sebuah scan (BR-62): fitur profil, bukan baris data (AC-6)."""

    __tablename__ = "scan_profile"

    scan_id: Mapped[str] = mapped_column(ForeignKey("scan.id"), primary_key=True)
    profile_schema_version: Mapped[str] = mapped_column(String(32))
    features: Mapped[dict[str, float]] = mapped_column(JSON)
    leakage_flagged: Mapped[bool] = mapped_column(Boolean)


class ScanColumnProfileRow(Base):
    """Profil kolom sebuah scan (F-L20, BR-18): agregat per kolom, bukan baris data (AC-6)."""

    __tablename__ = "scan_column_profile"

    scan_id: Mapped[str] = mapped_column(ForeignKey("scan.id"), primary_key=True)
    version: Mapped[str] = mapped_column(String(16))
    columns: Mapped[list[dict[str, Any]]] = mapped_column(JSON)


class User(Base):
    """Akun lokal (ADR 0016 K4). Kata sandi disimpan sebagai hash Argon2id; peran BR-74."""

    __tablename__ = "app_user"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    email: Mapped[str] = mapped_column(String(320), unique=True)
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(16), default="editor", server_default="editor")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    disabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ApiToken(Base):
    """Token bearer: `session` (login Web UI, 12 jam) atau `api` (SDK/CI, sampai dicabut).

    Hanya hash SHA-256 token yang disimpan; teks token ditampilkan sekali saat dibuat.
    """

    __tablename__ = "api_token"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("app_user.id"), index=True)
    kind: Mapped[str] = mapped_column(String(16))
    name: Mapped[str] = mapped_column(String(200))
    prefix: Mapped[str] = mapped_column(String(16))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ScanFeedback(Base):
    """Jawaban pertanyaan satu klik di laporan web (ADR 0026 K2, ADR 0028 K4).

    Satu baris per (pengguna, scan); jawaban berikutnya mengganti yang lama.
    """

    __tablename__ = "scan_feedback"
    __table_args__ = (UniqueConstraint("user_id", "scan_id", name="uq_scan_feedback_user_scan"),)

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("app_user.id"))
    scan_id: Mapped[str] = mapped_column(ForeignKey("scan.id"), index=True)
    changed_decision: Mapped[bool] = mapped_column(Boolean)
    answered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Assessment(Base):
    """Satu unggahan ekspor deret waktu dari satu dataset sumber (F-L16, ADR 0035 K3).

    `files` berisi nama, kunci object store, dan (setelah dibaca worker) hash serta jumlah baris
    tiap berkas. `summary` berisi ringkasan seri tanpa nilai; `report` (`AssessmentReport`) diisi
    penilaian Phase 19. Berkas unggahan dihapus dari object store setelah job selesai
    (`files_purged_at`, ADR 0035 K3.5).
    """

    __tablename__ = "assessment"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    source_system: Mapped[str] = mapped_column(String(32))
    source_dataset_id: Mapped[str] = mapped_column(String(64), index=True)
    # Nama dataset isian pengunggah (opsional, Phase 20): tidak ada di berkas ekspor.
    source_dataset_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    data_as_of: Mapped[date] = mapped_column(Date)
    # Opsional sejak Phase 20 (ui-design 4.12); kosong berarti kesegaran `release_lag_unknown`.
    release_lag_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    coverage_confirmed: Mapped[bool] = mapped_column(Boolean)
    frequency: Mapped[str | None] = mapped_column(String(16), nullable=True)
    # Indeks untuk katalog layar 07 yang hanya membaca unggahan `done` (migrasi 0007, G10).
    status: Mapped[str] = mapped_column(String(16), default="queued", index=True)
    files: Mapped[list[dict[str, Any]]] = mapped_column(JSON)
    summary: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    report: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    error: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    trace_id: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[str | None] = mapped_column(ForeignKey("app_user.id"), nullable=True)
    files_purged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class GatePolicy(Base):
    """Kebijakan gate per dataset (F-L06, BR-50, BR-56; Phase 22).

    `webhook_secret` disimpan apa adanya (keputusan pemilik repo 11/12/2026, pilihan a), setara
    kredensial object store: tampil sekali saat dibuat dan tidak pernah dikembalikan lagi.
    """

    __tablename__ = "gate_policy"

    dataset_id: Mapped[str] = mapped_column(ForeignKey("dataset.id"), primary_key=True)
    threshold: Mapped[float | None] = mapped_column(Float, nullable=True)
    on_rejected: Mapped[str] = mapped_column(String(8), default="warn")
    webhook_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    webhook_secret: Mapped[str | None] = mapped_column(String(128), nullable=True)
    notify_on: Mapped[list[str]] = mapped_column(JSON)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_by: Mapped[str | None] = mapped_column(ForeignKey("app_user.id"), nullable=True)


class GateRun(Base):
    """Satu permintaan keputusan gate (architecture.md 5.2). Kebijakan disalin saat dibuat."""

    __tablename__ = "gate_run"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    dataset_id: Mapped[str] = mapped_column(ForeignKey("dataset.id"), index=True)
    scan_id: Mapped[str] = mapped_column(ForeignKey("scan.id"), index=True)
    policy: Mapped[dict[str, Any]] = mapped_column(JSON)
    decision: Mapped[str | None] = mapped_column(String(8), nullable=True)
    reasons: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    threshold_gate: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # `sent`, `failed`, atau `blocked`; kosong bila webhook tidak perlu atau belum dikirim.
    webhook_status: Mapped[str | None] = mapped_column(String(8), nullable=True)
    created_by: Mapped[str | None] = mapped_column(ForeignKey("app_user.id"), nullable=True)


class Followup(Base):
    """Tindak lanjut satu temuan sebuah dataset (F-L26, BR-57), lintas scan dan penilaian.

    `key` mengenali temuannya (`followups.scan_key`, `followups.series_key`). `dataset_id` adalah
    ID dataset scan atau ID dataset sumber, menurut `source`.
    """

    __tablename__ = "followup"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    key: Mapped[str] = mapped_column(String(64), unique=True)
    source: Mapped[str] = mapped_column(String(8))  # `scan` atau `series`
    dataset_id: Mapped[str] = mapped_column(String(64), index=True)
    kind: Mapped[str] = mapped_column(String(64))
    series: Mapped[dict[str, Any] | None] = mapped_column(JSON(none_as_null=True), nullable=True)
    period: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="open", index=True)
    assignee_id: Mapped[str | None] = mapped_column(
        ForeignKey("app_user.id"), nullable=True, index=True
    )
    version: Mapped[int] = mapped_column(Integer, default=1)
    # Hasil terakhir yang memuat temuan ini, dan apakah hasil terbaru masih memuatnya.
    last_result_id: Mapped[str] = mapped_column(String(40))
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    present: Mapped[bool] = mapped_column(Boolean, default=True)
    rows_affected_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    reopened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class FollowupEvent(Base):
    """Riwayat tindak lanjut (BR-57): hanya ditambah. Tanpa pelaku berarti dibuka lagi sistem."""

    __tablename__ = "followup_event"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    followup_id: Mapped[str] = mapped_column(ForeignKey("followup.id"), index=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    actor_user_id: Mapped[str | None] = mapped_column(ForeignKey("app_user.id"), nullable=True)
    status_before: Mapped[str] = mapped_column(String(16))
    status_after: Mapped[str] = mapped_column(String(16))
    assignee_before: Mapped[str | None] = mapped_column(String(40), nullable=True)
    assignee_after: Mapped[str | None] = mapped_column(String(40), nullable=True)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)


class AuditEvent(Base):
    """Audit tindakan (BR-54, BR-75). Hanya ditulis lewat `audit.record`; tidak pernah diubah."""

    __tablename__ = "audit_event"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    actor_user_id: Mapped[str | None] = mapped_column(ForeignKey("app_user.id"), nullable=True)
    actor_token_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    via: Mapped[str] = mapped_column(String(8), default="api", server_default="api")
    action: Mapped[str] = mapped_column(String(64))
    target: Mapped[str] = mapped_column(String(80), index=True)
    before: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    after: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)


class Database:
    """Engine dan pabrik sesi; satu per proses."""

    def __init__(self, url: str) -> None:
        if url.startswith("sqlite:///") and not url.startswith("sqlite:///:memory:"):
            Path(url.removeprefix("sqlite:///")).parent.mkdir(parents=True, exist_ok=True)
        # Isi parameter SQL (catatan BR-57, hash token) tidak boleh ikut di pesan galat dan log.
        kwargs: dict[str, Any] = {"pool_pre_ping": True, "hide_parameters": True}  # B-08
        if url.startswith("sqlite"):
            kwargs["connect_args"] = {"check_same_thread": False}
        else:
            kwargs["pool_recycle"] = 1800
        self.engine: Engine = create_engine(url, **kwargs)
        self._sessions = sessionmaker(self.engine, expire_on_commit=False)

    def migrate(self) -> None:
        """Jalankan migrasi Alembic sampai revisi terbaru (ADR 0020).

        Basis data yang dibuat Phase 7 dengan `create_all` (ada tabel `scan` tanpa
        `alembic_version`) ditandai berada di revisi awal lebih dulu, lalu dinaikkan. Di Postgres
        migrasi memegang `pg_advisory_xact_lock` sampai transaksi selesai (D-11).
        """
        from alembic import command
        from alembic.config import Config
        from sqlalchemy import inspect

        config = Config()
        config.set_main_option("script_location", str(Path(__file__).parent / "migrations"))
        with self.engine.begin() as connection:
            config.attributes["connection"] = connection
            if connection.dialect.name == "postgresql":
                connection.execute(
                    text("SELECT pg_advisory_xact_lock(:id)"), {"id": MIGRATION_LOCK_ID}
                )
            tables = set(inspect(connection).get_table_names())
            if "scan" in tables and "alembic_version" not in tables:
                command.stamp(config, "0001")
            command.upgrade(config, "head")

    @contextmanager
    def session(self) -> Iterator[Session]:
        session = self._sessions()
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise
        finally:
            session.close()


def main(argv: Sequence[str] | None = None) -> int:
    """CLI operasi: `migrate` menaikkan skema ke revisi terbaru (layanan `migrate`, D-11)."""
    from ceteris_server.settings import Settings

    parser = argparse.ArgumentParser(prog="python -m ceteris_server.db")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("migrate", help="jalankan migrasi Alembic sampai head")
    parser.parse_args(argv)
    Database(Settings().database_url).migrate()
    print("migrasi selesai")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
