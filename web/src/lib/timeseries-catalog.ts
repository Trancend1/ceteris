/**
 * Text catalogue for the time-series screens 07–09 (ui-design.md 4.10–4.12, 6.1). Codes come from
 * `ceteris/timeseries.py` and `ceteris/terusan.py`; the UI translates codes and never judges the
 * data itself (AGENTS.md rule 12). Texts never name the source system (ADR 0035 K5), and the words
 * "terpercaya", "valid", and "benar" are not used for any level (BR-96, claims register section 2).
 */
import type { Schemas } from "@/lib/api/client";
import type { CatalogEntry } from "@/lib/catalog";

export type TrustLevel = "perlu_ditinjau" | "tanpa_temuan" | "tidak_dinilai";
export type FreshnessValue = "segar" | "terlambat" | "tidak_dinilai";
export type Frequency = "annual" | "quarterly" | "monthly" | "daily";

/** Display order of the levels, the same order the API sorts series in. */
export const TRUST_LEVELS: readonly TrustLevel[] = ["perlu_ditinjau", "tidak_dinilai", "tanpa_temuan"];

export const TRUST_LEVEL: Record<TrustLevel, { label: string; variant: "outline" | "secondary" }> = {
  perlu_ditinjau: { label: "Perlu ditinjau", variant: "outline" },
  tanpa_temuan: { label: "Tanpa temuan", variant: "secondary" },
  tidak_dinilai: { label: "Tidak dinilai", variant: "outline" },
};

export const FRESHNESS: Record<FreshnessValue, string> = {
  segar: "Segar",
  terlambat: "Terlambat",
  tidak_dinilai: "Kesegaran tidak dinilai",
};

export const FREQUENCY: Record<Frequency, string> = {
  annual: "Tahunan",
  quarterly: "Kuartalan",
  monthly: "Bulanan",
  daily: "Harian",
};

/** `findings[].kind` with a plain-language tooltip (ui-design.md 4.11). */
export const FINDING_KINDS: Record<string, { label: string; hint: string; rule: string }> = {
  spike: {
    label: "Lonjakan",
    hint: "Nilai satu periode menyimpang jauh dari nilai beberapa periode sebelumnya.",
    rule: "BR-91",
  },
  level_shift: {
    label: "Pergeseran level",
    hint: "Seri berpindah ke tingkat nilai baru dan bertahan di sana (structural break).",
    rule: "BR-92",
  },
  cross_region_outlier: {
    label: "Pencilan antarwilayah",
    hint: "Nilai wilayah ini menyimpang jauh dari wilayah lain pada periode yang sama.",
    rule: "BR-93",
  },
};

/** `trust.reasons[].code` (BR-95, BR-96). Finding kinds reuse `FINDING_KINDS`. */
export const TRUST_REASONS: Record<string, CatalogEntry> = {
  stale: { text: "Periode terbaru yang diharapkan belum ada di unggahan.", rule: "BR-94" },
  too_short: { text: "Seri terlalu pendek untuk menilai lonjakan dan pergeseran level.", rule: "BR-90" },
  zero_dispersion: { text: "Nilai seri tidak bervariasi, sehingga lonjakan tidak bisa dinilai.", rule: "BR-91" },
  frequency_unknown: { text: "Frekuensi seri tidak diketahui, sehingga kesegaran tidak dinilai.", rule: "BR-94" },
  release_lag_unknown: { text: "Jeda rilis tidak diisi saat unggah, sehingga kesegaran tidak dinilai.", rule: "BR-94" },
  coverage_unconfirmed: {
    text: "Unggahan tidak dinyatakan memuat observasi terbaru, sehingga kesegaran tidak dinilai.",
    rule: "ADR 0035 K3.8",
  },
  no_observations: { text: "Seri tidak punya observasi bernilai, sehingga kesegaran tidak dinilai.", rule: "BR-90" },
};

/** Reason source: "Ceteris" or "Sumber data" (ui-design.md 4.11). */
export const REASON_SOURCE: Record<string, string> = { ceteris: "Ceteris", terusan: "Sumber data" };

/** Upload rejections from `ceteris/terusan.py` (`error.details` with code `input_contract`). */
export const UPLOAD_REJECTIONS: Record<string, CatalogEntry> = {
  no_files: { text: "Pilih minimal satu berkas observasi.", rule: "BR-90" },
  format_unsupported: { text: "Hanya berkas CSV yang diterima.", rule: "BR-90" },
  unreadable: { text: "Berkas tidak dapat dibaca sebagai CSV UTF-8:", rule: "BR-90" },
  missing_columns: { text: "Kolom wajib tidak ada di berkas:", rule: "ADR 0035 K3.2" },
  malformed_row: { text: "Baris tidak sesuai jumlah kolom:", rule: "BR-90" },
  empty_cell: { text: "Sel wajib kosong:", rule: "BR-90" },
  unknown_status: { text: "Status observasi tidak dikenal:", rule: "BR-90" },
  invalid_period_bounds: { text: "Batas periode tidak sah:", rule: "BR-90" },
  invalid_value: { text: "Nilai observasi bukan angka:", rule: "BR-90" },
  empty_file: { text: "Berkas tidak berisi observasi:", rule: "BR-90" },
  conflicting_observation: {
    text: "Observasi dengan ID sama berisi nilai berbeda di berkas lain:",
    rule: "ADR 0035 K3.2",
  },
  duplicate_period: { text: "Dua observasi berbeda untuk periode yang sama dalam satu seri:", rule: "BR-90" },
};

/** `AssessmentOut.error.code` when an upload `failed`. */
export const ASSESSMENT_ERROR_TITLES: Record<string, string> = {
  input_contract: "Berkas ditolak; tidak ada seri yang dinilai",
  snapshot: "Berkas unggahan tidak dapat dibaca dari penyimpanan",
  internal: "Penilaian gagal karena galat internal",
};

export const TS_TEXT = {
  experimentalTitle: "Eksperimental: temuan dan tingkat belum dibuka sebagai klaim",
  experimentalText:
    "Temuan dan tingkat di sini disusun dengan aturan versi awal dan nilai parameter usulan yang belum ditinjau dengan data uji coba (register klaim 1A, KT-01–KT-04).",
  catalogEmpty: "Belum ada dataset yang dinilai",
  catalogEmptyText: "Katalog hanya berisi dataset yang pernah diunggah dan selesai dinilai.",
  catalogNoMatch: "Tidak ada dataset yang cocok dengan pencarian atau filter ini.",
  noValues: "Ceteris tidak menyimpan nilai seri. Buka seri di sumbernya untuk melihat grafiknya.",
  pending: "Unggahan sedang dinilai. Halaman ini diperbarui sendiri saat selesai.",
  noSeries: "Belum ada penilaian selesai untuk dataset ini.",
  previewNote: "Pratinjau hanya menampilkan ringkasan seri, bukan nilai observasi.",
  coverage: "Unggahan ini memuat observasi terbaru setiap seri",
} as const;

/**
 * One fixed sentence per finding kind, built from the report `parameters` (ui-design.md 4.11),
 * not typed into the UI.
 */
export function methodSentence(parameters: Schemas["Parameters"] | null | undefined): string[] {
  if (!parameters) return [];
  const z = String(parameters.z_threshold).replace(".", ",");
  return [
    `Lonjakan: ditandai bila menyimpang lebih dari ${z} kali sebaran robust dari median ${parameters.spike_window} periode sebelumnya.`,
    `Pergeseran level: satu titik pemisah per seri, dengan segmen minimal ${parameters.min_segment} periode.`,
    `Pencilan antarwilayah: dinilai bila ada minimal ${parameters.min_regions} wilayah dengan satuan sama, ambang ${z}.`,
    `Seri dengan kurang dari ${parameters.min_obs} observasi tidak dinilai untuk lonjakan dan pergeseran level; temuan dihitung untuk ${parameters.recent_periods} periode terakhir.`,
  ];
}

/** Score with a decimal comma; `null` (flat staircase, BR-92) is shown as "—". */
export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return value.toFixed(2).replace(".", ",").replace("-", "−");
}

/** Rows per page on screen 07; shared by the server page and the client view. */
export const CATALOG_PAGE_SIZE = 25;
