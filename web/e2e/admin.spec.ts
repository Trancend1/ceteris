/**
 * Phase 23 (F-L09; ui-design.md 4.13–4.15, US8.4, US8.5): screen 10 Pengguna, screen 11 Audit, and
 * the actions each role sees. The server enforces the permissions (BR-74); these tests only cover
 * what the UI shows, hides and announces.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { addScan, controlMock, finishScan, login, resetMock, seedScan } from "./helpers";

const NO_ACCESS = "Anda tidak punya akses ke halaman ini";

async function axe(page: Page) {
  // Dialogs and sheets fade in: text that is still half transparent fails the contrast rule. Wait for
  // the running animations (not endless ones such as a spinner) before measuring.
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

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("10 Pengguna", () => {
  test.beforeEach(async ({ page, request }) => {
    await controlMock(request, { role: "admin" });
    await login(page);
  });

  test("lists every account, marks the own one and explains where accounts come from", async ({ page }) => {
    await page.goto("/pengguna");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pengguna");
    await expect(page.getByText("Akun baru dibuat operator lewat CLI", { exact: false })).toBeVisible();
    const table = page.getByTestId("tabel-pengguna");
    const own = table.getByRole("row", { name: /uji@example\.com/ });
    await expect(own.getByText("Anda", { exact: true })).toBeVisible();
    await expect(own.getByText("Aktif", { exact: true })).toBeVisible();
    await expect(table.getByRole("row", { name: /lama@example\.com/ }).getByText("Nonaktif", { exact: true })).toBeVisible();
  });

  test("a role changes only after the confirmation names the old and new role", async ({ page }) => {
    await page.goto("/pengguna");
    const table = page.getByTestId("tabel-pengguna");
    const role = table.getByRole("combobox", { name: "Peran analis@example.com" });
    await role.click();
    await page.getByRole("option", { name: "Viewer" }).click();
    const dialog = page.getByTestId("dialog-pengguna");
    await expect(dialog).toContainText("analis@example.com");
    await expect(dialog).toContainText("dari Editor menjadi Viewer");
    await dialog.getByRole("button", { name: "Batal" }).click();
    await expect(role).toHaveText("Editor");
    await expect(role).toBeFocused();

    await role.click();
    await page.getByRole("option", { name: "Viewer" }).click();
    await dialog.getByRole("button", { name: "Ubah peran" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(role).toHaveText("Viewer");
    await expect(page.getByTestId("status-pengguna")).toHaveText("Peran analis@example.com diubah menjadi Viewer.");
  });

  test("disabling warns about the revoked tokens; enabling needs no confirmation", async ({ page }) => {
    await page.goto("/pengguna");
    const table = page.getByTestId("tabel-pengguna");
    await table.getByRole("button", { name: "Nonaktifkan analis@example.com" }).click();
    const dialog = page.getByTestId("dialog-pengguna");
    await expect(dialog).toContainText("Semua token akun ini dicabut");
    await dialog.getByRole("button", { name: "Nonaktifkan akun" }).click();
    await expect(page.getByTestId("status-pengguna")).toHaveText("Akun analis@example.com dinonaktifkan.");

    await table.getByRole("button", { name: "Aktifkan analis@example.com" }).click();
    await expect(page.getByTestId("status-pengguna")).toHaveText("Akun analis@example.com diaktifkan.");
    await expect(table.getByRole("button", { name: "Nonaktifkan analis@example.com" })).toBeVisible();
  });

  test("a failed enable shows an alert that the next change clears", async ({ page, request }) => {
    await page.goto("/pengguna");
    const table = page.getByTestId("tabel-pengguna");
    await controlMock(request, { failUserPatch: 1 });
    await table.getByRole("button", { name: "Aktifkan lama@example.com" }).click();
    const alert = page.getByText("Tidak dapat menghubungi server Ceteris.");
    await expect(alert).toBeVisible();
    await table.getByRole("button", { name: "Nonaktifkan analis@example.com" }).click();
    await page.getByTestId("dialog-pengguna").getByRole("button", { name: "Nonaktifkan akun" }).click();
    await expect(page.getByTestId("status-pengguna")).toHaveText("Akun analis@example.com dinonaktifkan.");
    await expect(alert).toHaveCount(0);
  });

  test("the last admin is refused inside the open dialog (BR-76)", async ({ page }) => {
    await page.goto("/pengguna");
    await page.getByTestId("tabel-pengguna").getByRole("combobox", { name: "Peran uji@example.com" }).click();
    await page.getByRole("option", { name: "Editor" }).click();
    const dialog = page.getByTestId("dialog-pengguna");
    await dialog.getByRole("button", { name: "Ubah peran" }).click();
    await expect(dialog.getByText("Instans harus punya minimal satu admin aktif.")).toBeVisible();
    await dialog.getByRole("button", { name: "Batal" }).click();
    await expect(page.getByRole("combobox", { name: "Peran uji@example.com" }).first()).toHaveText("Admin");
  });

  test("an admin who gives up the role loses the page and the menu", async ({ page }) => {
    await page.goto("/pengguna");
    // Someone else has to be admin first (BR-76).
    const other = page.getByTestId("tabel-pengguna").getByRole("combobox", { name: "Peran analis@example.com" });
    await other.click();
    await page.getByRole("option", { name: "Admin" }).click();
    await page.getByTestId("dialog-pengguna").getByRole("button", { name: "Ubah peran" }).click();
    await expect(other).toHaveText("Admin");
    await page.getByTestId("tabel-pengguna").getByRole("combobox", { name: "Peran uji@example.com" }).click();
    await page.getByRole("option", { name: "Editor" }).click();
    await page.getByTestId("dialog-pengguna").getByRole("button", { name: "Ubah peran" }).click();
    await expect(page.getByText(NO_ACCESS)).toBeVisible();
    await expect(page.getByRole("link", { name: "Pengguna" })).toHaveCount(0);
  });
});

test.describe("11 Audit", () => {
  test.beforeEach(async ({ page, request }) => {
    await controlMock(request, { role: "admin" });
    await login(page);
  });

  test("lists events with their actor and opens the details", async ({ page }) => {
    await page.goto("/audit");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Audit");
    const table = page.getByTestId("tabel-audit");
    const gate = table.getByRole("row", { name: /dataset:ds_1/ });
    await expect(gate).toContainText("uji@example.com");
    await expect(gate).toContainText("Mengubah kebijakan gate");
    await expect(table.getByRole("row", { name: /user:usr_1/ })).toContainText("CLI operator");

    const open = gate.getByRole("button", { name: /Rincian/ });
    await open.click();
    const sheet = page.getByTestId("rincian-audit");
    await expect(sheet).toContainText("aud_4");
    await expect(sheet).toContainText("tok_1");
    const field = sheet.getByRole("row", { name: /^action/ });
    await expect(field).toContainText("warn");
    await expect(field).toContainText("block");
    await expect(sheet.getByRole("row", { name: /^threshold/ })).toContainText("0,02");
    await expect(sheet.getByRole("row", { name: /^checks/ })).toContainText("—");
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
  });

  test("the action filter lives in the URL and can be cleared", async ({ page }) => {
    await page.goto("/audit");
    await page.getByRole("combobox", { name: "Tindakan" }).click();
    await page.getByRole("option", { name: "Membuat scan" }).click();
    await expect(page).toHaveURL(/tindakan=scan\.create/);
    await expect(page.getByTestId("tabel-audit").locator("tbody tr")).toHaveCount(1);

    await page.goto("/audit?tindakan=scan.delete");
    await expect(page.getByText("Tidak ada peristiwa yang cocok")).toBeVisible();
    await page.getByRole("link", { name: "Hapus filter" }).click();
    await expect(page.getByTestId("tabel-audit").locator("tbody tr")).toHaveCount(4);
  });

  test("50 rows per page, with a next page only when there is one", async ({ page, request }) => {
    const event = (n: number) => ({
      id: `aud_${n}`, at: "2026-12-20T01:00:00Z", via: "cli", actor: null, action: "user.create",
      target: `user:usr_${n}`, before: null, after: { role: "editor" },
    });
    await controlMock(request, { auditEvents: Array.from({ length: 51 }, (_, n) => event(n)) });
    await page.goto("/audit");
    const rows = page.getByTestId("tabel-audit").locator("tbody tr");
    await expect(rows).toHaveCount(50);
    await page.getByRole("link", { name: "Halaman berikutnya" }).click();
    await expect(page).toHaveURL(/halaman=2/);
    await expect(rows).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Halaman berikutnya" })).toHaveCount(0);
  });

  test("an instance without events says so", async ({ page, request }) => {
    await controlMock(request, { auditEvents: [] });
    await page.goto("/audit");
    await expect(page.getByText("Belum ada peristiwa")).toBeVisible();
  });
});

test.describe("actions per role (4.15)", () => {
  test("viewer: read-only navigation, no write buttons, and '/' leads to the catalogue", async ({ page, request }) => {
    const { scanId, datasetId } = await seedScan(request, "churn");
    await finishScan(request, scanId);
    await addScan(request, datasetId);
    await controlMock(request, { role: "viewer" });
    await login(page);
    await page.goto("/");
    await expect(page).toHaveURL(/\/katalog$/);
    await expect(page.getByRole("link", { name: "Daftar scan" })).toBeVisible();
    for (const name of ["Scan baru", "Unggah data seri", "Pengguna", "Audit"]) {
      await expect(page.getByRole("link", { name })).toHaveCount(0);
    }
    await page.goto(`/dataset/${datasetId}`);
    await expect(page.getByTestId("tabel-scan")).toBeVisible();
    await expect(page.getByRole("link", { name: "Scan baru untuk dataset ini" })).toHaveCount(0);
    await page.goto(`/scan/${scanId}`);
    await expect(page.getByTestId("laporan")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: "Hapus scan" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Scan baru untuk dataset ini" })).toHaveCount(0);
    await expect(page.getByTestId("satu-klik")).toBeVisible();
  });

  test("viewer: a failed scan offers no new upload", async ({ page, request }) => {
    const { scanId } = await seedScan(request, "data-tolak");
    await finishScan(request, scanId);
    await controlMock(request, { role: "viewer" });
    await login(page);
    await page.goto(`/scan/${scanId}`);
    await expect(page.getByText("Data ditolak kontrak input")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("link", { name: "Unggah ulang" })).toHaveCount(0);
  });

  for (const [role, paths] of [
    ["viewer", ["/pengguna", "/audit", "/deret-waktu/unggah"]],
    ["editor", ["/pengguna", "/audit"]],
  ] as const) {
    test(`${role}: pages without permission say so`, async ({ page, request }) => {
      await controlMock(request, { role });
      await login(page);
      for (const path of paths) {
        await page.goto(path);
        await expect(page.getByText(NO_ACCESS)).toBeVisible();
      }
    });
  }

  test("editor: write actions, no admin menu; admin: both", async ({ page, request }) => {
    await login(page);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Scan baru" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Audit" })).toHaveCount(0);
    await controlMock(request, { role: "admin" });
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Scan baru" })).toBeVisible();
    await page.getByRole("link", { name: "Audit" }).click();
    await expect(page).toHaveURL(/\/audit$/);
  });

  test("an unknown role keeps the write actions and hides the admin menu", async ({ page, request }) => {
    await controlMock(request, { role: "admin" });
    await login(page);
    await controlMock(request, { failMe: 20 });
    await page.goto("/katalog");
    await expect(page.locator('[data-sidebar="menu"]').getByRole("link", { name: "Scan baru" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Audit" })).toHaveCount(0);
  });
});

for (const [width, dark] of [[390, false], [1280, false], [1280, true]] as const) {
  test.describe(`axe at ${width} px${dark ? ", dark" : ""}`, () => {
    test.beforeEach(async ({ page, request }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((value) => localStorage.setItem("ceteris-theme", value ? "dark" : "light"), dark);
      await controlMock(request, { role: "admin" });
      await login(page);
    });

    test("10 Pengguna, with the confirmation dialog", async ({ page }) => {
      await page.goto("/pengguna");
      const users = page.getByTestId(width < 768 ? "kartu-pengguna" : "tabel-pengguna");
      await expect(users).toBeVisible();
      expect(await axe(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await users.getByRole("button", { name: "Nonaktifkan analis@example.com" }).click();
      await expect(page.getByTestId("dialog-pengguna")).toBeVisible();
      expect(await axe(page)).toEqual([]);
    });

    test("11 Audit, with the details sheet", async ({ page }) => {
      await page.goto("/audit");
      const events = page.getByTestId(width < 768 ? "kartu-audit" : "tabel-audit");
      await expect(events).toBeVisible();
      expect(await axe(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await events.getByRole("button", { name: /Rincian/ }).first().click();
      await expect(page.getByTestId("rincian-audit")).toBeVisible();
      expect(await axe(page)).toEqual([]);
    });
  });
}
