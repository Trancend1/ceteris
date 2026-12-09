"""Uji modul penilaian deret waktu `ceteris.timeseries` (F-L17–F-L19, BR-90–BR-97).

Contoh 6 dan Contoh 7 `business-rules.md` bagian 10 dipakai sebagai fixture dan harus lulus persis.
Fixture berkas `tests/fixtures/terusan/` sintetis.
"""

from __future__ import annotations

import json
from datetime import UTC, date, datetime
from pathlib import Path

import pytest
from hypothesis import assume, given, settings
from hypothesis import strategies as st
from pydantic import ValidationError

from ceteris.terusan import Frequency, Observation, Series, SeriesKey, read_export_paths
from ceteris.timeseries import (
    MIN_REGIONS,
    SCHEMA_VERSION,
    Z_THRESHOLD,
    AssessmentReport,
    FindingOut,
    Reason,
    Trust,
    assess,
    assess_series,
    cross_region_outliers,
    detect_level_shift,
    detect_spikes,
    expected_period,
    period_label,
    robust_z,
)

CONTRACTS = Path(__file__).parent / "contracts"
FIXTURES = Path(__file__).parent / "fixtures" / "terusan"
PAGES = sorted(FIXTURES.glob("observations-page-*.csv"))
CONTOH_6 = [100.0, 103, 101, 105, 102, 106, 140, 104, 108, 105]
UPLOADED = datetime(2026, 12, 9, 3, 0, tzinfo=UTC)


def _quarterly(
    values: list[float],
    *,
    start_year: int = 2023,
    geo: str = "IDN",
    unit: str = "persen",
    indicator: str = "ind",
) -> Series:
    points = []
    for i, value in enumerate(values):
        year, q = divmod(i, 4)
        year += start_year
        month = q * 3 + 1
        end_month = month + 2
        end_day = {3: 31, 6: 30, 9: 30, 12: 31}[end_month]
        points.append(
            Observation(
                f"{year}-Q{q + 1}", date(year, month, 1), date(year, end_month, end_day), value
            )
        )
    return _series(points, "quarterly", geo=geo, unit=unit, indicator=indicator)


def _monthly(values: list[float], *, last: tuple[int, int], geo: str = "IDN") -> Series:
    year, month = last
    index = year * 12 + month - 1 - (len(values) - 1)
    points = []
    for value in values:
        y, m0 = divmod(index, 12)
        points.append(
            Observation(f"{y}-{m0 + 1:02d}", date(y, m0 + 1, 1), date(y, m0 + 1, 28), value)
        )
        index += 1
    return _series(points, "monthly", geo=geo)


def _series(
    points: list[Observation],
    frequency: Frequency | None,
    *,
    geo: str = "IDN",
    unit: str = "persen",
    indicator: str = "ind",
) -> Series:
    return Series(
        key=SeriesKey(indicator, geo, None, unit),
        observations=tuple(points),
        n_missing=0,
        frequency=frequency,
        frequency_source="period" if frequency else None,
        first_period=points[0].period if points else "",
        last_period=points[-1].period if points else "",
    )


def _assess(
    series: Series,
    *,
    cross_region=None,
    on: date = date(2026, 12, 9),  # noqa: ANN001
    lag: int | None = 0,
    coverage: bool = True,
):  # noqa: ANN202
    return assess_series(
        series,
        cross_region=cross_region,
        assessed_on=on,
        release_lag_days=lag,
        coverage_confirmed=coverage,
    )


# --- BR-91 lonjakan ---


def test_br91_contoh_6_flags_only_period_7() -> None:
    (finding,) = detect_spikes(CONTOH_6) or []
    assert (finding.kind, finding.index, finding.score) == ("spike", 6, 9.44)
    residuals = [0.0, 3.5, 36.5, -1.5, 3.0, -2.0]
    z = robust_z(residuals)
    assert z is not None
    assert [round(v, 2) for v in z] == [-0.40, 0.54, 9.44, -0.81, 0.40, -0.94]


def test_br91_contoh_6_in_report_names_the_period() -> None:
    result = _assess(_quarterly(CONTOH_6))
    assert [(f.kind, f.period, f.score) for f in result.findings] == [("spike", "2024-Q3", 9.44)]


def test_br91_zero_dispersion_is_not_assessed() -> None:
    assert detect_spikes([5.0] * 10) is None
    result = _assess(_quarterly([5.0] * 10, start_year=2024), on=date(2026, 7, 1))
    assert result.trust.level == "tidak_dinilai"
    assert [r.code for r in result.trust.reasons] == ["zero_dispersion"]


@settings(max_examples=150, deadline=None)
@given(
    values=st.lists(st.integers(-1000, 1000), min_size=8, max_size=30),
    scale=st.integers(1, 50),
    offset=st.integers(-10_000, 10_000),
)
def test_br91_flags_are_invariant_to_shift_and_positive_scale(
    values: list[int], scale: int, offset: int
) -> None:
    base = [float(v) for v in values]
    w = 4
    import statistics

    residuals = [base[t] - statistics.median(base[t - w : t]) for t in range(w, len(base))]
    z = robust_z(residuals)
    assume(z is None or all(abs(abs(v) - Z_THRESHOLD) > 1e-6 for v in z))
    moved = [v * scale + offset for v in base]
    before, after = detect_spikes(base), detect_spikes(moved)
    assert (before is None) == (after is None)
    if before is not None and after is not None:
        assert [f.index for f in before] == [f.index for f in after]


# --- BR-92 pergeseran level ---


def test_br92_step_series_marks_the_exact_break() -> None:
    values = [10.0, 11, 10, 11, 10, 11, 20, 21, 20, 21, 20, 21]
    (finding,) = detect_level_shift(values)
    assert (finding.kind, finding.index, finding.shift) == ("level_shift", 6, 10.0)
    assert finding.score is not None and finding.score > 3


def test_br92_flat_staircase_without_noise_is_flagged_without_score() -> None:
    (finding,) = detect_level_shift([1.0] * 5 + [4.0] * 5)
    assert (finding.index, finding.shift, finding.score) == (5, 3.0, None)


def test_br92_flat_and_noisy_series_have_no_shift() -> None:
    assert detect_level_shift([7.0] * 12) == []
    assert detect_level_shift([10.0, 12, 9, 11, 10, 12, 9, 11, 10, 12]) == []


def test_br92_reports_at_most_one_shift_and_needs_two_segments() -> None:
    values = [0.0] * 6 + [10.0] * 6 + [100.0] * 6
    assert len(detect_level_shift(values)) == 1
    assert detect_level_shift([0.0, 0, 0, 10, 10, 10, 10]) == []


# --- BR-90 seri pendek ---


def test_br90_seven_points_are_too_short() -> None:
    result = _assess(_quarterly([1.0, 2, 3, 4, 5, 6, 7], start_year=2025))
    assert result.trust.level == "tidak_dinilai"
    assert result.trust.reasons[0].code == "too_short"
    assert result.findings == []


# --- BR-93 pencilan antarwilayah ---


def _regions(
    n: int, outlier: float | None = None, units: tuple[str, ...] = ("persen",)
) -> list[Series]:
    series = []
    for i in range(n):
        values = [100.0 + i, 101.0 + i]
        if outlier is not None and i == n - 1:
            values[-1] = outlier
        unit = units[i % len(units)]
        series.append(_quarterly(values, geo=f"R{i}", unit=unit, indicator="harga"))
    return series


def test_br93_flags_the_deviating_region() -> None:
    found = cross_region_outliers(_regions(6, outlier=500.0))
    assert set(found) == {s.key for s in _regions(6)}
    flagged = [(k.geo_id, f.region, f.index) for k, fs in found.items() for f in fs]
    assert flagged == [("R5", "R5", 1)]


def test_br93_needs_five_regions() -> None:
    assert MIN_REGIONS == 5
    assert cross_region_outliers(_regions(4, outlier=500.0)) == {}


def test_br93_mixed_units_are_not_assessed() -> None:
    assert cross_region_outliers(_regions(6, outlier=500.0, units=("persen", "rupiah"))) == {}


# --- BR-94 kesegaran ---


def test_br94_contoh_7_monthly_two_periods_late() -> None:
    assert period_label("monthly", expected_period("monthly", date(2026, 12, 9), 30)) == "2026-10"
    values = [float(v % 3) + 100 for v in range(12)]
    result = _assess(_monthly(values, last=(2026, 8)), lag=30)
    assert (result.freshness.value, result.freshness.lag_periods) == ("terlambat", 2)
    assert result.trust.level == "perlu_ditinjau"
    assert Reason(code="stale", source="ceteris", period="2026-10") in result.trust.reasons


@pytest.mark.parametrize(
    ("frequency", "assessed", "lag", "expected"),
    [
        ("annual", date(2026, 12, 9), 0, "2025"),
        ("annual", date(2026, 12, 31), 0, "2026"),
        ("quarterly", date(2026, 12, 9), 30, "2026-Q3"),
        ("quarterly", date(2026, 10, 15), 30, "2026-Q2"),
        ("monthly", date(2026, 12, 31), 0, "2026-12"),
        ("daily", date(2026, 12, 9), 2, "2026-12-07"),
    ],
)
def test_br94_expected_period_per_frequency(
    frequency: Frequency, assessed: date, lag: int, expected: str
) -> None:
    assert period_label(frequency, expected_period(frequency, assessed, lag)) == expected


def test_br94_up_to_date_series_is_fresh() -> None:
    values = [float(v % 3) + 100 for v in range(12)]
    result = _assess(_monthly(values, last=(2026, 11)), lag=0)
    assert (result.freshness.value, result.freshness.lag_periods) == ("segar", 0)
    assert result.trust.level == "tanpa_temuan"
    assert result.trust.reasons == []


@pytest.mark.parametrize(
    ("kwargs", "code"),
    [
        ({"coverage": False}, "coverage_unconfirmed"),
        ({"lag": None}, "release_lag_unknown"),
    ],
)
def test_br94_missing_uploader_statement_leaves_freshness_unassessed(
    kwargs: dict[str, object], code: str
) -> None:
    values = [float(v % 3) + 100 for v in range(12)]
    result = _assess(_monthly(values, last=(2026, 11)), **kwargs)  # type: ignore[arg-type]
    assert (result.freshness.value, result.freshness.lag_periods) == ("tidak_dinilai", None)
    assert result.trust.level == "tidak_dinilai"
    assert [r.code for r in result.trust.reasons] == [code]


def test_br94_unknown_frequency_is_not_assessed() -> None:
    points = [
        Observation(f"2020-S{i % 2 + 1}", date(2020, 1, 1), date(2020, 6, 30), float(i))
        for i in range(10)
    ]
    result = _assess(_series(points, None))
    assert result.freshness.value == "tidak_dinilai"
    assert "frequency_unknown" in [r.code for r in result.trust.reasons]


# --- BR-95, BR-96 trust signal ---


def test_br95_old_findings_do_not_raise_the_level() -> None:
    values = [100.0, 103, 101, 105, 102, 140, 104, 106, 103, 105, 104, 106, 103, 105, 104, 102]
    series = _monthly(values, last=(2026, 11))
    result = _assess(series)
    assert [f.period for f in result.findings] == ["2026-01"]  # di luar 8 periode terakhir
    assert result.trust.level == "tanpa_temuan"


def test_br95_finding_with_unassessed_freshness_is_still_perlu_ditinjau() -> None:
    result = _assess(_quarterly(CONTOH_6), coverage=False)
    assert result.trust.level == "perlu_ditinjau"
    assert [r.code for r in result.trust.reasons] == ["spike", "coverage_unconfirmed"]


def test_br95_cross_region_finding_raises_short_series() -> None:
    regions = _regions(6, outlier=500.0)
    found = cross_region_outliers(regions)
    result = _assess(regions[-1], cross_region=found[regions[-1].key])
    assert result.trust.level == "perlu_ditinjau"
    assert [r.code for r in result.trust.reasons][:1] == ["cross_region_outlier"]
    assert result.findings[0].region == "R5"


def test_br96_reasons_are_required_except_for_tanpa_temuan() -> None:
    with pytest.raises(ValidationError, match="BR-96"):
        Trust(level="perlu_ditinjau", reasons=[])
    with pytest.raises(ValidationError, match="BR-96"):
        Trust(level="tidak_dinilai", reasons=[])
    assert Trust(level="tanpa_temuan", reasons=[]).reasons == []


def test_br96_no_forbidden_words_in_levels() -> None:
    for level in ("perlu_ditinjau", "tanpa_temuan", "tidak_dinilai"):
        for word in ("terpercaya", "valid", "benar"):
            assert word not in level


# --- kontrak dan determinisme (BR-97, AC-10) ---


def _report() -> AssessmentReport:
    return assess(
        read_export_paths(PAGES),
        assessment_id="asm_test",
        dataset_id="swzg1g8k",
        data_as_of=date(2026, 12, 7),
        uploaded_at=UPLOADED,
        release_lag_days=30,
        coverage_confirmed=True,
    )


def test_assessment_report_schema_matches_versioned_snapshot() -> None:
    """Mengubah skema tanpa menaikkan `schema_version` membuat uji ini gagal (AC-10)."""
    snapshot = CONTRACTS / f"assessment_report_{SCHEMA_VERSION}.schema.json"
    assert snapshot.exists(), f"buat snapshot kontrak untuk versi {SCHEMA_VERSION}"
    assert AssessmentReport.model_json_schema() == json.loads(snapshot.read_text(encoding="utf-8"))


def test_report_rejects_unknown_fields() -> None:
    payload = _report().model_dump(mode="json")
    payload["extra"] = 1
    with pytest.raises(ValidationError):
        AssessmentReport.model_validate(payload)
    assert AssessmentReport.model_validate(_report().model_dump(mode="json")) == _report()


def test_br97_same_upload_gives_identical_report() -> None:
    assert _report().model_dump_json() == _report().model_dump_json()


def test_br97_report_keeps_trace_but_no_series_values() -> None:
    report = _report()
    assert report.rule_version == "ts-0.1" and report.experimental is True
    assert report.parameters.model_dump() == {
        "min_obs": 8,
        "spike_window": 4,
        "z_threshold": 3.5,
        "min_segment": 4,
        "min_regions": 5,
        "recent_periods": 8,
    }
    assert [f.rows for f in report.source.files] == [50, 25]
    assert len(report.series) == 5
    text = report.model_dump_json()
    for value in ("1035.0", "12000.0", "3.1,"):
        assert value not in text


def test_fixture_report_levels() -> None:
    by_key = {(s.series_key.indicator_id, s.series_key.geo_id): s for s in _report().series}
    pdb = by_key[("sint-pdb", "IDN")]
    assert pdb.frequency == "annual" and pdb.n_missing == 1
    for result in by_key.values():
        assert result.trust.level in {"perlu_ditinjau", "tanpa_temuan", "tidak_dinilai"}
        assert all(isinstance(f, FindingOut) for f in result.findings)
        assert all(f.kind != "cross_region_outlier" for f in result.findings)  # 2 wilayah saja
