/**
 * Polling with a fake clock (ui-design.md 4.3 C-5, 8): delays 2 s ×1.5 up to 10 s, pause while the
 * tab is hidden, network alert after 3 failures, 409 on the report triggers one more poll.
 */
import { expect, test, type Page } from "@playwright/test";

import { controlMock, finishScan, login, resetMock, seedScan } from "./helpers";

/** shadcn `Alert` with role=alert (excludes the Next.js route announcer). */
const ALERT = '[data-slot="alert"][role="alert"]';

function countScanReads(page: Page, scanId: string) {
  const reads: number[] = [];
  page.on("request", (request) => {
    if (request.method() === "GET" && new URL(request.url()).pathname === `/api/v1/scans/${scanId}`) {
      reads.push(Date.now());
    }
  });
  return reads;
}

async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (value ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test("delays grow from 2 s by ×1.5 and pause while the tab is hidden", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-lambat");
  await login(page);
  await page.clock.install();
  const reads = countScanReads(page, scanId);
  await page.goto(`/scan/${scanId}`);
  await page.getByText("ID scan").waitFor();

  await page.clock.runFor(1900);
  expect(reads).toHaveLength(0);
  await page.clock.runFor(200); // 2 s
  await expect.poll(() => reads.length).toBe(1);
  await page.clock.runFor(2900);
  expect(reads).toHaveLength(1);
  await page.clock.runFor(200); // +3 s
  await expect.poll(() => reads.length).toBe(2);
  await page.clock.runFor(4600); // +4,5 s
  await expect.poll(() => reads.length).toBe(3);

  await setHidden(page, true);
  await page.clock.runFor(60_000);
  expect(reads).toHaveLength(3);

  await setHidden(page, false); // one request at once
  await expect.poll(() => reads.length).toBe(4);
  await page.clock.runFor(2100); // back to 2 s
  await expect.poll(() => reads.length).toBe(5);
});

test("three failures in a row show the network alert while polling continues", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-lambat");
  await login(page);
  await page.clock.install();
  await controlMock(request, { failScanReads: 3 });
  const reads = countScanReads(page, scanId);
  await page.goto(`/scan/${scanId}`);
  await page.getByText("ID scan").waitFor();

  for (const step of [2000, 3000, 4500]) {
    const before = reads.length;
    await page.clock.runFor(step + 50);
    await expect.poll(() => reads.length).toBe(before + 1);
  }
  await expect(page.locator(ALERT)).toContainText("Tidak dapat menghubungi server Ceteris.");
  await page.clock.runFor(10_050); // 10 s after 3 failures
  await expect.poll(() => reads.length).toBe(4);
  await expect(page.getByText("Antre")).toBeVisible();
  await expect(page.locator(ALERT)).toHaveCount(0);
});

test("409 on the report triggers one more poll before the report opens", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "churn");
  await finishScan(request, scanId);
  await controlMock(request, { reportNotReady: 1 });
  await login(page);
  await page.clock.install();
  const reads = countScanReads(page, scanId);
  await page.goto(`/scan/${scanId}`);
  await page.getByText("ID scan").waitFor();
  await page.clock.runFor(2050);
  await expect.poll(() => reads.length).toBe(1);
  await page.clock.runFor(3050);
  await expect.poll(() => reads.length).toBe(2);
  await expect(page.getByRole("heading", { level: 1, name: "churn" })).toBeVisible();
});

test("a scan queued for over 15 minutes shows the long-running alert (W5-K5)", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-lambat");
  await login(page);
  await page.clock.install();
  await page.goto(`/scan/${scanId}`);
  await page.getByText("ID scan").waitFor();
  await page.clock.runFor(2050);
  await expect(page.getByText("Antre")).toBeVisible();
  await page.clock.fastForward(16 * 60 * 1000);
  await expect(page.getByText("Scan berjalan lebih lama dari biasanya").first()).toBeVisible();
});
