/**
 * Server-side access to `/v1` with the session cookie (ADR 0028 K3). Used by server components
 * and the export route; the token never reaches browser code.
 */
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import type { ApiFailure, ErrorBody } from "@/lib/api/call";
import { serverApi } from "@/lib/api/client";
import { loginUrl, SESSION_COOKIE } from "@/lib/session";

const PATH_HEADER = "x-ceteris-path"; // set by src/proxy.ts

export async function serverSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const path = (await headers()).get(PATH_HEADER) ?? "/";
  return { api: serverApi(token), path };
}

/** 401 from the API: the session is over; come back to `path` after login (ui-design.md 3.2). */
export function sessionExpired(path: string): never {
  redirect(loginUrl(path));
}

/**
 * End the session when any of the API results is a 401 (W-08). `null` stands for a call that got
 * no HTTP response; the caller shows its own network state for it.
 */
export function expireOn401(path: string, ...results: ({ response: Response } | null | undefined)[]): void {
  if (results.some((result) => result?.response.status === 401)) sessionExpired(path);
}

/**
 * The signed-in account from `GET /v1/me`, asked once per request (layout and page share it). `null`
 * when the API did not answer: the role is then unknown (ui-design.md 4.15).
 */
export const loadMe = cache(async () => {
  const { api, path } = await serverSession();
  const me = await api.GET("/v1/me").catch(() => null);
  expireOn401(path, me);
  return me?.data ?? null;
});

/**
 * Failure of a server-side `/v1` call for `ApiAlert` (ui-design.md 3.2): no response is a network
 * failure; any HTTP error keeps the API's code and message instead of "server unreachable".
 */
export function failureOf(result: { response: Response; error?: unknown } | null | undefined): ApiFailure {
  if (!result) return { kind: "network" };
  const status = result.response.status;
  const body = (result.error as { error?: ErrorBody } | undefined)?.error;
  return {
    kind: "http",
    status,
    error: body ?? { code: `http_${status}`, message: `HTTP ${status}`, details: [] },
  };
}
