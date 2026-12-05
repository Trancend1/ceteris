/**
 * <CeterisChart> (execution-plan.md Phase 10 completion criteria; ui-design.md 5, 9 test plan):
 * theme switches with the mode, the chart resizes with its container, and the empty and loading
 * states render.
 */
import { expect, test } from "@playwright/test";

const chart = '[data-testid="frame"] [data-slot="ceteris-chart"]';

test.beforeEach(async ({ page }) => {
  await page.goto("/uji/grafik");
  await page.getByTestId("light").click();
  await expect(page.locator(`${chart} svg`)).toBeVisible();
});

test("theme colours follow the light/dark mode", async ({ page }) => {
  const host = page.locator(chart);
  const light = await host.getAttribute("data-chart-foreground");
  expect(light).toMatch(/^rgb/);

  await page.getByTestId("dark").click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(host).not.toHaveAttribute("data-chart-foreground", light ?? "");
  const dark = await host.getAttribute("data-chart-foreground");
  expect(dark).toMatch(/^rgb/);
  await expect(page.locator(`${chart} svg`)).toBeVisible();
});

test("the chart resizes with its container", async ({ page }) => {
  const svg = page.locator(`${chart} svg`);
  const before = Number(await svg.getAttribute("width"));
  expect(before).toBeGreaterThan(600);
  await page.getByTestId("narrow").click();
  await expect.poll(async () => Number(await svg.getAttribute("width"))).toBeLessThan(330);
});

test("accessibility: the chart has an Indonesian label", async ({ page }) => {
  const host = page.locator(chart);
  await expect(host).toHaveAttribute("role", "img");
  await expect(host).toHaveAttribute("aria-label", /Interval ΔAUC 90%/);
});

test("empty and loading states", async ({ page }) => {
  const empty = page.locator('[data-testid="empty-frame"] [data-slot="ceteris-chart"]');
  await expect(empty).toHaveAttribute("data-state", "empty");
  await expect(empty).toContainText("Belum ada data");
  await expect(empty.locator("svg")).toHaveCount(0);

  const loading = page.locator('[data-testid="loading-frame"] [data-slot="ceteris-chart"]');
  await expect(loading).toHaveAttribute("data-state", "loading");
  await expect(loading).toHaveAttribute("aria-busy", "true");
});

