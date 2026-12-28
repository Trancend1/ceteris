/**
 * Display text for a `ScanReport` (ui-design.md 4.4, 4.6, 6), shared by screen 03 and the HTML
 * export so both say exactly the same. Everything is read from the report: status, reasons and
 * the OOD flag come from the API, and the UI never compares values with the threshold or the OOD
 * score (BR-33, BR-34, AGENTS.md rule 12).
 */
import type { Schemas } from "@/lib/api/client";
import {
  EFFORT_LEVELS,
  FIXED_TEXT,
  INPUT_WARNINGS,
  ISSUE_TYPES,
  STATUS_REASONS,
  STATUS_VALUE,
  translate,
  type StatusValue,
} from "@/lib/catalog";
import { formatDelta, formatFull, formatInterval, formatPercent, formatThreshold } from "@/lib/format";

export type ScanReport = Schemas["ScanReport"];
export type Finding = Schemas["Finding"];

export function hasReason(report: ScanReport, code: string): boolean {
  return report.status.reasons.includes(code);
}

export function isUncertain(report: ScanReport): boolean {
  return report.status.value === "tidak_yakin";
}

export function statusLabel(report: ScanReport): string {
  return STATUS_VALUE[report.status.value as StatusValue]?.label ?? report.status.value;
}

/** Condition sentence that must accompany every ΔAUC (BR-06), read from the report. */
export function conditionSentence(report: ScanReport): string {
  return `ΔAUC ${report.condition}.`;
}

export function intervalText(report: ScanReport): string {
  return formatInterval(report.estimate.interval_90);
}

/** An estimate as screens 03 and 04 show it: point, 90% interval and the status from the API. */
export type EstimateView = {
  delta: number;
  interval: readonly [number, number] | number[];
  statusValue: string;
};

/** ΔAUC card text (4.4, 4.5): `tidak_yakin` shows the range only, never a point (BR-33). */
export function estimateCard({ delta, interval, statusValue }: EstimateView) {
  const [lo, hi] = interval;
  const range = `Interval 90% ${formatInterval(interval)}`;
  if (statusValue === "tidak_yakin") {
    return {
      description: "ΔAUC · interval 90%",
      title: `${formatDelta(lo)} s.d. ${formatDelta(hi)}`,
      lines: ["Tanpa titik estimasi (BR-33)", range],
    };
  }
  return { description: "ΔAUC · estimasi titik", title: formatDelta(delta), lines: [range] };
}

/** Full, unrounded point and interval for the popover (ui-design.md 6). */
export function estimateFullValues({ delta, interval, statusValue }: EstimateView) {
  const [lo, hi] = interval;
  return [
    ...(statusValue === "tidak_yakin" ? [] : [{ label: "Estimasi titik", value: formatFull(delta) }]),
    { label: "Batas bawah interval", value: formatFull(lo) },
    { label: "Batas atas interval", value: formatFull(hi) },
  ];
}

function estimateOf(report: ScanReport): EstimateView {
  return { delta: report.estimate.delta, interval: report.estimate.interval_90, statusValue: report.status.value };
}

/** ΔAUC card (4.4). */
export function deltaCard(report: ScanReport) {
  return estimateCard(estimateOf(report));
}

/** Full, unrounded values for the popover (ui-design.md 6). */
export function fullValues(report: ScanReport) {
  return [
    ...estimateFullValues(estimateOf(report)),
    { label: "Ambang T", value: String(report.status.threshold).replace(".", ",") },
  ];
}

export function reasonTexts(report: ScanReport) {
  return report.status.reasons.map((raw) => translate(raw, STATUS_REASONS));
}

export function thresholdCard(report: ScanReport) {
  return {
    title: formatThreshold(report.status.threshold),
    footer: `Noise floor estimasi ${formatThreshold(report.status.noise_floor_estimated)}`,
  };
}

/** OOD card (6.1, W5-L5): read from `status.reasons`, never from `ood_score`. */
export function oodCard(report: ScanReport) {
  return oodFlag(report.status.reasons);
}

/** OOD flag from status reasons (6.1, BR-65); screen 04 reads `status_reasons` the same way. */
export function oodFlag(reasons: readonly string[]) {
  return reasons.includes("ood_high")
    ? { high: true, title: "OOD tinggi", badge: "OOD tinggi", footer: "Skor OOD melewati ambang p95 korpus (BR-65)." }
    : {
        high: false,
        title: "Tanpa flag OOD",
        badge: "Di bawah ambang",
        footer: "Skor OOD di bawah ambang p95 korpus. Interval 90% tetap eksperimental (KL-02).",
      };
}

/** Text equivalent of chart G1, also used as its `aria` description (5, W5-A7). */
export function g1Description(report: ScanReport): string {
  const estimate = isUncertain(report)
    ? "tanpa titik estimasi"
    : `estimasi ${formatDelta(report.estimate.delta)}`;
  return `Interval ΔAUC 90% ${intervalText(report)}, ambang T ${formatThreshold(
    report.status.threshold,
  )}, ${estimate}. Status: ${statusLabel(report)}. ${oodCard(report).title}.`;
}

export function warningTexts(report: ScanReport) {
  return report.input_warnings.map((raw) => translate(raw, INPUT_WARNINGS));
}

/** Features named by `target_leakage_suspected` warnings (4.4). */
export function leakageFeatures(report: ScanReport): string[] {
  return warningTexts(report)
    .filter((w) => w.code === "target_leakage_suspected" && w.detail)
    .map((w) => w.detail as string);
}

export function issueLabel(code: string): string {
  return ISSUE_TYPES[code] ?? code;
}

/** A findings-table row: a report `Finding`, or a `PriorityFinding` with its effort (BR-46). */
export type FindingRow = Pick<
  Finding,
  "issue_type" | "rows_affected_pct" | "observed_or_estimated" | "recovery_potential"
> & { effort?: string };

export function effortLabel(effort: string): string {
  return EFFORT_LEVELS[effort] ?? effort;
}

export function rowsAffected(finding: FindingRow): string {
  return formatPercent(finding.rows_affected_pct);
}

/** "hingga X" (KL-07); `null` shows no number (BR-45). */
export function recoveryText(finding: FindingRow): string | null {
  return finding.recovery_potential == null ? null : `hingga ${formatDelta(finding.recovery_potential)}`;
}

export function sourceLabel(finding: Pick<FindingRow, "observed_or_estimated">): string {
  return finding.observed_or_estimated === "observed" ? "Diamati" : "Diestimasi";
}

export { FIXED_TEXT };
