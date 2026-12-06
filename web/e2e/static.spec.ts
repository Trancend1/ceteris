/**
 * Static checks on the UI source (ui-design.md 8, AGENTS.md rules 9 and 12): the UI never compares
 * the threshold or the OOD score, never uses the words "akurat" or "terbukti", and does not use the
 * shadcn `chart` component.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

const SRC = join(__dirname, "..", "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

const sources = files(SRC).map((path) => ({ path, text: readFileSync(path, "utf-8") }));

test("no comparison against threshold or ood_score in UI code", () => {
  const comparison = /(threshold|ood_score)\s*(<=?|>=?)|(<=?|>=?)\s*[\w.?]*(threshold|ood_score)\b/;
  const offenders = sources.filter(({ text }) => comparison.test(text)).map(({ path }) => path);
  expect(offenders).toEqual([]);
});

test('UI text never says "akurat" or "terbukti"', () => {
  const offenders = sources.filter(({ text }) => /\b(akurat|terbukti)\b/i.test(text)).map(({ path }) => path);
  expect(offenders).toEqual([]);
});

test("the shadcn chart component and Recharts are not used", () => {
  const offenders = sources
    .filter(({ text }) => /from ["'](recharts|@\/components\/ui\/chart)["']/.test(text))
    .map(({ path }) => path);
  expect(offenders).toEqual([]);
});
