"""ceteris.terusan: pembaca berkas ekspor Data Explorer Terusan (impor manual).

Fitur: F-L16 (docs/product.md). Jalur: penilaian deret waktu (worker). Keputusan: ADR 0035 K3.2,
K3.3, K3.7, K3.8. Aturan: BR-90 (unit seri dan kunci seri), BR-94 (frekuensi dari bentuk
`period`), BR-97 (hash setiap berkas), BR-70 dan AC-7 (berkas tidak diubah).

Satu unggahan = satu dataset Terusan, boleh terdiri dari beberapa berkas halaman. Berkas digabung,
observasi dengan `observation_id` sama dihitung sekali, dan `observation_id` sama dengan isi berbeda
membuat seluruh unggahan ditolak tanpa hasil parsial (pola kontrak input BR-10). Unggahan lalu
dipecah menjadi seri per (`indicator_id`, `geo_id`, `commodity_id`, `unit`).

Modul ini tidak membuka koneksi jaringan dan tidak menyimpan apa pun: seri hanya hidup di memori
worker selama penilaian (AC-6). Ia tidak mengimpor modul dampak, dan modul dampak tidak
mengimpornya (AC-13).

**[T] belum dicek dengan berkas nyata.** Format `period_start`/`period_end` (tanggal ISO, akhir
periode inklusif atau eksklusif) diterima dalam kedua bentuk; contoh ekspor nyata yang ditinjau
09/12/2026 belum masuk repository, jadi fixture uji masih sintetis. Ekspor Data Quality (K3.4)
belum dibaca karena kolomnya belum diketahui.
"""

from __future__ import annotations

import calendar
import csv
import hashlib
import io
import math
import re
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Final, Literal

Frequency = Literal["annual", "quarterly", "monthly", "daily"]
FrequencySource = Literal["period", "uploader"]

REQUIRED_COLUMNS: Final = (
    "observation_id",
    "indicator_id",
    "period",
    "period_start",
    "period_end",
    "value",
    "unit",
    "status",
    "geo_id",
)
# Kolom contoh ekspor 09/12/2026 (architecture.md 4); selain kolom wajib dipakai untuk tampilan.
KNOWN_COLUMNS: Final = (
    *REQUIRED_COLUMNS[:2],
    "indicator_name",
    *REQUIRED_COLUMNS[2:],
    "geo_name",
    "commodity_id",
    "commodity_name",
    "source_id",
    "source_url",
)
STATUSES: Final = ("ok", "missing")
# `unit` boleh kosong (G10-26): seri tanpa satuan tetap dinilai, dengan sinyal `unit_missing`.
OPTIONAL_CELLS: Final = ("value", "unit")
MAX_REASONS: Final = 20  # pesan penolakan dipotong agar tetap terbaca

_ANNUAL = re.compile(r"^(\d{4})$")
_QUARTERLY = re.compile(r"^(\d{4})-Q([1-4])$")
_MONTHLY = re.compile(r"^(\d{4})-(\d{2})$")
_DAILY = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")
_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}")


class ExportRejected(ValueError):
    """Unggahan ditolak utuh: tidak ada seri yang dinilai (ADR 0035 Konsekuensi, pola BR-10)."""

    def __init__(self, reasons: list[str]) -> None:
        shown = reasons[:MAX_REASONS]
        if len(reasons) > MAX_REASONS:
            shown.append(f"... dan {len(reasons) - MAX_REASONS} lainnya")
        super().__init__("; ".join(shown))
        self.reasons = shown


@dataclass(frozen=True)
class ExportFile:
    """Satu berkas halaman yang diunggah, dicatat untuk jejak (ADR 0035 K3.7, BR-97)."""

    name: str
    sha256: str
    rows: int


@dataclass(frozen=True)
class SeriesKey:
    """Kunci seri apa adanya dari berkas (BR-90)."""

    indicator_id: str
    geo_id: str
    commodity_id: str | None
    unit: str

    def sort_key(self) -> tuple[str, str, str, str]:
        return (self.indicator_id, self.geo_id, self.commodity_id or "", self.unit)


@dataclass(frozen=True)
class Observation:
    """Satu titik seri berstatus `ok`. Nilainya tidak pernah disimpan di luar memori (BR-97)."""

    period: str
    period_start: date
    period_end: date
    value: float


@dataclass(frozen=True)
class Series:
    """Satu seri hasil impor, berurutan menurut `period_start`."""

    key: SeriesKey
    observations: tuple[Observation, ...]
    n_missing: int  # observasi `missing` dari Terusan: sinyal, tidak dihitung sebagai titik (BR-90)
    frequency: Frequency | None
    frequency_source: FrequencySource | None
    first_period: str
    last_period: str  # rentang yang benar-benar diunggah, ditampilkan di laporan (K3.8)


@dataclass(frozen=True)
class ExportUpload:
    """Hasil membaca satu unggahan: berkas, observasi ganda yang dibuang, dan seri."""

    files: tuple[ExportFile, ...]
    duplicates_dropped: int
    series: tuple[Series, ...]


@dataclass(frozen=True)
class _Row:
    observation_id: str
    key: SeriesKey
    period: str
    period_start: date
    period_end: date
    status: str
    value: float | None


# --- frekuensi dari bentuk `period` (BR-94, ADR 0035 K3.3) ---


def _month_end(year: int, month: int) -> date:
    return date(year, month, calendar.monthrange(year, month)[1])


def _expected_bounds(period: str) -> tuple[Frequency, date, date] | None:
    """Frekuensi dan batas periode yang tersirat dari bentuk `period`; None bila tak dikenal."""
    try:
        if match := _ANNUAL.match(period):
            year = int(match[1])
            return "annual", date(year, 1, 1), date(year, 12, 31)
        if match := _QUARTERLY.match(period):
            year, quarter = int(match[1]), int(match[2])
            return "quarterly", date(year, 3 * quarter - 2, 1), _month_end(year, 3 * quarter)
        if match := _MONTHLY.match(period):
            year, month = int(match[1]), int(match[2])
            return "monthly", date(year, month, 1), _month_end(year, month)
        if match := _DAILY.match(period):
            day = date(int(match[1]), int(match[2]), int(match[3]))
            return "daily", day, day
    except ValueError:  # bulan 13, tanggal 31 Februari, dan sejenisnya
        return None
    return None


def period_frequency(period: str, start: date, end: date) -> Frequency | None:
    """Frekuensi satu observasi bila bentuk `period` cocok dengan `period_start`–`period_end`.

    Akhir periode diterima inklusif (31/12) atau eksklusif (01/01 periode berikutnya), karena
    bentuknya di ekspor nyata belum dipastikan. Selain itu frekuensi tidak dikenali (BR-94).
    """
    expected = _expected_bounds(period)
    if expected is None:
        return None
    frequency, first, last = expected
    if start == first and end in (last, last + timedelta(days=1)):
        return frequency
    return None


def series_frequency(rows: Sequence[_Row]) -> Frequency | None:
    """Frekuensi seri hanya bila semua observasinya sepakat; campuran berarti tidak dikenali."""
    found: set[Frequency | None] = {
        period_frequency(r.period, r.period_start, r.period_end) for r in rows
    }
    if len(found) == 1:
        (only,) = found
        return only
    return None


# --- membaca berkas ---


def _parse_date(text: str) -> date | None:
    if not _ISO_DATE.match(text):
        return None
    try:
        return date.fromisoformat(text[:10])
    except ValueError:
        return None


def _parse_value(text: str) -> float | None:
    try:
        number = float(text)
    except ValueError:
        return None
    return number if math.isfinite(number) else None


def _read_file(name: str, content: bytes, reasons: list[str]) -> tuple[ExportFile, list[_Row]]:
    sha = hashlib.sha256(content).hexdigest()
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        reasons.append(f"BR-90 unreadable: {name}: bukan teks UTF-8")
        return ExportFile(name, sha, 0), []
    reader = csv.DictReader(io.StringIO(text, newline=""))
    header = [column.strip() for column in reader.fieldnames or []]
    missing = [column for column in REQUIRED_COLUMNS if column not in header]
    if missing:
        reasons.append(f"BR-90 missing_columns: {name}: {', '.join(missing)}")
        return ExportFile(name, sha, 0), []
    reader.fieldnames = header
    has_commodity = "commodity_id" in header
    rows: list[_Row] = []
    blanks: dict[str, list[int]] = {}  # kolom wajib kosong → nomor baris, diringkas per kolom
    for line, record in enumerate(reader, start=2):
        where = f"{name} baris {line}"
        if None in record:  # lebih banyak sel daripada header
            reasons.append(f"BR-90 malformed_row: {where}")
            continue
        cells = {column: (record.get(column) or "").strip() for column in header}
        blank = [c for c in REQUIRED_COLUMNS if c not in OPTIONAL_CELLS and not cells[c]]
        if blank:
            for column in blank:
                blanks.setdefault(column, []).append(line)
            continue
        status = cells["status"]
        if status not in STATUSES:
            reasons.append(f"BR-90 unknown_status: {where}: {status!r}")
            continue
        start, end = _parse_date(cells["period_start"]), _parse_date(cells["period_end"])
        if start is None or end is None or end < start:
            reasons.append(f"BR-90 invalid_period_bounds: {where}")
            continue
        value: float | None = None
        if status == "ok":
            value = _parse_value(cells["value"])
            if value is None:
                # Isi sel tidak dikutip: nilai observasi tidak boleh tersimpan di galat (AC-6).
                reasons.append(f"BR-90 invalid_value: {where}: kolom value")
                continue
        commodity = cells["commodity_id"] if has_commodity else ""
        key = SeriesKey(cells["indicator_id"], cells["geo_id"], commodity or None, cells["unit"])
        rows.append(_Row(cells["observation_id"], key, cells["period"], start, end, status, value))
    for column, lines in blanks.items():
        where = (
            f"baris {lines[0]}"
            if len(lines) == 1
            else f"{len(lines)} baris, pertama baris {lines[0]}"
        )
        reasons.append(f"BR-90 empty_cell: {name} {where}: {column}")
    if not rows and not reasons:
        reasons.append(f"BR-90 empty_file: {name}: tidak ada observasi")
    return ExportFile(name, sha, len(rows)), rows


def _merge(rows: list[_Row], reasons: list[str]) -> tuple[list[_Row], int]:
    """Gabungkan halaman: `observation_id` sama dan isi sama dihitung sekali (ADR 0035 K3.2).

    Isi yang dibandingkan seluruh baris (seri, periode, status, nilai), di berkas mana pun termasuk
    berkas yang sama. Satu `observation_id` dilaporkan sekali walau konfliknya berulang.
    """
    seen: dict[str, _Row] = {}
    conflicts: set[str] = set()
    dropped = 0
    for row in rows:
        earlier = seen.get(row.observation_id)
        if earlier is None:
            seen[row.observation_id] = row
        elif earlier == row:
            dropped += 1
        elif row.observation_id not in conflicts:
            conflicts.add(row.observation_id)
            reasons.append(f"BR-90 conflicting_observation: {row.observation_id}")
    return list(seen.values()), dropped


def _series(rows: list[_Row], reasons: list[str]) -> list[Series]:
    groups: dict[SeriesKey, list[_Row]] = {}
    for row in rows:
        groups.setdefault(row.key, []).append(row)
    result: list[Series] = []
    for key in sorted(groups, key=SeriesKey.sort_key):
        members = sorted(groups[key], key=lambda r: (r.period_start, r.period, r.observation_id))
        periods: dict[str, str] = {}
        for row in members:
            other = periods.setdefault(row.period, row.observation_id)
            if other != row.observation_id:
                # Dua observasi berbeda untuk periode yang sama dalam satu seri: urutan seri tidak
                # bisa ditentukan tanpa menebak (prinsip "tanpa penilaian parsial").
                reasons.append(
                    f"BR-90 duplicate_period: {key.indicator_id}/{key.geo_id} {row.period}: "
                    f"{other}, {row.observation_id}"
                )
        points = tuple(
            Observation(r.period, r.period_start, r.period_end, r.value)
            for r in members
            if r.status == "ok" and r.value is not None
        )
        frequency = series_frequency(members)
        result.append(
            Series(
                key=key,
                observations=points,
                n_missing=sum(r.status == "missing" for r in members),
                frequency=frequency,
                frequency_source="period" if frequency else None,
                first_period=members[0].period,
                last_period=members[-1].period,
            )
        )
    return result


def read_export(files: Sequence[tuple[str, bytes]]) -> ExportUpload:
    """Baca satu unggahan ekspor Data Explorer (satu dataset, satu atau beberapa halaman).

    `files` berisi pasangan (nama berkas, isi). Semua masalah dikumpulkan lalu dilempar sekaligus
    sebagai `ExportRejected`, sehingga pengunggah melihat semua alasan dalam satu kali coba.
    """
    if not files:
        raise ExportRejected(["BR-90 no_files: unggahan tidak berisi berkas"])
    reasons: list[str] = []
    exported: list[ExportFile] = []
    rows: list[_Row] = []
    for name, content in files:
        record, file_rows = _read_file(name, content, reasons)
        exported.append(record)
        rows.extend(file_rows)
    merged, dropped = _merge(rows, reasons)
    series = _series(merged, reasons) if not reasons else []
    if reasons:
        raise ExportRejected(reasons)
    return ExportUpload(files=tuple(exported), duplicates_dropped=dropped, series=tuple(series))


def read_export_paths(paths: Sequence[Path]) -> ExportUpload:
    """Seperti `read_export`, dari berkas di disk. Berkas hanya dibaca (BR-70, AC-7)."""
    return read_export([(Path(p).name, Path(p).read_bytes()) for p in paths])


def apply_uploader_frequency(upload: ExportUpload, frequency: Frequency) -> ExportUpload:
    """Isi frekuensi dari pengunggah untuk seri yang frekuensinya tidak dikenali (ADR 0035 K3.3).

    Seri yang frekuensinya sudah terbaca dari `period` tidak diubah: penurunan dari bentuk periode
    bersifat pasti, isian pengunggah hanya untuk yang memang tidak ada di berkas.
    """
    updated = tuple(
        s
        if s.frequency is not None
        else Series(
            key=s.key,
            observations=s.observations,
            n_missing=s.n_missing,
            frequency=frequency,
            frequency_source="uploader",
            first_period=s.first_period,
            last_period=s.last_period,
        )
        for s in upload.series
    )
    return ExportUpload(upload.files, upload.duplicates_dropped, updated)


def summarize(upload: ExportUpload) -> dict[str, Any]:
    """Ringkasan seri tanpa nilai (BR-97, AC-6); nama field mengikuti `AssessmentReport` 1.0.

    Dipakai CLI `ceteris deret-waktu periksa` dan worker server, sehingga keduanya sama.
    """
    return {
        "duplicates_dropped": upload.duplicates_dropped,
        "series": [
            {
                "series_key": {
                    "indicator_id": s.key.indicator_id,
                    "geo_id": s.key.geo_id,
                    "commodity_id": s.key.commodity_id,
                    "unit": s.key.unit,
                },
                "frequency": s.frequency,
                "frequency_source": s.frequency_source,
                "n_obs": len(s.observations),
                "n_missing": s.n_missing,
                "first_period": s.first_period,
                "last_period": s.last_period,
            }
            for s in upload.series
        ],
    }
