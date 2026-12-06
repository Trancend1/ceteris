"use client";

/**
 * Browser-side result handling for `/v1` calls through the BFF (ui-design.md 3.2):
 * 401 ends the session and goes to `/masuk?lanjut=<current route>`; no HTTP response (or the BFF's
 * 503 `unavailable`) is a network failure; anything else is returned as the API error body.
 */
import { loginUrl } from "@/lib/session";

import type { Schemas } from "./client";

export type ErrorBody = Schemas["ErrorBody"];

export type ApiFailure =
  | { kind: "network" }
  | { kind: "http"; status: number; error: ErrorBody };

export type ApiResult<T> = { ok: true; data: T; status: number } | { ok: false; failure: ApiFailure };

/** Leave for the login screen and come back to the current route afterwards. */
export function endSession(): void {
  window.location.assign(loginUrl(window.location.pathname + window.location.search));
}

function errorBody(value: unknown, status: number): ErrorBody {
  const error = (value as { error?: Partial<ErrorBody> } | null | undefined)?.error;
  return {
    code: typeof error?.code === "string" ? error.code : "http",
    message: typeof error?.message === "string" ? error.message : `HTTP ${status}`,
    details: Array.isArray(error?.details) ? error.details : [],
  };
}

/** Map an HTTP status and parsed body to a result; handles 401 by ending the session. */
export function toResult<T>(status: number, body: unknown): ApiResult<T> {
  if (status >= 200 && status < 300) return { ok: true, data: body as T, status };
  const error = errorBody(body, status);
  if (status === 401) {
    endSession();
    return { ok: false, failure: { kind: "http", status, error } };
  }
  if (status === 503 && error.code === "unavailable") return { ok: false, failure: { kind: "network" } };
  return { ok: false, failure: { kind: "http", status, error } };
}

/** Wrap an `openapi-fetch` call. */
export async function call<T>(
  request: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<ApiResult<T>> {
  try {
    const { data, error, response } = await request;
    return toResult<T>(response.status, response.ok ? data : error);
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }
}
