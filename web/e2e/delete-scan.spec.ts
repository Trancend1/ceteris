/**
 * "Hapus scan" (ui-design.md 4.8, K-20, K-21; ADR 0032): confirmation with `AlertDialog`, cancel,
 * delete from the report (03) and from the status screen (02, running scan), the one-time note on
 * screen 04, and a dataset left without scans still opening with its empty state.
 */
import { expect, test } from "@playwright/test";

import { addScan, finishScan, login, resetMock, seedScan } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test("delete from the report: confirm, cancel, delete, note on the history", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  const other = await addScan(request, datasetId);
  await login(page);
  await page.goto(`/scan/${other}`);
  await expect(page.getByTestId("laporan")).toBeVisible({ timeout: 15_000 });

  await page.getByRole("button", { name: "Hapus scan" }).click();
  const confirm = page.getByTestId("dialog-hapus");
  await expect(confirm.getByRole("heading")).toHaveText("Hapus scan ini?");
  await expect(confirm.getByText("Ringkasan hasilnya tetap tersimpan untuk audit.", { exact: false })).toBeVisible();
  await expect(confirm.getByText("Scan yang sedang berjalan dihentikan.", { exact: false })).toHaveCount(0);
  await expect(confirm.getByRole("button", { name: "Batal" })).toBeFocused();
  await confirm.getByRole("button", { name: "Batal" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(page.getByTestId("laporan")).toBeVisible();

  await page.getByRole("button", { name: "Hapus scan" }).click();
  await page.getByTestId("dialog-hapus").getByRole("button", { name: "Hapus scan" }).click();
  await expect(page).toHaveURL(new RegExp(`/dataset/${datasetId}$`));
  await expect(page.getByTestId("scan-dihapus")).toHaveText("Scan dihapus.");
  const table = page.getByTestId("tabel-scan");
  await expect(table.getByRole("link")).toHaveCount(1);
  await expect(table.locator(`a[href="/scan/${other}"]`)).toHaveCount(0);

  // The note is shown once: a reload does not bring it back.
  await page.reload();
  await expect(page.getByTestId("scan-dihapus")).toHaveCount(0);
});

test("delete a running scan from the status screen; the dataset is left without scans", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "data-lambat");
  await login(page);
  await page.goto(`/scan/${scanId}`);
  await expect(page.getByText("Sedang dipindai")).toBeVisible({ timeout: 15_000 });

  await page.getByRole("button", { name: "Hapus scan" }).click();
  const confirm = page.getByTestId("dialog-hapus");
  await expect(confirm.getByText("Scan yang sedang berjalan dihentikan.", { exact: false })).toBeVisible();
  await confirm.getByRole("button", { name: "Hapus scan" }).click();

  await expect(page).toHaveURL(new RegExp(`/dataset/${datasetId}$`));
  await expect(page.getByTestId("scan-dihapus")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Daftar scan · data-lambat");
  await expect(page.getByText("Belum ada scan untuk dataset ini")).toBeVisible();
  await expect(page.getByRole("link", { name: "Scan baru untuk dataset ini" }).last()).toHaveAttribute(
    "href",
    `/?dataset=${datasetId}`,
  );
});

test("a scan already deleted elsewhere still lands on the history", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await login(page);
  await page.goto(`/scan/${scanId}`);
  await expect(page.getByTestId("laporan")).toBeVisible({ timeout: 15_000 });
  await request.delete(`http://127.0.0.1:${process.env.MOCK_API_PORT ?? 3199}/v1/scans/${scanId}`, {
    headers: { authorization: "Bearer ctr_mock-session-token" },
  });

  await page.getByRole("button", { name: "Hapus scan" }).click();
  await page.getByTestId("dialog-hapus").getByRole("button", { name: "Hapus scan" }).click();
  await expect(page).toHaveURL(new RegExp(`/dataset/${datasetId}$`));
  await expect(page.getByTestId("scan-dihapus")).toBeVisible();
});
