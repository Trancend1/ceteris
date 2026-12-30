"use client";

/**
 * Browser-side result handling for `/v1` calls through the BFF (ui-design.md 3.2):
 * 401 ends the session and goes to `/masuk?lanjut=<current route>`; no HTTP response (or the BFF's
 * 503 `upstream_unreachable`) is a network failure; anything else is returned as the API error body.
 */
import { loginUrl, UPSTREAM_UNREACHABLE } from "@/lib/session";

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
  if (status === 503 && error.code === UPSTREAM_UNREACHABLE) return { ok: false, failure: { kind: "network" } };
  return { ok: false, failure: { kind: "http", status, error } };
}

/**
 * Per-field messages of a 422 `validation` body (ui-design.md 3.2): the last `loc` element names
 * the field. Only fields in `known` are kept.
 */
export function fieldErrors<F extends string>(details: unknown[] | undefined, known: readonly F[]): Partial<Record<F, string>> {
  const errors: Partial<Record<F, string>> = {};
  for (const detail of (details ?? []) as { loc?: unknown[]; msg?: unknown }[]) {
    const field = detail?.loc?.at(-1);
    if (known.includes(field as F) && typeof detail.msg === "string") errors[field as F] = fieldMessage(detail.msg);
  }
  return errors;
}

/**
 * The API passes Pydantic's English validation text through; the common cases are shown in
 * Indonesian (G8 00-2, 06-3). Anything else is shown as received.
 */
export function fieldMessage(msg: string): string {
  if (msg === "Field required") return "Wajib diisi.";
  const atLeast = /^String should have at least (\d+) characters?$/.exec(msg);
  if (atLeast) return atLeast[1] === "1" ? "Wajib diisi." : `Minimal ${atLeast[1]} karakter.`;
  const atMost = /^String should have at most (\d+) characters?$/.exec(msg);
  if (atMost) return `Maksimal ${atMost[1]} karakter.`;
  if (msg.startsWith("value is not a valid email address")) return "Alamat email tidak sah.";
  const bound = /^Input should be (greater|less) than or equal to (\d+(?:\.\d+)?)$/.exec(msg);
  if (bound) return `${bound[1] === "greater" ? "Minimal" : "Maksimal"} ${bound[2].replace(".", ",")}.`;
  // Pydantic puts this in front of messages the server wrote itself.
  return msg.replace(/^Value error, /, "");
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
