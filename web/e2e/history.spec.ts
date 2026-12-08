/**
 * Screen 04 history (ui-design.md 4.5 and 5 G3, revisi Phase 15; ADR 0031): comparison of the
 * latest finished scan with the previous one for `same_model`, `reestimated`, `unavailable` and
 * no comparison (BR-61, BR-62); no `delta_change` and no direction words (K-16, BR-64); OOD flag
 * next to every interval (K-18, BR-65); trend G3 draws one model version at a time (BR-62) and no
 * point for `tidak_yakin` (BR-33). Numbers are the Contoh 2 fixtures of the mock, as illustration.
 */
import { expect, test, type Page } from "@playwright/test";

import { addScan, controlMock, finishScan, login, resetMock, seedScan } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

/** No direction words and no difference anywhere in the page content (K-16). */
async function expectNoDirection(page: Page) {
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/\b(membaik|memburuk|naik|turun)\b/i);
  expect(text).not.toContain("delta_change");
}

test("one finished scan: no comparison and no trend yet", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await login(page);
  await page.goto(`/dataset/${datasetId}`);
  await expect(page.getByTestId("perbandingan-kosong")).toContainText("Perbandingan muncul setelah dua scan selesai.");
  await expect(page.getByTestId("kartu-tren")).toContainText(
    "Tren muncul setelah dua scan selesai dengan versi model yang sama.",
  );
  await expect(page.getByTestId("kalimat-kondisi")).toHaveCount(1);
});

test("same model: both estimates side by side, status change, no difference shown", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId); // material, +0,031
  await controlMock(request, { scenario: "bersih" });
  await addScan(request, datasetId); // tidak_material, +0,004

  await login(page);
  await page.goto(`/dataset/${datasetId}`);
  await expect(page.getByTestId("perbandingan")).toHaveAttribute("data-basis", "same_model");
  const latest = page.getByTestId("kartu-terbaru");
  const previous = page.getByTestId("kartu-sebelumnya");
  await expect(latest.getByText("+0,004", { exact: true })).toBeVisible();
  await expect(latest.getByText("Interval 90% [0,000; +0,008]")).toBeVisible();
  await expect(latest.locator("[data-ood]")).toHaveText("Di bawah ambang");
  await expect(previous.getByText("+0,031", { exact: true })).toBeVisible();
  await expect(previous.getByText("Kedua scan memakai model learned-2026.11.")).toBeVisible();
  const change = page.getByTestId("kartu-perubahan");
  await expect(change.getByText("Status berubah")).toBeVisible();
  await expect(change.locator("[data-status-value]")).toHaveText(["Material", "Tidak material"]);
  // The point difference +0,004 − +0,031 = −0,027 is never shown (K-16).
  await expect(page.getByText(/0,027/)).toHaveCount(0);
  await expectNoDirection(page);
  await expect(page.getByTestId("kalimat-kondisi")).toHaveCount(1);
});

test("different model: the previous scan is re-estimated and its original report stays", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await controlMock(request, { modelVersion: "learned-2026.12", reestimateScenario: "ragu" });
  await addScan(request, datasetId);

  await login(page);
  await page.goto(`/dataset/${datasetId}`);
  await expect(page.getByTestId("perbandingan")).toHaveAttribute("data-basis", "reestimated");
  const previous = page.getByTestId("kartu-sebelumnya");
  await expect(previous.getByText("Diestimasi ulang", { exact: true })).toBeVisible();
  // Re-estimated as `tidak_yakin`: range only, no point (BR-33).
  await expect(previous.getByText("+0,006 s.d. +0,056")).toBeVisible();
  await expect(previous.getByText("Tanpa titik estimasi (BR-33)")).toBeVisible();
  await expect(
    previous.getByText(
      "Scan ini dibuat dengan model learned-2026.11 dan diestimasi ulang dengan model learned-2026.12 dari profil tersimpan. Laporan aslinya tidak berubah.",
    ),
  ).toBeVisible();
  const original = previous.getByRole("link", { name: /^Buka laporan asli scan / });
  await expect(original).toHaveAttribute("href", `/scan/${scanId}`);
  await expect(page.getByTestId("kartu-perubahan").getByText("Status berubah")).toBeVisible();
  await expectNoDirection(page);
});

test("re-estimation unavailable: an alert with the API note, latest card kept", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await controlMock(request, { modelVersion: "learned-2026.12", reestimate: false });
  await addScan(request, datasetId);

  await login(page);
  await page.goto(`/dataset/${datasetId}`);
  await expect(page.getByTestId("perbandingan")).toHaveAttribute("data-basis", "unavailable");
  await expect(page.getByTestId("kartu-terbaru")).toBeVisible();
  await expect(page.getByTestId("kartu-sebelumnya")).toHaveCount(0);
  await expect(page.getByTestId("kartu-perubahan")).toHaveCount(0);
  await expect(page.getByTestId("perbandingan-tidak-tersedia")).toContainText("profil scan sebelumnya tidak tersimpan");
});

test("OOD on the latest scan: flag next to the interval, no point", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await controlMock(request, { scenario: "ood" });
  await addScan(request, datasetId);

  await login(page);
  await page.goto(`/dataset/${datasetId}`);
  const latest = page.getByTestId("kartu-terbaru");
  await expect(latest.locator("[data-ood]")).toHaveText("OOD tinggi");
  await expect(latest.getByText("Skor OOD melewati ambang p95 korpus (BR-65).")).toBeVisible();
  await expect(latest.getByText("Tanpa titik estimasi (BR-33)")).toBeVisible();
  // The table row of the OOD scan has no point either, only the interval and the flag.
  const firstRow = page.getByTestId("tabel-scan").locator("tbody tr").nth(1);
  await expect(firstRow.getByText("Tanpa titik estimasi")).toHaveCount(1);
  await expect(firstRow.locator("[data-ood]")).toHaveText("OOD tinggi");
});

test("trend G3 draws one model version at a time", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId); // learned-2026.11, material
  await controlMock(request, { scenario: "ragu" });
  await addScan(request, datasetId); // learned-2026.11, tidak_yakin
  await controlMock(request, { modelVersion: "learned-2026.12", scenario: "ood" });
  await addScan(request, datasetId); // learned-2026.12, OOD
  await controlMock(request, { scenario: "material" });
  await addScan(request, datasetId); // learned-2026.12, material

  await login(page);
  await page.goto(`/dataset/${datasetId}`);
  const card = page.getByTestId("kartu-tren");
  const chart = card.locator("[data-slot=ceteris-chart]");
  await expect(chart).toHaveAttribute("data-state", "ready");
  await expect(chart).toHaveAttribute("role", "img");
  await expect(card.getByText(/^2 scan selesai dengan model learned-2026\.12, /)).toBeVisible();
  await expect(chart.locator("text", { hasText: /^OOD$/ })).toHaveCount(1);

  await card.getByTestId("pemilih-versi").click();
  await page.getByRole("option", { name: "Model learned-2026.11" }).click();
  await expect(card.getByText(/^2 scan selesai dengan model learned-2026\.11, /)).toBeVisible();
  await expect(chart.locator("text", { hasText: /^OOD$/ })).toHaveCount(0);
  await expectNoDirection(page);
});

test("trend for a version with one finished scan shows the empty state", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await controlMock(request, { modelVersion: "learned-2026.12" });
  await addScan(request, datasetId);

  await login(page);
  await page.goto(`/dataset/${datasetId}`);
  const card = page.getByTestId("kartu-tren");
  await expect(card.locator("[data-slot=ceteris-chart]")).toHaveAttribute("data-state", "empty");
  await expect(card.getByTestId("pemilih-versi")).toBeVisible();
});
