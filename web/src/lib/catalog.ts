/**
 * Text catalogue (ui-design.md 6.1). Every text that comes from an API code lives here.
 *
 * - Strings shaped `"code: detail"` are split at the first colon; the code maps to a text below
 *   and the detail is shown as-is in monospace. A leading rule tag (`"BR-10 format_unsupported"`)
 *   is kept as the rule reference.
 * - A code that is not in the catalogue is shown as its original string, never guessed.
 * - The UI translates codes only; it never judges the data itself (AGENTS.md rule 12).
 */

export type CatalogEntry = { text: string; rule?: string };

/** `status.reasons` (`ceteris/scan.py`, `decide_status`). */
export const STATUS_REASONS: Record<string, CatalogEntry> = {
  interval_above_threshold: { text: "Seluruh interval 90% berada di atas ambang T.", rule: "BR-31" },
  interval_below_threshold: { text: "Seluruh interval 90% berada di bawah ambang T.", rule: "BR-32" },
  interval_crosses_threshold: {
    text: "Interval 90% menyentuh atau memotong ambang T, sehingga status tidak dapat ditentukan.",
    rule: "BR-33",
  },
  ood_high: {
    text: "Skor OOD melewati ambang p95 korpus; status dipaksa tidak yakin.",
    rule: "BR-24, BR-33, BR-65",
  },
  target_leakage: {
    text: "Ada fitur yang diduga membocorkan target; status tidak dapat ditentukan.",
    rule: "BR-15, BR-33",
  },
};

/** `input_warnings` (`ceteris/dqprofile.py`, `ceteris/scan.py`); followed by the detail. */
export const INPUT_WARNINGS: Record<string, CatalogEntry> = {
  target_leakage_suspected: { text: "Kolom ini diduga membocorkan target:", rule: "BR-15" },
  target_missing_rows_excluded: { text: "Baris tanpa nilai target dikeluarkan dari scan:" },
  id_column_dropped: { text: "Kolom dikeluarkan karena terdeteksi sebagai kolom ID:", rule: "BR-13" },
  text_column_dropped: { text: "Kolom dikeluarkan karena berisi teks bebas:", rule: "BR-14" },
  datetime_converted: { text: "Kolom tanggal diubah menjadi jumlah hari:", rule: "BR-14" },
  outside_corpus_range: {
    text: "Jumlah baris di luar rentang korpus pelatihan; status tetap mengikuti aturan biasa:",
    rule: "ADR 0016 K5",
  },
  csv_integer_low_cardinality: {
    text: "Kolom bilangan bulat dengan sedikit nilai unik dibaca sebagai angka; periksa apakah seharusnya kategori:",
    rule: "ADR 0014",
  },
};

/** Input-contract rejections (`error.details` when `error.code = input_contract`). */
export const CONTRACT_REJECTIONS: Record<string, CatalogEntry> = {
  format_unsupported: { text: "Format berkas tidak didukung. Gunakan CSV atau Parquet.", rule: "BR-10" },
  target_missing: {
    text: "Kolom target tidak ditemukan di berkas. Periksa ejaan nama kolom. Bila semua kolom terbaca sebagai satu kolom, periksa pemisah CSV.",
    rule: "BR-11",
  },
  too_many_rows: { text: "Jumlah baris melebihi batas scan.", rule: "BR-10" },
  too_many_columns: { text: "Jumlah kolom fitur melebihi batas scan.", rule: "BR-10" },
  class_count: { text: "Jumlah kelas target di luar rentang yang didukung.", rule: "BR-11" },
  class_too_small: { text: "Ada kelas target dengan terlalu sedikit baris.", rule: "BR-11" },
  no_features: {
    text: "Semua kolom fitur dikeluarkan kontrak input, sehingga tidak ada yang bisa dipindai.",
    rule: "BR-13, BR-14",
  },
};

export const CONTRACT_REJECTION_FOOTER =
  "Pemeriksaan bisa berhenti pada pelanggaran pertama; setelah diperbaiki, alasan lain dapat muncul.";

/** `ScanOut.error.code` when `failed` (`server/ceteris_server/worker.py`). */
export const SCAN_ERROR_TITLES: Record<string, string> = {
  input_contract: "Data ditolak kontrak input",
  artifact: "Model atau profil tidak cocok dengan versi yang terpasang",
  snapshot: "Berkas unggahan tidak dapat dibaca dari penyimpanan",
  internal: "Scan gagal karena galat internal",
};

/** `internal` failures whose message is a file-reading error class (W5-K4). */
export const UNREADABLE_FILE_ERRORS = new Set([
  "ParserError",
  "UnicodeDecodeError",
  "EmptyDataError",
  "ArrowInvalid",
]);
export const UNREADABLE_FILE_TITLE = "Berkas tidak dapat dibaca sebagai CSV atau Parquet";
export const UNREADABLE_FILE_HINT = "Pastikan pemisah kolom adalah koma dan encoding UTF-8.";

/** API errors (`server/ceteris_server/api.py`). */
export const API_ERRORS = {
  loginUnauthorized: "Email atau kata sandi salah.",
  sessionExpired: "Sesi Anda berakhir. Masuk lagi untuk melanjutkan.",
  notFound: "Data yang diminta tidak ditemukan.",
  notReady: "Scan belum selesai.",
  uploadTooLarge: "Berkas lebih dari 500 MB. Gunakan SDK atau CLI untuk data besar.",
  network: "Tidak dapat menghubungi server Ceteris.",
  unavailableHint: "Periksa apakah instans self-host Ceteris berjalan, lalu coba lagi.",
} as const;

export type ExecStatus = "queued" | "running" | "done" | "failed";

/** `ScanOut.status` and `ScanSummary.status` (execution status, W4-01). */
export const EXEC_STATUS: Record<
  ExecStatus,
  { label: string; variant: "outline" | "secondary" | "destructive" }
> = {
  queued: { label: "Antre", variant: "outline" },
  running: { label: "Berjalan", variant: "secondary" },
  done: { label: "Selesai", variant: "secondary" },
  failed: { label: "Gagal", variant: "destructive" },
};

export type StatusValue = "material" | "tidak_material" | "tidak_yakin";

/** `ScanReport.status.value` (K-1). Styles come from the `Badge` variants, not custom colours. */
export const STATUS_VALUE: Record<
  StatusValue,
  { label: string; variant: "destructive" | "secondary" | "outline" }
> = {
  material: { label: "Material", variant: "destructive" },
  tidak_material: { label: "Tidak material", variant: "secondary" },
  tidak_yakin: { label: "Tidak yakin", variant: "outline" },
};

/** `findings[].issue_type` (glossary terms). */
export const ISSUE_TYPES: Record<string, string> = {
  missing: "Missing",
  label_noise: "Label noise",
  duplicate_conflict: "Duplikat konflik label",
  outlier: "Outlier",
  duplicate_exact: "Duplikat eksak",
};

export const FIXED_TEXT = {
  findingsOrder: "Urutan menurut potensi pemulihan ideal (eksploratif, KL-06).",
  recoveryNullFootnote: "Potensi pemulihan ideal tidak ditampilkan (BR-45).",
  staleScan:
    "Scan berjalan lebih lama dari biasanya. Hubungi operator instans dan sebutkan ID scan di bawah.",
  experimental: "Eksperimental: interval dan status belum dibuka sebagai klaim",
} as const;

export type Translated = {
  /** The original string, always available. */
  raw: string;
  code: string | null;
  text: string | null;
  rule: string | null;
  detail: string | null;
};

/**
 * Split `"[BR-xx ]code: detail"` and look the code up. Unknown codes return `text: null`, and the
 * caller shows `raw`.
 */
export function translate(raw: string, table: Record<string, CatalogEntry>): Translated {
  const colon = raw.indexOf(":");
  const head = (colon === -1 ? raw : raw.slice(0, colon)).trim();
  const detail = colon === -1 ? null : raw.slice(colon + 1).trim() || null;
  const tagged = /^(BR-\d+)\s+([a-z_]+)$/.exec(head);
  const code = tagged ? tagged[2] : /^[a-z_]+$/.test(head) ? head : null;
  const entry = code ? table[code] : undefined;
  if (!entry) return { raw, code, text: null, rule: null, detail };
  return { raw, code, text: entry.text, rule: entry.rule ?? tagged?.[1] ?? null, detail };
}

/** Title for a failed scan (`ScanOut.error`), including the unreadable-file case (W5-K4). */
export function scanErrorTitle(error: { code: string; message: string }): {
  title: string;
  hint: string | null;
} {
  if (error.code === "internal" && UNREADABLE_FILE_ERRORS.has(error.message)) {
    return { title: UNREADABLE_FILE_TITLE, hint: UNREADABLE_FILE_HINT };
  }
  return { title: SCAN_ERROR_TITLES[error.code] ?? error.code, hint: null };
}
