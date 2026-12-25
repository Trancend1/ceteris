"""Konfigurasi server dari variabel lingkungan `CETERIS_*`.

Nilai bawaan cocok untuk pengembangan lokal (SQLite, object store folder lokal, antrian sinkron).
Docker Compose menimpanya dengan Postgres, Redis, dan object store S3 SeaweedFS
(ADR 0018, ADR 0019). Dengan `CETERIS_ENV=production`, `check_production` menolak nilai bawaan
pengembangan (ADR 0029).
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

MAX_UPLOAD_BYTES = 500 * 1024 * 1024  # ADR 0016 K5: unggahan ≤ 500 MB per berkas
RETENTION_DAYS = 30  # ADR 0029 (KP-8): snapshot dan laporan scan disimpan 30 hari

# Penanda rahasia pengembangan di compose.yaml; tidak boleh sampai ke produksi.
DEV_SECRET_MARKERS = ("ceteris-dev", "change-me")


def _env(name: str, default: str) -> str:
    return os.environ.get(f"CETERIS_{name}", default)


def _flag(name: str, default: str) -> bool:
    return _env(name, default).strip().lower() in {"1", "true", "yes"}


@dataclass(frozen=True)
class Settings:
    """Konfigurasi satu proses API atau worker."""

    # `development` (bawaan) atau `production`.
    env: str = field(default_factory=lambda: _env("ENV", "development"))
    database_url: str = field(
        default_factory=lambda: _env("DATABASE_URL", "sqlite:///runs/server/ceteris.db")
    )
    # Migrasi saat proses mulai. Produksi mematikannya dan memakai layanan `migrate` (D-11).
    auto_migrate: bool = field(default_factory=lambda: _flag("AUTO_MIGRATE", "true"))
    # Kosong berarti antrian sinkron di dalam proses (pengembangan dan uji).
    redis_url: str = field(default_factory=lambda: _env("REDIS_URL", ""))
    # `local:<folder>` atau `s3://<bucket>`; kredensial S3 lewat variabel CETERIS_S3_*.
    object_store: str = field(
        default_factory=lambda: _env("OBJECT_STORE", "local:runs/server/objects")
    )
    s3_endpoint: str = field(default_factory=lambda: _env("S3_ENDPOINT", "localhost:9000"))
    s3_access_key: str = field(default_factory=lambda: _env("S3_ACCESS_KEY", ""))
    s3_secret_key: str = field(default_factory=lambda: _env("S3_SECRET_KEY", ""))
    s3_secure: bool = field(default_factory=lambda: _env("S3_SECURE", "false") == "true")
    # Versi artefak aktif; kosong berarti rilis terbaru di registry.
    artifact_version: str = field(default_factory=lambda: _env("ARTIFACT_VERSION", ""))
    artifact_cache: Path = field(
        default_factory=lambda: Path(_env("ARTIFACT_CACHE", "runs/server/artifact-cache"))
    )
    max_upload_bytes: int = field(
        default_factory=lambda: int(_env("MAX_UPLOAD_BYTES", str(MAX_UPLOAD_BYTES)))
    )
    # Retensi scan (ADR 0029 KP-8); 0 mematikan penghapusan otomatis.
    retention_days: int = field(
        default_factory=lambda: int(_env("RETENTION_DAYS", str(RETENTION_DAYS)))
    )
    # Scan `queued`/`running` lebih lama dari ini dianggap macet (B-05); job RQ ≤ 60 menit.
    stuck_scan_minutes: int = field(default_factory=lambda: int(_env("STUCK_SCAN_MINUTES", "90")))
    # Batas percobaan login gagal per email dan per IP dalam jendela (S-01); 0 mematikannya.
    login_max_attempts: int = field(default_factory=lambda: int(_env("LOGIN_MAX_ATTEMPTS", "10")))
    login_window_seconds: int = field(
        default_factory=lambda: int(_env("LOGIN_WINDOW_SECONDS", "900"))
    )
    # Umur token API dalam hari (S-03); 0 berarti berlaku sampai dicabut (perilaku R1).
    api_token_ttl_days: int = field(default_factory=lambda: int(_env("API_TOKEN_TTL_DAYS", "0")))
    # Templat alamat halaman dataset di sumber, dengan `{dataset_id}` (Phase 20, layar 08 "Buka di
    # sumber"). Kosong berarti tautan tidak ditampilkan.
    source_dataset_url: str = field(default_factory=lambda: _env("SOURCE_DATASET_URL", ""))
    # Alamat web instans untuk tautan laporan di webhook gate (Phase 22); kosong = tautan relatif.
    public_url: str = field(default_factory=lambda: _env("PUBLIC_URL", ""))
    # Izinkan webhook gate ke localhost dan alamat privat (SSRF; Phase 22 I-9). Mati secara bawaan.
    webhook_allow_private: bool = field(
        default_factory=lambda: _flag("WEBHOOK_ALLOW_PRIVATE", "false")
    )
    # Batas total pratinjau unggahan deret waktu yang dibaca di proses API (G10, pengecualian AC-6).
    preview_max_bytes: int = field(
        default_factory=lambda: int(_env("PREVIEW_MAX_BYTES", str(20 * 1024 * 1024)))
    )

    @property
    def production(self) -> bool:
        return self.env == "production"


class ConfigError(RuntimeError):
    """Konfigurasi tidak aman untuk produksi."""


def check_production(settings: Settings) -> None:
    """D-03: produksi tidak boleh berjalan dengan nilai bawaan pengembangan."""
    if not settings.production:
        return
    problems = []
    if settings.database_url.startswith("sqlite"):
        problems.append("CETERIS_DATABASE_URL masih SQLite")
    if not settings.redis_url:
        problems.append("CETERIS_REDIS_URL kosong (antrian sinkron)")
    if settings.auto_migrate:
        problems.append("CETERIS_AUTO_MIGRATE harus false; jalankan layanan migrate")
    secrets = (settings.database_url, settings.redis_url, settings.s3_secret_key)
    if any(marker in value for value in secrets for marker in DEV_SECRET_MARKERS):
        problems.append("rahasia pengembangan dari compose.yaml masih dipakai")
    if settings.object_store.startswith("s3://") and not settings.s3_secret_key:
        problems.append("CETERIS_S3_SECRET_KEY kosong")
    if problems:
        raise ConfigError("konfigurasi produksi ditolak: " + "; ".join(problems))
