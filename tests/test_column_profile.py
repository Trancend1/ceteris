"""Profil kolom (F-L20, BR-18, AC-1, AC-2): isi, batas nilai asli, dan kesesuaian profil v1."""

from __future__ import annotations

import inspect
import json

import numpy as np
import pandas as pd
import pytest

from ceteris.dqprofile import (
    COLUMN_PROFILE_VERSION,
    FEATURES,
    ColumnSummary,
    column_profile,
    compute_profile,
)
from ceteris.train import LearnerSpec


def _example_8() -> pd.DataFrame:
    """Contoh 8 business-rules.md: 60 baris, nilai 1–24 dan 100 masing-masing dua kali."""
    values = [*range(1, 25), 100] * 2 + [None] * 10
    return pd.DataFrame(
        {
            "nilai": pd.Series(values, dtype="float64"),
            "kota": ["Bandung", "Surabaya", "Medan"] * 20,
            "class": ["ya", "tidak"] * 30,
        }
    )


def _by_name(frame: pd.DataFrame, **kwargs: object) -> dict[str, ColumnSummary]:
    profile = column_profile(frame, "class", **kwargs)  # type: ignore[arg-type]
    return {c.name: c for c in profile.columns}


def test_br18_example_8() -> None:
    column = _by_name(_example_8())["nilai"]
    assert (column.role, column.kind) == ("feature", "numeric")
    assert column.missing_pct == pytest.approx(100 * 10 / 60)
    assert column.n_unique == 25
    assert column.outlier_pct == pytest.approx(4.0)
    assert column.stats_hidden is None
    assert (column.mean, column.q1, column.median, column.q3) == (16.0, 7.0, 13.0, 19.0)
    assert column.std == pytest.approx(340**0.5)


def test_br18_accepts_only_dirty_data() -> None:
    params = inspect.signature(column_profile).parameters
    assert list(params) == ["dirty", "target", "config", "leakage_feature"]


def test_br18_columns_keep_file_order_and_roles() -> None:
    n = 200
    frame = pd.DataFrame(
        {
            "id": [f"id-{i}" for i in range(n)],
            "class": ["a", "b"] * (n // 2),
            "catatan": ["satu dua tiga empat lima enam", "enam lima empat tiga dua satu"]
            * (n // 2),
            "tanggal": pd.date_range("2020-01-01", periods=n),
            "aktif": [True, False] * (n // 2),
            "x": np.linspace(0.5, 9.7, n),
        }
    )
    profile = column_profile(frame, "class", leakage_feature="x")
    assert profile.version == COLUMN_PROFILE_VERSION == "c1"
    assert [c.name for c in profile.columns] == list(frame.columns)
    got = {c.name: (c.role, c.kind, c.dropped_reason, c.stats_hidden) for c in profile.columns}
    assert got == {
        "id": ("dropped", "categorical", "id_column_dropped", "dropped"),
        "class": ("target", "categorical", None, "target"),
        "catatan": ("dropped", "text", "text_column_dropped", "dropped"),
        "tanggal": ("feature", "datetime", None, "not_numeric"),
        "aktif": ("feature", "categorical", None, "not_numeric"),
        "x": ("feature", "numeric", None, None),
    }
    assert [c.name for c in profile.columns if c.leakage_suspected] == ["x"]


@pytest.mark.parametrize(
    ("values", "hidden"),
    [
        ([float(i) + 0.5 for i in range(19)] + [None] * 41, "too_few_values"),
        ([float(i % 20) + 0.5 for i in range(60)], "too_few_unique"),
        ([float(i % 21) + 0.5 for i in range(60)], None),
        ([float(i % 30) + 0.5 for i in range(59)] + [float("inf")], "non_finite"),
        ([None] * 60, "too_few_values"),
    ],
)
def test_br18_distribution_needs_20_values_and_more_than_20_unique(
    values: list[float | None], hidden: str | None
) -> None:
    frame = pd.DataFrame(
        {
            "x": pd.Series(values, dtype="float64"),
            "y": np.arange(60) * 0.3,
            "class": ["a", "b"] * 30,
        }
    )
    column = _by_name(frame)["x"]
    assert column.stats_hidden == hidden
    stats = (column.mean, column.std, column.q1, column.median, column.q3)
    assert all((s is None) == (hidden is not None) for s in stats)
    json.dumps(column.model_dump(), allow_nan=False)


@pytest.mark.parametrize("seed", range(5))
def test_br18_planted_extremes_and_categories_never_appear(seed: int) -> None:
    rng = np.random.default_rng(seed)
    x = rng.normal(50, 5, 300)
    x[0], x[1] = -987654.25, 876543.75
    frame = pd.DataFrame(
        {
            "x": x,
            "kota": rng.choice(["RAHASIA-A", "RAHASIA-B"], 300),
            "class": rng.choice(["TARGET-1", "TARGET-2"], 300),
        }
    )
    text = column_profile(frame, "class").model_dump_json()
    for planted in ("987654", "876543", "RAHASIA", "TARGET-"):
        assert planted not in text


def test_ac1_column_rates_agree_with_the_v1_profile(fast_learner: LearnerSpec) -> None:
    frame = _example_8()
    frame["lain"] = np.r_[np.linspace(0.1, 5.9, 59), 400.0]
    v1 = compute_profile(frame, "class", learner=fast_learner, seed=1).features
    assert list(v1) == list(FEATURES)
    columns = _by_name(frame)
    features = [c for c in columns.values() if c.role == "feature"]
    assert v1["missing_col_max"] == pytest.approx(max(c.missing_pct for c in features) / 100)
    assert v1["missing_col_mean"] == pytest.approx(np.mean([c.missing_pct for c in features]) / 100)
    observed = {"nilai": 50, "lain": 60}
    outside = sum((columns[n].outlier_pct or 0) / 100 * k for n, k in observed.items())
    assert v1["outlier_cell_frac_iqr"] == pytest.approx(outside / 110)


@pytest.mark.parametrize("extreme", ["min", "max"])
def test_br18_a_quartile_at_the_minimum_or_maximum_hides_the_distribution(extreme: str) -> None:
    """Kolom dengan ≥ 25% nilai menumpuk di ujung: kuartilnya persis nilai ujung itu."""
    pile = 0.0 if extreme == "min" else 1000.0
    frame = pd.DataFrame(
        {"x": [pile] * 60 + [i + 0.5 for i in range(40)], "class": ["a", "b"] * 50}
    )
    column = _by_name(frame)["x"]
    assert column.stats_hidden == "quartile_at_extreme"
    assert column.q1 is column.median is column.q3 is column.mean is None
    assert column.outlier_pct is not None


def test_ac1_datetime_outliers_count_as_in_the_v1_profile(fast_learner: LearnerSpec) -> None:
    days = pd.Series(pd.date_range("2024-01-01", periods=60))
    days[59] = pd.Timestamp("1900-01-01")
    frame = pd.DataFrame({"tanggal": days, "class": ["a", "b"] * 30})
    column = _by_name(frame)["tanggal"]
    assert (column.kind, column.stats_hidden, column.mean) == ("datetime", "not_numeric", None)
    v1 = compute_profile(frame, "class", learner=fast_learner, seed=1).features
    assert column.outlier_pct == pytest.approx(100 / 60)
    assert v1["outlier_cell_frac_iqr"] == pytest.approx(1 / 60)


def test_br70_column_profile_does_not_modify_the_input_and_is_deterministic() -> None:
    frame = _example_8()
    before = frame.copy(deep=True)
    assert column_profile(frame, "class") == column_profile(frame, "class")
    pd.testing.assert_frame_equal(frame, before)
