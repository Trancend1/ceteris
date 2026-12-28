/**
 * Phase 24 (F-L20, F-L21, F-L22; ui-design.md 4.4, 4.7, 4.10): the explanation card and the "Kolom"
 * tab on screen 03, the merged catalogue on screen 07 and the web sessions on screen 06. The mock
 * returns codes and values as the server does; these tests cover what the UI shows (US1.5, US1.6,
 * US2.3, US8.6).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { addScan, controlMock, finishScan, login, MOCK_API, resetMock, seedScan } from "./helpers";

const AUTH = { authorization: "Bearer ctr_mock-session-token" };

async function axe(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) }));
}

async function seedSeries(request: APIRequestContext, datasetId: string, name = "") {
  await request.post(`${MOCK_API}/v1/auth/login`, { data: { email: "uji@example.com", password: "kata-sandi-uji-12" } });
  await request.post(`${MOCK_API}/v1/assessments`, {
    headers: AUTH,
    multipart: {
      dataset_id: datasetId,
      dataset_name: name,
      data_as_of: "2026-12-01",
      files: { name: "p.csv", mimeType: "text/csv", buffer: Buffer.from("x\n") },
    },
  });
  // Every read of the upload list moves the upload one step.
  for (let i = 0; i < 3; i += 1) {
    await request.get(`${MOCK_API}/v1/source-datasets/${datasetId}/assessments`, { headers: AUTH });
  }
}

async function openReport(page: Page, request: APIRequestContext, name: string) {
  const { scanId } = await seedScan(request, name);
  await finishScan(request, scanId);
  await login(page);
  await page.goto(`/scan/${scanId}`);
  await expect(page.getByTestId("laporan")).toBeVisible({ timeout: 15_000 });
  return scanId;
}

const session = (id: string, hoursAgo: number) => ({
  id,
  name: "login",
  prefix: "ctr_lain",
  kind: "session",
  created_at: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
  expires_at: new Date(Date.now() + (12 - hoursAgo) * 3_600_000).toISOString(),
  last_used_at: null,
  current: false,
});

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("03 penjelasan hasil", () => {
  test("explains status, threshold, findings, columns and limits in the API order", async ({ page, request }) => {
    await openReport(page, request, "churn");
    const card = page.getByTestId("kartu-penjelasan");
    await expect(card.getByRole("heading", { level: 3 })).toHaveText([
      "Status",
      "Ambang T",
      "Temuan",
      "Kolom yang perlu dilihat",
      "Hal yang membatasi hasil",
    ]);
    await expect(card).toContainText("Seluruh interval 90% [+0,012; +0,050] berada di atas ambang T 0,010.");
    await expect(card).toContainText("Ambang T memakai batas minimum 0,010, karena noise floor estimasi (0,004) tidak melebihinya.");
    // An estimated share is never shown as an observed one.
    await expect(card).toContainText("Temuan urutan pertama: Label noise, 7,0% baris (diestimasi).");
    await expect(card).toContainText("Potensi pemulihan ideal hingga +0,022.");
    await expect(card).toContainText("Persen kosong tertinggi: pendapatan (16,7%), jumlah_anak (8,2%).");
    await expect(card).toContainText("Ceteris tidak menaksir dampak per kolom.");
    await expect(card).toContainText("customer_id");
    // BR-06 and BR-65: the interval comes with the condition sentence and the OOD flag.
    await expect(card).toContainText("ΔAUC dibanding model yang dilatih pada versi bersih");
    await expect(card).toContainText("Tanpa flag OOD");
  });

  test("tidak_yakin says why the status cannot be decided", async ({ page, request }) => {
    await openReport(page, request, "data-ragu");
    await expect(page.getByTestId("kartu-penjelasan")).toContainText(
      "Interval 90% [+0,006; +0,056] menyentuh atau memotong ambang T 0,010, sehingga status tidak dapat ditentukan.",
    );
  });

  test("leakage names the column; an unknown code stays as it is", async ({ page, request }) => {
    await openReport(page, request, "data-bocor");
    const card = page.getByTestId("kartu-penjelasan");
    await expect(card).toContainText("Kolom churn_flag diduga membocorkan target; status tidak dapat ditentukan.");
    await expect(card).toContainText("kode_baru_tak_dikenal");
  });

  test("a failed explanation keeps the rest of the report and can be retried", async ({ page, request }) => {
    const { scanId } = await seedScan(request, "churn");
    await finishScan(request, scanId);
    await login(page);
    await controlMock(request, { failExplanation: 1 });
    await page.goto(`/scan/${scanId}`);
    const card = page.getByTestId("kartu-penjelasan");
    await expect(card.getByRole("alert")).toContainText("internal", { timeout: 15_000 });
    await expect(page.getByTestId("kartu-delta")).toBeVisible();
    await card.getByRole("button", { name: "Coba lagi" }).click();
    await expect(card).toContainText("Seluruh interval 90%");
  });
});

test.describe("03 tab Kolom", () => {
  test("lists every column in file order with its role, shares and statistics", async ({ page, request }) => {
    await openReport(page, request, "churn");
    await page.getByRole("tab", { name: "Kolom" }).click();
    const rows = page.getByTestId("tabel-kolom").locator("tbody tr");
    await expect(rows).toHaveCount(5);
    await expect(rows.nth(0)).toContainText("customer_id");
    await expect(rows.nth(0)).toContainText("Dikeluarkan");
    await expect(rows.nth(1)).toContainText("16,7%");
    await expect(rows.nth(1)).toContainText("16 ± 18,44");
    await expect(rows.nth(1)).toContainText("7 / 13 / 19");
    await expect(rows.nth(2)).toContainText("Nilai unik terlalu sedikit");
    await expect(rows.nth(3)).toContainText("Hanya untuk kolom angka");
    await expect(rows.nth(4)).toContainText("Target");
  });

  test("a scan without a column profile says so in both places", async ({ page, request }) => {
    await controlMock(request, { columnProfile: false });
    await openReport(page, request, "churn");
    await expect(page.getByTestId("kartu-penjelasan")).toContainText("Profil kolom tidak tersedia untuk scan ini; profil hanya dibuat saat scan berjalan.");
    await page.getByRole("tab", { name: "Kolom" }).click();
    await expect(page.getByRole("tabpanel")).toContainText("Profil kolom tidak tersedia untuk scan ini; profil hanya dibuat saat scan berjalan.");
  });

  test("a failed column profile can be retried", async ({ page, request }) => {
    await openReport(page, request, "churn");
    await controlMock(request, { failColumns: 1 });
    await page.getByRole("tab", { name: "Kolom" }).click();
    await page.getByRole("tabpanel").getByRole("button", { name: "Coba lagi" }).click();
    await expect(page.getByTestId("tabel-kolom")).toBeVisible();
  });
});

test.describe("07 katalog gabungan", () => {
  test("scans and time series share one list, each with its own condition and no ΔAUC", async ({ page, request }) => {
    const { scanId } = await seedScan(request, "churn");
    await finishScan(request, scanId);
    await seedScan(request, "antre-rekan");
    await seedSeries(request, "anonim-1", "Harga sintetis");
    await login(page);
    await page.goto("/katalog");
    const table = page.getByTestId("tabel-katalog");
    const scan = table.getByRole("row", { name: /churn/ });
    await expect(scan).toContainText("Scan");
    await expect(scan).toContainText("Material");
    await expect(scan).toContainText("Eksperimental");
    await expect(scan).toContainText("uji@example.com");
    const queued = table.getByRole("row", { name: /antre-rekan/ });
    await expect(queued).toContainText("Antre");
    await expect(queued.getByRole("link", { name: /Lihat status/ })).toBeVisible();
    const series = table.getByRole("row", { name: /Harga sintetis/ });
    await expect(series).toContainText("Deret waktu");
    await expect(series).toContainText("Perlu ditinjau");
    await expect(series).toContainText("Tidak tercatat");
    await expect(table).not.toContainText("+0,031");
    await scan.getByRole("link", { name: /Lihat laporan/ }).click();
    await expect(page).toHaveURL(new RegExp(`/scan/${scanId}$`));
  });

  test("a filter of one type selects that type; changing the type drops it", async ({ page, request }) => {
    for (const name of ["churn", "data-bersih"]) {
      const { scanId } = await seedScan(request, name);
      await finishScan(request, scanId);
    }
    await seedSeries(request, "harga");
    await login(page);
    await page.goto("/katalog");
    const rows = page.getByTestId("tabel-katalog").locator("tbody tr");
    await expect(rows).toHaveCount(3);
    await page.getByRole("combobox", { name: "Status scan" }).click();
    await page.getByRole("option", { name: "Tidak material" }).click();
    await expect(page).toHaveURL(/jenis=scan&status=tidak_material/);
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("data-bersih");
    await expect(page.getByRole("combobox", { name: "Tingkat" })).toHaveCount(0);
    await page.getByRole("combobox", { name: "Jenis" }).click();
    await page.getByRole("option", { name: "Deret waktu" }).click();
    await expect(page).toHaveURL(/\/katalog\?jenis=deret-waktu$/);
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("harga");
    await page.getByRole("combobox", { name: "Tingkat" }).click();
    await page.getByRole("option", { name: "Perlu ditinjau" }).click();
    await expect(page).toHaveURL(/jenis=deret-waktu&tingkat=perlu_ditinjau/);
    await expect(rows).toHaveCount(1);
  });

  test("'Milik saya' keeps only the user's own uploads", async ({ page, request }) => {
    await seedScan(request, "churn");
    await seedScan(request, "churn-rekan");
    await login(page);
    await page.goto("/katalog");
    const rows = page.getByTestId("tabel-katalog").locator("tbody tr");
    await expect(rows).toHaveCount(2);
    await page.getByRole("combobox", { name: "Pengunggah" }).click();
    await page.getByRole("option", { name: "Milik saya" }).click();
    await expect(page).toHaveURL(/pengunggah=saya/);
    await expect(rows).toHaveCount(1);
  });

  test("the old address leads to the time-series part with its filters", async ({ page }) => {
    await login(page);
    await page.goto("/deret-waktu?tingkat=perlu_ditinjau&q=harga&halaman=2");
    await expect(page).toHaveURL(/\/katalog\?q=harga&jenis=deret-waktu&tingkat=perlu_ditinjau&halaman=2$/);
    await page.goto("/deret-waktu");
    await expect(page).toHaveURL(/\/katalog\?jenis=deret-waktu$/);
  });

  test("a viewer sees the list but no upload buttons when it is empty", async ({ page, request }) => {
    await controlMock(request, { role: "viewer" });
    await login(page);
    await page.goto("/katalog");
    await expect(page.getByText("Belum ada dataset", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Unggah data seri|Scan baru/ })).toHaveCount(0);
  });
});

test.describe("06 sesi web aktif", () => {
  test("marks the current session, hides expired ones and ends another after confirmation", async ({ page, request }) => {
    await controlMock(request, { sessions: [session("tok_lain", 2), session("tok_habis", 20)] });
    await login(page);
    await page.goto("/token");
    const rows = page.getByTestId("tabel-sesi").locator("tbody tr");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Sesi ini");
    await expect(rows.nth(0).getByRole("button")).toHaveCount(0);
    const end = rows.nth(1).getByRole("button", { name: /Akhiri sesi/ });
    await end.click();
    const dialog = page.getByTestId("dialog-cabut");
    await expect(dialog.getByRole("heading")).toHaveText("Akhiri sesi web ini?");
    await dialog.getByRole("button", { name: "Batal" }).click();
    await expect(end).toBeFocused();
    await end.click();
    await dialog.getByRole("button", { name: "Akhiri sesi" }).click();
    await expect(page.getByTestId("status-token")).toHaveText("Sesi diakhiri.");
    await expect(rows).toHaveCount(1);
  });

  test("a session that already ended is announced", async ({ page, request }) => {
    await controlMock(request, { sessions: [session("tok_lain", 2)] });
    await login(page);
    await page.goto("/token");
    await controlMock(request, { sessions: [] });
    await page.getByTestId("tabel-sesi").getByRole("button", { name: /Akhiri sesi/ }).click();
    await page.getByTestId("dialog-cabut").getByRole("button", { name: "Akhiri sesi" }).click();
    await expect(page.getByTestId("status-token")).toHaveText("Sesi sudah berakhir.");
  });
});

for (const [width, dark] of [[390, false], [1280, false], [1280, true]] as const) {
  test(`axe and no sideways scroll at ${width} px${dark ? ", dark" : ""}`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript((value) => localStorage.setItem("ceteris-theme", value ? "dark" : "light"), dark);
    await controlMock(request, { sessions: [session("tok_lain", 2)] });
    await seedSeries(request, "harga", "Harga sintetis");
    const scanId = await openReport(page, request, "churn");
    await addScan(request, (await (await request.get(`${MOCK_API}/v1/scans/${scanId}`, { headers: AUTH })).json()).dataset_id);
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

    await expect(page.getByTestId("kartu-penjelasan")).toContainText("Seluruh interval");
    await page.getByRole("tab", { name: "Kolom" }).click();
    await expect(page.getByTestId(width < 768 ? "kartu-kolom" : "tabel-kolom")).toBeVisible();
    expect(await axe(page)).toEqual([]);
    expect(await wide()).toBeLessThanOrEqual(0);

    await page.goto("/katalog");
    await expect(page.getByTestId(width < 768 ? "kartu-katalog" : "tabel-katalog")).toBeVisible();
    expect(await axe(page)).toEqual([]);
    expect(await wide()).toBeLessThanOrEqual(0);

    await page.goto("/token");
    await expect(page.getByTestId(width < 768 ? "kartu-sesi" : "tabel-sesi")).toBeVisible();
    expect(await axe(page)).toEqual([]);
    expect(await wide()).toBeLessThanOrEqual(0);
  });
}
