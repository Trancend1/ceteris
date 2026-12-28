"""Drift antar-versi untuk layar 04 (F-L24, BR-68; Phase 25).

Dihitung saat diminta dari profil kolom yang tersimpan dan tidak disimpan, sama dengan perbandingan
antar-scan (BR-61). Aturan dan ambangnya ada di `ceteris.drift`; modul ini hanya memilih pasangan
scan dan membentuk respons.
"""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from ceteris.dqprofile import ColumnSummary
from ceteris.drift import DRIFT_VERSION, ColumnDrift, compare_columns
from ceteris_server.db import Scan, ScanColumnProfileRow, ScanProfileRow, as_utc
from ceteris_server.services import ServiceError, done_scan, live_scan


class DriftScan(BaseModel):
    scan_id: str
    created_at: datetime
    n_rows: int = Field(description="baris dengan target terisi")
    column_profile_version: str


class DriftOut(BaseModel):
    """Perubahan kolom antara dua scan dataset yang sama; kolom yang berubah lebih dulu."""

    dataset_id: str
    drift_version: str
    before: DriftScan
    after: DriftScan
    n_changed: int
    columns: list[ColumnDrift]


def drift(session: Session, scan_id: str, against: str | None = None) -> DriftOut:
    scan, _ = done_scan(session, scan_id)
    other = _previous(session, scan) if against is None else _chosen(session, scan, against)
    before, old_columns = _side(session, other)
    after, new_columns = _side(session, scan)
    columns = compare_columns(old_columns, before.n_rows, new_columns, after.n_rows)
    return DriftOut(
        dataset_id=scan.dataset_id,
        drift_version=DRIFT_VERSION,
        before=before,
        after=after,
        n_changed=sum(1 for column in columns if column.changes),
        columns=columns,
    )


def _previous(session: Session, scan: Scan) -> Scan:
    """Scan selesai tepat sebelum `scan`, dengan urutan yang sama dengan histori."""
    row = session.scalars(
        select(Scan)
        .where(
            Scan.dataset_id == scan.dataset_id,
            Scan.deleted_at.is_(None),
            Scan.status == "done",
            or_(
                Scan.created_at < scan.created_at,
                and_(Scan.created_at == scan.created_at, Scan.id < scan.id),
            ),
        )
        .order_by(Scan.created_at.desc(), Scan.id.desc())
        .limit(1)
    ).first()
    if row is None:
        raise ServiceError(404, "drift_no_previous", "belum ada scan selesai sebelum scan ini")
    return row


def _chosen(session: Session, scan: Scan, against: str) -> Scan:
    other = live_scan(session, against)
    if other.id == scan.id or other.dataset_id != scan.dataset_id or other.status != "done":
        raise ServiceError(
            422,
            "drift_not_comparable",
            "scan pembanding harus scan lain yang sudah selesai dari dataset yang sama",
        )
    return other


def _side(session: Session, scan: Scan) -> tuple[DriftScan, list[ColumnSummary]]:
    row = session.get(ScanColumnProfileRow, scan.id)
    profile = session.get(ScanProfileRow, scan.id)
    if row is None or profile is None:
        raise ServiceError(
            404, "column_profile_unavailable", f"profil kolom scan {scan.id} tidak tersedia"
        )
    side = DriftScan(
        scan_id=scan.id,
        created_at=as_utc(scan.created_at),
        n_rows=int(profile.features["n_rows"]),
        column_profile_version=row.version,
    )
    return side, [ColumnSummary(**column) for column in row.columns]
