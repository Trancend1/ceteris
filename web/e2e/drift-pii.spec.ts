/**
 * Phase 25 (F-L24, F-L25; ui-design.md 4.4–4.6): column changes on screen 04 and PII marks on
 * screen 03. The mock returns codes and numbers as the server does (US1.7, US2.4).
 */
import { readFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { addScan, controlMock, finishScan, login, resetMock, seedScan } from "./helpers";

async function openDataset(page: Page, request: APIRequestContext, scans = 2, control: Record<string, unknown> = {}) {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  const ids = [scanId];
  for (let i = 1; i < scans; i += 1) ids.push(await addScan(request, datasetId));
  await controlMock(request, control);
  await login(page);
  await page.goto(`/dataset/${datasetId}`);
  return ids;
}

async function exportHtml(page: Page, scanId: string): Promise<string> {
  const waiting = page.waitForEvent("download");
  await page.evaluate((path) => {
    const a = document.createElement("a");
    a.href = path;
    a.download = "";
    a.click();
  }, `/scan/${scanId}/ekspor`);
  return readFile(await (await waiting).path(), "utf8");
}

async function openColumns(page: Page, request: APIRequestContext) {
  const { scanId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await login(page);
  await page.goto(`/scan/${scanId}`);
  await page.getByRole("tab", { name: "Kolom" }).click();
  await expect(page.getByTestId("tabel-kolom").or(page.getByTestId("kartu-kolom")).filter({ visible: true })).toBeVisible({ timeout: 15_000 });
  return scanId;
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("04 perubahan kolom", () => {
  test("shows the marked columns first and the rest on request", async ({ page, request }) => {
    await openDataset(page, request);
    const section = page.getByTestId("perubahan-kolom");
    const rows = section.getByTestId("tabel-perubahan-kolom").locator("tbody tr");
    await expect(rows).toHaveCount(2);
    await expect(section.getByRole("status")).toHaveText(
      "2 dari 7 kolom ditandai berubah. 3 kolom tidak bisa dinilai sepenuhnya.",
    );
    await expect(section).toContainText("2.000 baris");
    await expect(rows.nth(0)).toContainText("Persen kosong berubah");
    await expect(rows.nth(0)).toContainText("Median bergeser");
    await expect(rows.nth(0)).toContainText("10,0% → 16,0%");
    await expect(rows.nth(0)).toContainText("6 → 9");
    await expect(rows.nth(0)).toContainText("4 – 8 → 5 – 10");
    await expect(rows.nth(1)).toContainText("Kolom baru");
    await expect(rows.nth(1)).toContainText("— → 12");
    await section.getByRole("button", { name: "Tampilkan semua kolom" }).click();
    await expect(rows).toHaveCount(7);
    await expect(rows.nth(2)).toContainText("Sebaran tidak bisa dibandingkan");
    await expect(rows.nth(4)).toContainText("Hanya persen kosong yang dibandingkan");
    await expect(rows.nth(5)).toContainText("Tidak ditandai");
    await expect(section).toContainText("Proporsi antarkategori tidak dibandingkan");
  });

  test("another finished scan can be chosen", async ({ page, request }) => {
    const [first, second, third] = await openDataset(page, request, 3);
    const section = page.getByTestId("perubahan-kolom");
    await expect(section.getByTestId("tabel-perubahan-kolom")).toBeVisible();
    await section.getByRole("combobox", { name: "Bandingkan dengan" }).click();
    await expect(page.getByRole("option")).toHaveCount(2);
    const asked = page.waitForRequest((r) => r.url().includes(`/scans/${third}/drift?against=`));
    await page.getByRole("option").nth(1).click();
    expect((await asked).url()).toContain(`against=${first}`);
    expect((await asked).url()).not.toContain(second);
    await expect(section.getByTestId("tabel-perubahan-kolom")).toBeVisible();
  });

  test("no marked column still tells which ones could not be judged", async ({ page, request }) => {
    await controlMock(request, { drift: "none" });
    await openDataset(page, request);
    const section = page.getByTestId("perubahan-kolom");
    await expect(section.getByRole("status")).toHaveText(
      "Tidak ada kolom yang ditandai berubah. 1 kolom tidak bisa dinilai sepenuhnya.",
    );
    await expect(section.getByTestId("tabel-perubahan-kolom")).toHaveCount(0);
  });

  test("one finished scan has no section; a missing profile is explained", async ({ page, request }) => {
    await openDataset(page, request, 1);
    await expect(page.getByTestId("perbandingan-kosong")).toBeVisible();
    await expect(page.getByTestId("perubahan-kolom")).toHaveCount(0);
    await controlMock(request, { columnProfile: false });
    await openDataset(page, request);
    await expect(page.getByTestId("perubahan-kolom")).toContainText("salah satu scan tidak punya profil kolom");
  });

  test("a failed read keeps the screen and can be retried, also for a viewer", async ({ page, request }) => {
    await openDataset(page, request, 2, { failDrift: 1, role: "viewer" });
    const section = page.getByTestId("perubahan-kolom");
    await section.getByRole("button", { name: "Coba lagi" }).click();
    await expect(section.getByTestId("tabel-perubahan-kolom")).toBeVisible();
    await expect(page.getByTestId("tabel-scan")).toBeVisible();
  });
});

test.describe("03 tanda PII", () => {
  test("marks each column and tells a guess from a match", async ({ page, request }) => {
    await openColumns(page, request);
    await expect(page.getByTestId("ringkasan-pii")).toContainText("2 kolom ditandai mungkin berisi data pribadi");
    const rows = page.getByTestId("tabel-kolom").locator("tbody tr");
    await expect(rows.nth(0).locator("[data-pii]")).toHaveText("NIK");
    await expect(rows.nth(3).locator("[data-pii]")).toHaveText("Dugaan: Alamat");
    await expect(rows.nth(1).locator("[data-pii]")).toHaveCount(0);
  });

  test("a marked number column says why its statistics are missing", async ({ page, request }) => {
    await controlMock(request, { pii: { pendapatan: [{ kind: "phone", basis: "content" }] } });
    await openColumns(page, request);
    const row = page.getByTestId("tabel-kolom").locator("tbody tr").nth(1);
    await expect(row).toContainText("Tidak disimpan karena kolom ditandai PII");
    await expect(row).not.toContainText("18,44");
  });

  test("no mark and not checked are different, and neither says there is no PII", async ({ page, request }) => {
    await controlMock(request, { pii: {} });
    await openColumns(page, request);
    const summary = page.getByTestId("ringkasan-pii");
    await expect(summary).toContainText("Tidak ada pola PII yang dikenali");
    await expect(summary).toContainText("data pribadi lain masih mungkin ada");
    await controlMock(request, { pii: null });
    await openColumns(page, request);
    await expect(summary).toContainText("PII belum diperiksa di scan ini");
  });

  test("the HTML export leaves marked columns out of the explanation (BR-73)", async ({ page, request }) => {
    await controlMock(request, { pii: { pendapatan: [{ kind: "phone", basis: "content" }] } });
    const scanId = await openColumns(page, request);
    await expect(page.getByTestId("kartu-penjelasan")).toContainText("pendapatan");
    const html = await exportHtml(page, scanId);
    expect(html).toContain("jumlah_anak");
    expect(html).toContain("Persen kosong tertinggi");
    expect(html).not.toContain("pendapatan");
    expect(html).not.toContain("Persen pencilan tertinggi");
  });

  test("the HTML export names no column of a scan that was never checked (BR-73)", async ({ page, request }) => {
    await controlMock(request, { pii: null });
    const html = await exportHtml(page, await openColumns(page, request));
    expect(html).toContain("Mengapa hasilnya begini");
    expect(html).not.toContain("jumlah_anak");
    expect(html).not.toContain("Persen kosong tertinggi");
  });
});

for (const [width, dark] of [[390, false], [1280, false], [1280, true]] as const) {
  test(`axe and no sideways scroll at ${width} px${dark ? ", dark" : ""}`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript((value) => localStorage.setItem("ceteris-theme", value ? "dark" : "light"), dark);
    const check = async () => {
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
            .map((a) => a.finished.catch(() => undefined)),
        ),
      );
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) }))).toEqual([]);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(wide).toBeLessThanOrEqual(0);
    };
    await openDataset(page, request);
    await page.getByRole("button", { name: "Tampilkan semua kolom" }).click();
    await expect(page.getByTestId(width < 768 ? "kartu-perubahan-kolom" : "tabel-perubahan-kolom")).toBeVisible();
    await check();
    await openColumns(page, request);
    await expect(page.getByTestId("ringkasan-pii")).toBeVisible();
    await check();
  });
}
