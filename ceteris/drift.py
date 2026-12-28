"""ceteris.drift: perubahan kolom antara dua scan dataset yang sama (F-L24, BR-68).

Masukannya dua profil kolom yang sudah tersimpan (BR-18), bukan data mentah (AC-6). Modul ini
terpisah dari `ceteris.dqprofile`, yang hanya boleh menerima satu dataset (BR-20). Tidak ada skor
gabungan, dan hasilnya tidak memengaruhi ΔAUC, status, atau gate.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from typing import Final, Literal

from pydantic import BaseModel, ConfigDict, Field

from ceteris.dqprofile import ColumnSummary

DRIFT_VERSION: Final = "d1"

MISSING_POINTS = 5.0
MISSING_STANDARD_ERRORS = 3.0
MEDIAN_SHIFT = 0.5
IQR_RATIO = 1.5
MAX_CATEGORIES = 20
MIN_ROWS = 1000
_EPS = 1e-9  # nilai tepat di ambang tidak lolos hanya karena pembulatan float

Change = Literal[
    "column_added",
    "column_removed",
    "kind_changed",
    "role_changed",
    "missing_changed",
    "median_shifted",
    "spread_changed",
    "unique_changed",
]
Note = Literal["too_few_rows", "distribution_unavailable", "zero_spread", "missing_only"]


class ColumnDrift(BaseModel):
    """Satu kolom: angka sebelum dan sesudah, perubahan yang ditandai, dan catatannya."""

    model_config = ConfigDict(frozen=True)

    name: str
    before: ColumnSummary | None = Field(description="scan pembanding; null bila kolom baru")
    after: ColumnSummary | None = Field(description="scan yang dibuka; null bila kolom hilang")
    changes: list[Change]
    notes: list[Note] = Field(description="alasan sebagian perbandingan tidak dinilai")
    missing_diff: float | None = Field(
        default=None, description="selisih persen kosong, dalam poin"
    )
    median_shift: float | None = Field(
        default=None, description="|selisih median| / IQR pembanding"
    )
    iqr_ratio: float | None = Field(default=None, description="IQR scan ini / IQR pembanding")


def compare_columns(
    before: Sequence[ColumnSummary],
    n_rows_before: int,
    after: Sequence[ColumnSummary],
    n_rows_after: int,
) -> list[ColumnDrift]:
    """BR-68: kolom yang berubah lebih dulu, lalu menurut urutan berkas scan yang dibuka."""
    old = {c.name: c for c in before}
    new = {c.name for c in after}
    rows = [
        _compare(old[c.name], n_rows_before, c, n_rows_after)
        if c.name in old
        else ColumnDrift(name=c.name, before=None, after=c, changes=["column_added"], notes=[])
        for c in after
    ]
    rows += [
        ColumnDrift(name=c.name, before=c, after=None, changes=["column_removed"], notes=[])
        for c in before
        if c.name not in new
    ]
    return sorted(rows, key=lambda row: not row.changes)


def _compare(a: ColumnSummary, n_a: int, b: ColumnSummary, n_b: int) -> ColumnDrift:
    if a.pii or b.pii:
        # Profil lama masih menyimpan kuartil; tanda di satu scan menutup angka keduanya (BR-77).
        a, b = _without_stats(a), _without_stats(b)
    changes: list[Change] = []
    notes: list[Note] = []
    if a.kind != b.kind:
        changes.append("kind_changed")
    if a.role != b.role:
        changes.append("role_changed")

    missing_diff = b.missing_pct - a.missing_pct
    all_a, all_b = _all_rows(a, n_a), _all_rows(b, n_b)
    enough_rows = min(all_a, all_b) >= MIN_ROWS
    if not enough_rows:
        notes.append("too_few_rows")
    elif _missing_changed(a.missing_pct / 100, all_a, b.missing_pct / 100, all_b):
        changes.append("missing_changed")

    enough_values = min(_filled(a, all_a), _filled(b, all_b)) >= MIN_ROWS
    median_shift: float | None = None
    iqr_ratio: float | None = None
    if a.kind == b.kind == "numeric":
        # Kuartil dibaca bersama: profil mengisi ketiganya atau tidak sama sekali (BR-18).
        if (
            a.q1 is None or a.median is None or a.q3 is None
            or b.q1 is None or b.median is None or b.q3 is None
        ):  # fmt: skip
            notes.append("distribution_unavailable")
        elif a.q3 - a.q1 <= 0:
            notes.append("zero_spread")
        else:
            iqr = a.q3 - a.q1
            median_shift = abs(b.median - a.median) / iqr
            iqr_ratio = (b.q3 - b.q1) / iqr
            if not enough_values:
                notes.append("too_few_rows")
            else:
                if median_shift >= MEDIAN_SHIFT - _EPS:
                    changes.append("median_shifted")
                if iqr_ratio >= IQR_RATIO - _EPS or iqr_ratio <= 1 / IQR_RATIO + _EPS:
                    changes.append("spread_changed")
    elif a.kind == b.kind == "categorical" and max(a.n_unique, b.n_unique) <= MAX_CATEGORIES:
        if not enough_values:
            notes.append("too_few_rows")
        elif a.n_unique != b.n_unique:
            changes.append("unique_changed")
    elif a.kind == b.kind:
        notes.append("missing_only")  # tanggal, teks, dan kategori lebih dari 20 nilai

    return ColumnDrift(
        name=b.name,
        before=a,
        after=b,
        changes=changes,
        notes=list(dict.fromkeys(notes)),
        missing_diff=missing_diff,
        median_shift=median_shift,
        iqr_ratio=iqr_ratio,
    )


def _without_stats(column: ColumnSummary) -> ColumnSummary:
    empty = dict.fromkeys(("mean", "std", "q1", "median", "q3"))
    return column.model_copy(update={**empty, "stats_hidden": "pii"})


def _all_rows(column: ColumnSummary, n_rows: int) -> int:
    """`n_rows` tidak menghitung baris tanpa label, sedangkan persen kosong target menghitungnya."""
    if column.role != "target" or column.missing_pct >= 100:
        return n_rows
    return round(n_rows / (1 - column.missing_pct / 100))


def _filled(column: ColumnSummary, n_rows: int) -> int:
    return round(n_rows * (1 - column.missing_pct / 100))


def _missing_changed(p_a: float, n_a: int, p_b: float, n_b: int) -> bool:
    diff = 100 * abs(p_b - p_a)
    error = 100 * math.sqrt(p_a * (1 - p_a) / n_a + p_b * (1 - p_b) / n_b)
    return diff >= MISSING_POINTS - _EPS and diff > MISSING_STANDARD_ERRORS * error
