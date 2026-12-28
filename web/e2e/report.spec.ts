/**
 * Screen 03 (ui-design.md 4.4, 6, 8) with the worked examples of business-rules.md section 10 as
 * fixtures (illustration values): Contoh 2 kasus A, B, D, E and Contoh 5 for the findings table.
 */
import { expect, test, type Page } from "@playwright/test";

import { finishScan, login, resetMock, seedScan } from "./helpers";

const CONDITION = "ΔAUC dibanding model yang dilatih pada versi bersih dan dievaluasi pada data bersih.";

async function openReport(page: Page, request: Parameters<typeof seedScan>[0], name: string) {
  const { scanId, datasetId } = await seedScan(request, name);
  await finishScan(request, scanId);
  await login(page);
  await page.goto(`/scan/${scanId}`);
  await expect(page.getByTestId("laporan")).toBeVisible({ timeout: 15_000 });
  return { scanId, datasetId };
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test("Contoh 2 kasus A: material with point, interval, condition and experimental band", async ({ page, request }) => {
  await openReport(page, request, "churn");
  const delta = page.getByTestId("kartu-delta");
  await expect(delta).toContainText("+0,031");
  await expect(delta).toContainText("Interval 90% [+0,012; +0,050]");
  await expect(delta).toContainText(CONDITION);
  await expect(delta.locator("[data-status-value]")).toHaveText("Material");
  await expect(page.getByText("0,010", { exact: true })).toBeVisible();
  await expect(page.getByText("Noise floor estimasi 0,004")).toBeVisible();
  await expect(page.getByTestId("kartu-ood")).toContainText("Tanpa flag OOD");
  await expect(page.getByTestId("kartu-ood")).toContainText("Di bawah ambang");
  await expect(page.getByTestId("pita-eksperimental")).toContainText(
    "Eksperimental: interval dan status belum dibuka sebagai klaim",
  );
  await expect(page.getByText("Seluruh interval 90% berada di atas ambang T. (BR-31)")).toBeVisible();
  // ΔAUC relatif never shows in R1 (KL-08).
  await expect(page.getByText(/relatif/i)).toHaveCount(0);
});

test("Contoh 2 kasus B: tidak_yakin shows a range without a point (BR-33)", async ({ page, request }) => {
  await openReport(page, request, "data-ragu");
  const delta = page.getByTestId("kartu-delta");
  await expect(delta.getByText("+0,006 s.d. +0,056")).toBeVisible();
  await expect(delta).toContainText("Tanpa titik estimasi (BR-33)");
  await expect(delta).not.toContainText("+0,031");
  await expect(delta.locator("[data-status-value]")).toHaveText("Tidak yakin");
  await expect(page.locator("#g1-padanan-teks")).toContainText("tanpa titik estimasi");
  // The full values popover keeps the status from the API.
  await delta.getByRole("button", { name: "Nilai penuh" }).click();
  await expect(page.getByText("Status tetap yang diberikan API.")).toBeVisible();
});

test("Contoh 2 kasus E: high OOD forces the OOD card and tidak_yakin", async ({ page, request }) => {
  await openReport(page, request, "data-ood");
  await expect(page.getByTestId("kartu-ood")).toContainText("OOD tinggi");
  await expect(page.getByTestId("kartu-ood")).toContainText("Skor OOD melewati ambang p95 korpus (BR-65).");
  await expect(page.getByTestId("kartu-delta").locator("[data-status-value]")).toHaveText("Tidak yakin");
});

test("Contoh 2 kasus D: tidak material, no band when not experimental, empty findings", async ({ page, request }) => {
  await openReport(page, request, "data-bersih");
  await expect(page.getByTestId("kartu-delta").locator("[data-status-value]")).toHaveText("Tidak material");
  await expect(page.getByTestId("pita-eksperimental")).toHaveCount(0);
  await expect(page.getByText("Tidak ada temuan yang dilaporkan", { exact: true })).toBeVisible();
});

test("target leakage shows an alert outside the tabs and unknown warnings stay raw", async ({ page, request }) => {
  await openReport(page, request, "data-bocor");
  await expect(page.getByText("Ada fitur yang diduga membocorkan target", { exact: true })).toBeVisible();
  await expect(page.getByText("churn_flag").first()).toBeVisible();
  await page.getByRole("tab", { name: /Peringatan input/ }).click();
  await expect(page.getByText("kode_baru_tak_dikenal: x")).toBeVisible();
  await expect(page.getByText("Kolom ini diduga membocorkan target:")).toBeVisible();
});

test("findings keep API order, show no total, and null shows no number (BR-42, BR-43, BR-45)", async ({ page, request }) => {
  await openReport(page, request, "churn");
  const table = page.getByTestId("tabel-temuan");
  await expect(page.getByText("Urutan menurut potensi pemulihan ideal (eksploratif, KL-06).")).toBeVisible();
  const firstCells = table.locator("tbody tr td:first-child");
  await expect(firstCells).toHaveText(["Label noise", "Missing", "Duplikat eksak"]);
  await expect(table.locator("tbody tr")).toHaveCount(3);
  await expect(table.locator("tbody tr").nth(0)).toContainText("hingga +0,022");
  await expect(table.locator("tbody tr").nth(0)).toContainText("7,0%");
  await expect(table.locator("tbody tr").nth(2)).toContainText("—1");
  await expect(page.getByText("¹ Potensi pemulihan ideal tidak ditampilkan (BR-45).")).toBeVisible();
  await expect(table.getByText(/total|jumlah/i)).toHaveCount(0);
  // Headers are not sort buttons (BR-43).
  await expect(table.locator("thead button:not([aria-label^='Penjelasan'])")).toHaveCount(0);
});

test("every ΔAUC on screen has its interval and condition sentence (BR-06)", async ({ page, request }) => {
  await openReport(page, request, "churn");
  const deltaCard = page.getByTestId("kartu-delta");
  await expect(deltaCard).toContainText("[+0,012; +0,050]");
  await expect(deltaCard).toContainText(CONDITION);
  const chartCard = page.locator("[data-slot=card]").filter({ has: page.locator("#g1-padanan-teks") });
  await expect(chartCard).toContainText("[+0,012; +0,050]");
  await expect(chartCard).toContainText(CONDITION);
  await expect(chartCard.locator("[data-slot=ceteris-chart]")).toHaveAttribute("aria-labelledby", "g1-padanan-teks");
});

test("tabs work with the keyboard and the warning count has screen-reader text", async ({ page, request }) => {
  await openReport(page, request, "churn");
  await expect(page.getByText("1 peringatan")).toBeAttached();
  await page.getByRole("tab", { name: /Temuan/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Simulasi" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Kolom" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: /Peringatan input/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel").getByText("Kolom dikeluarkan karena terdeteksi sebagai kolom ID:")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tabpanel")).toContainText("learned-2026.11");
});

test("one-click answer is saved, focused, and stays answered after reload (K-5)", async ({ page, request }) => {
  await openReport(page, request, "churn");
  const card = page.getByTestId("satu-klik");
  await expect(card).toContainText("Apakah laporan ini mengubah keputusan Anda?");
  await card.getByRole("button", { name: "Ya" }).click();
  await expect(card.getByRole("status")).toHaveText("Terima kasih, jawaban Anda tersimpan.");
  await expect(card.getByRole("status")).toBeFocused();
  await page.reload();
  await expect(page.getByTestId("satu-klik")).toContainText("Terima kasih, jawaban Anda tersimpan.", {
    timeout: 15_000,
  });
  await expect(page.getByTestId("satu-klik").getByRole("button")).toHaveCount(0);
});

test("header actions lead to the scan list, a new scan for the dataset and the export", async ({ page, request }) => {
  const { scanId, datasetId } = await openReport(page, request, "churn");
  await expect(page.getByRole("link", { name: "Ekspor HTML" })).toHaveAttribute("href", `/scan/${scanId}/ekspor`);
  await expect(page.getByRole("link", { name: "Scan baru untuk dataset ini" })).toHaveAttribute(
    "href",
    `/?dataset=${datasetId}`,
  );
  await page.getByRole("link", { name: "Daftar scan" }).last().click();
  await expect(page).toHaveURL(new RegExp(`/dataset/${datasetId}$`));
});

test("a scan that was already done opens without announcement or focus move (Critic F-3)", async ({ page, request }) => {
  await openReport(page, request, "churn");
  await expect(page.getByTestId("pengumuman-scan")).toHaveText("");
  await expect(page.getByRole("heading", { level: 1 })).not.toBeFocused();
  // Section headings exist under the h1 (Critic F-5).
  await expect(page.getByRole("heading", { level: 2, name: "Ringkasan" })).toBeAttached();
  await expect(page.getByRole("heading", { level: 2, name: "Interval ΔAUC terhadap ambang" })).toBeVisible();
  // No `download` attribute, so the route's error pages render in the tab (Critic F-1).
  await expect(page.getByRole("link", { name: "Ekspor HTML" })).not.toHaveAttribute("download");
});

test.describe("390 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("report fits, findings become cards, actions are 44 px icon buttons", async ({ page, request }) => {
    await openReport(page, request, "churn");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByTestId("kartu-temuan").locator("li")).toHaveCount(3);
    await expect(page.getByTestId("kartu-temuan").locator("dl").first()).toBeVisible();
    const exportBox = await page.getByRole("link", { name: "Ekspor HTML" }).boundingBox();
    expect(exportBox?.width).toBeGreaterThanOrEqual(44);
    expect(exportBox?.height).toBeGreaterThanOrEqual(44);
  });
});
