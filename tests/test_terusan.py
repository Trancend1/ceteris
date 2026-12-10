"""Uji pembaca ekspor Terusan `ceteris.terusan` (F-L16; ADR 0035 K3.2, K3.3, K3.7; BR-90, BR-94).

Fixture di `tests/fixtures/terusan/` sintetis (README di folder itu).
"""

from __future__ import annotations

import hashlib
from datetime import date
from pathlib import Path

import pytest

from ceteris.terusan import (
    ExportRejected,
    SeriesKey,
    apply_uploader_frequency,
    period_frequency,
    read_export,
    read_export_paths,
)

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "terusan"
PAGES = sorted(FIXTURES.glob("observations-page-*.csv"))
HEADER = (
    "observation_id,indicator_id,indicator_name,period,period_start,period_end,value,unit,status,"
    "geo_id,geo_name,commodity_id,commodity_name,source_id,source_url"
)


def _row(obs: str, period: str, start: str, end: str, value: str = "1.0", **extra: str) -> str:
    cells = {
        "indicator_id": "ind",
        "unit": "persen",
        "status": "ok",
        "geo_id": "IDN",
        "commodity_id": "",
    } | extra
    return (
        f"{obs},{cells['indicator_id']},Nama,{period},{start},{end},{value},{cells['unit']},"
        f"{cells['status']},{cells['geo_id']},Indonesia,{cells['commodity_id']},,src,https://x.invalid"
    )


def _csv(*rows: str, header: str = HEADER) -> bytes:
    return ("\n".join([header, *rows]) + "\n").encode("utf-8")


def _annual(n: int, first: int = 2000, **extra: str) -> list[str]:
    return [
        _row(f"o{first + i}", str(first + i), f"{first + i}-01-01", f"{first + i}-12-31", **extra)
        for i in range(n)
    ]


# --- fixture: gabungan halaman dan pemecahan seri ---


def test_fixture_pages_merge_into_series_br90() -> None:
    upload = read_export_paths(PAGES)
    assert [f.rows for f in upload.files] == [50, 25]
    assert upload.duplicates_dropped == 3
    keys = [s.key for s in upload.series]
    assert keys == sorted(keys, key=SeriesKey.sort_key)
    assert [(k.indicator_id, k.geo_id) for k in keys] == [
        ("sint-ekspor", "IDN"),
        ("sint-harga", "ID-JB"),
        ("sint-harga", "ID-JK"),
        ("sint-inflasi", "IDN"),
        ("sint-pdb", "IDN"),
    ]
    by_id = {(s.key.indicator_id, s.key.geo_id): s for s in upload.series}
    assert by_id[("sint-harga", "ID-JK")].key.commodity_id == "beras-medium"
    assert by_id[("sint-pdb", "IDN")].key.commodity_id is None
    frequencies = {k: s.frequency for k, s in by_id.items()}
    assert frequencies == {
        ("sint-ekspor", "IDN"): "quarterly",
        ("sint-harga", "ID-JB"): "monthly",
        ("sint-harga", "ID-JK"): "monthly",
        ("sint-inflasi", "IDN"): "monthly",
        ("sint-pdb", "IDN"): "annual",
    }
    assert all(s.frequency_source == "period" for s in upload.series)


def test_missing_observations_are_counted_not_used_br90() -> None:
    pdb = next(s for s in read_export_paths(PAGES).series if s.key.indicator_id == "sint-pdb")
    assert pdb.n_missing == 1
    assert len(pdb.observations) == 11
    assert "2015" not in [o.period for o in pdb.observations]
    assert (pdb.first_period, pdb.last_period) == ("2010", "2021")


def test_series_are_ordered_by_period_start() -> None:
    rows = list(reversed(_annual(3)))
    series = read_export([("a.csv", _csv(*rows))]).series[0]
    assert [o.period for o in series.observations] == ["2000", "2001", "2002"]


def test_four_indicators_give_four_series_br90() -> None:
    rows = [
        _row(f"o{i}", "2020", "2020-01-01", "2020-12-31", indicator_id=f"ind{i}") for i in range(4)
    ]
    assert len(read_export([("a.csv", _csv(*rows))]).series) == 4


def test_unit_is_part_of_the_series_key_br90() -> None:
    rows = [
        _row("o1", "2020", "2020-01-01", "2020-12-31", unit="persen"),
        _row("o2", "2020", "2020-01-01", "2020-12-31", unit="poin"),
    ]
    assert len(read_export([("a.csv", _csv(*rows))]).series) == 2


def test_empty_unit_is_accepted_as_its_own_series_key_g10_26() -> None:
    rows = [
        _row("o1", "2020", "2020-01-01", "2020-12-31", unit=""),
        _row("o2", "2021", "2021-01-01", "2021-12-31", unit=""),
        _row("o3", "2020", "2020-01-01", "2020-12-31", unit="persen"),
    ]
    upload = read_export([("a.csv", _csv(*rows))])
    assert sorted(s.key.unit for s in upload.series) == ["", "persen"]
    assert {s.key.unit: len(s.observations) for s in upload.series} == {"": 2, "persen": 1}


def test_empty_cells_are_summarised_per_column_br90() -> None:
    rows = [
        _row(f"o{i}", str(2000 + i), f"{2000 + i}-01-01", f"{2000 + i}-12-31", geo_id="")
        for i in range(30)
    ]
    reasons = _reasons([("a.csv", _csv(*rows))])
    assert reasons == ["BR-90 empty_cell: a.csv 30 baris, pertama baris 2: geo_id"]


def test_file_hash_and_name_are_recorded_k3_7() -> None:
    content = _csv(*_annual(2))
    upload = read_export([("halaman.csv", content)])
    assert upload.files[0].name == "halaman.csv"
    assert upload.files[0].sha256 == hashlib.sha256(content).hexdigest()


def test_reading_is_deterministic_br97() -> None:
    assert read_export_paths(PAGES) == read_export_paths(PAGES)
    assert read_export_paths(PAGES).series == read_export_paths(list(reversed(PAGES))).series


def test_utf8_bom_is_accepted() -> None:
    upload = read_export([("bom.csv", b"\xef\xbb\xbf" + _csv(*_annual(1)))])
    assert len(upload.series) == 1


# --- frekuensi dari bentuk period (BR-94) ---


@pytest.mark.parametrize(
    ("period", "start", "end", "expected"),
    [
        ("1950", date(1950, 1, 1), date(1950, 12, 31), "annual"),
        ("1948-Q1", date(1948, 1, 1), date(1948, 3, 31), "quarterly"),
        ("2024-Q4", date(2024, 10, 1), date(2024, 12, 31), "quarterly"),
        ("1950-12", date(1950, 12, 1), date(1950, 12, 31), "monthly"),
        ("2024-02", date(2024, 2, 1), date(2024, 2, 29), "monthly"),
        ("2024-03-05", date(2024, 3, 5), date(2024, 3, 5), "daily"),
        # akhir eksklusif juga diterima, karena bentuk ekspor nyata belum dipastikan
        ("1950", date(1950, 1, 1), date(1951, 1, 1), "annual"),
    ],
)
def test_frequency_from_period_shape_br94(
    period: str, start: date, end: date, expected: str
) -> None:
    assert period_frequency(period, start, end) == expected


@pytest.mark.parametrize(
    ("period", "start", "end"),
    [
        ("1950-W12", date(1950, 3, 20), date(1950, 3, 26)),  # bentuk tak dikenal
        ("1950-S1", date(1950, 1, 1), date(1950, 6, 30)),
        ("1950", date(1950, 1, 1), date(1950, 6, 30)),  # bentuk dikenal, jarak tidak cocok
        ("1950-Q2", date(1950, 1, 1), date(1950, 3, 31)),
        ("1950-13", date(1950, 12, 1), date(1950, 12, 31)),  # bulan tidak sah
    ],
)
def test_unrecognised_or_inconsistent_period_has_no_frequency_br94(
    period: str, start: date, end: date
) -> None:
    assert period_frequency(period, start, end) is None


def test_mixed_shapes_in_one_series_leave_frequency_unknown_br94() -> None:
    rows = [
        _row("o1", "2020", "2020-01-01", "2020-12-31"),
        _row("o2", "2021-01", "2021-01-01", "2021-01-31"),
    ]
    series = read_export([("a.csv", _csv(*rows))]).series[0]
    assert series.frequency is None
    assert series.frequency_source is None


def test_uploader_frequency_fills_only_unknown_series_k3_3() -> None:
    rows = [
        _row("o1", "2020-S1", "2020-01-01", "2020-06-30", indicator_id="semester"),
        *_annual(2, indicator_id="tahunan"),
    ]
    upload = apply_uploader_frequency(read_export([("a.csv", _csv(*rows))]), "monthly")
    by_id = {s.key.indicator_id: s for s in upload.series}
    assert (by_id["semester"].frequency, by_id["semester"].frequency_source) == (
        "monthly",
        "uploader",
    )
    assert (by_id["tahunan"].frequency, by_id["tahunan"].frequency_source) == ("annual", "period")


# --- penolakan utuh (ADR 0035 K3.2, pola BR-10) ---


def _reasons(files: list[tuple[str, bytes]]) -> list[str]:
    with pytest.raises(ExportRejected) as err:
        read_export(files)
    return err.value.reasons


def test_missing_required_column_rejects_the_upload() -> None:
    header = HEADER.replace("geo_id,", "")
    reasons = _reasons([("a.csv", _csv(header=header))])
    assert reasons == ["BR-90 missing_columns: a.csv: geo_id"]


def test_one_bad_page_rejects_all_pages_without_partial_result() -> None:
    good = ("baik.csv", _csv(*_annual(3)))
    bad = ("asing.csv", b"kolom_a,kolom_b\n1,2\n")
    reasons = _reasons([good, bad])
    assert len(reasons) == 1 and reasons[0].startswith("BR-90 missing_columns: asing.csv:")


def test_same_observation_id_with_different_value_is_rejected_k3_2() -> None:
    first = ("h1.csv", _csv(_row("o1", "2020", "2020-01-01", "2020-12-31", value="1.0")))
    second = ("h2.csv", _csv(_row("o1", "2020", "2020-01-01", "2020-12-31", value="2.0")))
    assert _reasons([first, second]) == ["BR-90 conflicting_observation: o1"]


def test_same_observation_id_with_same_content_counts_once_k3_2() -> None:
    row = _row("o1", "2020", "2020-01-01", "2020-12-31")
    upload = read_export([("h1.csv", _csv(row)), ("h2.csv", _csv(row))])
    assert upload.duplicates_dropped == 1
    assert len(upload.series[0].observations) == 1


def test_two_observations_for_one_period_in_a_series_are_rejected() -> None:
    rows = [
        _row("o1", "2020", "2020-01-01", "2020-12-31", value="1.0"),
        _row("o2", "2020", "2020-01-01", "2020-12-31", value="1.0"),
    ]
    assert _reasons([("a.csv", _csv(*rows))]) == ["BR-90 duplicate_period: ind/IDN 2020: o1, o2"]


@pytest.mark.parametrize(
    ("row", "code"),
    [
        (_row("o1", "2020", "2020-01-01", "2020-12-31", value="abc"), "invalid_value"),
        (_row("o1", "2020", "2020-01-01", "2020-12-31", value=""), "invalid_value"),
        (_row("o1", "2020", "2020-01-01", "2020-12-31", value="inf"), "invalid_value"),
        (_row("o1", "2020", "2020-01-01", "2020-12-31", status="draft"), "unknown_status"),
        (_row("o1", "2020", "31/12/2020", "2020-12-31"), "invalid_period_bounds"),
        (_row("o1", "2020", "2020-12-31", "2020-01-01"), "invalid_period_bounds"),
        (_row("o1", "2020", "2020-01-01", "2020-12-31", geo_id=""), "empty_cell"),
        (_row("o1", "2020", "2020-01-01", "2020-12-31") + ",lebih", "malformed_row"),
    ],
)
def test_invalid_rows_are_rejected_with_a_reason(row: str, code: str) -> None:
    reasons = _reasons([("a.csv", _csv(row))])
    assert reasons[0].startswith(f"BR-90 {code}: a.csv baris 2")


def test_missing_status_may_have_an_empty_value() -> None:
    upload = read_export(
        [
            (
                "a.csv",
                _csv(_row("o1", "2020", "2020-01-01", "2020-12-31", value="", status="missing")),
            )
        ]
    )
    assert upload.series[0].n_missing == 1
    assert upload.series[0].observations == ()


@pytest.mark.parametrize(
    ("files", "code"),
    [
        ([], "no_files"),
        ([("kosong.csv", _csv())], "empty_file"),
        ([("biner.csv", b"\xff\xfe\x00\x01")], "unreadable"),
    ],
)
def test_empty_or_unreadable_uploads_are_rejected(
    files: list[tuple[str, bytes]], code: str
) -> None:
    assert _reasons(files)[0].startswith(f"BR-90 {code}:")


def test_many_problems_are_reported_together_but_capped() -> None:
    rows = [_row(f"o{i}", "2020", "2020-01-01", "2020-12-31", value="x") for i in range(30)]
    reasons = _reasons([("a.csv", _csv(*rows))])
    assert len(reasons) == 21
    assert reasons[-1] == "... dan 10 lainnya"


def test_reading_does_not_modify_the_files_br70(tmp_path: Path) -> None:
    copies = []
    for page in PAGES:
        target = tmp_path / page.name
        target.write_bytes(page.read_bytes())
        copies.append(target)
    before = [p.read_bytes() for p in copies]
    read_export_paths(copies)
    assert [p.read_bytes() for p in copies] == before


# --- audit G10 ---


def test_ac6_rejection_reason_does_not_quote_the_cell_value() -> None:
    """Nilai observasi tidak boleh tersimpan lewat galat penolakan (AC-6, G9-26)."""
    row = _row("o1", "2020", "2020-01-01", "2020-12-31", value="1.234x5")
    (reason,) = _reasons([("a.csv", _csv(row))])
    assert reason == "BR-90 invalid_value: a.csv baris 2: kolom value"
    assert "1.234x5" not in reason


def test_k3_2_conflict_is_reported_once_per_observation_id() -> None:
    pages = [
        (f"h{i}.csv", _csv(_row("o1", "2020", "2020-01-01", "2020-12-31", value=f"{i}.0")))
        for i in range(3)
    ]
    assert _reasons(pages) == ["BR-90 conflicting_observation: o1"]
