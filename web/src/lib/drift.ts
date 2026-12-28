/**
 * Texts for "Perubahan kolom" on screen 04 (ui-design.md 4.5, 6.1; F-L24, BR-68). The server
 * computes every difference and mark; this file turns codes into text and puts the two stored
 * numbers side by side.
 */
import type { Schemas } from "@/lib/api/client";
import { formatPercent, formatStatPair } from "@/lib/format";

export type Drift = Schemas["DriftOut"];
export type DriftColumn = Schemas["ColumnDrift"];
type Side = Schemas["ColumnSummary"] | null;

export const DRIFT_CHANGES: Record<DriftColumn["changes"][number], string> = {
  column_added: "Kolom baru",
  column_removed: "Kolom hilang",
  kind_changed: "Jenis berubah",
  role_changed: "Peran berubah",
  missing_changed: "Persen kosong berubah",
  median_shifted: "Median bergeser",
  spread_changed: "Rentang kuartil berubah",
  unique_changed: "Jumlah kategori berubah",
};

export const DRIFT_NOTES: Record<DriftColumn["notes"][number], string> = {
  too_few_rows: "Data terlalu sedikit untuk ditandai",
  distribution_unavailable: "Sebaran tidak bisa dibandingkan: angkanya tidak tersedia di salah satu atau kedua scan",
  zero_spread: "Sebaran tidak bisa dibandingkan: Q1 sama dengan Q3 di scan pembanding",
  missing_only: "Hanya persen kosong yang dibandingkan",
};

/** Two values side by side, with enough digits that a real change never reads as "x → x". */
function statPair(a: number | null | undefined, b: number | null | undefined): [string, string] {
  if (a == null || b == null) return [a == null ? "—" : formatStatPair(a, a)[0], b == null ? "—" : formatStatPair(b, b)[0]];
  return formatStatPair(a, b);
}

const pair = (column: DriftColumn, value: (side: NonNullable<Side>) => string) =>
  `${column.before ? value(column.before) : "—"} → ${column.after ? value(column.after) : "—"}`;

function quartiles({ before, after }: DriftColumn): string {
  const [q1a, q1b] = statPair(before?.q1, after?.q1);
  const [q3a, q3b] = statPair(before?.q3, after?.q3);
  const range = (low: string, high: string) => (low === "—" ? "—" : `${low} – ${high}`);
  return `${range(q1a, q3a)} → ${range(q1b, q3b)}`;
}

/** "before → after" for each number, or "—" where neither scan has it. */
export function driftNumbers(column: DriftColumn) {
  const sides = [column.before, column.after];
  const median = sides.some((s) => s?.median != null);
  return {
    missing: pair(column, (s) => formatPercent(s.missing_pct)),
    unique: pair(column, (s) => s.n_unique.toLocaleString("id-ID")),
    median: median ? statPair(column.before?.median, column.after?.median).join(" → ") : "—",
    quartiles: median ? quartiles(column) : "—",
  };
}

export const DRIFT_TEXT = {
  title: "Perubahan kolom",
  none: "Tidak ada kolom yang ditandai berubah.",
  unavailable: "Perubahan kolom tidak tersedia, karena salah satu scan tidak punya profil kolom.",
  limits:
    "Tanda diberikan menurut ambang tetap (BR-68). Proporsi antarkategori tidak dibandingkan, dan tanda ini tidak menjelaskan mengapa ΔAUC berbeda.",
} as const;
