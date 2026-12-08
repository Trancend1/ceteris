/**
 * Screen 04 (ui-design.md 4.5): API order with model-version groups (W4-03, W5-K6), ΔAUC and
 * interval next to the OOD flag (K-18, BR-65), links to every scan, dataset picker, empty state
 * and pagination. History blocks (comparison, G3) are in `history.spec.ts`.
 */
import { expect, test } from "@playwright/test";

import { controlMock, finishScan, login, resetMock, seedScan, MOCK_API } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test("no datasets shows an empty state with the experimental band", async ({ page }) => {
  await login(page);
  await page.goto("/dataset");
  await expect(page.getByText("Belum ada dataset")).toBeVisible();
  await expect(page.getByTestId("pita-eksperimental")).toBeVisible();
  await expect(page.getByRole("link", { name: "Scan baru" }).last()).toHaveAttribute("href", "/");
});

test("rows are grouped by model version in API order, with numbers next to the OOD flag", async ({ page, request }) => {
  const headers = { authorization: "Bearer ctr_mock-session-token" };
  const first = await seedScan(request, "churn");
  await finishScan(request, first.scanId);
  await controlMock(request, { modelVersion: "learned-2026.12" });
  for (let i = 0; i < 2; i += 1) {
    const scan = await (
      await request.post(`${MOCK_API}/v1/scans`, {
        headers,
        multipart: {
          dataset_id: first.datasetId,
          file: { name: "data.csv", mimeType: "text/csv", buffer: Buffer.from("a,class\n1,0\n") },
        },
      })
    ).json();
    if (i === 0) await finishScan(request, scan.id);
  }

  await login(page);
  await page.goto("/dataset");
  await expect(page).toHaveURL(new RegExp(`/dataset/${first.datasetId}$`));
  const table = page.getByTestId("tabel-scan");
  await expect(table.locator("th[scope=rowgroup]")).toHaveText([
    "Tanpa hasil",
    "Model learned-2026.12",
    "Model learned-2026.11",
  ]);
  await expect(page.getByTestId("kalimat-kondisi")).toHaveCount(1);
  // Two finished rows, each with the point and the interval of the `material` fixture (Contoh 2).
  await expect(table.getByText("+0,031", { exact: true })).toHaveCount(2);
  await expect(table.getByText("[+0,012; +0,050]")).toHaveCount(2);
  await expect(table.locator("[data-ood]")).toHaveCount(2);
  await expect(table.getByRole("link", { name: /^Buka laporan scan \d{2}\/\d{2}\/\d{4}/ })).toHaveCount(2);
  await expect(table.getByRole("link", { name: /^Lihat scan scan / })).toHaveCount(1);
  await expect(page.getByTestId("pita-eksperimental")).toBeVisible();
});

test("the dataset picker opens another dataset's list", async ({ page, request }) => {
  const a = await seedScan(request, "churn");
  const b = await seedScan(request, "penjualan");
  await login(page);
  await page.goto(`/dataset/${b.datasetId}`);
  await page.getByLabel("Dataset").click();
  await page.getByRole("option", { name: "churn" }).click();
  await expect(page).toHaveURL(new RegExp(`/dataset/${a.datasetId}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Daftar scan · churn");
});

test("long lists paginate", async ({ page, request }) => {
  const headers = { authorization: "Bearer ctr_mock-session-token" };
  const { datasetId } = await seedScan(request, "churn");
  for (let i = 0; i < 11; i += 1) {
    await request.post(`${MOCK_API}/v1/scans`, {
      headers,
      multipart: {
        dataset_id: datasetId,
        file: { name: "data.csv", mimeType: "text/csv", buffer: Buffer.from("a,class\n1,0\n") },
      },
    });
  }
  await login(page);
  await page.goto(`/dataset/${datasetId}`);
  await expect(page.getByText("Halaman 1 dari 2")).toBeVisible();
  await page.getByRole("button", { name: "Halaman berikutnya" }).click();
  await expect(page.getByText("Halaman 2 dari 2")).toBeVisible();
  await expect(page.getByTestId("tabel-scan").getByRole("link")).toHaveCount(2);
});

test("an unknown dataset shows not found", async ({ page }) => {
  await login(page);
  await page.goto("/dataset/ds_tidak_ada");
  await expect(page.getByText("Dataset tidak ditemukan")).toBeVisible();
});
