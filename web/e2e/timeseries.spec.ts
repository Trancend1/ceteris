/**
 * Screens 07–09 (ui-design.md 4.9–4.12, Phase 20): upload series → assessment → catalogue, with the
 * mock `/v1` API. Values are illustrative (Contoh 6). Texts never name the source system (K5).
 */
import { expect, test } from "@playwright/test";

import { controlMock, login, resetMock } from "./helpers";

const page1 = { name: "observations-page-1.csv", mimeType: "text/csv", buffer: Buffer.from("observation_id\n1\n") };
const page2 = { name: "observations-page-2.csv", mimeType: "text/csv", buffer: Buffer.from("observation_id\n2\n") };

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

async function chooseDate(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Tanggal data Pilih tanggal" }).click();
  await page.getByRole("grid").getByRole("button").filter({ hasText: /^1$/ }).first().click();
}

/** Upload one page for `dataset` and wait until screen 08 shows the assessed series. */
async function uploadDone(
  page: import("@playwright/test").Page,
  dataset: string,
  { lag = "30" as string | null, coverage = true } = {},
) {
  await page.goto("/deret-waktu/unggah");
  await page.getByLabel("Berkas observasi").setInputFiles([page1]);
  await expect(page.locator("[data-testid=pratinjau-seri]:visible, [data-testid=kartu-pratinjau]:visible")).toBeVisible();
  await page.getByLabel("ID dataset di sumber").fill(dataset);
  await chooseDate(page);
  if (lag !== null) await page.getByLabel("Jeda rilis dalam hari (opsional)").fill(lag);
  if (coverage) await page.getByRole("checkbox", { name: "Unggahan ini memuat observasi terbaru setiap seri" }).check();
  await page.getByRole("button", { name: "Unggah dan nilai" }).click();
  await expect(page.getByTestId("ringkasan-tingkat")).toBeVisible();
  await expect(page.getByTestId("unggahan-berjalan")).toHaveCount(0, { timeout: 20_000 });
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

// --- G10 audit scenarios ---

test("a server error on the catalogue is shown with its code, not as a network failure", async ({ page, request }) => {
  await controlMock(request, { tsFailCatalog: 1 });
  await login(page);
  await page.goto("/deret-waktu");
  const alert = page.getByRole("alert").filter({ hasText: "Kode galat" });
  await expect(alert).toContainText("internal");
  await expect(alert).toContainText("HTTP 500");
  await alert.getByRole("button", { name: "Coba lagi" }).click();
  await expect(page.getByText("Belum ada dataset yang dinilai")).toBeVisible();
});

test("a server error on the dataset view keeps its code and can be retried", async ({ page, request }) => {
  await login(page);
  await uploadDone(page, "swzg1g8k");
  await controlMock(request, { tsFailDetail: 1 });
  await page.goto("/deret-waktu/swzg1g8k");
  await expect(page.getByRole("alert").filter({ hasText: "Kode galat" })).toContainText("HTTP 500");
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(page.getByTestId("tabel-seri")).toBeVisible();
});

test("without a source link template the source button is hidden", async ({ page, request }) => {
  await controlMock(request, { tsSourceUrl: false });
  await login(page);
  await uploadDone(page, "tanpa-tautan");
  await expect(page.getByRole("link", { name: /Buka di sumber/ })).toHaveCount(0);
});

test("a series without a unit is assessed, shown as 'Tanpa satuan' and carries the signal (G10-26)", async ({ page, request }) => {
  await controlMock(request, { tsUnitMissing: true });
  await login(page);
  await uploadDone(page, "tanpa-satuan");
  await expect(page.locator("[data-testid=tabel-seri]:visible, [data-testid=kartu-seri]:visible").first()).toContainText("Tanpa satuan");
  await page.getByRole("button", { name: /sint-pdb/ }).click();
  await expect(page.getByText("Satuan kosong di berkas ekspor, sehingga pencilan antarwilayah tidak dinilai.")).toBeVisible();
});

test("a series with a fixed step shows it next to the frequency (G10-27)", async ({ page, request }) => {
  await controlMock(request, { tsPeriodStep: 2 });
  await login(page);
  await uploadDone(page, "jarak-tetap");
  await expect(page.locator("[data-testid=tabel-seri]:visible, [data-testid=kartu-seri]:visible").first()).toContainText(
    "Kuartalan, tiap 2 kuartal",
  );
});

test("without release lag and coverage, freshness is not assessed and both inputs are named", async ({ page }) => {
  await login(page);
  await uploadDone(page, "tanpa-jeda", { lag: null, coverage: false });
  await page.getByRole("button", { name: /sint-harga/ }).click();
  const reasons = page.getByTestId("alasan-seri");
  await expect(reasons).toContainText("Jeda rilis tidak diisi");
  await expect(reasons).toContainText("tidak dinyatakan memuat observasi terbaru");
  await expect(page.getByTestId("tabel-seri")).not.toContainText("Terlambat");
});

test("a dataset ID that hides a Ceteris page is refused before upload", async ({ page }) => {
  await login(page);
  await page.goto("/deret-waktu/unggah");
  await page.getByLabel("ID dataset di sumber").fill("unggah");
  await expect(page.getByText("ID ini dipakai halaman Ceteris")).toBeVisible();
  await expect(page.getByLabel("ID dataset di sumber")).toHaveAttribute("aria-invalid", "true");
});

test("a preview over the limit is skipped and the upload still goes through", async ({ page, request }) => {
  await controlMock(request, { tsPreviewTooLarge: true });
  await login(page);
  await page.goto("/deret-waktu/unggah");
  await page.getByLabel("Berkas observasi").setInputFiles([page1]);
  await expect(page.getByTestId("pratinjau-dilewati")).toBeVisible();
  await page.getByLabel("ID dataset di sumber").fill("besar");
  await chooseDate(page);
  await page.getByRole("button", { name: "Unggah dan nilai" }).click();
  await expect(page).toHaveURL(/\/deret-waktu\/besar\?unggahan=asm_/);
});

test("a down assessment queue shows its own message", async ({ page, request }) => {
  await controlMock(request, { tsQueueDown: 1 });
  await login(page);
  await page.goto("/deret-waktu/unggah");
  await page.getByLabel("Berkas observasi").setInputFiles([page1]);
  await expect(page.getByTestId("pratinjau-seri")).toBeVisible();
  await page.getByLabel("ID dataset di sumber").fill("antre");
  await chooseDate(page);
  await page.getByRole("button", { name: "Unggah dan nilai" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Antrean penilaian sedang tidak tersedia" })).toContainText("unavailable");
});

test("at 390 px series are cards and the uploaded period range is shown", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await uploadDone(page, "seluler");
  await expect(page.getByTestId("kartu-seri")).toBeVisible();
  await expect(page.getByTestId("tabel-seri")).toBeHidden();
  await page.getByRole("button", { name: /sint-ekspor/ }).click();
  await expect(page.getByTestId("alasan-seri")).toContainText("2022-Q1 – 2024-Q4");
  await expect(page.getByTestId("alasan-seri")).toContainText("ts-0.2");
});

test("finishing an upload is announced in a live region", async ({ page }) => {
  await login(page);
  await uploadDone(page, "umumkan");
  await expect(page.getByTestId("status-unggahan")).toHaveText("Penilaian unggahan selesai. Hasil di bawah sudah diperbarui.");
});

test("a catalogue page past the end says so and links to the first page", async ({ page }) => {
  await login(page);
  await uploadDone(page, "halaman");
  await page.goto("/deret-waktu?halaman=5");
  await expect(page.getByText("Halaman ini kosong")).toBeVisible();
  await page.getByRole("link", { name: "Halaman pertama" }).click();
  await expect(page.getByTestId("tabel-katalog")).toContainText("halaman");
});
