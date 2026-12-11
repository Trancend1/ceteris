"""Uji potensi pemulihan per temuan (F-S12; BR-40–BR-43, ADR 0006)."""

from __future__ import annotations

from collections.abc import Mapping

import pandas as pd
import pytest

from ceteris.dqprofile import FEATURES, NO_FINDING
from ceteris.recovery import (
    EFFORT,
    EFFORT_TABLE_VERSION,
    FINDING_FEATURES,
    RECOVERY_LABEL,
    displayed_potential,
    finding_volumes,
    missing_row_frac,
    normalised,
    ranked_findings,
    recovery_potentials,
    shifted,
)


def _profile(**overrides: float) -> dict[str, float]:
    base = {name: 0.5 for name in FEATURES}
    base.update({name: 0.0 for name in NO_FINDING})
    base.update(overrides)
    return base


def test_finding_features_have_structural_no_finding_values() -> None:
    """ADR 0006 butir 3: hanya fitur dengan nilai "tanpa temuan" struktural yang dinormalkan."""
    grouped = [name for names in FINDING_FEATURES.values() for name in names]
    assert len(grouped) == len(set(grouped))
    assert set(grouped) <= set(NO_FINDING)


def test_br40_normalising_touches_only_the_finding_features() -> None:
    profile = _profile(label_noise_rate=0.07, missing_rate=0.2, missing_col_max=0.6)
    out = normalised(profile, "missing")
    assert out["missing_rate"] == 0.0 and out["missing_col_max"] == 0.0
    assert out["label_noise_rate"] == 0.07
    assert profile["missing_rate"] == 0.2  # masukan tidak diubah


def test_br40_br43_example_5_ordering_uses_potential_not_volume() -> None:
    """Contoh 5: label noise 7% berpotensi 0,022; missing 18% berpotensi 0,006."""
    profile = _profile(label_noise_rate=0.07, missing_rate=0.05)

    def predict(features: Mapping[str, float]) -> float:
        value = 0.031
        if features["label_noise_rate"] == 0.0:
            value -= 0.022
        if features["missing_rate"] == 0.0:
            value -= 0.006
        return value

    potentials = recovery_potentials(profile, predict)
    assert potentials == pytest.approx({"label_noise": 0.022, "missing": 0.006})
    # BR-42: potensi tidak aditif; 0,022 + 0,006 bukan bagian dari laporan.
    ranked = ranked_findings(profile, missing_rows=0.18, predict=predict)
    assert [f.issue_type for f in ranked] == ["label_noise", "missing"]
    assert ranked[1].rows_affected_pct == pytest.approx(18.0)
    assert ranked[0].observed_or_estimated == "estimated"
    assert "ideal" in RECOVERY_LABEL


def test_absent_findings_are_not_reported() -> None:
    potentials = recovery_potentials(_profile(), lambda f: 0.0)
    assert potentials == {}


def test_volumes_are_row_proportions() -> None:
    volumes = finding_volumes(_profile(dup_row_rate=0.1, label_noise_rate=0.05), 0.3)
    assert volumes["missing"] == 0.3
    assert volumes["duplicate_exact"] == 0.1
    assert all(0.0 <= v <= 1.0 for v in volumes.values())


def test_missing_row_frac_ignores_the_target() -> None:
    frame = pd.DataFrame({"a": [1.0, None, 3.0, 4.0], "b": [1, 2, 3, None], "y": [None, 1, 1, 0]})
    assert missing_row_frac(frame, "y") == pytest.approx(0.5)


@pytest.mark.parametrize(("potential", "shown"), [(0.022, 0.022), (0.0, None), (-0.004, None)])
def test_br45_non_positive_potential_has_no_number(potential: float, shown: float | None) -> None:
    """BR-45 (G3-6, ADR 0012): potensi ≤ 0 tampil tanpa angka."""
    assert displayed_potential(potential) == shown


def test_br45_order_keeps_raw_potential() -> None:
    """BR-45: urutan tetap memakai nilai asli, termasuk potensi negatif."""
    values = {"label_noise_rate": -0.01, "dup_conflict_rate": -0.03}

    def predict(features: Mapping[str, float]) -> float:
        return sum(values[k] * features[k] for k in values)

    profile = _profile(label_noise_rate=1.0, dup_conflict_rate=1.0)
    ranked = ranked_findings(profile, missing_rows=0.0, predict=predict)
    order = [f.issue_type for f in ranked if f.issue_type in {"label_noise", "duplicate_conflict"}]
    assert order == ["label_noise", "duplicate_conflict"]
    assert all(displayed_potential(f.recovery_potential) is None for f in ranked)


# --- BR-46 tabel effort, BR-47 geser profil simulasi (Phase 21) ---


def test_br46_every_finding_has_an_effort_level() -> None:
    assert set(EFFORT) == set(FINDING_FEATURES)
    assert set(EFFORT.values()) <= {"rendah", "sedang", "tinggi"}
    assert EFFORT["duplicate_exact"] == "rendah" and EFFORT["label_noise"] == "tinggi"
    assert EFFORT_TABLE_VERSION == "effort-1"


def test_br47_zero_fraction_keeps_the_profile() -> None:
    profile = _profile(label_noise_rate=0.07, missing_rate=0.2)
    assert shifted(profile, {"missing": 0.0, "label_noise": 0.0}) == profile


def test_br47_full_fix_equals_the_br40_normalised_profile() -> None:
    profile = _profile(label_noise_rate=0.07, missing_rate=0.2, missing_col_max=0.6)
    assert shifted(profile, {"missing": 1.0}) == normalised(profile, "missing")


def test_br47_shift_is_linear_and_only_on_finding_features() -> None:
    profile = _profile(label_noise_rate=0.08, missing_rate=0.2)
    out = shifted(profile, {"label_noise": 0.25})
    assert out["label_noise_rate"] == pytest.approx(0.06)
    assert out["missing_rate"] == 0.2
    assert {k for k in profile if out[k] != profile[k]} == {"label_noise_rate"}
    assert profile["label_noise_rate"] == 0.08  # masukan tidak diubah


@pytest.mark.parametrize("fixes", [{"unknown": 0.5}, {"missing": 1.5}, {"missing": -0.1}])
def test_br47_rejects_unknown_findings_and_fractions_outside_0_1(fixes: dict[str, float]) -> None:
    with pytest.raises((KeyError, ValueError)):
        shifted(_profile(), fixes)
