"""Deteksi PII (F-L25, BR-77): pola isi, dugaan nama kolom, dan akibatnya pada profil kolom.

Semua nilai di berkas ini buatan.
"""

from __future__ import annotations

import logging

import numpy as np
import pandas as pd
import pytest

from ceteris.dqprofile import ColumnSummary, column_profile, compute_profile
from ceteris.pii import MAX_VALUES, PiiMark, detect
from ceteris.train import LearnerSpec

NIK = "1111114101900001"


def _niks(n: int) -> list[str]:
    """NIK buatan yang sah: awalan 111111, tanggal lahir 1–28, nomor urut."""
    return [f"111111{1 + i % 28:02d}{1 + i % 12:02d}90{1 + i:04d}" for i in range(n)]


def _marks(name: str, values: list[object] | pd.Series) -> list[tuple[str, str]]:
    return [(m.kind, m.basis) for m in detect(name, pd.Series(values))]


def test_br77_example_10() -> None:
    emails = [f"orang{i}@contoh.test" for i in range(5)]
    assert _marks("kontak", emails + ["-"] * 20) == [("email", "content")]
    assert _marks("kontak", emails[:4] + ["-"] * 16) == []
    assert _marks("kode", [NIK] * 5) == [("nik", "content")]
    assert _marks("kode", ["1111113213900001"] * 5) == []
    assert _marks("nama_lengkap", ["a", "b"]) == [("person_name", "name")]
    assert _marks("nama_produk", ["a", "b"]) == []


@pytest.mark.parametrize(
    "bad",
    [
        "0911114101900001",  # dua digit awal < 11
        "1111110001900001",  # hari 0
        "1111114001900001",  # hari 40
        "1111117201900001",  # hari 72
        "1111110113900001",  # bulan 13
        "1111110100900001",  # bulan 0
        "1111110101900000",  # nomor urut 0000
        "111111410190001",  # 15 digit
        "11111141019000011",  # 17 digit
    ],
)
def test_br77_invalid_nik_patterns(bad: str) -> None:
    assert _marks("kode", [bad] * 10) == []


@pytest.mark.parametrize("dtype", ["int64", "float64", "Int64", "str", "object", "category"])
def test_br77_nik_is_found_in_every_type_a_file_can_give(dtype: str) -> None:
    values = _niks(50)
    series = (
        pd.Series(values).astype("int64").astype(dtype)
        if dtype in ("int64", "float64", "Int64")
        else pd.Series(values).astype(dtype)
    )
    assert _marks("kode", series) == [("nik", "content")]


def test_br77_missing_values_do_not_count() -> None:
    values = pd.Series([float(v) for v in _niks(5)] + [None] * 500, dtype="float64")
    assert _marks("kode", values) == [("nik", "content")]


@pytest.mark.parametrize(
    ("value", "kind"),
    [
        ("081234567890", "phone"),
        ("+62 812-3456-7890", "phone"),
        ("6281234567890", "phone"),
        ("(0812) 3456-7890", "phone"),
        ("0812.3456.7890", "phone"),
        ("12.345.678.9-012.345", "npwp"),
        ("  Nama.Orang+x@contoh.co.id ", "email"),
        ("021-1234567", None),  # telepon kabel tidak dikenali
        ("081234", None),
        ("123456789012345", None),  # 15 digit tanpa format bisa berarti apa saja
        ("bukan@email", None),
        ("0.081234567890", None),
    ],
)
def test_br77_content_patterns(value: str, kind: str | None) -> None:
    assert _marks("isi", [value] * 6) == ([(kind, "content")] if kind else [])


@pytest.mark.parametrize(
    ("name", "kind"),
    [
        ("NIK", "nik"),
        ("No. KTP", "nik"),
        ("NamaLengkap", "person_name"),
        ("full name", "person_name"),
        ("ALAMAT_RUMAH", "address"),
        ("tgl_lahir", "birth_date"),
        ("dateOfBirth", "birth_date"),
        ("no_hp", "phone"),
        ("nohp", "phone"),
        ("telephone", "phone"),
        ("NAMALENGKAP", "person_name"),
        ("nama_peserta", "person_name"),
        ("nik_ibu", "nik"),
        ("e-mail", "email"),
        ("ip_address", None),
        ("nama_kota", None),
        ("teknik", None),
        ("alamat_ip", None),
        ("klinik", None),
    ],
)
def test_br77_column_names_match_whole(name: str, kind: str | None) -> None:
    assert _marks(name, [1.5, 2.5]) == ([(kind, "name")] if kind else [])


def test_br77_blank_text_and_invisible_ends_do_not_hide_matches() -> None:
    assert _marks("kode", _niks(50) + [""] * 300 + [" "] * 50) == [("nik", "content")]
    assert _marks("kode", [f"{v}\n" for v in _niks(50)]) == [("nik", "content")]
    assert _marks("kode", [f"\u00a0{v}\u00a0" for v in _niks(50)]) == [("nik", "content")]
    assert _marks("kode", [f"'{v}" for v in _niks(50)]) == [("nik", "content")]


def test_br77_content_wins_over_the_name_and_kinds_can_combine() -> None:
    assert _marks("nik", _niks(9)) == [("nik", "content")]
    assert _marks("nama", _niks(9)) == [("nik", "content"), ("person_name", "name")]
    mixed: list[object] = [*_niks(10), *[f"o{i}@contoh.test" for i in range(10)]]
    assert _marks("kontak", mixed) == [("nik", "content"), ("email", "content")]


def test_br77_random_16_digit_codes_are_not_nik() -> None:
    rng = np.random.default_rng(1)
    values = ["".join(map(str, row)) for row in rng.integers(0, 10, (2000, 16))]
    assert _marks("kode", values) == []


def test_br84_large_columns_are_sampled_deterministically() -> None:
    values = pd.Series(["-"] * (MAX_VALUES * 3) + _niks(9000) * 2)
    first = detect("kode", values)
    assert first == detect("kode", values) == [PiiMark(kind="nik", basis="content")]


def test_br77_other_types_and_empty_columns() -> None:
    assert _marks("x", [True, False] * 5) == []
    assert _marks("x", pd.Series(pd.date_range("2020-01-01", periods=9))) == []
    assert _marks("x", pd.Series([None] * 9, dtype="object")) == []
    assert _marks("x", [float("inf"), 1.0, float("nan")] * 5) == []


# --- profil kolom c2 (BR-18, BR-77) ---


def _frame(n: int = 300) -> pd.DataFrame:
    rng = np.random.default_rng(3)
    return pd.DataFrame(
        {
            # 200 NIK berbeda dari 300 baris: rasio unik < 0,95, jadi lolos BR-13
            "kode": pd.Series(_niks(200) + _niks(100)).astype("int64"),
            "nama": rng.choice(["RAHASIA-A", "RAHASIA-B"], n),
            "no_hp": np.arange(n) * 7.5 + 100,
            "x": rng.normal(size=n),
            "class": ["a", "b"] * (n // 2),
        }
    )


def _columns(frame: pd.DataFrame) -> dict[str, ColumnSummary]:
    return {c.name: c for c in column_profile(frame, "class").columns}


def test_br77_marked_columns_get_no_distribution() -> None:
    columns = _columns(_frame())
    assert columns["kode"].pii == [PiiMark(kind="nik", basis="content")]
    assert columns["no_hp"].pii == [PiiMark(kind="phone", basis="name")]
    for name in ("kode", "no_hp"):
        c = columns[name]
        assert c.stats_hidden == "pii"
        assert c.mean is c.std is c.q1 is c.median is c.q3 is None
        assert c.outlier_pct is not None and c.n_unique > 20
    assert columns["x"].pii == [] and columns["x"].stats_hidden is None
    assert columns["nama"].stats_hidden == "not_numeric"


def test_br77_dropped_and_target_columns_are_checked() -> None:
    n = 200
    frame = pd.DataFrame(
        {
            "id": _niks(n),
            "x": np.linspace(0, 1, n),
            "class": ["a@contoh.test", "b@contoh.test"] * (n // 2),
        }
    )
    columns = _columns(frame)
    assert columns["id"].role == "dropped"
    assert columns["id"].pii == [PiiMark(kind="nik", basis="content")]
    assert columns["class"].pii == [PiiMark(kind="email", basis="content")]


def test_br77_planted_values_never_reach_the_profile_or_the_log(
    caplog: pytest.LogCaptureFixture,
) -> None:
    with caplog.at_level(logging.DEBUG):
        out = column_profile(_frame(), "class").model_dump_json()
    for text in (out, caplog.text):
        assert "11111" not in text and "RAHASIA" not in text


def test_br18_profiles_stored_before_c2_say_not_checked() -> None:
    stored = _columns(_frame())["x"].model_dump(exclude={"pii"})
    assert ColumnSummary(**stored).pii is None


def test_br16_the_v1_profile_does_not_depend_on_pii(
    fast_learner: LearnerSpec, monkeypatch: pytest.MonkeyPatch
) -> None:
    frame = _frame()
    before = compute_profile(frame, "class", learner=fast_learner, seed=1)
    monkeypatch.setattr("ceteris.dqprofile.detect", lambda *_: 1 / 0)
    assert compute_profile(frame, "class", learner=fast_learner, seed=1) == before


@pytest.mark.parametrize("dtype", ["int64", "float64"])
def test_br77_phone_numbers_read_as_numbers(dtype: str) -> None:
    """CSV membuang 0 di depan: 081230000001 dibaca 81230000001."""
    phones = pd.Series([81_230_000_000 + i for i in range(50)]).astype(dtype)
    assert [(m.kind, m.basis) for m in detect("kontak", phones)] == [("phone", "content")]
    with_blanks = pd.concat([phones.astype("float64"), pd.Series([float("nan")] * 50)])
    assert [(m.kind, m.basis) for m in detect("kontak", with_blanks)] == [("phone", "content")]


@pytest.mark.parametrize("start", [80_000_000_000, 71_230_000_000, 81_230_000, 8_123_000_000_000])
def test_br77_other_numbers_are_not_phones(start: int) -> None:
    assert detect("kontak", pd.Series([start + i for i in range(50)])) == []


def test_br77_text_without_the_leading_zero_is_not_a_phone() -> None:
    assert detect("kode", pd.Series([str(81_230_000_000 + i) for i in range(50)])) == []
