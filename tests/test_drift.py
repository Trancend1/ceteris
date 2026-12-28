"""Drift antar-versi dari dua profil kolom tersimpan (F-L24, BR-68)."""

from __future__ import annotations

from typing import Any

import pytest

from ceteris.dqprofile import ColumnSummary
from ceteris.drift import DRIFT_VERSION, ColumnDrift, compare_columns


def _col(name: str = "x", **values: Any) -> ColumnSummary:
    base: dict[str, Any] = {
        "name": name,
        "role": "feature",
        "kind": "numeric",
        "dropped_reason": None,
        "missing_pct": 0.0,
        "n_unique": 500,
        "outlier_pct": 0.0,
        "mean": 6.0,
        "std": 3.0,
        "q1": 4.0,
        "median": 6.0,
        "q3": 8.0,
        "stats_hidden": None,
        "leakage_suspected": False,
        "pii": [],
    }
    return ColumnSummary(**{**base, **values})


def _cat(name: str = "k", **values: Any) -> ColumnSummary:
    hidden = {"mean": None, "std": None, "q1": None, "median": None, "q3": None}
    return _col(
        name,
        **{"kind": "categorical", "stats_hidden": "not_numeric", "n_unique": 5, **hidden, **values},
    )


def _one(a: ColumnSummary, b: ColumnSummary, n_a: int = 2000, n_b: int = 2000) -> ColumnDrift:
    (row,) = compare_columns([a], n_a, [b], n_b)
    return row


def test_br68_example_9() -> None:
    row = _one(_col(missing_pct=10.0), _col(missing_pct=16.0, q1=5.0, median=9.0, q3=10.0))
    assert row.changes == ["missing_changed", "median_shifted"]
    assert row.missing_diff == pytest.approx(6.0)
    assert row.median_shift == pytest.approx(0.75)
    assert row.iqr_ratio == pytest.approx(1.25)
    assert row.notes == []
    assert DRIFT_VERSION == "d1"


def test_br68_identical_scans_have_no_marks() -> None:
    columns = [_col(), _cat(), _col("t", role="target")]
    for row in compare_columns(columns, 5000, columns, 5000):
        assert row.changes == []


@pytest.mark.parametrize(
    ("after", "change"),
    [
        ({"missing_pct": 5.0}, "missing_changed"),
        ({"missing_pct": 4.99}, None),
        ({"q1": 6.0, "median": 8.0, "q3": 10.0}, "median_shifted"),  # 2 / 4 = 0,5
        ({"q1": 5.99, "median": 7.99, "q3": 9.99}, None),
        ({"q1": 2.0, "median": 4.0, "q3": 6.0}, "median_shifted"),
        ({"q1": 3.0, "q3": 9.0}, "spread_changed"),  # 6 / 4 = 1,5
        ({"q1": 3.01, "q3": 9.0}, None),
        ({"q1": 5.0, "q3": 7.0}, "spread_changed"),
    ],
)
def test_br68_marks_exactly_at_each_threshold(after: dict[str, float], change: str | None) -> None:
    assert _one(_col(), _col(**after)).changes == ([change] if change else [])


def test_br68_missing_needs_three_standard_errors() -> None:
    """50% → 56% pada 1.000 baris: galat baku ≈ 2,23 poin, 3 × 2,23 = 6,7 > 6."""
    a, b = _cat(missing_pct=50.0), _cat(missing_pct=56.0)
    assert _one(a, b, 1000, 1000).changes == []
    assert _one(a, b, 5000, 5000).changes == ["missing_changed"]


def test_br68_small_data_shows_numbers_without_marks() -> None:
    a, b = _col(), _col(missing_pct=50.0, q1=8.0, median=12.0, q3=20.0)
    row = _one(a, b, 999, 999)
    assert row.changes == [] and row.notes == ["too_few_rows"]
    assert row.median_shift == pytest.approx(1.5)
    # Baris cukup, tetapi nilai terisi di b hanya 750: hanya persen kosong yang bisa ditandai.
    row = _one(a, b, 1500, 1500)
    assert row.changes == ["missing_changed"] and row.notes == ["too_few_rows"]


def test_br68_structure_changes_are_marked_at_any_size() -> None:
    rows = compare_columns([_col("lama"), _col("y")], 50, [_cat("y"), _col("baru")], 50)
    got = {r.name: r.changes for r in rows}
    assert got == {"y": ["kind_changed"], "baru": ["column_added"], "lama": ["column_removed"]}
    added = next(r for r in rows if r.name == "baru")
    assert added.before is None and added.after is not None and added.notes == []
    assert _one(
        _col(), _col(role="dropped", stats_hidden="dropped", q1=None, median=None, q3=None), 50, 50
    ).changes == ["role_changed"]


@pytest.mark.parametrize("side", ["before", "after"])
def test_br68_hidden_distribution_is_not_unchanged(side: str) -> None:
    hidden = _col(stats_hidden="pii", mean=None, std=None, q1=None, median=None, q3=None)
    row = _one(hidden, _col()) if side == "before" else _one(_col(), hidden)
    assert row.changes == [] and row.notes == ["distribution_unavailable"]
    assert row.median_shift is None and row.iqr_ratio is None


def test_br68_zero_spread_cannot_be_compared() -> None:
    row = _one(_col(q1=6.0, q3=6.0), _col(median=60.0))
    assert row.changes == [] and row.notes == ["zero_spread"]


@pytest.mark.parametrize(
    ("a", "b", "marked"), [(5, 6, True), (5, 5, False), (20, 19, True), (20, 21, False)]
)
def test_br68_category_count(a: int, b: int, marked: bool) -> None:
    row = _one(_cat(n_unique=a), _cat(n_unique=b))
    assert row.changes == (["unique_changed"] if marked else [])


def test_br68_numeric_unique_count_is_not_marked() -> None:
    assert _one(_col(n_unique=15), _col(n_unique=18)).changes == []


def test_br68_changed_columns_come_first_in_file_order() -> None:
    before = [_col("a"), _col("b"), _col("c"), _col("hilang")]
    after = [_col("c", missing_pct=20.0), _col("b"), _col("a", missing_pct=20.0), _col("baru")]
    rows = compare_columns(before, 2000, after, 2000)
    assert [r.name for r in rows] == ["c", "a", "baru", "hilang", "b"]


@pytest.mark.parametrize("marked", ["before", "after"])
def test_br77_a_mark_in_one_scan_hides_the_numbers_of_both(marked: str) -> None:
    """Profil `c1` masih menyimpan kuartil; drift tidak boleh menampilkannya lagi."""
    old = _col(q1=1.0e15, median=1.1e15, q3=1.2e15, pii=None)
    new = _col(stats_hidden="pii", mean=None, std=None, q1=None, median=None, q3=None,
               pii=[{"kind": "nik", "basis": "content"}])  # fmt: skip
    row = _one(old, new) if marked == "after" else _one(new, old)
    assert row.notes == ["distribution_unavailable"]
    for side in (row.before, row.after):
        assert side is not None and side.stats_hidden == "pii"
        assert side.mean is side.std is side.q1 is side.median is side.q3 is None


def _target(missing_pct: float, n_unique: int) -> ColumnSummary:
    return _cat("class", role="target", missing_pct=missing_pct, n_unique=n_unique)


def test_br68_target_rows_are_counted_before_unlabelled_rows_are_dropped() -> None:
    """Persen kosong target dihitung dari semua baris, sedangkan `n_rows` hanya yang berlabel."""
    # 1.200 baris, 10% tanpa label: 1.080 nilai terisi, cukup untuk menandai jumlah kelas.
    row = _one(_target(10.0, 2), _target(10.0, 3), 1080, 1080)
    assert row.changes == ["unique_changed"] and row.notes == []
    # 1.800 baris, separuhnya tanpa label di scan kedua.
    row = _one(_target(0.0, 2), _target(50.0, 2), 1800, 900)
    assert row.changes == ["missing_changed"] and row.notes == ["too_few_rows"]


@pytest.mark.parametrize(
    "values",
    [
        {"n_unique": 21},
        {"kind": "datetime"},
        {"kind": "text", "role": "dropped", "stats_hidden": "dropped"},
    ],
)
def test_br68_columns_compared_only_by_missing_share_say_so(values: dict[str, Any]) -> None:
    assert _one(_cat(**values), _cat(**values)).notes == ["missing_only"]
