/**
 * Screens 00–02 (ui-design.md 4.1–4.3, 8): login → upload → status, input-contract rejection on
 * screen 02, retry without duplicate datasets (C-7), session expiry, 390 px and keyboard use.
 */
import { expect, test } from "@playwright/test";

import { controlMock, CSV, login, mockState, resetMock, seedScan } from "./helpers";

/** shadcn `Alert` with role=alert (excludes the Next.js route announcer). */
const ALERT = '[data-slot="alert"][role="alert"]';

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test("an app screen without a session goes to /masuk and comes back after login", async ({ page }) => {
  await page.goto("/scan/scn_x?tab=1");
  await expect(page).toHaveURL(/\/masuk\?lanjut=%2Fscan%2Fscn_x%3Ftab%3D1$/);

  // Keyboard only: focus starts in the email field (4.1).
  await expect(page.getByLabel("Email")).toBeFocused();
  await page.keyboard.type("uji@example.com");
  await page.keyboard.press("Tab");
  await page.keyboard.type("salah");
  await page.keyboard.press("Enter");
  await expect(page.locator(ALERT)).toHaveText("Email atau kata sandi salah.");

  await page.getByLabel("Kata sandi").fill("kata-sandi-uji-12");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/scan\/scn_x\?tab=1$/);
});

test("lanjut never leaves the app", async ({ page }) => {
  await page.goto("/masuk?lanjut=//evil.example");
  await page.getByLabel("Email").fill("uji@example.com");
  await page.getByLabel("Kata sandi").fill("kata-sandi-uji-12");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL("http://localhost:3100/");
});

test("upload → status → report title, with the polling states in between", async ({ page }) => {
  await login(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Scan baru" })).toBeVisible();

  const start = page.getByRole("button", { name: "Mulai scan" });
  await expect(start).toHaveAttribute("aria-disabled", "true");
  await page.getByLabel("Berkas data").setInputFiles(CSV);
  await expect(page.getByLabel("Nama dataset")).toHaveValue("churn");
  await page.getByLabel("Kolom target").fill("class");
  await start.click();

  await expect(page).toHaveURL(/\/scan\/scn_\d+$/);
  await expect(page.getByText("Antre")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("Sedang dipindai")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("heading", { level: 1, name: "churn" })).toBeFocused({ timeout: 15_000 });
  await expect(page.getByRole("status").filter({ hasText: "Scan selesai, laporan dibuka" })).toBeAttached();
});

test("a format the API refuses is blocked in the client with its reason (BR-10)", async ({ page }) => {
  await login(page);
  await page.goto("/");
  await page.getByLabel("Berkas data").setInputFiles({ ...CSV, name: "data.xlsx" });
  await page.getByLabel("Kolom target").fill("class");
  const alert = page.locator(ALERT);
  await expect(alert).toContainText("Format berkas tidak didukung. Gunakan CSV atau Parquet.");
  await expect(page.getByLabel("Berkas data")).toHaveAttribute("aria-invalid", "true");
  // aria-disabled keeps the button focusable; activating it sends nothing (W5-A8).
  await page.getByRole("button", { name: "Mulai scan" }).click({ force: true });
  await expect(page).toHaveURL("http://localhost:3100/");
});

test("retry after a failed upload reuses the dataset (C-7)", async ({ page, request }) => {
  await login(page);
  await page.goto("/");
  await controlMock(request, { failScanUploads: 1 });
  await page.getByLabel("Berkas data").setInputFiles(CSV);
  await page.getByLabel("Kolom target").fill("class");
  await page.getByRole("button", { name: "Mulai scan" }).click();
  await expect(page.locator(ALERT)).toContainText("galat tiruan");
  expect(await mockState(request)).toEqual({ datasets: 1, scans: 0 });

  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(page).toHaveURL(/\/scan\/scn_\d+$/);
  expect(await mockState(request)).toEqual({ datasets: 1, scans: 1 });
});

test("changing the target after a failure creates a new dataset (C-7)", async ({ page, request }) => {
  await login(page);
  await page.goto("/");
  await controlMock(request, { failScanUploads: 1 });
  await page.getByLabel("Berkas data").setInputFiles(CSV);
  await page.getByLabel("Kolom target").fill("class");
  await page.getByRole("button", { name: "Mulai scan" }).click();
  await expect(page.locator(ALERT)).toContainText("galat tiruan");
  await page.getByLabel("Kolom target").fill("label");
  await page.getByRole("button", { name: "Mulai scan" }).click();
  await expect(page).toHaveURL(/\/scan\/scn_\d+$/);
  expect(await mockState(request)).toEqual({ datasets: 2, scans: 1 });
});

test("an input-contract rejection shows its reasons on screen 02 without an estimate", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-tolak");
  await login(page);
  await page.goto(`/scan/${scanId}`);
  const alert = page.locator(ALERT);
  await expect(alert).toContainText("Data ditolak kontrak input", { timeout: 15_000 });
  await expect(alert).toContainText("Kolom target tidak ditemukan di berkas.");
  await expect(alert).toContainText("(BR-11)");
  // Unknown codes are shown as the original string, never guessed (6.1).
  await expect(alert).toContainText("kode_tak_dikenal: 3");
  await expect(alert).toContainText("Pemeriksaan bisa berhenti pada pelanggaran pertama");
  await expect(page.getByText(/ΔAUC/)).toHaveCount(0);

  await alert.getByRole("link", { name: "Unggah ulang" }).click();
  await expect(page.getByLabel("Nama dataset")).toHaveValue("data-tolak");
  await expect(page.getByLabel("Kolom target")).toHaveValue("class");
});

test("an unreadable file failure gets the reading hint (W5-K4)", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-rusak");
  await login(page);
  await page.goto(`/scan/${scanId}`);
  const alert = page.locator(ALERT);
  await expect(alert).toContainText("Berkas tidak dapat dibaca sebagai CSV atau Parquet", { timeout: 15_000 });
  await expect(alert).toContainText("Pastikan pemisah kolom adalah koma dan encoding UTF-8.");
  await expect(alert.getByRole("link", { name: "Scan baru" })).toHaveAttribute("href", "/");
});

test("an unknown scan shows an empty state with a link to upload", async ({ page }) => {
  await login(page);
  await page.goto("/scan/scn_tidak_ada");
  await expect(page.getByText("Scan tidak ditemukan")).toBeVisible({ timeout: 10_000 });
});

test("a 401 during polling ends the session and returns to the scan after login", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-lambat");
  await login(page);
  await page.goto(`/scan/${scanId}`);
  await expect(page.getByText("Antre")).toBeVisible({ timeout: 10_000 });
  await controlMock(request, { expireSession: true });
  await expect(page).toHaveURL(/\/masuk\?/, { timeout: 15_000 });
  await expect(page.getByRole("status")).toHaveText("Sesi Anda berakhir. Masuk lagi untuk melanjutkan.");
  await page.getByLabel("Email").fill("uji@example.com");
  await page.getByLabel("Kata sandi").fill("kata-sandi-uji-12");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(new RegExp(`/scan/${scanId}$`));
});

test("/?dataset={id} locks name and target and skips creating a dataset (K-13)", async ({ page, request }) => {
  const { datasetId } = await seedScan(request, "penjualan");
  await login(page);
  await page.goto(`/?dataset=${datasetId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Scan baru untuk penjualan" })).toBeVisible();
  await expect(page.getByLabel("Nama dataset")).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Kolom target")).toHaveValue("class");
  await page.getByLabel("Berkas data").setInputFiles(CSV);
  await page.getByRole("button", { name: "Mulai scan" }).click();
  await expect(page).toHaveURL(/\/scan\/scn_\d+$/);
  expect(await mockState(request)).toEqual({ datasets: 1, scans: 2 });

  await page.goto("/?dataset=ds_tidak_ada");
  await expect(page.locator(ALERT)).toHaveText("Data yang diminta tidak ditemukan.");
});

test("theme picker in NavUser switches between light and dark (3.3)", async ({ page }) => {
  await login(page);
  await page.goto("/");
  await page.getByRole("button", { name: /uji@example\.com.*menu akun/ }).click();
  await page.getByRole("menuitemradio", { name: "Gelap" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: /menu akun/ }).click();
  await page.getByRole("menuitemradio", { name: "Terang" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("logout from NavUser clears the session", async ({ page }) => {
  await login(page);
  await page.goto("/");
  await page.getByRole("button", { name: /menu akun/ }).click();
  await page.getByRole("menuitem", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/masuk/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/masuk\?lanjut=%2F$/);
});

test.describe("390 px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("upload screen fits, sidebar is a sheet, and targets are 44 px", async ({ page }) => {
    await login(page);
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const trigger = page.getByRole("button", { name: "Buka atau tutup sidebar" });
    const box = await trigger.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await trigger.click();
    await expect(page.getByRole("dialog").getByRole("link", { name: "Daftar scan" })).toBeVisible();
    // Esc closes the sheet and focus returns to the trigger (G8 X-7).
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
});
