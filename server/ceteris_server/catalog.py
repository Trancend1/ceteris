"""Katalog dataset dan penilaian per dataset untuk layar 07 dan 08 (Phase 20, F-L19).

Keputusan: ADR 0035 K4 (G9-18): satu dataset bisa dinilai lewat beberapa unggahan, dan yang tampil
adalah penilaian **terbaru per seri** dari semua unggahan selesai dengan ID dataset yang sama.
Agregasi dihitung di sini dari `AssessmentReport` yang tersimpan; UI hanya menampilkan hasilnya
dan tidak menghitung tingkat atau jumlah sendiri (AGENTS.md butir 12). Tingkat trust signal per
seri tidak diubah: tidak ada tingkat gabungan per dataset, hanya jumlah seri per tingkat (BR-95).

Agregasi dihitung saat diminta dari baris `done` saja, tanpa tabel baru. Untuk jumlah unggahan
yang besar ini perlu diganti tabel ringkasan (risiko G10, diukur di paket G10).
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
    n_uploads: int  # unggahan selesai yang menyumbang minimal satu seri
    last_assessed_at: datetime | None  # waktu selesai penilaian terakhir
    data_as_of: date | None  # tanggal data terbaru di antara unggahan selesai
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


def _newest_data_first(rows: Iterable[Assessment]) -> list[Assessment]:
    """ADR 0035 K4, keputusan pemilik repo 10/12/2026 (G10): "terbaru" per seri berarti tanggal
    data terbaru; bila sama, unggahan yang dibuat paling akhir. Unggahan susulan berisi data lama
    tidak menimpa penilaian yang lebih baru.
    """
    return sorted(rows, key=lambda r: (r.data_as_of, r.created_at, r.id), reverse=True)


def _ranges(row: Assessment) -> dict[tuple[str, str, str, str], tuple[str, str]]:
    """Rentang periode yang benar-benar diunggah per seri, dari ringkasan unggahan (K3.8)."""
    summary = dict(row.summary or {})
    return {
        _series_key(item): (item["first_period"], item["last_period"])
        for item in summary.get("series", [])
    }


def _finished(row: Assessment) -> datetime:
    return row.finished_at or row.created_at


def _view(dataset_id: str, done: list[Assessment]) -> DatasetView:
    """Gabungkan unggahan selesai satu dataset: tiap seri dari unggahan dengan data terbaru."""
    ordered = _newest_data_first(done)
    name = next(
        (
            r.source_dataset_name
            for r in sorted(done, key=_finished, reverse=True)
            if r.source_dataset_name
        ),
        None,
    )
    seen: dict[tuple[str, str, str, str], dict[str, Any]] = {}
    for row in ordered:
        report = dict(row.report or {})
        ranges = _ranges(row)
        for item in report.get("series", []):
            key = _series_key(item)
            if key in seen:
                continue
            first, last = ranges.get(key, (None, None))
            seen[key] = {
                **item,
                "assessment_id": row.id,
                "data_as_of": row.data_as_of,
                "assessed_at": _finished(row),
                "rule_version": report.get("rule_version"),
                "parameters": report.get("parameters"),
                "first_period": first,
                "last_period": last,
            }
    series = sorted(
        seen.values(), key=lambda s: (LEVELS.index(s["trust"]["level"]), _series_key(s))
    )
    latest = ordered[0] if ordered else None
    report = dict(latest.report or {}) if latest else {}
    return DatasetView(
        dataset_id=dataset_id,
        name=name,
        n_uploads=len({s["assessment_id"] for s in series}),
        last_assessed_at=max((_finished(r) for r in done), default=None),
        data_as_of=latest.data_as_of if latest else None,
        rule_version=report.get("rule_version"),
        parameters=report.get("parameters"),
        # Eksperimental bila salah satu laporan yang digabung eksperimental (register klaim 1A).
        experimental=any(bool(dict(r.report or {}).get("experimental", True)) for r in done)
        or not done,
        series=series,
    )


def _done_rows(session: Session, *criteria: Any) -> list[Assessment]:
    return list(
        session.scalars(
            select(Assessment).where(
                Assessment.status == "done", Assessment.report.is_not(None), *criteria
            )
        )
    )


def dataset_view(session: Session, dataset_id: str) -> DatasetView:
    """Layar 08. 404 bila belum pernah ada unggahan untuk ID ini."""
    exists = session.scalar(
        select(Assessment.id).where(Assessment.source_dataset_id == dataset_id).limit(1)
    )
    if exists is None:
        raise ServiceError(404, "not_found", "dataset sumber belum pernah diunggah")
    return _view(dataset_id, _done_rows(session, Assessment.source_dataset_id == dataset_id))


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
    grouped: dict[str, list[Assessment]] = {}
    for row in _done_rows(session):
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
