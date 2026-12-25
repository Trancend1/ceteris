/**
 * Production readiness of the web (execution-plan.md Phase 14): security headers and CSP, global
 * page states, redirects behind a reverse proxy (U-2), BFF request IDs (W-03), start-up env checks
 * (W-02), the system theme (W-06), and the `/v1` additions of Phase 13 (U-3, U-4, 429, 503).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { API_ERROR_TITLES, retentionNotice, scanErrorTitle, UNREADABLE_FILE_TITLE } from "../src/lib/catalog";
import { envProblems, retentionDays } from "../src/lib/env";
import { controlMock, CSV, finishScan, login, mockState, mockTrace, resetMock, seedScan } from "./helpers";

/** shadcn `Alert` with role=alert (excludes the Next.js route announcer). */
const ALERT = '[data-slot="alert"][role="alert"]';
/** As seen by the web behind Caddy: the public host differs from the one the server listens on. */
const PROXIED = { "x-forwarded-host": "ceteris.example", "x-forwarded-proto": "https" };

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) }));
}

/** Console errors and CSP violations while `run` executes. */
async function consoleErrors(page: Page, run: () => Promise<void>): Promise<string[]> {
  const errors: string[] = [];
  page.on("console", (message) => {
    // HTTP error statuses (e.g. the 404 of an unanswered feedback question) are not script errors.
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) {
      errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  await run();
  return errors;
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("environment (W-02)", () => {
  test("production needs CETERIS_API_URL; values are checked", () => {
    expect(envProblems({ NODE_ENV: "production" })).toEqual(["CETERIS_API_URL is required in production"]);
    expect(envProblems({ NODE_ENV: "development" })).toEqual([]);
    expect(envProblems({ NODE_ENV: "production", CETERIS_API_URL: "http://api:8000" })).toEqual([]);
    expect(envProblems({ CETERIS_API_URL: "api:8000/x" })).toHaveLength(1);
    expect(envProblems({ CETERIS_EXPORT_TZ: "Mars/Olympus" })).toHaveLength(1);
    expect(envProblems({ CETERIS_RETENTION_DAYS: "-1" })).toHaveLength(1);
    expect(envProblems({ CETERIS_RETENTION_DAYS: "0" })).toEqual([]);
  });

  test("retention days: default 30, 0 turns deletion off (D-13, KP-8)", () => {
    expect(retentionDays({})).toBe(30);
    expect(retentionDays({ CETERIS_RETENTION_DAYS: "45" })).toBe(45);
    expect(retentionDays({ CETERIS_RETENTION_DAYS: "0" })).toBe(0);
    expect(retentionNotice(30)).toContain("disimpan 30 hari untuk audit");
    expect(retentionNotice(0)).toContain("tidak dihapus otomatis");
  });
});

test.describe("security headers and CSP", () => {
  test("pages carry a nonce CSP and the security headers", async ({ page }) => {
    const response = await page.goto("/masuk");
    const headers = response!.headers();
    const csp = headers["content-security-policy"];
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    expect(nonce).toBeTruthy();
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["x-powered-by"]).toBeUndefined();

    // Every script on the page carries the request's nonce, including the theme script.
    const scripts = await page.locator("script").evaluateAll((nodes) =>
      nodes.map((n) => ({ nonce: (n as HTMLScriptElement).nonce, src: (n as HTMLScriptElement).src })),
    );
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) expect(script.nonce, script.src || "inline").toBe(nonce);

    // A fresh nonce per request.
    const again = (await page.request.get("/masuk")).headers()["content-security-policy"];
    expect(/'nonce-([^']+)'/.exec(again)?.[1]).not.toBe(nonce);
  });

  test("screens 00–03 and the chart run under the CSP without console errors", async ({ page, request }) => {
    const { scanId } = await seedScan(request, "churn");
    await finishScan(request, scanId);
    const errors = await consoleErrors(page, async () => {
      await page.goto("/masuk");
      await page.getByLabel("Email").fill("uji@example.com");
      await page.getByLabel("Kata sandi").fill("kata-sandi-uji-12");
      await page.getByRole("button", { name: "Masuk" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Scan baru" })).toBeVisible();
      await page.goto(`/scan/${scanId}`);
      await expect(page.getByRole("heading", { level: 1, name: "churn" })).toBeVisible();
      await expect(page.locator("[data-testid=laporan] svg").first()).toBeVisible();
      await page.goto("/uji/grafik");
      await expect(page.locator("svg").first()).toBeVisible();
    });
    expect(errors).toEqual([]);
  });

  test("API routes get the security headers too", async ({ page }) => {
    const response = await page.request.get("/api/v1/me");
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
    expect(response.headers()["x-frame-options"]).toBe("DENY");
  });
});

test.describe("redirects behind a reverse proxy (U-2)", () => {
  test("no session: the Location is relative, not the internal host", async ({ page }) => {
    const response = await page.request.get("/scan/scn_x?tab=1", { headers: PROXIED, maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers()["location"]).toBe("/masuk?lanjut=%2Fscan%2Fscn_x%3Ftab%3D1");
  });

  test("session ended on the server: screen and export redirects stay relative", async ({ page, request }) => {
    const { scanId } = await seedScan(request, "churn");
    await finishScan(request, scanId);
    await login(page);
    await controlMock(request, { expireSession: true });

    const screen = await page.request.get("/", { headers: PROXIED, maxRedirects: 0 });
    expect(screen.status()).toBe(307);
    expect(screen.headers()["location"]).toMatch(/^\/masuk\?lanjut=%2F&sesi=habis$/);

    const exported = await page.request.get(`/scan/${scanId}/ekspor`, { headers: PROXIED, maxRedirects: 0 });
    expect(exported.status()).toBe(307);
    expect(exported.headers()["location"]).toBe(`/masuk?lanjut=%2Fscan%2F${scanId}&sesi=habis`);
  });
});

test.describe("global page states (W-01)", () => {
  test("an unknown page shows the not-found state, accessible", async ({ page }) => {
    await login(page);
    const response = await page.goto("/tidak-ada-di-sini");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ke beranda" })).toHaveAttribute("href", "/");
    expect(await axe(page)).toEqual([]);
  });

  test("a render error shows the error state with its code and Coba lagi, accessible", async ({ page }) => {
    await page.goto("/uji/galat");
    const state = page.locator('[data-slot="empty"][role="alert"]');
    await expect(state.getByRole("heading", { level: 1, name: "Halaman ini gagal ditampilkan" })).toBeVisible();
    await expect(state.locator("code")).not.toBeEmpty();
    await expect(state).not.toContainText("uji galat render"); // no server message in production
    await expect(state.getByRole("button", { name: "Coba lagi" })).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });
});

test.describe("BFF request IDs and forwarded client address (W-03, S-01)", () => {
  test("an incoming x-request-id goes to the API; otherwise one is generated and returned", async ({ page, request }) => {
    await login(page);
    await page.request.get("/api/v1/datasets", { headers: { "x-request-id": "uji-req-123" } });
    expect((await mockTrace(request)).lastRequestId).toBe("uji-req-123");

    const response = await page.request.get("/api/v1/datasets");
    const generated = (await mockTrace(request)).lastRequestId;
    expect(generated).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers()["x-request-id"]).toBe(generated);

    // Malformed IDs are replaced, not passed on.
    await page.request.get("/api/v1/datasets", { headers: { "x-request-id": "bad id\twith spaces" } });
    expect((await mockTrace(request)).lastRequestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  test("login and the proxy pass X-Forwarded-For from the TLS proxy to the API unchanged", async ({ page, request }) => {
    await page.request.post("/api/auth/login", {
      headers: { "x-forwarded-for": "203.0.113.7" },
      data: { email: "uji@example.com", password: "kata-sandi-uji-12" },
    });
    expect((await mockTrace(request)).lastForwardedFor).toBe("203.0.113.7");
    await page.request.get("/api/v1/me", { headers: { "x-forwarded-for": "203.0.113.8, 10.0.0.2" } });
    expect((await mockTrace(request)).lastForwardedFor).toBe("203.0.113.8, 10.0.0.2");
  });
});

test("theme mode Sistem follows an OS change after load (W-06)", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/masuk");
  const dark = () => page.evaluate(() => document.documentElement.classList.contains("dark"));
  expect(await dark()).toBe(false);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(dark).toBe(true);

  // An explicit choice is kept when the OS changes.
  await page.evaluate(() => localStorage.setItem("ceteris-theme", "light"));
  await page.reload();
  expect(await dark()).toBe(false);
  await page.emulateMedia({ colorScheme: "light" });
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await dark()).toBe(false);
});

test("IDs and codes are set in a loaded monospace font (W-05)", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-lambat");
  await login(page);
  await page.goto(`/scan/${scanId}`);
  await page.getByText("ID scan").waitFor();
  const family = await page.locator("code").first().evaluate((el) => getComputedStyle(el).fontFamily);
  expect(family).toMatch(/Geist Mono/i);
  expect(await page.evaluate(() => document.fonts.check('12px "Geist Mono"'))).toBe(true);
});

test.describe("/v1 additions (Phase 13)", () => {
  test("upload screen shows the retention notice from the server (D-13, KP-8)", async ({ page }) => {
    await login(page);
    await page.goto("/");
    await expect(page.getByTestId("retensi")).toHaveText(retentionNotice(30));
  });

  test("login 429 rate_limited shows its own alert with the wait (S-01)", async ({ page, request }) => {
    await controlMock(request, { loginRateLimited: 1 });
    await page.goto("/masuk");
    await page.getByLabel("Email").fill("uji@example.com");
    await page.getByLabel("Kata sandi").fill("kata-sandi-uji-12");
    await page.getByRole("button", { name: "Masuk" }).click();
    const alert = page.locator(ALERT);
    await expect(alert).toContainText(API_ERROR_TITLES.rate_limited);
    await expect(alert).toContainText("Coba lagi dalam 2 menit.");
    expect(await axe(page)).toEqual([]);
  });

  test("scan creation 503 unavailable (queue down) shows its own alert and retry works", async ({ page, request }) => {
    await controlMock(request, { queueDown: 1 });
    await login(page);
    await page.goto("/");
    await page.getByLabel("Berkas data").setInputFiles(CSV);
    await page.getByLabel("Kolom target").fill("class");
    await page.getByRole("button", { name: "Mulai scan" }).click();
    const alert = page.locator(ALERT);
    await expect(alert).toContainText(API_ERROR_TITLES.unavailable);
    await expect(alert).toContainText("unavailable");
    await alert.getByRole("button", { name: "Coba lagi" }).click();
    await expect(page).toHaveURL(/\/scan\/scn_/);
    expect((await mockState(request)).datasets).toBe(1); // C-7: the dataset is reused
  });

  test("an unreadable failure (`unreadable`) gets the reading title and hint (U-4)", async ({ page, request }) => {
    expect(scanErrorTitle({ code: "unreadable", message: "ArrowInvalid" }).title).toBe(UNREADABLE_FILE_TITLE);
    expect(scanErrorTitle({ code: "internal", message: "ParserError" }).title).toBe(UNREADABLE_FILE_TITLE);
    expect(scanErrorTitle({ code: "internal", message: "KeyError" }).title).not.toBe(UNREADABLE_FILE_TITLE);

    const { scanId } = await seedScan(request, "data-takterbaca");
    await login(page);
    await page.goto(`/scan/${scanId}`);
    const alert = page.locator(ALERT);
    await expect(alert).toContainText(UNREADABLE_FILE_TITLE, { timeout: 15_000 });
    await expect(alert).toContainText("Pastikan pemisah kolom adalah koma dan encoding UTF-8.");
    await expect(alert).toContainText("ParserError");
  });

  test("the export takes the dataset name from the scan, without a dataset call (U-3)", async ({ page, request }) => {
    const { scanId } = await seedScan(request, "churn");
    await finishScan(request, scanId);
    await login(page);
    const before = (await mockTrace(request)).datasetReads;
    const response = await page.request.get(`/scan/${scanId}/ekspor`);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain("<h1>churn</h1>");
    expect((await mockTrace(request)).datasetReads).toBe(before);
  });
});
