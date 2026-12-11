/**
 * Automated accessibility check with axe per screen (ui-design.md 7, 8), in light and dark mode.
 * WCAG 2.1 A and AA rules; contrast covers W5-A5.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { addScan, controlMock, finishScan, login, MOCK_API, resetMock, seedScan } from "./helpers";

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
  }));
}

async function setDark(page: Page, dark: boolean) {
  await page.evaluate((value) => {
    localStorage.setItem("ceteris-theme", value ? "dark" : "light");
  }, dark);
  await page.reload();
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

for (const dark of [false, true]) {
  const mode = dark ? "gelap" : "terang";

  test(`00 masuk (${mode})`, async ({ page }) => {
    await page.goto("/masuk?sesi=habis&lanjut=%2F");
    await setDark(page, dark);
    expect(await axe(page)).toEqual([]);
  });

  test(`01 unggah (${mode})`, async ({ page }) => {
    await login(page);
    await page.goto("/");
    await setDark(page, dark);
    await page.getByLabel("Berkas data").setInputFiles({ name: "x.xlsx", mimeType: "text/plain", buffer: Buffer.from("x") });
    expect(await axe(page)).toEqual([]);
  });

  test(`02 status, input contract rejected (${mode})`, async ({ page, request }) => {
    const { scanId } = await seedScan(request, "data-tolak");
    await finishScan(request, scanId);
    await login(page);
    await page.goto(`/scan/${scanId}`);
    await setDark(page, dark);
    await expect(page.getByText("Data ditolak kontrak input")).toBeVisible({ timeout: 15_000 });
    expect(await axe(page)).toEqual([]);
  });

  test(`03 laporan, tidak yakin (${mode})`, async ({ page, request }) => {
    const { scanId } = await seedScan(request, "data-ragu");
    await finishScan(request, scanId);
    await login(page);
    await page.goto(`/scan/${scanId}`);
    await setDark(page, dark);
    await expect(page.getByTestId("laporan")).toBeVisible({ timeout: 15_000 });
    expect(await axe(page)).toEqual([]);
  });

  test(`03 laporan, effort dan simulasi (${mode})`, async ({ page, request }) => {
    const { scanId } = await seedScan(request, "churn");
    await finishScan(request, scanId);
    await login(page);
    await page.goto(`/scan/${scanId}`);
    await setDark(page, dark);
    await expect(page.getByTestId("tabel-temuan").locator("thead")).toContainText("Perkiraan effort", { timeout: 15_000 });
    expect(await axe(page)).toEqual([]);
    await page.getByRole("tab", { name: "Simulasi" }).click();
    await page.getByRole("slider", { name: "Missing, bagian diperbaiki" }).focus();
    await page.keyboard.press("End");
    await page.getByRole("button", { name: "Jalankan simulasi" }).click();
    await expect(page.getByTestId("kartu-simulasi")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test(`04 daftar scan (${mode})`, async ({ page, request }) => {
    const { scanId, datasetId } = await seedScan(request, "churn");
    await finishScan(request, scanId);
    await login(page);
    await page.goto(`/dataset/${datasetId}`);
    await setDark(page, dark);
    await expect(page.getByTestId("tabel-scan")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test(`04 histori dataset (${mode})`, async ({ page, request }) => {
    // Phase 15: comparison, OOD flag, two model versions and trend G3 (4.5, 5).
    const { scanId, datasetId } = await seedScan(request, "churn");
    await finishScan(request, scanId);
    await addScan(request, datasetId);
    await controlMock(request, { modelVersion: "learned-2026.12", scenario: "ood" });
    await addScan(request, datasetId);
    await addScan(request, datasetId);
    await login(page);
    await page.goto(`/dataset/${datasetId}`);
    await setDark(page, dark);
    await expect(page.getByTestId("kartu-sebelumnya")).toBeVisible();
    await expect(page.locator("[data-slot=ceteris-chart][data-state=ready] svg")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test(`06 token API dengan dialog token (${mode})`, async ({ page, request }) => {
    const headers = { authorization: "Bearer ctr_mock-session-token" };
    await request.post(`${MOCK_API}/v1/auth/login`, { data: { email: "uji@example.com", password: "kata-sandi-uji-12" } });
    await request.post(`${MOCK_API}/v1/tokens`, { headers, data: { name: "notebook" } });
    await login(page);
    await page.goto("/token");
    await setDark(page, dark);
    await expect(page.getByTestId("tabel-token")).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.getByRole("button", { name: "Buat token" }).first().click();
    await page.getByLabel("Nama token").fill("CI");
    await page.getByRole("button", { name: "Buat" }).click();
    await expect(page.getByTestId("teks-token")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test(`07–09 deret waktu (${mode})`, async ({ page }) => {
    // Phase 20 (ui-design.md 4.10–4.12): upload form with preview, assessment, catalogue.
    await login(page);
    await page.goto("/deret-waktu/unggah");
    await setDark(page, dark);
    await page.getByLabel("Berkas observasi").setInputFiles({ name: "observations-page-1.csv", mimeType: "text/csv", buffer: Buffer.from("x\n") });
    await expect(page.getByTestId("pratinjau-seri")).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.getByLabel("ID dataset di sumber").fill("swzg1g8k");
    await page.getByRole("button", { name: "Tanggal data Pilih tanggal" }).click();
    expect(await axe(page)).toEqual([]);
    await page.getByRole("grid").getByRole("button").filter({ hasText: /^1$/ }).first().click();
    await page.getByRole("button", { name: "Unggah dan nilai" }).click();
    await expect(page.getByTestId("tabel-seri")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: /sint-ekspor/ }).click();
    expect(await axe(page)).toEqual([]);
    await page.goto("/deret-waktu");
    await expect(page.getByTestId("tabel-katalog")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test(`07–08 deret waktu, galat dan tidak ditemukan (${mode})`, async ({ page, request }) => {
    // G10: the failure and not-found states (ui-design.md 3.2) are checked too.
    await login(page);
    await page.goto("/deret-waktu/tidak-ada");
    await setDark(page, dark);
    await expect(page.getByText("Dataset belum pernah diunggah")).toBeVisible();
    expect(await axe(page)).toEqual([]);
    // `setDark` reloads the page, so the one-shot 500 is armed after it.
    await controlMock(request, { tsFailCatalog: 1 });
    await page.goto("/deret-waktu");
    await expect(page.getByText("Kode galat")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test(`03 dialog hapus scan (${mode})`, async ({ page, request }) => {
    const { scanId } = await seedScan(request, "churn");
    await finishScan(request, scanId);
    await login(page);
    await page.goto(`/scan/${scanId}`);
    await setDark(page, dark);
    await expect(page.getByTestId("laporan")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Hapus scan" }).click();
    await expect(page.getByTestId("dialog-hapus")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });
}

test("05 ekspor HTML", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-bocor");
  await finishScan(request, scanId);
  await login(page);
  const html = await (await page.request.get(`/scan/${scanId}/ekspor`)).text();
  await page.setContent(html);
  expect(await axe(page)).toEqual([]);
});
