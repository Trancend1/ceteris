import type { APIRequestContext, Page } from "@playwright/test";

export const MOCK_API = `http://127.0.0.1:${process.env.MOCK_API_PORT ?? 3199}`;
export const PASSWORD = "kata-sandi-uji-12";

export async function resetMock(request: APIRequestContext) {
  await request.post(`${MOCK_API}/__reset`);
}

export async function controlMock(request: APIRequestContext, values: Record<string, unknown>) {
  await request.post(`${MOCK_API}/__control`, { data: values });
}

export async function mockState(request: APIRequestContext): Promise<{ datasets: number; scans: number }> {
  const { datasets, scans } = await mockTrace(request);
  return { datasets, scans };
}

/** Counters plus what the BFF last sent to the mock (W-03, S-01, U-3). */
export async function mockTrace(request: APIRequestContext): Promise<{
  datasets: number;
  scans: number;
  datasetReads: number;
  lastRequestId: string | null;
  lastForwardedFor: string | null;
  lastFollowupQuery: string | null;
  lastGatePolicy: Record<string, unknown> | null;
}> {
  return (await request.get(`${MOCK_API}/__state`)).json();
}

/** Log in through the BFF so the httpOnly cookie lands in the page context. */
export async function login(page: Page) {
  const response = await page.request.post("/api/auth/login", {
    data: { email: "uji@example.com", password: PASSWORD },
  });
  if (!response.ok()) throw new Error(`login failed: ${response.status()}`);
}

/** Create a dataset and a scan straight on the mock API (bypassing the UI). */
export async function seedScan(request: APIRequestContext, name: string): Promise<{ scanId: string; datasetId: string }> {
  const headers = { authorization: "Bearer ctr_mock-session-token" };
  await request.post(`${MOCK_API}/v1/auth/login`, { data: { email: "uji@example.com", password: PASSWORD } });
  const dataset = await (
    await request.post(`${MOCK_API}/v1/datasets`, { headers, data: { name, target: "class" } })
  ).json();
  const scan = await (
    await request.post(`${MOCK_API}/v1/scans`, {
      headers,
      multipart: {
        dataset_id: dataset.id,
        file: { name: "data.csv", mimeType: "text/csv", buffer: Buffer.from("a,class\n1,0\n") },
      },
    })
  ).json();
  return { scanId: scan.id, datasetId: dataset.id };
}

/** Advance a seeded scan to its final state (the mock moves one step per read). */
export async function finishScan(request: APIRequestContext, scanId: string) {
  const headers = { authorization: "Bearer ctr_mock-session-token" };
  for (let i = 0; i < 3; i += 1) await request.get(`${MOCK_API}/v1/scans/${scanId}`, { headers });
}

export const CSV = { name: "churn.csv", mimeType: "text/csv", buffer: Buffer.from("a,class\n1,0\n2,1\n") };

/** Upload one more scan to an existing dataset on the mock API and, by default, finish it. */
export async function addScan(request: APIRequestContext, datasetId: string, finish = true): Promise<string> {
  const headers = { authorization: "Bearer ctr_mock-session-token" };
  const scan = await (
    await request.post(`${MOCK_API}/v1/scans`, {
      headers,
      multipart: {
        dataset_id: datasetId,
        file: { name: "data.csv", mimeType: "text/csv", buffer: Buffer.from("a,class\n1,0\n") },
      },
    })
  ).json();
  if (finish) await finishScan(request, scan.id);
  return scan.id;
}

/** One follow-up for `controlMock(request, { followups: [...] })` (Phase 26, BR-57). */
export function followup(id: string, values: Record<string, unknown> = {}) {
  return {
    id,
    source: "scan",
    dataset_id: "ds_x",
    dataset_name: "churn",
    kind: "missing",
    series: null,
    period: null,
    status: "open",
    assignee: null,
    version: 1,
    present: true,
    reopened: false,
    rows_affected_pct: 18,
    last_seen_at: "2026-12-20T03:00:00Z",
    last_scan_id: null,
    created_at: "2026-12-20T03:00:00Z",
    updated_at: "2026-12-20T03:00:00Z",
    events: [],
    ...values,
  };
}
