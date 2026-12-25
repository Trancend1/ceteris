/**
 * HTML export (ui-design.md 4.6, 8): a single file without scripts or network resources, with the
 * same numbers, condition sentence, experimental band and findings table as screen 03.
 */
import { expect, test } from "@playwright/test";

import { controlMock, finishScan, login, resetMock, seedScan } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test("export is a self-contained attachment matching screen 03", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await login(page);
  const response = await page.request.get(`/scan/${scanId}/ekspor`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-disposition"]).toBe(`attachment; filename="ceteris-${scanId}.html"`);
  const html = await response.text();

  expect(html).not.toMatch(/<script/i);
  expect(html).not.toMatch(/\s(src|href)="(https?:)?\/\//i);
  expect(html).not.toMatch(/@import|url\(/i);
  expect(html).toContain('<html lang="id">');
  expect(html).toContain("<h1>churn</h1>");
  expect(html).toContain("Eksperimental: interval dan status belum dibuka sebagai klaim");
  expect(html).toContain("+0,031");
  expect(html).toContain("[+0,012; +0,050]");
  expect(html).toContain("dibanding model yang dilatih pada versi bersih dan dievaluasi pada data bersih");
  expect(html).toContain("Tanpa flag OOD");
  expect(html).toContain("Urutan menurut potensi pemulihan ideal (eksploratif, KL-06).");
  expect(html).toContain("Potensi pemulihan ideal tidak ditampilkan (BR-45).");
  expect(html).toMatch(/Diekspor \d{2}\/\d{2}\/\d{4} \d{2}\.\d{2} UTC\+7/);
  expect(html).not.toContain("Apakah laporan ini mengubah keputusan Anda?");

  // Explanation (Phase 24, 4.6), but never the column profile table.
  expect(html).toContain("Mengapa hasilnya begini");
  expect(html).toContain("Seluruh interval 90% [+0,012; +0,050] berada di atas ambang T 0,010.");
  expect(html).toContain("<code>pendapatan</code> (16,7%)");
  expect(html).not.toContain("Simpangan baku");

  // Same order as the API (BR-43), no total (BR-42).
  const order = [...html.matchAll(/<tr><td>([^<]+)<\/td>/g)].map((m) => m[1]);
  expect(order).toEqual(["Label noise", "Missing", "Duplikat eksak"]);

  // G1 rendered by ECharts as inline SVG with a text equivalent.
  expect(html).toMatch(/<svg[^>]*role="img"[^>]*aria-labelledby="g1-title g1-desc"/);
  expect(html).toContain('<desc id="g1-desc">Interval ΔAUC 90% [+0,012; +0,050], ambang T 0,010');

  // The file renders on its own (no network) and keeps the condition next to ΔAUC.
  await page.setContent(html);
  await expect(page.getByTestId("kalimat-kondisi")).toBeVisible();
  await expect(page.getByRole("img", { name: /Interval ΔAUC terhadap ambang/ })).toBeVisible();
});

test("the export still downloads when the explanation fails", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await login(page);
  await controlMock(request, { failExplanation: 1 });
  const response = await page.request.get(`/scan/${scanId}/ekspor`);
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("Penjelasan hasil tidak bisa dimuat saat ekspor.");
});

test("tidak_yakin export shows the range without a point", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-ragu");
  await finishScan(request, scanId);
  await login(page);
  const html = await (await page.request.get(`/scan/${scanId}/ekspor`)).text();
  expect(html).toContain("+0,006 s.d. +0,056");
  expect(html).toContain("Tanpa titik estimasi (BR-33)");
  expect(html).toContain("tanpa titik estimasi");
});

test("a scan that is not done or does not exist gets a short error page, not a file", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-lambat");
  await login(page);
  const notReady = await page.request.get(`/scan/${scanId}/ekspor`);
  expect(notReady.status()).toBe(409);
  expect(notReady.headers()["content-disposition"]).toBeUndefined();
  expect(await notReady.text()).toContain("Scan belum selesai.");

  const missing = await page.request.get("/scan/scn_tidak_ada/ekspor");
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain("Data yang diminta tidak ditemukan.");
});

test("without a session the export goes to login", async ({ page }) => {
  const response = await page.request.get("/scan/scn_x/ekspor", { maxRedirects: 0 });
  expect([302, 307]).toContain(response.status());
  expect(response.headers().location).toContain("/masuk?lanjut=%2Fscan%2Fscn_x%2Fekspor");
});
