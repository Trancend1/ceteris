/**
 * 05 Ekspor HTML (ui-design.md 4.6, K-9): one self-contained HTML file from the same `ScanReport`
 * as screen 03. CSS is inlined; no JavaScript, external fonts or network resources. Chart G1 is
 * rendered by ECharts on the server (`ssr`, SVG renderer) and inlined with `role="img"`, `<title>`
 * and `<desc>` (W5-A11). Display rules are the shared ones in `report-display.ts`.
 */
import * as echarts from "echarts/core";
import { CustomChart, ScatterChart } from "echarts/charts";
import { AriaComponent, GridComponent, MarkLineComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";

import type { Schemas } from "@/lib/api/client";
import { EXPLANATION_TEXT, explanationSections, withoutPiiColumns, type Explanation, type TextPart } from "@/lib/explanation";
import { formatDateTime } from "@/lib/format";
import { g1Option } from "@/lib/g1";
import {
  conditionSentence,
  deltaCard,
  FIXED_TEXT,
  g1Description,
  issueLabel,
  leakageFeatures,
  oodCard,
  reasonTexts,
  recoveryText,
  rowsAffected,
  sourceLabel,
  statusLabel,
  thresholdCard,
  warningTexts,
  type ScanReport,
} from "@/lib/report-display";

echarts.use([CustomChart, ScatterChart, AriaComponent, GridComponent, MarkLineComponent, SVGRenderer]);

// Light-mode neutral palette (the export is light only, 4.6).
const INK = "#171717";
const MUTED = "#525252";
const BORDER = "#d4d4d4";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const e = escapeHtml;

/** G1 as inline SVG with a text equivalent (5, 4.6). */
export function renderG1Svg(report: ScanReport): string {
  const chart = echarts.init(null, null, { renderer: "svg", ssr: true, width: 640, height: 160 });
  try {
    const option = g1Option(report, { line: INK, point: INK, threshold: MUTED });
    const xAxis = option.xAxis as { axisLabel: Record<string, unknown> };
    chart.setOption({
      ...option,
      textStyle: { color: INK, fontFamily: "system-ui, sans-serif" },
      xAxis: {
        ...xAxis,
        axisLine: { lineStyle: { color: BORDER } },
        axisLabel: { ...xAxis.axisLabel, color: MUTED },
      },
      aria: { enabled: true, label: { enabled: true, description: g1Description(report) } },
    });
    const svg = chart.renderToSVGString();
    const description = e(g1Description(report));
    return svg
      .replace(/<svg\b([^>]*)>/, (_m, attrs: string) => {
        const cleaned = attrs.replace(/\s(role|aria-label|aria-labelledby)="[^"]*"/g, "");
        return `<svg${cleaned} role="img" aria-labelledby="g1-title g1-desc"><title id="g1-title">Interval ΔAUC terhadap ambang</title><desc id="g1-desc">${description}</desc>`;
      })
      .replace(/<script[\s\S]*?<\/script>/gi, "");
  } finally {
    chart.dispose();
  }
}

/** Format a time in `zone` with an explicit offset label, e.g. "06/12/2026 14.05 UTC+7". */
export function zonedTime(iso: string, zone: string): string {
  const offset =
    new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" })
      .formatToParts(new Date(iso))
      .find((p) => p.type === "timeZoneName")
      ?.value.replace("GMT", "UTC") ?? zone;
  return `${formatDateTime(iso, zone)} ${offset === "UTC" ? "UTC+0" : offset}`;
}

const CSS = `
*{box-sizing:border-box}
body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:${INK};background:#fff}
main{max-width:52rem;margin:0 auto;padding:24px 16px}
h1{font-size:1.5rem;margin:0 0 4px}
h2{font-size:1.125rem;margin:32px 0 8px}
h3{font-size:1rem;margin:12px 0 4px}
ul{margin:4px 0;padding-left:20px}
p{margin:4px 0}
.meta{color:${MUTED};font-size:.875rem}
.band{border:1px solid ${BORDER};border-left:4px solid ${INK};padding:8px 12px;margin:16px 0;border-radius:6px}
.band.danger{border-left-color:#b91c1c}
.badge{display:inline-block;border:1px solid ${INK};border-radius:999px;padding:0 8px;font-size:.8125rem;font-weight:600}
.badge.dashed{border-style:dashed}
dl.values{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:0}
dl.values dt{color:${MUTED}}
dl.values dd{margin:0}
.keep{break-inside:avoid;page-break-inside:avoid}
.num{font-variant-numeric:tabular-nums}
code{font-family:ui-monospace,Consolas,monospace;font-size:.875em}
figure{margin:0}
figure svg{max-width:100%;height:auto}
table{width:100%;border-collapse:collapse;font-size:.9375rem}
th,td{border-bottom:1px solid ${BORDER};padding:6px 8px;text-align:left;vertical-align:top}
thead{display:table-header-group}
tr{break-inside:avoid;page-break-inside:avoid}
footer{margin-top:40px;border-top:1px solid ${BORDER};padding-top:12px;color:${MUTED};font-size:.875rem}
@media (max-width:480px){th,td{padding:4px}table{font-size:.8125rem}}
@media print{main{max-width:none;padding:0}a{color:inherit}.band{border-color:${INK}}}
`;

export type ExportInput = {
  report: ScanReport;
  /** `null` when it could not be loaded: the export then says so instead of leaving it out. */
  explanation: Explanation | null;
  scan: Schemas["ScanOut"];
  datasetName: string | null;
  exportedAt: string;
  zone: string;
};

const partHtml = (part: TextPart) => (typeof part === "string" ? e(part) : `<code>${e(part.code)}</code>`);

/** Same sections and texts as the card on screen 03 (4.4, BR-66). */
function explanationHtml(explanation: Explanation | null): string {
  if (!explanation) return `<p>${e(EXPLANATION_TEXT.exportFailed)}</p>`;
  return explanationSections(withoutPiiColumns(explanation))
    .map(
      (s) =>
        `<h3>${e(s.title)}</h3><ul>${s.lines
          .map((l) => `<li>${l.parts.map(partHtml).join("")}${l.rule ? ` (${e(l.rule)})` : ""}</li>`)
          .join("")}</ul>${s.note ? `<p class="meta">${e(s.note)}</p>` : ""}`,
    )
    .join("");
}

export function buildExportHtml({ report, explanation, scan, datasetName, exportedAt, zone }: ExportInput): string {
  const name = datasetName ?? scan.dataset_id;
  const delta = deltaCard(report);
  const ood = oodCard(report);
  const threshold = thresholdCard(report);
  const leakage = report.status.reasons.includes("target_leakage");
  const features = leakageFeatures(report);
  const warnings = warningTexts(report);
  const hasNull = report.findings.some((f) => f.recovery_potential == null);
  const uncertain = report.status.value === "tidak_yakin";

  const findingsRows = report.findings
    .map((f, i) => {
      const recovery = recoveryText(f);
      const cell = recovery
        ? `<span class="num">${e(recovery)}</span>`
        : `— <sup><a id="ref-1-${i}" href="#catatan-1">1</a></sup>`;
      return `<tr><td>${e(issueLabel(f.issue_type))}</td><td class="num">${e(rowsAffected(f))}</td><td>${e(
        sourceLabel(f),
      )}</td><td>${cell}</td></tr>`;
    })
    .join("");
  const firstNull = report.findings.findIndex((f) => f.recovery_potential == null);

  const warningItems = warnings
    .map((w) =>
      w.text
        ? `<li>${e(w.text)}${w.detail ? ` <code>${e(w.detail)}</code>` : ""}${w.rule ? ` (${e(w.rule)})` : ""}</li>`
        : `<li><code>${e(w.raw)}</code></li>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(`Laporan scan ${name} · Ceteris`)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
<header>
<h1>${e(name)}</h1>
<p class="meta">ID scan <code>${e(report.scan_id)}</code> · dibuat ${e(zonedTime(scan.created_at, zone))} · model <code>${e(
    report.model.version,
  )}</code></p>
</header>
${
  report.model.experimental
    ? `<p class="band" data-testid="pita-eksperimental"><strong>${e(FIXED_TEXT.experimental)}</strong> (KL-02, KL-04, BR-35)</p>`
    : ""
}
${
  leakage
    ? `<div class="band danger"><p><strong>Ada fitur yang diduga membocorkan target.</strong> Status tidak dapat ditentukan (BR-15, BR-33).</p>${
        features.length ? `<p>Fitur: ${features.map((f) => `<code>${e(f)}</code>`).join(", ")}</p>` : ""
      }</div>`
    : ""
}
<section class="keep" aria-labelledby="ringkasan">
<h2 id="ringkasan">Ringkasan</h2>
<dl class="values">
<dt>${e(delta.description)}</dt>
<dd><span class="num"><strong>${e(delta.title)}</strong></span> · ${e(delta.lines.join(" · "))}<br><span data-testid="kalimat-kondisi">${e(
    conditionSentence(report),
  )}</span></dd>
<dt>Status</dt>
<dd><span class="badge${uncertain ? " dashed" : ""}">${e(statusLabel(report))}</span> ${reasonTexts(report)
    .map((r) => (r.text ? `${e(r.text)} (${e(r.rule ?? "")})` : `<code>${e(r.raw)}</code>`))
    .join(" ")}</dd>
<dt>Ambang T</dt>
<dd class="num">${e(threshold.title)} · ${e(threshold.footer)}</dd>
<dt>Flag OOD</dt>
<dd><span class="badge">${e(ood.badge)}</span> ${e(ood.title)}. ${e(ood.footer)}</dd>
</dl>
</section>
<section aria-labelledby="penjelasan">
<h2 id="penjelasan">${e(EXPLANATION_TEXT.title)}</h2>
${explanationHtml(explanation)}
</section>
<section class="keep" aria-labelledby="grafik">
<h2 id="grafik">Interval ΔAUC terhadap ambang</h2>
<figure>${renderG1Svg(report)}<figcaption class="meta">${e(g1Description(report))} ${e(
    conditionSentence(report),
  )}</figcaption></figure>
</section>
<section aria-labelledby="temuan">
<h2 id="temuan">Temuan</h2>
${
  report.findings.length
    ? `<p class="meta">${e(FIXED_TEXT.findingsOrder)}</p>
<table><thead><tr><th scope="col">Jenis temuan</th><th scope="col">Baris terdampak</th><th scope="col">Sumber</th><th scope="col">Potensi pemulihan ideal</th></tr></thead><tbody>${findingsRows}</tbody></table>`
    : "<p>Tidak ada temuan yang dilaporkan.</p>"
}
</section>
<section aria-labelledby="peringatan">
<h2 id="peringatan">Peringatan input</h2>
${warnings.length ? `<ul>${warningItems}</ul>` : "<p>Tidak ada peringatan input.</p>"}
</section>
<section aria-labelledby="model">
<h2 id="model">Keterangan model</h2>
<dl class="values">
<dt>Versi model</dt><dd><code>${e(report.model.version)}</code></dd>
<dt>Versi skema profil</dt><dd><code>${e(report.model.profile_schema_version)}</code></dd>
<dt>Versi skema laporan</dt><dd><code>${e(report.schema_version ?? "")}</code></dd>
<dt>ID scan</dt><dd><code>${e(report.scan_id)}</code></dd>
</dl>
</section>
<footer>
<p>${e(conditionSentence(report))}</p>
${
  hasNull
    ? `<p id="catatan-1">¹ ${e(FIXED_TEXT.recoveryNullFootnote)} <a href="#ref-1-${firstNull}" aria-label="Kembali ke tabel temuan">↩</a></p>`
    : ""
}
<p>Diekspor ${e(zonedTime(exportedAt, zone))} dari Ceteris.</p>
</footer>
</main>
</body>
</html>
`;
}

/** Short error page for the export route (4.6): never an empty file. */
export function exportErrorHtml(title: string, message: string): string {
  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${e(
    title,
  )} · Ceteris</title><style>${CSS}</style></head>
<body><main><h1>${e(title)}</h1><p>${e(message)}</p><p><a href="/">Kembali ke Ceteris</a></p></main></body></html>
`;
}
