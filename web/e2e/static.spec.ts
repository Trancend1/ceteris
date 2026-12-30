/**
 * Static checks on the UI source (ui-design.md 8, AGENTS.md rules 9 and 12, W-09): the UI never
 * compares the threshold, the OOD score or the interval, never clamps against them, imports ECharts
 * only in `<CeterisChart>` and the HTML export, never uses the words "akurat" or "terbukti", and
 * does not use the shadcn `chart` component.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { expect, test } from "@playwright/test";

const SRC = join(__dirname, "..", "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

const sources = files(SRC).map((path) => ({
  path: relative(SRC, path).split(sep).join("/"),
  text: readFileSync(path, "utf-8"),
}));

/** Contract fields the UI must only show, never judge (BR-33, BR-34, BR-65). */
const JUDGED = "threshold|ood_score|interval_90";

test("no comparison against threshold, ood_score or interval_90 in UI code", () => {
  // `x.threshold <`, `interval_90[1] >=`, `(report.status.threshold) >`, `0.5 < x?.ood_score`;
  // `=>` and `->` are not comparisons.
  const left = new RegExp(`\\b(${JUDGED})\\b(\\s*\\[\\d+\\])?\\)?\\s*(?<![=-])(<=?|>=?)(?![=>])`);
  const right = new RegExp(`(?<![=-])(<=?|>=?)\\s*\\(?\\s*[\\w.?\\[\\]]*\\b(${JUDGED})\\b`);
  const offenders = sources
    .filter(({ text }) => text.split("\n").some((line) => left.test(line) || right.test(line)))
    .map(({ path }) => path);
  expect(offenders).toEqual([]);
});

test("no Math.min/max clamping against threshold, ood_score or interval_90", () => {
  // The only use is the G1 axis range, which must include the T line (ui-design.md 5); it decides
  // nothing about the status. Any other use, or a new one in g1.ts, fails here.
  const allowed: Record<string, number> = { "lib/g1.ts": 2 };
  const clamp = new RegExp(`Math\\.(min|max)\\([^)]*\\b(${JUDGED})\\b`, "g");
  const found = Object.fromEntries(
    sources
      .map(({ path, text }) => [path, text.match(clamp)?.length ?? 0] as const)
      .filter(([, count]) => count > 0),
  );
  expect(found).toEqual(allowed);
});

test("ECharts is imported only by <CeterisChart> and the HTML export", () => {
  const allowed = ["components/ceteris-chart.tsx", "lib/export-html.ts"];
  // Value imports and dynamic imports; `import type` is fine (option types in g1.ts, harness).
  const valueImport = /^\s*import\s+(?!type\b)[^;]*?from\s+["']echarts(\/[^"']*)?["']|import\(\s*["']echarts/m;
  const offenders = sources
    .filter(({ path, text }) => !allowed.includes(path) && valueImport.test(text))
    .map(({ path }) => path);
  expect(offenders).toEqual([]);
});

test("screen 04 shows no ΔAUC difference and computes none (K-16, BR-64)", () => {
  // `delta_change` is never read, and no ΔAUC is subtracted from another (ui-design.md 8, Phase 15).
  const subtract = /\bdelta\b\s*-(?![-=>])|-\s*[\w?.]*\.delta\b/;
  const offenders = sources
    .filter(({ text }) => text.includes("delta_change") || text.split("\n").some((line) => subtract.test(line)))
    .map(({ path }) => path);
  expect(offenders).toEqual([]);
});

test("the API token text is never stored, put in a URL or logged (ui-design.md 4.7)", () => {
  const screen = sources.find(({ path }) => path === "app/(app)/token/token-manager.tsx");
  expect(screen).toBeDefined();
  expect(screen?.text).not.toMatch(/localStorage|sessionStorage|document\.cookie|console\.|logEvent|searchParams|router\.(push|replace)|location\./);
});

test("the webhook secret is never stored, put in a URL or logged (ui-design.md 4.17)", () => {
  const screen = sources.find(({ path }) => path.endsWith("/kebijakan-gate/gate-policy.tsx"));
  expect(screen).toBeDefined();
  expect(screen?.text).not.toMatch(/localStorage|sessionStorage|document\.cookie|console\.|logEvent|searchParams|router\.(push|replace)|location\./);
});

test("every gate decision a policy can name has a text (6.1, Phase 26)", () => {
  const schema = readFileSync(join(process.cwd(), "../tests/contracts/openapi_v1.json"), "utf8");
  const codes: string[] = JSON.parse(schema).components.schemas.GatePolicyOut.properties.notify_on.items.enum;
  expect(codes.length).toBeGreaterThan(0);
  const text = sources.find(({ path }) => path === "lib/gate-catalog.ts")?.text ?? "";
  for (const code of codes) expect(text, code).toMatch(new RegExp(`^  ${code}: "`, "m"));
});

test('UI text never says "akurat" or "terbukti"', () => {
  const offenders = sources.filter(({ text }) => /\b(akurat|terbukti)\b/i.test(text)).map(({ path }) => path);
  expect(offenders).toEqual([]);
});

test('no "naik X jika diperbaiki" sentence and the simulation computes no difference (BR-41, BR-42, Phase 21)', () => {
  const offenders = sources.filter(({ text }) => /naik\b[^\n]*jika diperbaiki/i.test(text)).map(({ path }) => path);
  expect(offenders).toEqual([]);
  const panel = sources.find(({ path }) => path === "components/report/simulation-panel.tsx");
  expect(panel).toBeDefined();
  expect(panel?.text).not.toMatch(/\.delta\s*-|baseline\.[\w.]+\s*-|recovery_potential\s*[+*]/);
});

test("the shadcn chart component and Recharts are not used", () => {
  const offenders = sources
    .filter(({ text }) => /from ["'](recharts|@\/components\/ui\/chart)["']/.test(text))
    .map(({ path }) => path);
  expect(offenders).toEqual([]);
});

test('time-series UI text never names the source system or says "terpercaya", "valid" or "benar" (K5, BR-96)', () => {
  // Comments may name the source module; UI text (string literals and JSX text) may not.
  const scope = (path: string) =>
    path.startsWith("app/(app)/deret-waktu/") || path.startsWith("app/(app)/katalog/") || path === "lib/timeseries-catalog.ts" || path === "components/trust-badges.tsx";
  const words = /\b(terusan|terpercaya|valid|benar)\b/i;
  const offenders = sources
    .filter(({ path }) => scope(path))
    .flatMap(({ path, text }) => {
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      const texts = [...code.matchAll(/"([^"\n]*)"|`([^`]*)`|>([^<>{}\n]+)</g)].map((m) => m[1] ?? m[2] ?? m[3]);
      return texts.filter((t) => words.test(t)).map((t) => `${path}: ${t}`);
    });
  expect(sources.some(({ path }) => scope(path))).toBe(true);
  expect(offenders).toEqual([]);
});

test("explanation texts name no cause and show no ΔAUC (BR-66, Phase 24)", () => {
  const files = ["lib/explanation.ts", "components/report/explanation-card.tsx", "components/report/columns-panel.tsx", "lib/pii.ts", "lib/drift.ts", "app/(app)/dataset/column-drift.tsx"];
  for (const name of files) {
    const text = sources.find(({ path }) => path === name)?.text;
    expect(text, name).toBeDefined();
    const code = (text ?? "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(code, name).not.toMatch(/\b(penyebab|menyebabkan|disebabkan|akibat|mengakibatkan|estimate\.delta)\b/i);
  }
});

test("drift texts carry no direction words and the UI computes no difference (BR-68, K-16, Phase 25)", () => {
  for (const name of ["lib/drift.ts", "app/(app)/dataset/column-drift.tsx"]) {
    const text = sources.find(({ path }) => path === name)?.text ?? "";
    const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(code, name).not.toBe("");
    expect(code, name).not.toMatch(/\b(membaik|memburuk|naik|turun)\b/i);
    expect(code, name).not.toMatch(/(missing_pct|median|q1|q3|n_unique)\s*[-/<>]/);
  }
});

test("every PII, drift and hidden-statistics code of the API has a text (6.1, Phase 25)", () => {
  const schema = readFileSync(join(process.cwd(), "../tests/contracts/openapi_v1.json"), "utf8");
  const { PiiMark, ColumnDrift, ColumnSummary } = JSON.parse(schema).components.schemas;
  const cases: [string[], string][] = [
    [PiiMark.properties.kind.enum, "lib/pii.ts"],
    [ColumnDrift.properties.changes.items.enum, "lib/drift.ts"],
    [ColumnDrift.properties.notes.items.enum, "lib/drift.ts"],
    [ColumnSummary.properties.stats_hidden.anyOf[0].enum, "lib/explanation.ts"],
  ];
  for (const [codes, file] of cases) {
    const text = sources.find(({ path }) => path === file)?.text ?? "";
    expect(codes.length).toBeGreaterThan(0);
    for (const code of codes) expect(text, `${file}: ${code}`).toMatch(new RegExp(`^  ${code}: "`, "m"));
  }
});

test("the catalogue shows no ΔAUC (BR-67, Phase 24)", () => {
  const files = sources.filter(({ path }) => path.startsWith("app/(app)/katalog/"));
  expect(files.length).toBeGreaterThan(0);
  for (const { path, text } of files) expect(text.replace(/\/\*[\s\S]*?\*\//g, ""), path).not.toMatch(/ΔAUC|\bdelta\b|formatDelta/);
});
