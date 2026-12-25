/**
 * Screen 06 Token API (ui-design.md 4.7, K-19; ADR 0032): create a token, see it exactly once,
 * copy it, revoke it with a confirmation, and handle a token already revoked elsewhere (404).
 * Web sessions have their own section (K-22, Phase 24; US8.6): see `understanding.spec.ts`.
 */
import { expect, test } from "@playwright/test";

import { login, MOCK_API, resetMock } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test("empty state, then create a token that is shown once", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await login(page);
  await page.goto("/token");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Token API");
  await expect(page.getByText("Belum ada token API")).toBeVisible();
  // The web session token (kind = session) is not an API token row (K-19, K-22).
  await expect(page.getByTestId("tabel-token")).toHaveCount(0);

  await page.getByRole("button", { name: "Buat token" }).first().click();
  const dialog = page.getByTestId("dialog-token");
  await dialog.getByLabel("Nama token").fill("CI churn");
  await dialog.getByRole("button", { name: "Buat" }).click();

  const secret = dialog.getByTestId("teks-token");
  await expect(secret).toHaveValue(/^ctr_tok_\d+_rahasia-uji$/);
  const value = await secret.inputValue();
  await expect(dialog.getByText("Token ini hanya tampil sekali.", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "Salin" }).click();
  await expect(dialog.getByTestId("status-salin")).toHaveText("Token disalin.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);

  await dialog.getByRole("button", { name: "Selesai" }).click();
  await expect(dialog).toHaveCount(0);
  const table = page.getByTestId("tabel-token");
  await expect(table.getByRole("cell", { name: "CI churn", exact: true })).toBeVisible();
  await expect(table.getByText("Belum pernah dipakai")).toBeVisible();
  // The token text is gone from the page and never stored.
  await expect(page.getByText(value)).toHaveCount(0);
  expect(await page.content()).not.toContain(value);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).not.toContain(
    value,
  );
  expect(page.url()).not.toContain(value);
});

test("an empty name is refused by the API per field", async ({ page }) => {
  await login(page);
  await page.goto("/token");
  await page.getByRole("button", { name: "Buat token" }).first().click();
  const dialog = page.getByTestId("dialog-token");
  // Spaces pass the browser's `required` check; the mock answers 422 like the API.
  await dialog.getByLabel("Nama token").fill(" ");
  await page.route("**/api/v1/tokens", (route) =>
    route.request().method() === "POST" ? route.continue({ postData: JSON.stringify({ name: "" }) }) : route.continue(),
  );
  await dialog.getByRole("button", { name: "Buat" }).click();
  await expect(dialog.getByText("Wajib diisi.")).toBeVisible();
  await expect(dialog.getByLabel("Nama token")).toHaveAttribute("aria-invalid", "true");
});

test("revoke asks first, can be cancelled, then removes the token", async ({ page, request }) => {
  const headers = { authorization: "Bearer ctr_mock-session-token" };
  await request.post(`${MOCK_API}/v1/auth/login`, { data: { email: "uji@example.com", password: "kata-sandi-uji-12" } });
  await request.post(`${MOCK_API}/v1/tokens`, { headers, data: { name: "notebook" } });
  await login(page);
  await page.goto("/token");

  await page.getByRole("button", { name: "Cabut token notebook" }).first().click();
  const confirm = page.getByTestId("dialog-cabut");
  await expect(confirm.getByRole("heading")).toHaveText("Cabut token notebook?");
  await expect(confirm.getByText("Tindakan ini tidak bisa dibatalkan.", { exact: false })).toBeVisible();
  await confirm.getByRole("button", { name: "Batal" }).click();
  await expect(page.getByTestId("tabel-token").getByRole("cell", { name: "notebook", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Cabut token notebook" }).first().click();
  await page.getByTestId("dialog-cabut").getByRole("button", { name: "Cabut token" }).click();
  await expect(page.getByTestId("status-token")).toHaveText("Token notebook dicabut.");
  await expect(page.getByText("Belum ada token API")).toBeVisible();
});

test("revoking a token already revoked elsewhere reloads the list", async ({ page, request }) => {
  const headers = { authorization: "Bearer ctr_mock-session-token" };
  await request.post(`${MOCK_API}/v1/auth/login`, { data: { email: "uji@example.com", password: "kata-sandi-uji-12" } });
  const issued = await (await request.post(`${MOCK_API}/v1/tokens`, { headers, data: { name: "lama" } })).json();
  await login(page);
  await page.goto("/token");
  await request.delete(`${MOCK_API}/v1/tokens/${issued.id}`, { headers });

  await page.getByRole("button", { name: "Cabut token lama" }).first().click();
  await page.getByTestId("dialog-cabut").getByRole("button", { name: "Cabut token" }).click();
  await expect(page.getByTestId("status-token")).toHaveText("Token sudah tidak aktif.");
  await expect(page.getByText("Belum ada token API")).toBeVisible();
});

test("focus returns to the opening button and the revoke status follows the dialog (G8 06-2, 06-8)", async ({
  page,
  request,
}) => {
  const headers = { authorization: "Bearer ctr_mock-session-token" };
  await request.post(`${MOCK_API}/v1/auth/login`, { data: { email: "uji@example.com", password: "kata-sandi-uji-12" } });
  await request.post(`${MOCK_API}/v1/tokens`, { headers, data: { name: "fokus" } });
  await login(page);
  await page.goto("/token");

  const create = page.getByRole("button", { name: "Buat token" }).first();
  await create.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("dialog-token")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(create).toBeFocused();

  const revoke = page.getByRole("button", { name: "Cabut token fokus" }).first();
  await revoke.click();
  await page.getByTestId("dialog-cabut").getByRole("button", { name: "Batal" }).click();
  await expect(revoke).toBeFocused();

  await revoke.click();
  await page.getByTestId("dialog-cabut").getByRole("button", { name: "Cabut token" }).click();
  // The row is gone, so focus lands on the header "Buat token" button instead of <body>.
  await expect(create).toBeFocused();
  await expect(page.getByTestId("status-token")).toHaveText("Token fokus dicabut.");
});

test("the account menu links to the token screen (ui-design.md 4.9)", async ({ page }) => {
  await login(page);
  await page.goto("/");
  await page.getByRole("button", { name: /menu akun/ }).click();
  await page.getByRole("menuitem", { name: "Token API" }).click();
  await expect(page).toHaveURL(/\/token$/);
});
