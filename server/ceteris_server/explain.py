"""Profil kolom dan penjelasan hasil untuk layar 03 (F-L20, F-L21; Phase 24).

Aturan:
- BR-18: profil kolom disajikan apa adanya dari yang disimpan worker; scan lama tidak dihitung
  ulang (BR-61).
- BR-66: penjelasan deterministik dari laporan dan profil tersimpan, tanpa LLM. Server memilih
  butir, urutan, dan nilainya; UI hanya menerjemahkan kode. Kolom diurutkan menurut angka profil
  dan tidak dinyatakan sebagai penyebab ΔAUC.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ceteris.dqprofile import ColumnSummary
from ceteris.scan import MIN_THRESHOLD
from ceteris_server.db import ScanColumnProfileRow
from ceteris_server.services import ServiceError, done_scan

TOP_COLUMNS = 3
MAX_DETAILS = 3

Section = Literal["status", "threshold", "findings", "columns", "limits"]


class ColumnsOut(BaseModel):
    """Profil kolom satu scan (BR-18)."""

    scan_id: str
    version: str
    columns: list[ColumnSummary]


class ColumnShare(BaseModel):
    name: str
    pct: float
    pii: bool | None = Field(
        description="kolom bertanda PII (BR-77); null bila belum diperiksa. "
        "Hanya false yang ikut di ekspor (BR-73)"
    )


class ExplanationValues(BaseModel):
    """Nilai yang dipakai teks butir; field yang tidak berlaku bernilai null."""

    interval_90: tuple[float, float] | None = None
    threshold: float | None = None
    noise_floor: float | None = None
    minimum: float | None = Field(None, description="batas bawah ambang T (BR-05)")
    issue_type: str | None = None
    rows_affected_pct: float | None = None
    observed_or_estimated: Literal["observed", "estimated"] | None = Field(
        None, description="sumber persen baris temuan"
    )
    recovery_potential: float | None = Field(
        None, description="potensi pemulihan ideal; null bila ≤ 0 (BR-45)"
    )
    column: str | None = Field(None, description="kolom yang diduga membocorkan target (BR-15)")
    columns: list[ColumnShare] | None = None
    count: int | None = Field(None, description="jumlah peringatan dengan kode ini")
    details: list[str] | None = Field(None, description="rincian peringatan, paling banyak tiga")


class ExplanationItem(BaseModel):
    section: Section
    code: str
    values: ExplanationValues


class ExplanationOut(BaseModel):
    """Penjelasan satu laporan, selalu dengan kalimat kondisi (BR-06) dan label (BR-35)."""

    scan_id: str
    experimental: bool
    condition: str
    items: list[ExplanationItem]


def _split(warning: str) -> tuple[str, str]:
    code, _, detail = warning.partition(": ")
    return code, detail


def explain(report: dict[str, Any], columns: list[dict[str, Any]] | None) -> list[ExplanationItem]:
    """BR-66: butir penjelasan dalam urutan tetap. `columns=None` berarti tanpa profil kolom."""
    items: list[ExplanationItem] = []

    def add(section: Section, code: str, **values: Any) -> None:
        items.append(
            ExplanationItem(section=section, code=code, values=ExplanationValues(**values))
        )

    status = report["status"]
    threshold = float(status["threshold"])
    warnings = [_split(w) for w in report["input_warnings"]]
    leaking = next((d for code, d in warnings if code == "target_leakage_suspected"), None)
    for reason in status["reasons"]:
        add(
            "status",
            reason,
            interval_90=report["estimate"]["interval_90"],
            threshold=threshold,
            column=leaking if reason == "target_leakage" else None,
        )

    noise_floor = float(status["noise_floor_estimated"])
    add(
        "threshold",
        "threshold_noise_floor" if noise_floor > MIN_THRESHOLD else "threshold_minimum",
        threshold=threshold,
        noise_floor=noise_floor,
        minimum=MIN_THRESHOLD,
    )

    if report["findings"]:  # urutan laporan (BR-43)
        top = report["findings"][0]
        add(
            "findings",
            "top_finding",
            issue_type=top["issue_type"],
            rows_affected_pct=top["rows_affected_pct"],
            observed_or_estimated=top["observed_or_estimated"],
            recovery_potential=top["recovery_potential"],
        )
    else:
        add("findings", "no_findings")

    if columns is None:
        add("columns", "column_profile_unavailable")
    else:
        for code, field in (("most_missing", "missing_pct"), ("most_outliers", "outlier_pct")):
            shares = _top(columns, field)
            if shares:
                add("columns", code, columns=shares)

    grouped: dict[str, list[str]] = {}
    for code, detail in warnings:
        if code != "target_leakage_suspected":  # sudah ada di alasan status
            grouped.setdefault(code, []).append(detail)
    for code, details in grouped.items():
        add("limits", code, count=len(details), details=[d for d in details if d][:MAX_DETAILS])
    return items


def _top(columns: list[dict[str, Any]], field: str) -> list[ColumnShare]:
    """Fitur dengan persen terbesar di atas nol; nilai sama mengikuti urutan berkas."""
    features = [c for c in columns if c["role"] == "feature" and (c[field] or 0.0) > 0.0]
    features.sort(key=lambda c: -float(c[field]))
    return [
        ColumnShare(
            name=c["name"], pct=c[field], pii=None if c.get("pii") is None else bool(c["pii"])
        )
        for c in features[:TOP_COLUMNS]
    ]


def columns_out(session: Session, scan_id: str) -> ColumnsOut:
    done_scan(session, scan_id)
    row = session.get(ScanColumnProfileRow, scan_id)
    if row is None:
        raise ServiceError(
            404, "column_profile_unavailable", "profil kolom tidak tersedia untuk scan ini"
        )
    return ColumnsOut(
        scan_id=scan_id, version=row.version, columns=[ColumnSummary(**c) for c in row.columns]
    )


def explanation(session: Session, scan_id: str) -> ExplanationOut:
    _, report = done_scan(session, scan_id)
    row = session.get(ScanColumnProfileRow, scan_id)
    return ExplanationOut(
        scan_id=scan_id,
        experimental=bool(report["model"]["experimental"]),
        condition=report["condition"],
        items=explain(report, row.columns if row is not None else None),
    )
