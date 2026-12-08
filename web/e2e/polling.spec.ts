/**
 * Polling with a fake clock (ui-design.md 4.3 C-5, 8): the first request goes out at once (W-07),
 * then delays 2 s ×1.5 up to 10 s, pause while the tab is hidden, network alert after 3 failures,
 * 409 on the report triggers one more poll.
 */
import { expect, test, type Page } from "@playwright/test";

import { controlMock, finishScan, login, resetMock, seedScan } from "./helpers";

/** shadcn `Alert` with role=alert (excludes the Next.js route announcer). */
const ALERT = '[data-slot="alert"][role="alert"]';

function countScanReads(page: Page, scanId: string) {
  const reads: number[] = [];
  const done: number[] = [];
  const isRead = (url: string, method: string) =>
    method === "GET" && new URL(url).pathname === `/api/v1/scans/${scanId}`;
  page.on("request", (request) => {
    if (isRead(request.url(), request.method())) reads.push(Date.now());
  });
  page.on("requestfinished", (request) => {
    if (isRead(request.url(), request.method())) done.push(Date.now());
  });
  return Object.assign(reads, { done });
}

async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (value ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

/**
 * Stop the fake clock from also running on wall time once the screen has loaded (Q-06): otherwise a
 * slow machine slips past a polling deadline between two test steps. The page needs a running clock
 * to load, so this is called after the first read.
 */
async function pauseClock(page: Page) {
  // A small step ahead, so the target is still in the future when the call arrives.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 200);
}

/**
 * Wait until read `n` has been answered and the page has scheduled the next one. With the clock
 * paused, the page schedules from the fake time at which the read fired, so later steps are exact.
 */
async function settled(page: Page, reads: ReturnType<typeof countScanReads>, n: number) {
  await expect.poll(() => reads.done.length).toBe(n);
  await page.waitForTimeout(150); // real time: lets the page handle the response
  expect(reads).toHaveLength(n);
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test("first read at once, then delays grow from 2 s by ×1.5 and pause while the tab is hidden", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-lambat");
  await login(page);
  await page.clock.install();
  const reads = countScanReads(page, scanId);
  await page.goto(`/scan/${scanId}`);
  await page.getByText("ID scan").waitFor();
  await settled(page, reads, 1); // at once (W-07)
  await pauseClock(page);

  // The clock ran on wall time until the pause, so the first gap is checked loosely; the read then
  // fires inside the 1,1 s window and the next delays count from the end of that window.
  await page.clock.runFor(1000);
  expect(reads).toHaveLength(1);
  await page.clock.runFor(1100); // 2 s after the first read
  await settled(page, reads, 2);
  await page.clock.runFor(2999);
  expect(reads).toHaveLength(2);
  await page.clock.runFor(1); // +3 s
  await settled(page, reads, 3);
  await page.clock.runFor(4499);
  expect(reads).toHaveLength(3);
  await page.clock.runFor(1); // +4,5 s
  await settled(page, reads, 4);

  await setHidden(page, true);
  await page.clock.runFor(60_000);
  expect(reads).toHaveLength(4);

  await setHidden(page, false); // one request at once
  await settled(page, reads, 5);
  await page.clock.runFor(1999);
  expect(reads).toHaveLength(5);
  await page.clock.runFor(1); // back to 2 s
  await settled(page, reads, 6);
});

test("three failures in a row show the network alert while polling continues", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-lambat");
  await login(page);
  await page.clock.install();
  await controlMock(request, { failScanReads: 3 });
  const reads = countScanReads(page, scanId);
  await page.goto(`/scan/${scanId}`);
  await page.getByText("ID scan").waitFor();
  await settled(page, reads, 1); // first failure, at once
  await pauseClock(page);

  await page.clock.runFor(2100); // second failure, 2 s after the first (loose, see above)
  await settled(page, reads, 2);
  await page.clock.runFor(2999);
  expect(reads).toHaveLength(2);
  await page.clock.runFor(1); // third failure, 3 s later
  await settled(page, reads, 3);
  await expect(page.locator(ALERT)).toContainText("Tidak dapat menghubungi server Ceteris.");
  await page.clock.runFor(9999);
  expect(reads).toHaveLength(3);
  await page.clock.runFor(1); // 10 s after 3 failures
  await settled(page, reads, 4);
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
  await expect.poll(() => reads.length).toBe(1); // at once: done, report 409
  await page.clock.runFor(2050);
  await expect.poll(() => reads.length).toBe(2);
  await expect(page.getByRole("heading", { level: 1, name: "churn" })).toBeVisible();
});

test("a scan queued for over 15 minutes shows the long-running alert (W5-K5)", async ({ page, request }) => {
  const { scanId } = await seedScan(request, "data-lambat");
  await login(page);
  await page.clock.install();
  await page.goto(`/scan/${scanId}`);
  await page.getByText("ID scan").waitFor();
  await expect(page.getByText("Antre")).toBeVisible(); // first read at once
  await page.clock.fastForward(16 * 60 * 1000);
  await expect(page.getByText("Scan berjalan lebih lama dari biasanya").first()).toBeVisible();
});
