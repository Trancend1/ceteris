/**
 * Web session and BFF (ADR 0028 K3, ui-design.md 3.2, K-14).
 */
import { expect, test } from "@playwright/test";

import { safeNext, secondsUntil, SESSION_COOKIE, SESSION_MAX_AGE_S } from "../src/lib/session";

test.describe("safeNext (`lanjut`)", () => {
  for (const [input, expected] of [
    ["/scan/scn_1", "/scan/scn_1"],
    ["/dataset?x=1", "/dataset?x=1"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["https://evil.example", "/"],
    ["javascript:alert(1)", "/"],
    ["scan", "/"],
    ["", "/"],
    [null, "/"],
    ["/a\nb", "/"],
  ] as const) {
    test(`${JSON.stringify(input)} -> ${expected}`, () => {
      expect(safeNext(input)).toBe(expected);
    });
  }
});

test("cookie lifetime follows the token and is capped at 12 hours", () => {
  const now = Date.parse("2026-12-06T00:00:00Z");
  expect(secondsUntil("2026-12-06T01:00:00Z", now)).toBe(3600);
  expect(secondsUntil("2026-12-08T00:00:00Z", now)).toBe(SESSION_MAX_AGE_S);
  expect(secondsUntil("2026-12-05T00:00:00Z", now)).toBe(0);
  expect(secondsUntil(null, now)).toBe(SESSION_MAX_AGE_S);
});

test("login keeps the token in an httpOnly cookie and never returns it", async ({ page }) => {
  await page.goto("/");
  const login = await page.request.post("/api/auth/login", {
    data: { email: "uji@example.com", password: "kata-sandi-uji-12" },
  });
  expect(login.status()).toBe(200);
  const body = await login.json();
  expect(body).not.toHaveProperty("token");
  expect(JSON.stringify(body)).not.toContain("ctr_");

  const cookie = (await page.context().cookies()).find((c) => c.name === SESSION_COOKIE);
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Strict");
  expect(cookie?.path).toBe("/");

  // Browser JavaScript cannot read it.
  expect(await page.evaluate(() => document.cookie)).not.toContain(SESSION_COOKIE);
});

test("wrong credentials pass the API error through and set no cookie", async ({ page }) => {
  const login = await page.request.post("/api/auth/login", {
    data: { email: "uji@example.com", password: "salah" },
  });
  expect(login.status()).toBe(401);
  expect((await login.json()).error.code).toBe("unauthorized");
  const cookie = (await page.context().cookies()).find((c) => c.name === SESSION_COOKIE);
  expect(cookie).toBeUndefined();
});

test("the BFF adds the bearer token and logout revokes and clears it", async ({ page }) => {
  const anon = await page.request.get("/api/v1/me");
  expect(anon.status()).toBe(401);

  await page.request.post("/api/auth/login", {
    data: { email: "uji@example.com", password: "kata-sandi-uji-12" },
  });
  const me = await page.request.get("/api/v1/me");
  expect(me.status()).toBe(200);
  expect((await me.json()).email).toBe("uji@example.com");
  expect(me.headers()["x-request-id"]).toBe("mock");

  const list = await page.request.get("/api/v1/datasets?limit=1");
  expect(list.status()).toBe(200);

  const logout = await page.request.post("/api/auth/logout");
  expect(logout.status()).toBe(204);
  const cookie = (await page.context().cookies()).find((c) => c.name === SESSION_COOKIE);
  expect(cookie).toBeUndefined();
  expect((await page.request.get("/api/v1/me")).status()).toBe(401);
});

test("login rejects cross-site requests and non-JSON bodies (login CSRF)", async ({ page }) => {
  const crossSite = await page.request.post("/api/auth/login", {
    headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" },
    data: { email: "uji@example.com", password: "kata-sandi-uji-12" },
  });
  expect(crossSite.status()).toBe(403);

  const wrongOrigin = await page.request.post("/api/auth/login", {
    headers: { origin: "https://evil.example" },
    data: { email: "uji@example.com", password: "kata-sandi-uji-12" },
  });
  expect(wrongOrigin.status()).toBe(403);

  const plainForm = await page.request.post("/api/auth/login", {
    headers: { "content-type": "text/plain" },
    data: JSON.stringify({ email: "uji@example.com", password: "kata-sandi-uji-12" }),
  });
  expect(plainForm.status()).toBe(415);

  const cookie = (await page.context().cookies()).find((c) => c.name === SESSION_COOKIE);
  expect(cookie).toBeUndefined();
});

test("same-origin browser login from the page still works", async ({ page }) => {
  await page.goto("/");
  const status = await page.evaluate(async () => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "uji@example.com", password: "kata-sandi-uji-12" }),
    });
    return res.status;
  });
  expect(status).toBe(200);
  expect(await page.evaluate(async () => (await fetch("/api/v1/me")).status)).toBe(200);

  const crossLogout = await page.request.post("/api/auth/logout", {
    headers: { origin: "https://evil.example" },
  });
  expect(crossLogout.status()).toBe(403);
  const crossProxy = await page.request.post("/api/v1/datasets", {
    headers: { origin: "https://evil.example" },
    data: { name: "x", target: "y" },
  });
  expect(crossProxy.status()).toBe(403);
});
