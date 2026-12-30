/**
 * Screen 13 Kebijakan gate (ui-design.md 4.17; US3.6, F-L06, BR-50, BR-51, BR-56). The rules are the
 * server's; the mock repeats its refusals and its one-time webhook secret.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { controlMock, login, mockTrace, resetMock, seedScan } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

async function open(page: Page, request: APIRequestContext, policy?: Record<string, unknown>, control = {}) {
  const { datasetId } = await seedScan(request, "churn");
  await controlMock(request, { ...(policy ? { gatePolicies: { [datasetId]: policy } } : {}), ...control });
  await login(page);
  await page.goto(`/dataset/${datasetId}/kebijakan-gate`);
  return datasetId;
}

const POLICY = { threshold: 0.025, on_rejected: "block", webhook_url: "https://ci.example.com/ceteris", notify_on: ["block"], updated_at: "2026-12-20T03:00:00Z" };
const threshold = (page: Page) => page.getByLabel("Ambang ΔAUC (opsional)");
const webhook = (page: Page) => page.getByLabel("Alamat webhook (opsional)");
const save = (page: Page) => page.getByRole("button", { name: "Simpan" });
const status = (page: Page) => page.getByTestId("status-kebijakan");

test("from the scan list to a saved policy (US3.6)", async ({ page, request }) => {
  const { datasetId } = await seedScan(request, "churn");
  await login(page);
  await page.goto(`/dataset/${datasetId}`);
  await page.getByRole("link", { name: "Kebijakan gate" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kebijakan gate · churn");
  await expect(page.getByTestId("kebijakan-diubah")).toHaveText("Belum pernah diatur; nilai bawaan berlaku.");
  await expect(page.getByText("Data berstatus material masih memberi warn, bukan block")).toBeVisible(); // BR-51
  await expect(threshold(page)).toHaveValue("");
  await expect(page.getByRole("radio", { name: /^warn/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /^allow/ })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /^warn/ })).toBeChecked();

  await threshold(page).fill("0,025");
  await page.getByRole("radio", { name: /^block/ }).click();
  await page.getByRole("checkbox", { name: /^allow/ }).click();
  await page.getByRole("checkbox", { name: /^warn/ }).click();
  await save(page).click();
  await expect(status(page)).toHaveText("Kebijakan disimpan.");
  await expect(page.getByTestId("dialog-rahasia")).toHaveCount(0); // no webhook, no secret
  expect((await mockTrace(request)).lastGatePolicy).toEqual({ threshold: 0.025, on_rejected: "block", webhook_url: null, notify_on: ["allow", "block"] });

  await page.reload();
  await expect(threshold(page)).toHaveValue("0,025");
  await expect(page.getByRole("radio", { name: /^block/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /^warn/ })).not.toBeChecked();
  await expect(page.getByTestId("kebijakan-diubah")).toContainText("Terakhir diubah");
  await page.getByRole("link", { name: "Kembali ke daftar scan" }).click();
  await expect(page).toHaveURL(new RegExp(`/dataset/${datasetId}$`));
});

test("the webhook secret is shown once and then gone", async ({ page, context, request }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, request);
  await webhook(page).fill("  https://ci.example.com/ceteris ");
  await save(page).click();
  const dialog = page.getByTestId("dialog-rahasia");
  const field = dialog.getByLabel("Rahasia", { exact: true });
  await expect(field).toHaveValue(/^rahasia-uji-\d+$/);
  await expect(field).toBeFocused();
  const secret = await field.inputValue();
  await expect(dialog.getByText("Rahasia ini hanya tampil sekali.", { exact: false })).toBeVisible();
  await page.mouse.click(5, 5); // a stray click outside does not lose it
  await expect(field).toHaveValue(secret);
  await dialog.getByRole("button", { name: "Salin" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Rahasia disalin.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(secret);

  await dialog.getByRole("button", { name: "Selesai" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(save(page)).toBeFocused();
  await expect(status(page)).toHaveText("Kebijakan disimpan.");
  await expect(webhook(page)).toHaveValue("https://ci.example.com/ceteris");
  expect(await page.content()).not.toContain(secret);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).not.toContain(secret);

  // Another address keeps the secret; clearing it and filling it in again gives a new one.
  await webhook(page).fill("https://lain.example.com/");
  await save(page).click();
  await expect(status(page)).toHaveText("Kebijakan disimpan.");
  await expect(dialog).toHaveCount(0);
  await webhook(page).fill("");
  await save(page).click();
  await expect(status(page)).toHaveText("Kebijakan disimpan.");
  await webhook(page).fill("https://lain.example.com/");
  await save(page).click();
  await expect(field).toHaveValue(/^rahasia-uji-\d+$/);
  expect(await field.inputValue()).not.toBe(secret);
});

test("refused values show at their field and nothing typed is lost (BR-50)", async ({ page, request }) => {
  await open(page, request);
  await webhook(page).fill("https://ci.example.com/ceteris");
  for (const [typed, message] of [
    ["banyak", "Tulis angka, misalnya 0,02."],
    ["0,001", "Minimal 0,01."],
    ["2", "Maksimal 1."],
  ]) {
    await threshold(page).fill(typed);
    await save(page).click();
    await expect(page.locator("#ambang-galat")).toHaveText(message);
    await expect(threshold(page)).toHaveAttribute("aria-invalid", "true");
  }
  await threshold(page).fill("0.02"); // a decimal point works too
  for (const [typed, message] of [
    ["http://ci.example.com/", "webhook harus https (http hanya untuk localhost)"],
    ["https://10.0.0.5/", "webhook tidak boleh mengarah ke alamat lokal atau privat"],
  ]) {
    await webhook(page).fill(typed);
    await save(page).click();
    await expect(page.locator("#webhook-galat")).toHaveText(message);
    await expect(page.locator("#ambang-galat")).toHaveCount(0);
  }
  await expect(threshold(page)).toHaveValue("0.02");
  await expect(status(page)).toHaveText("");
});

test("a save without an answer keeps the form; a slow one ignores edits", async ({ page, request }) => {
  await open(page, request, POLICY, { failGateSaves: 1 });
  await threshold(page).fill("0,03");
  await save(page).click();
  await expect(page.getByText("Tidak dapat menghubungi server Ceteris.")).toBeVisible();
  await expect(threshold(page)).toHaveValue("0,03");

  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/gate-policy", async (route) => {
    await held;
    await route.continue();
  });
  await save(page).click();
  await expect(save(page)).toHaveAttribute("aria-busy", "true");
  await threshold(page).pressSequentially("9");
  await expect(threshold(page)).toHaveValue("0,03");
  release();
  await expect(status(page)).toHaveText("Kebijakan disimpan.");
  await expect(page.getByText("Tidak dapat menghubungi server Ceteris.")).toHaveCount(0);
});

test("a viewer reads the policy without a form (BR-74)", async ({ page, request }) => {
  const datasetId = await open(page, request, POLICY, { role: "viewer" });
  const facts = page.getByTestId("kebijakan-baca");
  await expect(facts).toContainText("0,025");
  await expect(facts).toContainText("block: pipeline berhenti");
  await expect(facts).toContainText("https://ci.example.com/ceteris");
  await expect(facts).toContainText("block, error");
  await expect(page.getByTestId("formulir-kebijakan")).toHaveCount(0);
  await page.goto(`/dataset/${datasetId}`);
  await expect(page.getByRole("link", { name: "Kebijakan gate" })).toBeVisible();
});

test("an unknown dataset and a failed read each say so", async ({ page, request }) => {
  await open(page, request, undefined, { failGateReads: 1 });
  await expect(page.getByText("Kode galat: internal")).toBeVisible();
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(page.getByTestId("formulir-kebijakan")).toBeVisible();
  await page.goto("/dataset/ds_tidak_ada/kebijakan-gate");
  await expect(page.getByText("Dataset tidak ditemukan")).toBeVisible();
});

for (const width of [390, 1280]) {
  for (const dark of [false, true]) {
    test(`13 kebijakan gate at ${width}px, ${dark ? "gelap" : "terang"}: axe and no sideways scroll`, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((value) => localStorage.setItem("ceteris-theme", value), dark ? "dark" : "light");
      const check = async () => {
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target.join(" "))])).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      };
      await open(page, request);
      await threshold(page).fill("0,001");
      await save(page).click();
      await expect(page.locator("#ambang-galat")).toBeVisible();
      await check();
      await threshold(page).fill("");
      await webhook(page).fill(`https://ci.example.com/${"alamat-panjang-".repeat(12)}`);
      await save(page).click();
      await expect(page.getByTestId("dialog-rahasia")).toBeVisible();
      await page.waitForTimeout(400); // open animation
      await check();
      await controlMock(request, { role: "viewer" });
      await page.reload();
      await expect(page.getByTestId("kebijakan-baca")).toBeVisible();
      await check();
    });
  }
}
