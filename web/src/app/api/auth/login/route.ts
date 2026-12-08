import { NextResponse, type NextRequest } from "next/server";

import { errorResponse, unreachableResponse } from "@/lib/bff";
import { apiBaseUrl } from "@/lib/env";
import { errorName, logEvent, requestIdFrom } from "@/lib/log";
import { crossSiteRejection, requireJson } from "@/lib/same-origin";
import { secondsUntil, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";

/**
 * Login through the Next.js server (ADR 0028 K3): forward the credentials to
 * `POST /v1/auth/login`, keep the issued token in an httpOnly cookie, and return only
 * non-secret fields to the browser. The log line never holds the email, password or token (W-03).
 */
export async function POST(request: NextRequest) {
  const rejected = crossSiteRejection(request) ?? requireJson(request);
  if (rejected) return rejected;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(422, "validation", "permintaan tidak sah");
  }

  const started = Date.now();
  const requestId = requestIdFrom(request.headers);
  const headers = new Headers({ "content-type": "application/json", "x-request-id": requestId });
  // The API limits failed logins per email and per client IP (S-01); pass on the address the TLS
  // proxy saw, unchanged. Absent header: the API falls back to the connection address.
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) headers.set("x-forwarded-for", forwardedFor);
  let upstream: Response;
  try {
    upstream = await fetch(`${apiBaseUrl()}/v1/auth/login`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch (error) {
    logEvent("error", "bff.upstream_unreachable", {
      request_id: requestId,
      method: "POST",
      route: "/v1/auth/login",
      error: errorName(error),
    });
    return unreachableResponse(requestId);
  }
  logEvent(upstream.status >= 500 ? "error" : "info", "bff.login", {
    request_id: requestId,
    status: upstream.status,
    duration_ms: Date.now() - started,
  });

  const payload = await upstream.json().catch(() => null);
  if (!upstream.ok || !payload?.token) {
    const status = upstream.ok ? 502 : upstream.status;
    return payload?.error
      ? NextResponse.json({ error: payload.error }, { status, headers: { "x-request-id": requestId } })
      : errorResponse(status, "http", "galat", { headers: { "x-request-id": requestId } });
  }

  const response = NextResponse.json(
    { expires_at: payload.expires_at ?? null },
    { status: 200, headers: { "x-request-id": requestId } },
  );
  response.cookies.set(
    SESSION_COOKIE,
    String(payload.token),
    sessionCookieOptions(secondsUntil(payload.expires_at)),
  );
  return response;
}
