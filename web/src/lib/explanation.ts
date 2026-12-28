/**
 * Texts for the explanation card, its HTML export and the "Kolom" tab (ui-design.md 4.4, 4.6, 6.1;
 * BR-18, BR-66; F-L20, F-L21). The server picks the items, their order and their values; this file
 * only turns codes into text. Columns are ranked by their profile numbers and never described as a
 * reason for ΔAUC, because there is no per-column attribution. Unknown codes stay as they are.
 */
import type { Schemas } from "@/lib/api/client";
import { FIXED_TEXT, INPUT_WARNINGS, STATUS_REASONS } from "@/lib/catalog";
import { formatDelta, formatInterval, formatPercent, formatStat, formatThreshold } from "@/lib/format";
import { issueLabel, sourceLabel } from "@/lib/report-display";

export type Explanation = Schemas["ExplanationOut"];
export type ColumnSummary = Schemas["ColumnSummary"];
type Item = Schemas["ExplanationItem"];
type Values = Schemas["ExplanationValues"];

/** Plain text, or a name from the data that is shown in monospace. */
export type TextPart = string | { code: string };
export type ExplanationLine = { parts: TextPart[]; rule?: string };
export type ExplanationSection = { key: Item["section"]; title: string; lines: ExplanationLine[]; note?: string };

const SECTION_TITLES: Record<Item["section"], string> = {
  status: "Status",
  threshold: "Ambang T",
  findings: "Temuan",
  columns: "Kolom yang perlu dilihat",
  limits: "Hal yang membatasi hasil",
};

export const EXPLANATION_TEXT = {
  title: "Mengapa hasilnya begini",
  columnsNote: "Urutan menurut angka profil; Ceteris tidak menaksir dampak per kolom.",
  columnsUnavailable: "Profil kolom tidak tersedia untuk scan ini; profil hanya dibuat saat scan berjalan.",
  exportFailed: "Penjelasan hasil tidak bisa dimuat saat ekspor.",
} as const;

const interval = (v: Values) => (v.interval_90 ? `${formatInterval(v.interval_90)} ` : "");
const number = (value: number | null | undefined) => (value == null ? "—" : formatThreshold(value));

function shares(prefix: string, v: Values): TextPart[] {
  const parts: TextPart[] = [prefix];
  (v.columns ?? []).forEach((c, i) => {
    if (i) parts.push(", ");
    parts.push({ code: c.name }, ` (${formatPercent(c.pct)})`);
  });
  return [...parts, "."];
}

function topFinding(v: Values): TextPart[] {
  const source = v.observed_or_estimated
    ? ` (${sourceLabel({ observed_or_estimated: v.observed_or_estimated }).toLowerCase()})`
    : "";
  const recovery =
    v.recovery_potential == null
      ? FIXED_TEXT.recoveryNullFootnote
      : `Potensi pemulihan ideal hingga ${formatDelta(v.recovery_potential)}.`;
  return [
    `Temuan urutan pertama: ${issueLabel(v.issue_type ?? "")}, ${formatPercent(v.rows_affected_pct ?? 0)} baris${source}. ${recovery}`,
  ];
}

/** `items[].code` with values in the sentence; other codes use the report's own catalogue. */
export const EXPLANATIONS: Record<string, { parts: (v: Values) => TextPart[]; rule?: string }> = {
  interval_above_threshold: {
    parts: (v) => [`Seluruh interval 90% ${interval(v)}berada di atas ambang T ${number(v.threshold)}.`],
    rule: "BR-31",
  },
  interval_below_threshold: {
    parts: (v) => [`Seluruh interval 90% ${interval(v)}berada di bawah ambang T ${number(v.threshold)}.`],
    rule: "BR-32",
  },
  interval_crosses_threshold: {
    parts: (v) => [
      `Interval 90% ${interval(v)}menyentuh atau memotong ambang T ${number(v.threshold)}, sehingga status tidak dapat ditentukan.`,
    ],
    rule: "BR-33",
  },
  target_leakage: {
    parts: (v) =>
      v.column
        ? ["Kolom ", { code: v.column }, " diduga membocorkan target; status tidak dapat ditentukan."]
        : [STATUS_REASONS.target_leakage.text],
    rule: STATUS_REASONS.target_leakage.rule,
  },
  threshold_minimum: {
    parts: (v) => [
      `Ambang T memakai batas minimum ${number(v.minimum)}, karena noise floor estimasi (${number(v.noise_floor)}) tidak melebihinya.`,
    ],
    rule: "BR-05",
  },
  threshold_noise_floor: {
    parts: (v) => [
      `Ambang T mengikuti noise floor estimasi (${number(v.noise_floor)}), karena lebih tinggi dari batas minimum ${number(v.minimum)}.`,
    ],
    rule: "BR-05",
  },
  top_finding: { parts: topFinding, rule: "BR-41, BR-43" },
  no_findings: { parts: () => ["Tidak ada temuan yang dilaporkan."] },
  most_missing: { parts: (v) => shares("Persen kosong tertinggi: ", v), rule: "BR-18" },
  most_outliers: { parts: (v) => shares("Persen pencilan tertinggi: ", v), rule: "BR-18" },
  column_profile_unavailable: { parts: () => [EXPLANATION_TEXT.columnsUnavailable] },
};

function line({ code, values }: Item): ExplanationLine {
  const known = EXPLANATIONS[code];
  if (known) return { parts: known.parts(values), rule: known.rule };
  const entry = STATUS_REASONS[code] ?? INPUT_WARNINGS[code];
  const parts: TextPart[] = [entry ? entry.text : { code }];
  const details = values.details ?? [];
  details.forEach((detail, i) => parts.push(i ? ", " : " ", { code: detail }));
  const more = (values.count ?? 0) - details.length;
  if (details.length && more > 0) parts.push(`, dan ${more} lainnya`);
  return { parts, rule: entry?.rule };
}

/** The items grouped by `section`, both in the order the server sent them. */
export function explanationSections(explanation: Explanation): ExplanationSection[] {
  const sections: ExplanationSection[] = [];
  for (const item of explanation.items) {
    let section = sections.find((s) => s.key === item.section);
    if (!section) {
      section = { key: item.section, title: SECTION_TITLES[item.section] ?? item.section, lines: [] };
      sections.push(section);
    }
    section.lines.push(line(item));
    if (item.section === "columns" && item.values.columns) section.note = EXPLANATION_TEXT.columnsNote;
  }
  return sections;
}

/**
 * The explanation for the HTML export (BR-73): only columns that were checked and carry no PII mark.
 * `pii` is null for a scan from before Phase 25, whose columns were never checked.
 */
export function withoutPiiColumns(explanation: Explanation): Explanation {
  const items = explanation.items.flatMap((item) => {
    if (!item.values.columns) return [item];
    const columns = item.values.columns.filter((c) => c.pii === false);
    return columns.length ? [{ ...item, values: { ...item.values, columns } }] : [];
  });
  return { ...explanation, items };
}

export const COLUMN_KINDS: Record<ColumnSummary["kind"], string> = {
  numeric: "Angka",
  categorical: "Kategori",
  datetime: "Tanggal",
  text: "Teks",
};

/** `columns[].stats_hidden` (BR-18): shown where the statistics would be. */
export const STATS_HIDDEN: Record<string, string> = {
  target: "Tidak ditampilkan untuk kolom target",
  dropped: "Kolom dikeluarkan dari scan",
  not_numeric: "Hanya untuk kolom angka",
  too_few_values: "Nilai terisi terlalu sedikit",
  too_few_unique: "Nilai unik terlalu sedikit",
  non_finite: "Kolom memuat nilai tak hingga",
  quartile_at_extreme: "Kuartil sama dengan nilai terkecil atau terbesar",
  pii: "Tidak disimpan karena kolom ditandai PII",
};

/** Statistics of one column, or the text that says why they are not shown. */
export function columnStats(column: ColumnSummary): { spread: string; quartiles: string } | { hidden: string } {
  const { mean, std, q1, median, q3, stats_hidden } = column;
  if (mean == null || std == null || q1 == null || median == null || q3 == null) {
    return { hidden: STATS_HIDDEN[stats_hidden ?? ""] ?? stats_hidden ?? "—" };
  }
  return {
    spread: `${formatStat(mean)} ± ${formatStat(std)}`,
    quartiles: [q1, median, q3].map(formatStat).join(" / "),
  };
}
