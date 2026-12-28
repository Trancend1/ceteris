/**
 * Phase 26 (F-L26, F-L27; ui-design.md 4.16, BR-57): follow-up of findings on screens 03, 08 and
 * 12, and the task count in the sidebar. Rules are the server's; the mock only stores and filters.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { controlMock, finishScan, followup, login, mockTrace, resetMock, seedScan } from "./helpers";

const ME = { id: "usr_1", email: "uji@example.com", can_act: true };

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

async function openList(page: Page, request: APIRequestContext, rows: unknown[], path = "/tindak-lanjut", control = {}) {
  await controlMock(request, { followups: rows, ...control });
  await login(page);
  await page.goto(path);
}

async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

const panel = (page: Page) => page.getByTestId("panel-tindak-lanjut");
const list = (page: Page) => page.locator("[data-testid=tabel-tindak-lanjut]:visible, [data-testid=kartu-tindak-lanjut]:visible");

test("from a finding in the report to done (US3.4)", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await controlMock(request, { followups: [followup("fup_1", { dataset_id: datasetId, last_scan_id: scanId })] });
  await login(page);
  await page.goto(`/scan/${scanId}`);
  const table = page.getByTestId("tabel-temuan");
  await expect(table.locator("thead")).toContainText("Tindak lanjut", { timeout: 15_000 });
  await expect(table.locator("tbody tr").nth(0).locator("td").last()).toHaveText("—"); // no task known
  await table.getByRole("button", { name: /^Terbuka \(tindak lanjut Missing/ }).click();
  await expect(panel(page).getByText("Belum ada perubahan.")).toBeVisible();
  await choose(page, "Status", "Selesai");
  await choose(page, "Penanggung jawab", "analis@example.com");
  await panel(page).getByLabel("Catatan (opsional)").fill("Diisi ulang di sumber");
  await panel(page).getByRole("button", { name: "Simpan" }).click();
  await expect(panel(page).getByRole("status")).toHaveText("Perubahan tersimpan.");
  const history = page.getByTestId("riwayat-tindak-lanjut");
  await expect(history).toContainText("Status: Terbuka → Selesai");
  await expect(history).toContainText("Penanggung jawab: Belum ada → analis@example.com");
  await expect(history).toContainText("Diisi ulang di sumber");
  await expect(panel(page).getByLabel("Catatan (opsional)")).toHaveValue("");
  await page.keyboard.press("Escape");
  const button = table.getByRole("button", { name: /^Selesai \(tindak lanjut Missing/ });
  await expect(button).toBeVisible();
  await expect(button).toBeFocused();
});

test("the report stays readable when follow-ups cannot be read", async ({ page, request }) => {
  const { scanId, datasetId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await controlMock(request, { failFollowups: 1, followups: [followup("fup_1", { dataset_id: datasetId })] });
  await login(page);
  await page.goto(`/scan/${scanId}`);
  await expect(page.getByText("Status tindak lanjut gagal dimuat.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("tabel-temuan").locator("tbody tr")).toHaveCount(3);
  await page.getByRole("button", { name: "Coba lagi" }).click();
  await expect(page.getByRole("button", { name: /^Terbuka \(tindak lanjut Missing/ })).toBeVisible();
  await expect(page.getByText("Status tindak lanjut gagal dimuat.")).toHaveCount(0);
});

test("the default list shows unfinished tasks and the panel survives leaving the filter", async ({ page, request }) => {
  await openList(page, request, [
    followup("fup_1", { reopened: true, assignee: ME }),
    followup("fup_2", { kind: "outlier", status: "in_progress", present: false }),
    followup("fup_3", { kind: "label_noise", status: "resolved" }),
  ]);
  await expect(page.getByText("2 tugas", { exact: true })).toBeVisible();
  await expect(list(page).getByRole("row")).toHaveCount(3);
  await expect(list(page)).toContainText("Muncul lagi");
  await expect(list(page)).toContainText("Tidak muncul di hasil terbaru");
  await expect(page.getByTestId("tugas-saya")).toContainText("1 tugas untuk Anda");
  await page.getByRole("button", { name: /^Rincian Missing/ }).click();
  await choose(page, "Status", "Alarm palsu");
  await panel(page).getByRole("button", { name: "Simpan" }).click();
  await expect(panel(page).getByRole("status")).toHaveText("Perubahan tersimpan.");
  await expect(page.getByTestId("tugas-saya")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByText("1 tugas", { exact: true })).toBeFocused();
  await expect(list(page).getByRole("row")).toHaveCount(2);
});

test("filters and pages live in the address (US3.5)", async ({ page, request }) => {
  const rows = Array.from({ length: 60 }, (_, i) => followup(`fup_${i}`, { assignee: i < 2 ? ME : null }));
  await openList(page, request, rows);
  await expect(page.getByText("60 tugas", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Halaman berikutnya" }).click();
  await expect(page).toHaveURL(/\?halaman=2$/);
  await expect(list(page).getByRole("row")).toHaveCount(11);
  await choose(page, "Penanggung jawab", "Ditugaskan ke saya");
  await expect(page).toHaveURL(/\?untuk=saya$/);
  await expect(page.getByText("2 tugas", { exact: true })).toBeVisible();
  await choose(page, "Status", "Semua status");
  await choose(page, "Jenis dataset", "Deret waktu");
  await choose(page, "Temuan", "Lonjakan");
  await expect(page).toHaveURL(/status=semua&untuk=saya&jenis=deret-waktu&temuan=spike$/);
  await expect(page.getByText("Tidak ada tugas yang cocok")).toBeVisible();
  expect((await mockTrace(request)).lastFollowupQuery).toBe("?assignee=me&source=series&kind=spike&limit=50&offset=0");
  await page.getByRole("link", { name: "Hapus filter" }).click();
  await expect(page.getByText("60 tugas", { exact: true })).toBeVisible();
  await page.goto("/tindak-lanjut?status=ngawur&halaman=9&dataset=ds_x");
  await expect(page.getByText("Halaman ini kosong.")).toBeVisible();
  await page.getByRole("link", { name: "Tampilkan semua dataset" }).click();
  await expect(page).toHaveURL(/\/tindak-lanjut$/);
});

test("a change made by someone else keeps the typed note (409)", async ({ page, request }) => {
  await openList(page, request, [followup("fup_1")]);
  await page.getByRole("button", { name: /^Rincian/ }).click();
  await panel(page).getByLabel("Catatan (opsional)").fill("Catatan saya");
  await controlMock(request, { followups: [followup("fup_1", { version: 2, status: "reported", assignee: ME })] });
  await choose(page, "Status", "Selesai");
  await panel(page).getByRole("button", { name: "Simpan" }).click();
  await expect(panel(page).getByRole("alert")).toContainText("Tugas ini baru saja diubah orang lain");
  await expect(page.getByRole("combobox", { name: "Status", exact: true })).toHaveText("Dilaporkan ke sumber");
  await expect(page.getByRole("combobox", { name: "Penanggung jawab", exact: true })).toHaveText("uji@example.com");
  await expect(panel(page).getByLabel("Catatan (opsional)")).toHaveValue("Catatan saya");
  await panel(page).getByRole("button", { name: "Simpan" }).click();
  await expect(panel(page).getByRole("status")).toHaveText("Perubahan tersimpan.");
  await expect(panel(page).getByRole("alert")).toHaveCount(0);
});

test("the panel stays open and locked until a slow save answers", async ({ page, request }) => {
  await openList(page, request, [followup("fup_1")]);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/v1/followups/fup_1", async (route) => {
    if (route.request().method() === "PATCH") await held;
    await route.continue();
  });
  await page.getByRole("button", { name: /^Rincian/ }).click();
  const note = panel(page).getByLabel("Catatan (opsional)");
  await note.fill("Catatan saya");
  await panel(page).getByRole("button", { name: "Simpan" }).click();
  await expect(note).toHaveJSProperty("readOnly", true);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await expect(panel(page)).toBeVisible();
  release();
  await expect(panel(page).getByRole("status")).toHaveText("Perubahan tersimpan.");
  await expect(page.getByTestId("riwayat-tindak-lanjut")).toContainText("Catatan saya");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
});

test("a viewer reads details and history without a form", async ({ page, request }) => {
  const gone = { id: "usr_3", email: "lama@example.com", can_act: false };
  const event = { at: "2026-12-21T03:00:00Z", actor: null, status_before: "resolved", status_after: "open", assignee_before: gone, assignee_after: gone, note: null };
  await openList(page, request, [followup("fup_1", { assignee: gone, reopened: true, events: [event] })], "/tindak-lanjut", { role: "viewer" });
  await expect(list(page)).toContainText("Akun ini nonaktif atau bukan editor lagi.");
  await page.getByRole("button", { name: /^Rincian/ }).click();
  await expect(page.getByTestId("riwayat-tindak-lanjut")).toContainText("Sistem, karena temuan muncul lagi");
  await expect(page.getByTestId("ubah-tindak-lanjut")).toHaveCount(0);
});

test("the empty list and a failed read each say so", async ({ page, request }) => {
  await openList(page, request, []);
  await expect(page.getByText("Tidak ada tugas yang belum selesai")).toBeVisible();
  await controlMock(request, { failFollowups: 1 });
  await page.reload();
  await expect(page.getByText("Kode galat: internal")).toBeVisible();
});

async function uploadSeries(request: APIRequestContext, page: Page, dataset: string) {
  await login(page);
  await page.goto("/deret-waktu/unggah");
  await page.getByLabel("Berkas observasi").setInputFiles([{ name: "p.csv", mimeType: "text/csv", buffer: Buffer.from("observation_id\n1\n") }]);
  await page.getByLabel("ID dataset di sumber").fill(dataset);
  await page.getByRole("button", { name: "Tanggal data Pilih tanggal" }).click();
  await page.getByRole("grid").getByRole("button").filter({ hasText: /^1$/ }).first().click();
  await page.getByLabel("Jeda rilis dalam hari (opsional)").fill("30");
  await page.getByRole("checkbox", { name: "Unggahan ini memuat observasi terbaru setiap seri" }).check();
  await page.getByRole("button", { name: "Unggah dan nilai" }).click();
  await expect(page.getByTestId("ringkasan-tingkat")).toBeVisible();
  await expect(page.getByTestId("unggahan-berjalan")).toHaveCount(0, { timeout: 20_000 });
}

test("screen 08 shows the task beside its finding and beside a late series", async ({ page, request }) => {
  await uploadSeries(request, page, "swzg1g8k");
  const token = { authorization: "Bearer ctr_mock-session-token" };
  const detail = await (await request.get(`http://127.0.0.1:${process.env.MOCK_API_PORT ?? 3199}/v1/source-datasets/swzg1g8k`, { headers: token })).json();
  type Item = { series_key: Record<string, unknown>; findings: { kind: string; period: string }[]; trust: { reasons: { code: string }[] } };
  const spiky = (detail.series as Item[]).find((s) => s.findings.length)!;
  const late = (detail.series as Item[]).find((s) => s.trust.reasons.some((r) => r.code === "stale"))!;
  const [finding] = spiky.findings;
  const base = { source: "series", dataset_id: "swzg1g8k", dataset_name: null, rows_affected_pct: null };
  await controlMock(request, {
    followups: [
      followup("fup_1", { ...base, kind: finding.kind, period: finding.period, series: spiky.series_key, status: "reported" }),
      followup("fup_2", { ...base, kind: "stale", series: late.series_key }),
    ],
  });
  await page.reload();
  const reasons = page.getByTestId("alasan-seri");
  for (const trigger of await reasons.locator("h3 > button").all()) await trigger.click();
  await expect(reasons.getByRole("button", { name: /^Dilaporkan ke sumber \(tindak lanjut/ })).toHaveCount(1);
  await reasons.getByRole("button", { name: /^Terbuka \(tindak lanjut Seri terlambat/ }).click();
  await choose(page, "Status", "Dikerjakan");
  await panel(page).getByRole("button", { name: "Simpan" }).click();
  await expect(panel(page).getByRole("status")).toHaveText("Perubahan tersimpan.");
  await page.keyboard.press("Escape");
  await expect(reasons.getByRole("button", { name: /^Dikerjakan \(tindak lanjut Seri terlambat/ })).toBeVisible();
});

for (const width of [390, 1280]) {
  for (const dark of [false, true]) {
    test(`12 tindak lanjut at ${width}px, ${dark ? "gelap" : "terang"}: axe and no sideways scroll`, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((value) => localStorage.setItem("ceteris-theme", value), dark ? "dark" : "light");
      const series = { indicator_id: "indikator-dengan-nama-yang-panjang-sekali", geo_id: "ID-JB", commodity_id: "beras-medium", unit: "rupiah/kg" };
      await openList(page, request, [
        followup("fup_1", { reopened: true, assignee: { ...ME, email: "nama.pengguna.panjang.sekali@contoh.example.com" } }),
        followup("fup_2", { source: "series", dataset_name: null, dataset_id: "dataset-sumber-dengan-id-panjang", kind: "cross_region_outlier", period: "2026-08", series, present: false, status: "in_progress" }),
      ]);
      const check = async () => {
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target.join(" "))])).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      };
      await expect(list(page)).toBeVisible();
      await check();
      await page.getByRole("button", { name: /^Rincian Pencilan antarwilayah/ }).filter({ visible: true }).click();
      await expect(page.getByTestId("ubah-tindak-lanjut")).toBeVisible();
      await expect(page.getByRole("combobox", { name: "Penanggung jawab", exact: true })).toBeEnabled();
      await page.waitForTimeout(400); // slide-in animation
      await check();
    });
  }
}

for (const width of [390, 1280]) {
  test(`03 laporan with the follow-up column at ${width}px does not scroll sideways`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    const { scanId, datasetId } = await seedScan(request, "churn");
    await finishScan(request, scanId);
    await controlMock(request, { followups: [followup("fup_1", { dataset_id: datasetId, status: "reported" })] });
    await login(page);
    await page.goto(`/scan/${scanId}`);
    await expect(page.getByRole("button", { name: /^Dilaporkan ke sumber \(tindak lanjut/ }).filter({ visible: true })).toBeVisible({ timeout: 15_000 });
    const table = page.getByTestId("tabel-temuan");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    if (width === 1280) {
      expect(await table.evaluate((el) => el.parentElement!.scrollWidth - el.parentElement!.clientWidth)).toBeLessThanOrEqual(0);
    }
  });
}
