/**
 * Screens 07–09 (ui-design.md 4.9–4.12, Phase 20): upload series → assessment → catalogue, with the
 * mock `/v1` API. Values are illustrative (Contoh 6). Texts never name the source system (K5).
 */
import { expect, test } from "@playwright/test";

import { login, resetMock } from "./helpers";

const page1 = { name: "observations-page-1.csv", mimeType: "text/csv", buffer: Buffer.from("observation_id\n1\n") };
const page2 = { name: "observations-page-2.csv", mimeType: "text/csv", buffer: Buffer.from("observation_id\n2\n") };

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

async function chooseDate(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Tanggal data Pilih tanggal" }).click();
  await page.getByRole("grid").getByRole("button").filter({ hasText: /^1$/ }).first().click();
}

test("the sidebar has the Scan and Deret waktu groups", async ({ page }) => {
  await login(page);
  await page.goto("/");
  const sidebar = page.locator("[data-sidebar=sidebar]").first();
  await expect(sidebar.getByText("Deret waktu", { exact: true })).toBeVisible();
  await sidebar.getByRole("link", { name: "Katalog dataset" }).click();
  await expect(page).toHaveURL(/\/deret-waktu$/);
  await expect(page.getByText("Belum ada dataset yang dinilai")).toBeVisible();
});

test("upload → assessment → catalogue", async ({ page }) => {
  await login(page);
  await page.goto("/deret-waktu/unggah");
  await page.getByLabel("Berkas observasi").setInputFiles([page1, page2]);
  const preview = page.getByTestId("pratinjau-seri");
  await expect(preview).toBeVisible();
  await expect(preview.getByRole("row")).toHaveCount(4);
  await expect(page.getByText("3 observasi ganda digabung", { exact: false })).toBeVisible();
  // One series has no readable frequency: the uploader picks it once for the upload.
  await page.getByRole("combobox", { name: "Frekuensi untuk seri yang tidak terbaca" }).click();
  await page.getByRole("option", { name: "Tahunan" }).click();
  await expect(preview.getByText("dari isian Anda")).toBeVisible();

  await page.getByLabel("ID dataset di sumber").fill("swzg1g8k");
  await page.getByLabel("Nama dataset (opsional)").fill("Harga sintetis");
  await chooseDate(page);
  await page.getByLabel("Jeda rilis dalam hari (opsional)").fill("30");
  await page.getByRole("checkbox", { name: "Unggahan ini memuat observasi terbaru setiap seri" }).check();
  await page.getByRole("button", { name: "Unggah dan nilai" }).click();

  await expect(page).toHaveURL(/\/deret-waktu\/swzg1g8k\?unggahan=asm_/);
  await expect(page.getByTestId("tabel-seri")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harga sintetis");
  await expect(page.getByTestId("pita-eksperimental")).toBeVisible();
  await expect(page.getByRole("link", { name: /Buka di sumber/ })).toHaveAttribute("href", "https://sumber.contoh/dataset/swzg1g8k");
  const summary = page.getByTestId("ringkasan-tingkat");
  await expect(summary).toContainText("Perlu ditinjau");
  await page.getByRole("button", { name: /sint-ekspor/ }).click();
  await expect(page.getByTestId("alasan-seri")).toContainText("2024-Q3");
  await expect(page.getByTestId("alasan-seri")).toContainText("9,44");
  await expect(page.getByText("Lonjakan: ditandai bila menyimpang lebih dari 3,5 kali")).toBeVisible();

  await page.goto("/deret-waktu");
  const table = page.getByTestId("tabel-katalog");
  await expect(table).toContainText("Harga sintetis");
  await page.getByLabel("Cari nama atau ID dataset").fill("tidak-ada");
  await page.getByRole("button", { name: "Cari" }).click();
  await expect(page.getByText("Tidak ada dataset yang cocok")).toBeVisible();
  await page.goto("/deret-waktu?tingkat=perlu_ditinjau");
  await table.getByRole("link", { name: /Lihat penilaian/ }).click();
  await expect(page).toHaveURL(/\/deret-waktu\/swzg1g8k$/);
});

test("a file the reader does not recognise is rejected in the preview, with its name", async ({ page }) => {
  await login(page);
  await page.goto("/deret-waktu/unggah");
  await page.getByLabel("Berkas observasi").setInputFiles({ ...page1, name: "tolak.csv" });
  const alert = page.getByTestId("tolak-unggahan");
  await expect(alert).toContainText("Kolom wajib tidak ada di berkas:");
  await expect(alert).toContainText("tolak.csv");
  await expect(page.getByText("Perbaiki berkas yang ditolak lebih dulu.")).toBeVisible();
});

test("a rejected upload shows its reasons on screen 08", async ({ page }) => {
  await login(page);
  await page.goto("/deret-waktu/unggah?dataset=ganda");
  await page.getByLabel("Berkas observasi").setInputFiles({ ...page1, name: "ganda.csv" });
  await expect(page.getByTestId("pratinjau-seri")).toBeVisible();
  await chooseDate(page);
  await page.getByRole("button", { name: "Unggah dan nilai" }).click();
  await expect(page.getByTestId("unggahan-gagal")).toContainText("Dua observasi berbeda untuk periode yang sama", { timeout: 20_000 });
});

test("an unknown dataset shows the not-found state", async ({ page }) => {
  await login(page);
  await page.goto("/deret-waktu/tidak-ada");
  await expect(page.getByText("Dataset belum pernah diunggah")).toBeVisible();
});
