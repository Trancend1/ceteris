"""Katalog dataset dan penilaian per dataset untuk layar 07 dan 08 (Phase 20, F-L19).

Keputusan: ADR 0035 K4 (G9-18): satu dataset bisa dinilai lewat beberapa unggahan, dan yang tampil
adalah penilaian **terbaru per seri** dari semua unggahan selesai dengan ID dataset yang sama.
Agregasi dihitung di sini dari `AssessmentReport` yang tersimpan; UI hanya menampilkan hasilnya
dan tidak menghitung tingkat atau jumlah sendiri (AGENTS.md butir 12). Tingkat trust signal per
seri tidak diubah: tidak ada tingkat gabungan per dataset, hanya jumlah seri per tingkat (BR-95).

Agregasi dihitung saat diminta, tanpa tabel baru. Untuk jumlah unggahan yang besar ini perlu
diganti tabel ringkasan (catatan risiko Phase 20).
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ceteris_server.db import Assessment
from ceteris_server.services import ServiceError

LEVELS = ("perlu_ditinjau", "tidak_dinilai", "tanpa_temuan")  # urutan tampil
FRESHNESS = ("segar", "terlambat", "tidak_dinilai")


@dataclass
class DatasetView:
    dataset_id: str
    name: str | None
    n_uploads: int  # unggahan selesai yang ikut digabung
    last_assessed_at: datetime | None
    data_as_of: date | None  # tanggal data unggahan selesai terbaru
    rule_version: str | None
    parameters: dict[str, Any] | None
    experimental: bool
    series: list[dict[str, Any]] = field(default_factory=list)

    @property
    def levels(self) -> dict[str, int]:
        counts: dict[str, int] = dict.fromkeys(LEVELS, 0)
        for item in self.series:
            counts[item["trust"]["level"]] += 1
        return counts

    @property
    def n_terlambat(self) -> int:
        return sum(item["freshness"]["value"] == "terlambat" for item in self.series)


def _series_key(item: dict[str, Any]) -> tuple[str, str, str, str]:
    key = item["series_key"]
    return (key["indicator_id"], key["geo_id"], key["commodity_id"] or "", key["unit"])


def _latest_first(rows: Iterable[Assessment]) -> list[Assessment]:
    return sorted(rows, key=lambda r: (r.created_at, r.id), reverse=True)


def _view(dataset_id: str, rows: list[Assessment]) -> DatasetView:
    """Gabungkan unggahan satu dataset: seri dari unggahan selesai terbaru yang memuatnya."""
    ordered = _latest_first(rows)
    name = next((r.source_dataset_name for r in ordered if r.source_dataset_name), None)
    done = [r for r in ordered if r.status == "done" and r.report is not None]
    seen: dict[tuple[str, str, str, str], dict[str, Any]] = {}
    for row in done:
        report = dict(row.report or {})
        for item in report.get("series", []):
            seen.setdefault(
                _series_key(item),
                {
                    **item,
                    "assessment_id": row.id,
                    "data_as_of": row.data_as_of,
                    "assessed_at": row.finished_at or row.created_at,
                },
            )
    series = sorted(
        seen.values(), key=lambda s: (LEVELS.index(s["trust"]["level"]), _series_key(s))
    )
    latest = done[0] if done else None
    report = dict(latest.report or {}) if latest else {}
    return DatasetView(
        dataset_id=dataset_id,
        name=name,
        n_uploads=len(done),
        last_assessed_at=(latest.finished_at or latest.created_at) if latest else None,
        data_as_of=latest.data_as_of if latest else None,
        rule_version=report.get("rule_version"),
        parameters=report.get("parameters"),
        experimental=bool(report.get("experimental", True)),
        series=series,
    )


def dataset_view(session: Session, dataset_id: str) -> DatasetView:
    """Layar 08. 404 bila belum pernah ada unggahan untuk ID ini."""
    rows = list(
        session.scalars(select(Assessment).where(Assessment.source_dataset_id == dataset_id))
    )
    if not rows:
        raise ServiceError(404, "not_found", "dataset sumber belum pernah diunggah")
    return _view(dataset_id, rows)


def catalog(
    session: Session,
    *,
    q: str | None = None,
    level: str | None = None,
    freshness: str | None = None,
    limit: int | None = None,
    offset: int = 0,
) -> list[DatasetView]:
    """Layar 07: dataset dengan minimal satu penilaian selesai, terbaru dinilai dulu.

    `q` mencocokkan ID atau nama dataset tanpa membedakan huruf besar; `level` dan `freshness`
    menyisakan dataset yang punya minimal satu seri dengan nilai itu.
    """
    done_ids = set(
        session.scalars(
            select(Assessment.source_dataset_id).where(
                Assessment.status == "done", Assessment.report.is_not(None)
            )
        )
    )
    if not done_ids:
        return []
    rows = session.scalars(select(Assessment).where(Assessment.source_dataset_id.in_(done_ids)))
    grouped: dict[str, list[Assessment]] = {}
    for row in rows:
        grouped.setdefault(row.source_dataset_id, []).append(row)
    views = [_view(dataset_id, members) for dataset_id, members in grouped.items()]
    needle = (q or "").strip().casefold()
    if needle:
        views = [
            v
            for v in views
            if needle in v.dataset_id.casefold() or needle in (v.name or "").casefold()
        ]
    if level:
        views = [v for v in views if any(s["trust"]["level"] == level for s in v.series)]
    if freshness:
        views = [v for v in views if any(s["freshness"]["value"] == freshness for s in v.series)]
    views.sort(key=lambda v: (v.last_assessed_at or datetime.min, v.dataset_id), reverse=True)
    end = None if limit is None else offset + limit
    return views[offset:end]
