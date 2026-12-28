/**
 * Screen 03, Phase 21 (ui-design.md 4.4; F-L08, F-L07): effort column and server-side filter
 * (BR-43, BR-46), and the what-if simulation (BR-41, BR-44, BR-47). Mock numbers are illustrations.
 */
import { expect, test, type Page } from "@playwright/test";

import { controlMock, finishScan, login, resetMock, seedScan } from "./helpers";

async function openReport(page: Page, request: Parameters<typeof seedScan>[0], name = "churn") {
  const { scanId } = await seedScan(request, name);
  await finishScan(request, scanId);
  await login(page);
  await page.goto(`/scan/${scanId}`);
  await expect(page.getByTestId("laporan")).toBeVisible({ timeout: 15_000 });
  return scanId;
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test("findings show effort in report order and the filter is applied by the server (BR-43, BR-46)", async ({
  page,
  request,
}) => {
  await openReport(page, request);
  const table = page.getByTestId("tabel-temuan");
  await expect(table.locator("thead")).toContainText("Perkiraan effort");
  await expect(table.locator("tbody tr td:first-child")).toHaveText(["Label noise", "Missing", "Duplikat eksak"]);
  await expect(table.locator("tbody tr td:nth-child(5)")).toHaveText(["Tinggi", "Sedang", "Rendah"]);
  await expect(page.getByText("Perkiraan effort adalah perkiraan umum per jenis temuan, bukan hasil scan (BR-46).")).toBeVisible();

  const filter = page.getByRole("toolbar", { name: "Saring menurut perkiraan effort" });
  const request1 = page.waitForRequest((r) => r.url().includes("/priorities") && r.url().includes("effort=rendah"));
  await filter.getByRole("button", { name: "Rendah" }).click();
  await request1;
  await expect(filter.getByRole("button", { name: "Rendah" })).toHaveAttribute("aria-pressed", "true");
  await expect(table.locator("tbody tr td:first-child")).toHaveText(["Duplikat eksak"]);
  await filter.getByRole("button", { name: "Tinggi" }).click();
  // Order stays the report's order, never re-sorted by effort.
  await expect(table.locator("tbody tr td:first-child")).toHaveText(["Label noise", "Duplikat eksak"]);
});

test("if priorities fail the report's findings stay without the effort column", async ({ page, request }) => {
  await controlMock(request, { failPriorities: 5 });
  await openReport(page, request);
  await expect(page.getByText("Perkiraan effort tidak bisa dimuat. Tabel temuan tetap dari laporan scan.")).toBeVisible();
  const table = page.getByTestId("tabel-temuan");
  await expect(table.locator("tbody tr")).toHaveCount(3);
  await expect(table.locator("thead")).not.toContainText("Perkiraan effort");
});

test("simulation runs from sliders and shows the scan and the simulation side by side (BR-44, BR-47)", async ({
  page,
  request,
}) => {
  await openReport(page, request);
  await page.getByRole("tab", { name: "Simulasi" }).click();
  const panel = page.getByTestId("simulasi");
  await expect(panel).toContainText("bukan hasil perbaikan data yang sebenarnya");
  const run = panel.getByRole("button", { name: "Jalankan simulasi" });
  await expect(run).toBeDisabled();

  const slider = panel.getByRole("slider", { name: "Label noise, bagian diperbaiki" });
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "50");
  await expect(panel.locator("output").first()).toHaveText("50%");

  const sent = page.waitForRequest((r) => r.url().includes("/simulate") && r.method() === "POST");
  await run.click();
  const body = (await sent).postDataJSON();
  expect(body).toEqual({ fixes: [{ issue_type: "label_noise", fraction: 0.5 }] });

  await expect(page.getByRole("heading", { name: "Hasil simulasi" })).toBeFocused();
  const baseline = panel.getByTestId("kartu-baseline");
  const simulated = panel.getByTestId("kartu-simulasi");
  await expect(baseline).toContainText("+0,031");
  await expect(baseline).toContainText("Material");
  // Mock result: interval [+0,002; +0,040] crosses T, so the card shows the range only (BR-33).
  await expect(simulated).toContainText("+0,002 s.d. +0,040");
  await expect(simulated).toContainText("Tanpa titik estimasi (BR-33)");
  await expect(simulated).toContainText("Tidak yakin");
  await expect(simulated).toContainText("Simulasi");
  for (const card of [baseline, simulated]) {
    await expect(card).toContainText("dibanding model yang dilatih pada versi bersih");
  }
  await expect(panel).toContainText("Label noise 50%");
  await expect(panel.getByText(/naik .* jika diperbaiki/i)).toHaveCount(0);
});

test("simulation errors use the catalogue text", async ({ page, request }) => {
  await controlMock(request, { simulateError: "model_unavailable" });
  await openReport(page, request);
  await page.getByRole("tab", { name: "Simulasi" }).click();
  const panel = page.getByTestId("simulasi");
  await panel.getByRole("slider", { name: "Missing, bagian diperbaiki" }).focus();
  await page.keyboard.press("End");
  await panel.getByRole("button", { name: "Jalankan simulasi" }).click();
  await expect(panel).toContainText("Model versi scan ini tidak bisa dimuat");
  await expect(panel.getByTestId("kartu-simulasi")).toHaveCount(0);
});

test("a scan without findings has no simulation tab", async ({ page, request }) => {
  await openReport(page, request, "data-bersih");
  await expect(page.getByRole("tab", { name: "Simulasi" })).toHaveCount(0);
});

test("at 390 px the effort shows on cards and sliders stay usable", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openReport(page, request);
  await expect(page.getByTestId("kartu-temuan").locator("li").first()).toContainText("Perkiraan effort");
  await page.getByRole("tab", { name: "Simulasi" }).click();
  const slider = page.getByRole("slider", { name: "Missing, bagian diperbaiki" });
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "25");
});

test("a failed filtered request falls back to the report's findings, never stale filtered rows", async ({
  page,
  request,
}) => {
  await openReport(page, request);
  await controlMock(request, { failPriorities: 1 });
  const filter = page.getByRole("toolbar", { name: "Saring menurut perkiraan effort" });
  await filter.getByRole("button", { name: "Rendah" }).click();
  await expect(page.getByText("Perkiraan effort tidak bisa dimuat. Tabel temuan tetap dari laporan scan.")).toBeVisible();
  const table = page.getByTestId("tabel-temuan");
  await expect(table.locator("tbody tr")).toHaveCount(3);
  await expect(table.locator("thead")).not.toContainText("Perkiraan effort");
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(table.locator("thead")).toContainText("Perkiraan effort");
});
