"""ceteris.timeseries: penilaian deret waktu dan kontrak `AssessmentReport` 1.2.

Fitur: F-L17–F-L19 (docs/product.md). Aturan: BR-90–BR-97 (`business-rules.md` bagian 9A).
Kontrak: `architecture.md` 6.6. Tingkat berlaku: modul penilaian deret waktu; aturan modul dampak
(BR-01–BR-65) tidak mengikat modul ini.

Modul ini membaca seri dari `ceteris.terusan`, menilai lonjakan (BR-91), pergeseran level satu
titik (BR-92), pencilan antarwilayah (BR-93), dan kesegaran (BR-94), lalu menyusun tingkat trust
signal beserta alasannya (BR-95, BR-96). Hasilnya hanya temuan (periode, jenis, skor, besar
pergeseran); nilai seri tidak ikut ke laporan (BR-97, AC-6). Perhitungan deterministik: tidak ada
keacakan, dan seri diurutkan menurut kunci yang tetap.

Tafsir BR-95 (pemilik repo 10/12/2026): `tanpa_temuan` bila lonjakan, pergeseran level, dan
kesegaran berjalan tanpa temuan; BR-93 hanya ikut bila berlaku (minimal 5 wilayah dengan satuan
sama). Temuan apa pun di periode terbaru atau seri `terlambat` membuat `perlu_ditinjau`.

Parameter bertanda "(usulan)" di BR adalah nilai awal G9 dan ditinjau dengan data uji coba G10.
Modul ini tidak mengimpor modul dampak atau kode eksperimen (AC-13).
"""

from __future__ import annotations

import calendar
import statistics
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Final, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from ceteris.terusan import ExportUpload, Frequency, Series, SeriesKey

SCHEMA_VERSION: Final = "1.2"  # 1.1: parameters.shift_threshold; 1.2: period_step (G10-27)
RULE_VERSION: Final = "ts-0.2"  # ts-0.2: unit kosong dan jarak periode tetap (G10-26, G10-27)

# Parameter BR-90–BR-95 (usulan G9, ditinjau di G10).
MIN_OBS: Final = 8
SPIKE_WINDOW: Final = 4
Z_THRESHOLD: Final = 3.5
MIN_SEGMENT: Final = 4
SHIFT_THRESHOLD: Final = 3.0  # BR-92: kelipatan sebaran robust di dalam segmen
MIN_REGIONS: Final = 5
RECENT_PERIODS: Final = 8
STEP_OBS: Final = 4  # observasi terakhir untuk mengenali jarak tetap: 3 jarak (G10-27)

MAD_SCALE: Final = 1.4826
MEAN_AD_SCALE: Final = 1.2533

FindingKind = Literal["spike", "level_shift", "cross_region_outlier"]
FreshnessValue = Literal["segar", "terlambat", "tidak_dinilai"]
TrustLevel = Literal["perlu_ditinjau", "tanpa_temuan", "tidak_dinilai"]
ReasonSource = Literal["ceteris", "terusan"]


# --- kontrak AssessmentReport 1.2 (architecture.md 6.6) ---


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class ReportFile(_Strict):
    sha256: str
    rows: int = Field(ge=0)


class ReportSource(_Strict):
    system: Literal["terusan"] = "terusan"
    ingest: Literal["manual_upload"] = "manual_upload"
    dataset_id: str
    files: list[ReportFile] = Field(min_length=1)
    duplicates_dropped: int = Field(ge=0)
    coverage_confirmed: bool
    data_as_of: date
    uploaded_at: datetime


class Parameters(_Strict):
    min_obs: int = MIN_OBS
    spike_window: int = SPIKE_WINDOW
    z_threshold: float = Z_THRESHOLD
    min_segment: int = MIN_SEGMENT
    # BR-92, sejak 1.1 dan selalu diisi worker 1.1. Laporan 1.0 tidak memuatnya: nilainya tidak
    # dikarang dan field tidak ikut diserialisasi, agar laporan 1.0 tetap sesuai skemanya (BR-97).
    shift_threshold: float | None = Field(default=None, exclude_if=lambda v: v is None)
    min_regions: int = MIN_REGIONS
    recent_periods: int = RECENT_PERIODS


class ReportSeriesKey(_Strict):
    indicator_id: str
    geo_id: str
    commodity_id: str | None
    unit: str


class Freshness(_Strict):
    value: FreshnessValue
    lag_periods: int | None
    source: ReasonSource

    @model_validator(mode="after")
    def _lag_matches_value(self) -> Freshness:
        if (self.value == "tidak_dinilai") != (self.lag_periods is None):
            raise ValueError("lag_periods hanya kosong bila kesegaran tidak_dinilai")
        return self


class FindingOut(_Strict):
    kind: FindingKind
    period: str
    score: float | None  # None bila sebaran segmen nol (pergeseran pada seri bertangga datar)
    shift: float | None = None  # BR-92: selisih median sesudah dan sebelum
    region: str | None = None  # BR-93: wilayah yang menyimpang


class Reason(_Strict):
    code: str
    source: ReasonSource
    period: str | None


class Trust(_Strict):
    level: TrustLevel
    reasons: list[Reason]

    @model_validator(mode="after")
    def _reasons_present(self) -> Trust:
        if self.level != "tanpa_temuan" and not self.reasons:
            raise ValueError("BR-96: perlu_ditinjau dan tidak_dinilai wajib punya alasan")
        return self


class SourceSignal(_Strict):
    code: str
    detail: str


class SeriesResult(_Strict):
    series_key: ReportSeriesKey
    frequency: Frequency | None
    frequency_source: Literal["period", "uploader"] | None
    # BR-94, sejak 1.2 dan selalu diisi worker 1.2: jarak antarobservasi dalam satuan frekuensi
    # (5 untuk sensus lima tahunan, 1 untuk seri biasa). Laporan 1.0 dan 1.1 tidak memuatnya.
    period_step: int | None = Field(default=None, ge=1, exclude_if=lambda v: v is None)
    n_obs: int = Field(ge=0)
    n_missing: int = Field(ge=0)
    freshness: Freshness
    findings: list[FindingOut]
    trust: Trust
    source_signals: list[SourceSignal]


class AssessmentReport(_Strict):
    schema_version: Literal["1.0", "1.1", "1.2"] = SCHEMA_VERSION
    assessment_id: str
    source: ReportSource
    rule_version: str = RULE_VERSION
    parameters: Parameters
    experimental: bool = True  # sampai klaim KT-01–KT-04 dibuka (register klaim 1A)
    series: list[SeriesResult]


# --- statistik robust ---


def _mad(values: Sequence[float]) -> float:
    center = statistics.median(values)
    return statistics.median(abs(v - center) for v in values)


def robust_scale(values: Sequence[float]) -> float:
    """Penyebut skor z robust: 1,4826 × MAD, atau 1,2533 × rata-rata simpangan absolut bila MAD nol.

    Mengembalikan 0 bila keduanya nol (BR-91 `zero_dispersion`).
    """
    mad = _mad(values)
    if mad > 0:
        return MAD_SCALE * mad
    center = statistics.median(values)
    return MEAN_AD_SCALE * statistics.fmean(abs(v - center) for v in values)


def robust_z(values: Sequence[float]) -> list[float] | None:
    """Skor z robust (BR-91, BR-93); None bila sebaran nol."""
    scale = robust_scale(values)
    if scale == 0:
        return None
    center = statistics.median(values)
    return [(v - center) / scale for v in values]


def _score(value: float) -> float:
    return round(value, 2)


# --- BR-91 lonjakan ---


@dataclass(frozen=True)
class _Finding:
    kind: FindingKind
    index: int  # posisi titik dalam seri
    score: float | None
    shift: float | None = None
    region: str | None = None


def detect_spikes(values: Sequence[float]) -> list[_Finding] | None:
    """BR-91. None bila seri tidak bisa dinilai untuk lonjakan (`zero_dispersion`)."""
    w = SPIKE_WINDOW
    residuals = [values[t] - statistics.median(values[t - w : t]) for t in range(w, len(values))]
    if not residuals:
        return None
    scores = robust_z(residuals)
    if scores is None:
        return None
    return [
        _Finding("spike", w + i, _score(z)) for i, z in enumerate(scores) if abs(z) > Z_THRESHOLD
    ]


# --- BR-92 pergeseran level (satu titik) ---


def _sse(segment: Sequence[float]) -> float:
    mean = statistics.fmean(segment)
    return sum((v - mean) ** 2 for v in segment)


def detect_level_shift(values: Sequence[float]) -> list[_Finding]:
    """BR-92: satu titik pemisah yang meminimalkan jumlah kuadrat galat, segmen minimal 4 titik.

    Ditandai bila |median sesudah − median sebelum| > 3 × sebaran robust residu di dalam segmen.
    Sebaran nol dengan selisih bukan nol (seri bertangga datar) tetap ditandai dengan skor kosong.
    """
    m, n = MIN_SEGMENT, len(values)
    if n < 2 * m:
        return []
    split = min(range(m, n - m + 1), key=lambda k: (_sse(values[:k]) + _sse(values[k:]), k))
    before, after = values[:split], values[split:]
    shift = statistics.median(after) - statistics.median(before)
    if shift == 0:
        return []
    residuals = [v - statistics.median(before) for v in before] + [
        v - statistics.median(after) for v in after
    ]
    # Sebaran memakai skala robust BR-91 (termasuk fallback bila MAD nol). Membaca rumus BR-92
    # tanpa fallback menandai seri bolak-balik (1, 2, 1, 2, …) sebagai pergeseran; keputusan
    # tafsirnya diajukan di paket G10 (G10-…).
    scale = robust_scale(residuals)
    if scale == 0:
        return [_Finding("level_shift", split, None, shift=shift)]
    ratio = abs(shift) / scale
    if ratio <= SHIFT_THRESHOLD:
        return []
    return [_Finding("level_shift", split, _score(ratio), shift=shift)]


# --- BR-93 pencilan antarwilayah ---


def cross_region_outliers(series: Sequence[Series]) -> dict[SeriesKey, list[_Finding]]:
    """BR-93 untuk semua seri satu unggahan.

    Seri dikelompokkan per (`indicator_id`, `commodity_id`). Kelompok dengan satuan berbeda, atau
    dengan satuan kosong (G10-26), tidak dinilai. Untuk setiap periode dengan minimal 5 wilayah,
    nilai tiap wilayah dibandingkan dengan wilayah lain memakai skor z robust. Hasil: temuan per
    seri; seri yang tidak ada di kunci tidak dinilai untuk BR-93.
    """
    groups: dict[tuple[str, str | None], list[Series]] = {}
    for s in series:
        groups.setdefault((s.key.indicator_id, s.key.commodity_id), []).append(s)
    result: dict[SeriesKey, list[_Finding]] = {}
    for members in groups.values():
        units = {s.key.unit for s in members}
        if len(units) != 1 or "" in units:  # satuan kosong: kesamaan satuan tak bisa dipastikan
            continue
        by_period: dict[str, list[tuple[Series, int]]] = {}
        for s in members:
            for i, obs in enumerate(s.observations):
                by_period.setdefault(obs.period, []).append((s, i))
        for period in sorted(by_period):
            entries = by_period[period]
            if len({s.key.geo_id for s, _ in entries}) < MIN_REGIONS:
                continue
            scores = robust_z([s.observations[i].value for s, i in entries])
            for s, _ in entries:
                result.setdefault(s.key, [])
            if scores is None:
                continue
            for (s, i), z in zip(entries, scores, strict=True):
                if abs(z) > Z_THRESHOLD:
                    result[s.key].append(
                        _Finding("cross_region_outlier", i, _score(z), region=s.key.geo_id)
                    )
    return result


# --- BR-94 kesegaran ---


def _period_index(frequency: Frequency, day: date) -> int:
    if frequency == "annual":
        return day.year
    if frequency == "quarterly":
        return day.year * 4 + (day.month - 1) // 3
    if frequency == "monthly":
        return day.year * 12 + day.month - 1
    return day.toordinal()


def _period_end(frequency: Frequency, index: int) -> date:
    if frequency == "annual":
        return date(index, 12, 31)
    if frequency == "quarterly":
        year, quarter = divmod(index, 4)
        month = quarter * 3 + 3
        return date(year, month, calendar.monthrange(year, month)[1])
    if frequency == "monthly":
        year, month0 = divmod(index, 12)
        return date(year, month0 + 1, calendar.monthrange(year, month0 + 1)[1])
    return date.fromordinal(index)


def period_label(frequency: Frequency, index: int) -> str:
    """Label periode dalam bentuk `period` Terusan (BR-94)."""
    if frequency == "annual":
        return f"{index:04d}"
    if frequency == "quarterly":
        year, quarter = divmod(index, 4)
        return f"{year:04d}-Q{quarter + 1}"
    if frequency == "monthly":
        year, month0 = divmod(index, 12)
        return f"{year:04d}-{month0 + 1:02d}"
    return date.fromordinal(index).isoformat()


def expected_period(frequency: Frequency, assessed_on: date, release_lag_days: int) -> int:
    """BR-94: periode terakhir yang berakhir paling lambat pada (tanggal penilaian − jeda rilis)."""
    cutoff = assessed_on - timedelta(days=release_lag_days)
    index = _period_index(frequency, cutoff)
    return index if _period_end(frequency, index) <= cutoff else index - 1


@dataclass(frozen=True)
class _Freshness:
    value: FreshnessValue
    lag: int | None
    expected: str | None
    not_assessed: tuple[str, ...]  # kode alasan bila tidak dinilai, kosong bila dinilai


def assess_freshness(
    series: Series,
    *,
    assessed_on: date,
    release_lag_days: int | None,
    coverage_confirmed: bool,
) -> _Freshness:
    """BR-94. Semua masukan yang hilang dilaporkan (BR-96), urut: frekuensi, jeda rilis,
    pernyataan cakupan, titik.
    """
    missing = tuple(
        code
        for code, absent in (
            ("frequency_unknown", series.frequency is None),
            ("release_lag_unknown", release_lag_days is None),
            ("coverage_unconfirmed", not coverage_confirmed),
            ("no_observations", not series.observations),
        )
        if absent
    )
    if missing or series.frequency is None or release_lag_days is None:
        return _Freshness("tidak_dinilai", None, None, missing)
    step = period_step(series)
    expected = expected_period(series.frequency, assessed_on, release_lag_days)
    last = _period_index(series.frequency, series.observations[-1].period_start)
    # Dengan jarak tetap, yang diharapkan hanya periode di kisi seri (terakhir + k × jarak), dan
    # lag dihitung dalam langkah itu (G10-27).
    lag = (expected - last) // step
    label = period_label(series.frequency, last + lag * step if lag > 0 else expected)
    return _Freshness("segar" if lag <= 0 else "terlambat", lag, label, ())


def period_step(series: Series) -> int:
    """Jarak tetap antarobservasi dalam satuan frekuensi (BR-94, G10-27).

    Jarak dianggap tetap bila 3 jarak terakhir sama dan lebih dari 1, sehingga sensus lima tahunan
    yang dulu berjarak lain tetap terbaca lima tahunan. Seri dengan kurang dari 4 observasi, jarak
    tidak teratur, atau frekuensi tak dikenal memakai jarak 1.
    """
    if series.frequency is None or len(series.observations) < STEP_OBS:
        return 1
    tail = series.observations[-STEP_OBS:]
    indexes = [_period_index(series.frequency, o.period_start) for o in tail]
    gaps = {b - a for a, b in zip(indexes, indexes[1:], strict=False)}
    if len(gaps) == 1:
        (gap,) = gaps
        if gap > 1:
            return gap
    return 1


# --- BR-95, BR-96 trust signal ---


def trust_signal(
    findings: Sequence[FindingOut],
    recent: set[str],
    freshness: _Freshness,
    not_assessed: Sequence[str],
) -> Trust:
    """Tingkat dan alasan satu seri (BR-95, BR-96; tafsir pemilik repo 10/12/2026).

    `not_assessed` berisi kode penilaian wajib (lonjakan, pergeseran level) yang tidak berjalan;
    kode kesegaran diambil dari `freshness`. Alasan disusun: temuan terbaru, keterlambatan, lalu
    penilaian yang tidak berjalan, agar pengguna tahu apa yang belum diperiksa.
    """
    causes = [
        Reason(code=f.kind, source="ceteris", period=f.period)
        for f in findings
        if f.period in recent
    ]
    if freshness.value == "terlambat":
        causes.append(Reason(code="stale", source="ceteris", period=freshness.expected))
    gaps = [*not_assessed, *freshness.not_assessed]
    notes = [Reason(code=code, source="ceteris", period=None) for code in dict.fromkeys(gaps)]
    if causes:
        return Trust(level="perlu_ditinjau", reasons=causes + notes)
    if notes:
        return Trust(level="tidak_dinilai", reasons=notes)
    return Trust(level="tanpa_temuan", reasons=[])


# --- orkestrasi ---


def _finding_out(series: Series, finding: _Finding) -> FindingOut:
    return FindingOut(
        kind=finding.kind,
        period=series.observations[finding.index].period,
        score=finding.score,
        shift=finding.shift,
        region=finding.region,
    )


UNIT_MISSING = SourceSignal(
    code="unit_missing",
    detail="satuan kosong di berkas ekspor; pencilan antarwilayah tidak dinilai",
)


def assess_series(
    series: Series,
    *,
    cross_region: list[_Finding] | None,
    assessed_on: date,
    release_lag_days: int | None,
    coverage_confirmed: bool,
) -> SeriesResult:
    """Penilaian satu seri (BR-90–BR-96). `cross_region` None bila BR-93 tidak berlaku."""
    values = [o.value for o in series.observations]
    raw: list[_Finding] = []
    not_assessed: list[str] = []
    if len(values) < MIN_OBS:
        not_assessed.append("too_short")
    else:
        spikes = detect_spikes(values)
        if spikes is None:
            not_assessed.append("zero_dispersion")
        else:
            raw.extend(spikes)
        raw.extend(detect_level_shift(values))
    raw.extend(cross_region or [])
    order = {"spike": 0, "level_shift": 1, "cross_region_outlier": 2}
    findings = [
        _finding_out(series, f) for f in sorted(raw, key=lambda f: (f.index, order[f.kind]))
    ]
    freshness = assess_freshness(
        series,
        assessed_on=assessed_on,
        release_lag_days=release_lag_days,
        coverage_confirmed=coverage_confirmed,
    )
    recent = {o.period for o in series.observations[-RECENT_PERIODS:]}
    return SeriesResult(
        series_key=ReportSeriesKey(
            indicator_id=series.key.indicator_id,
            geo_id=series.key.geo_id,
            commodity_id=series.key.commodity_id,
            unit=series.key.unit,
        ),
        frequency=series.frequency,
        frequency_source=series.frequency_source,
        period_step=period_step(series),
        n_obs=len(values),
        n_missing=series.n_missing,
        freshness=Freshness(value=freshness.value, lag_periods=freshness.lag, source="ceteris"),
        findings=findings,
        trust=trust_signal(findings, recent, freshness, not_assessed),
        # Ekspor sinyal kualitas sumber belum dibaca (ADR 0035 K3.4); yang tercatat hanya sifat
        # berkas yang terbaca langsung, yaitu satuan kosong (G10-26).
        source_signals=[UNIT_MISSING] if not series.key.unit else [],
    )


def assess(
    upload: ExportUpload,
    *,
    assessment_id: str,
    dataset_id: str,
    data_as_of: date,
    uploaded_at: datetime,
    release_lag_days: int | None,
    coverage_confirmed: bool,
) -> AssessmentReport:
    """Menyusun `AssessmentReport` 1.2 untuk satu unggahan (BR-97: deterministik).

    Tanggal penilaian untuk kesegaran adalah tanggal unggahan (BR-94).
    """
    outliers = cross_region_outliers(upload.series)
    assessed_on = uploaded_at.date()
    return AssessmentReport(
        assessment_id=assessment_id,
        source=ReportSource(
            dataset_id=dataset_id,
            files=[ReportFile(sha256=f.sha256, rows=f.rows) for f in upload.files],
            duplicates_dropped=upload.duplicates_dropped,
            coverage_confirmed=coverage_confirmed,
            data_as_of=data_as_of,
            uploaded_at=uploaded_at,
        ),
        parameters=Parameters(shift_threshold=SHIFT_THRESHOLD),
        series=[
            assess_series(
                s,
                cross_region=outliers.get(s.key),
                assessed_on=assessed_on,
                release_lag_days=release_lag_days,
                coverage_confirmed=coverage_confirmed,
            )
            for s in upload.series
        ],
    )
