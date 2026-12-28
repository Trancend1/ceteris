/**
 * Catalogue test (ui-design.md 6.1, 8): every code the server can emit has a catalogue entry,
 * unknown codes stay as their original string, and display formats follow section 6.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import {
  CONTRACT_REJECTIONS,
  INPUT_WARNINGS,
  SCAN_ERROR_TITLES,
  STATUS_REASONS,
  translate,
} from "../src/lib/catalog";
import { EXPLANATIONS, STATS_HIDDEN } from "../src/lib/explanation";
import { formatDelta, formatInterval, formatPercent, formatStat, formatStatPair, formatThreshold } from "../src/lib/format";

const ROOT = join(__dirname, "..", "..");
const source = (path: string) => readFileSync(join(ROOT, path), "utf-8");

function codes(text: string, pattern: RegExp): Set<string> {
  return new Set([...text.matchAll(pattern)].map((m) => m[1]));
}

test("every status reason in ceteris/scan.py has a catalogue entry", () => {
  const scan = source("ceteris/scan.py");
  const found = new Set([
    ...codes(scan, /return "(?:material|tidak_material|tidak_yakin)", \["([a-z_]+)"\]/g),
    ...codes(scan, /\("([a-z_]+)", (?:ood_high|leakage_flagged)\)/g),
  ]);
  expect(found.size).toBeGreaterThanOrEqual(5);
  for (const code of found) expect(STATUS_REASONS, code).toHaveProperty(code);
});

test("every input warning and contract rejection has a catalogue entry", () => {
  const text = source("ceteris/dqprofile.py") + source("ceteris/scan.py");
  const prefixed = codes(text, /f?"(?:BR-\d+ )?([a-z_]+): /g);
  const returned = codes(text, /"([a-z_]+_(?:dropped|converted))"/g);
  const all = new Set([...prefixed, ...returned]);
  const known = { ...INPUT_WARNINGS, ...CONTRACT_REJECTIONS };
  expect(all.size).toBeGreaterThanOrEqual(12);
  for (const code of all) expect(known, code).toHaveProperty(code);
});

test("every failure code in worker.py has an alert title", () => {
  const found = codes(source("server/ceteris_server/worker.py"), /_fail\(context, scan_id, "([a-z_]+)"/g);
  expect(found.size).toBeGreaterThanOrEqual(4);
  for (const code of found) expect(SCAN_ERROR_TITLES, code).toHaveProperty(code);
});

test("every explanation and stats_hidden code has a text (BR-66, BR-18)", () => {
  const found = codes(source("server/ceteris_server/explain.py"), /"((?:threshold|top|most|no|column)_[a-z_]+)"/g);
  expect(found.size).toBeGreaterThanOrEqual(7);
  for (const code of found) expect(EXPLANATIONS, code).toHaveProperty(code);
  const literal = /StatsHidden = Literal\[([^\]]+)\]/.exec(source("ceteris/dqprofile.py"))?.[1] ?? "";
  const hidden = codes(literal, /"([a-z_]+)"/g);
  expect(hidden.size).toBe(8);
  for (const code of hidden) expect(STATS_HIDDEN, code).toHaveProperty(code);
});

test("codes split at the first colon, rule tags are kept, unknown codes stay raw", () => {
  expect(translate("id_column_dropped: customer_id", INPUT_WARNINGS)).toMatchObject({
    code: "id_column_dropped",
    detail: "customer_id",
    rule: "BR-13",
  });
  expect(translate("BR-10 format_unsupported: .xlsx", CONTRACT_REJECTIONS)).toMatchObject({
    code: "format_unsupported",
    detail: ".xlsx",
    rule: "BR-10",
  });
  expect(translate("time: 12:30", INPUT_WARNINGS)).toMatchObject({ text: null, raw: "time: 12:30" });
  expect(translate("Sesuatu yang baru", STATUS_REASONS)).toMatchObject({ code: null, text: null });
});

test("display formats follow ui-design.md 6 (K-2)", () => {
  expect(formatDelta(0.023)).toBe("+0,023");
  expect(formatDelta(-0.004)).toBe("−0,004");
  expect(formatDelta(0.0001)).toBe("0,000");
  expect(formatDelta(-0.0001)).toBe("0,000");
  expect(formatInterval([0.008, 0.041])).toBe("[+0,008; +0,041]");
  expect(formatThreshold(0.01)).toBe("0,010");
  expect(formatPercent(12.44)).toBe("12,4%");
  // Column statistics: four significant digits (BR-18, Contoh 8).
  expect(formatStat(18.439088914585774)).toBe("18,44");
  expect(formatStat(-1234.5)).toBe("−1.235");
  // A marked change never shows the same number twice (BR-68).
  expect(formatStatPair(6, 9)).toEqual(["6", "9"]);
  expect(formatStatPair(106.821, 106.842)).toEqual(["106,82", "106,84"]);
  expect(formatStatPair(106.821, 106.821)).toEqual(["106,8", "106,8"]);
});
