"""Prioritizer dan simulator what-if untuk scan selesai (F-L08, F-L07; Phase 21).

Aturan:
- BR-43, BR-46: prioritas memakai urutan temuan `ScanReport` apa adanya dan menambahkan
  perkiraan effort dari tabel berversi. Effort tidak digabung dengan potensi pemulihan.
- BR-44, BR-47: simulasi menggeser profil tersimpan lalu memakai fungsi estimasi scan
  (`ceteris.scan.estimate_from_profile`) dengan versi model dan ambang `T` scan itu sendiri
  (BR-16). Hasil berlabel "simulasi", membawa `ood_score`, dan tidak disimpan.
- AC-6: tidak ada data mentah yang dibaca; hanya profil agregat.
"""

from __future__ import annotations

import threading
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator
from sqlalchemy.orm import Session

from ceteris.artifact import Artifact, ArtifactError
from ceteris.recovery import EFFORT, EFFORT_TABLE_VERSION, Effort, shifted
from ceteris.scan import CONDITION, estimate_from_profile
from ceteris_server.db import Scan, ScanProfileRow
from ceteris_server.registry import Registry, RegistryError
from ceteris_server.services import ServiceError, live_scan

StatusValue = Literal["material", "tidak_material", "tidak_yakin"]


class PriorityFinding(BaseModel):
    issue_type: str
    rows_affected_pct: float
    observed_or_estimated: Literal["observed", "estimated"]
    recovery_potential: float | None = Field(
        description="potensi pemulihan ideal dari laporan; null bila ≤ 0 (BR-45)"
    )
    effort: Effort = Field(description="perkiraan effort per jenis temuan (BR-46)")


class Priorities(BaseModel):
    """Temuan dalam urutan laporan scan beserta perkiraan effort (BR-43, BR-46)."""

    scan_id: str
    effort_table_version: str
    findings: list[PriorityFinding]


class Fix(BaseModel):
    issue_type: str = Field(min_length=1, max_length=40)
    fraction: float = Field(ge=0.0, le=1.0, description="bagian temuan yang diperbaiki, 0–1")


class SimulationIn(BaseModel):
    fixes: list[Fix] = Field(min_length=1, max_length=len(EFFORT))

    @model_validator(mode="after")
    def _unique(self) -> SimulationIn:
        kinds = [f.issue_type for f in self.fixes]
        if len(kinds) != len(set(kinds)):
            raise ValueError("issue_type ganda di fixes")
        return self


class SimEstimate(BaseModel):
    delta: float
    interval_90: tuple[float, float]
    ood_score: float


class SimStatus(BaseModel):
    value: StatusValue
    threshold: float
    reasons: list[str]


class Baseline(BaseModel):
    delta: float
    interval_90: tuple[float, float]
    status_value: StatusValue


class SimulationOut(BaseModel):
    """Hasil simulasi what-if; tidak disimpan (BR-44, BR-47)."""

    scan_id: str
    label: Literal["simulasi"] = "simulasi"
    experimental: bool
    model_version: str
    fixes: list[Fix]
    estimate: SimEstimate
    status: SimStatus
    baseline: Baseline
    condition: str = CONDITION


def _done(session: Session, scan_id: str) -> tuple[Scan, dict[str, Any]]:
    scan = live_scan(session, scan_id)
    if scan.status != "done" or scan.report is None:
        raise ServiceError(409, "not_ready", f"scan berstatus {scan.status}")
    return scan, dict(scan.report)


def priorities(session: Session, scan_id: str, efforts: set[str] | None = None) -> Priorities:
    """BR-43, BR-46: urutan laporan dipertahankan; penyaringan effort di server."""
    _, report = _done(session, scan_id)
    findings = [
        PriorityFinding(
            issue_type=f["issue_type"],
            rows_affected_pct=f["rows_affected_pct"],
            observed_or_estimated=f["observed_or_estimated"],
            recovery_potential=f["recovery_potential"],
            effort=EFFORT[f["issue_type"]],
        )
        for f in report["findings"]
        if not efforts or EFFORT[f["issue_type"]] in efforts
    ]
    return Priorities(scan_id=scan_id, effort_table_version=EFFORT_TABLE_VERSION, findings=findings)


_artifacts: dict[str, Artifact] = {}
_artifacts_lock = threading.Lock()


def _artifact(registry: Registry, version: str) -> Artifact:
    """Artefak per versi disimpan di memori: isi registry tidak berubah untuk versi yang sama."""
    with _artifacts_lock:
        cached = _artifacts.get(version)
    if cached is not None:
        return cached
    try:
        artifact = registry.load(version)
    except (ArtifactError, RegistryError) as err:
        raise ServiceError(503, "model_unavailable", f"model {version} tidak bisa dimuat") from err
    with _artifacts_lock:
        _artifacts[version] = artifact
    return artifact


def simulate(
    session: Session, registry: Registry, scan_id: str, body: SimulationIn
) -> SimulationOut:
    """BR-44, BR-47: estimasi profil yang digeser dengan jalur estimasi scan."""
    scan, report = _done(session, scan_id)
    present = {f["issue_type"] for f in report["findings"]}
    unknown = [f.issue_type for f in body.fixes if f.issue_type not in present]
    if unknown:
        raise ServiceError(
            422,
            "validation",
            "temuan tidak ada di scan ini",
            [{"loc": ["body", "fixes"], "msg": f"temuan tidak ada di scan: {k}"} for k in unknown],
        )
    profile = session.get(ScanProfileRow, scan.id)
    if profile is None:
        raise ServiceError(409, "profile_unavailable", "profil scan ini tidak tersimpan")
    version = str(scan.model_version)
    artifact = _artifact(registry, version)
    try:
        artifact.check_profile(profile.profile_schema_version)
    except ArtifactError as err:
        raise ServiceError(409, "profile_unavailable", str(err)) from err
    threshold = float(report["status"]["threshold"])
    features = shifted(profile.features, {f.issue_type: f.fraction for f in body.fixes})
    est = estimate_from_profile(
        features, artifact, threshold, leakage_flagged=profile.leakage_flagged
    )
    lo, hi = report["estimate"]["interval_90"]
    return SimulationOut(
        scan_id=scan.id,
        experimental=bool(report["model"]["experimental"]),
        model_version=version,
        fixes=body.fixes,
        estimate=SimEstimate(delta=est.delta, interval_90=est.interval, ood_score=est.ood_score),
        status=SimStatus(value=est.status, threshold=threshold, reasons=est.reasons),
        baseline=Baseline(
            delta=float(report["estimate"]["delta"]),
            interval_90=(float(lo), float(hi)),
            status_value=report["status"]["value"],
        ),
    )
