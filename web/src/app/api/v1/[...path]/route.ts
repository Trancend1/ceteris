import { NextResponse, type NextRequest } from "next/server";

import { unreachableResponse } from "@/lib/bff";
import { apiBaseUrl } from "@/lib/env";
import { errorName, logEvent, requestIdFrom } from "@/lib/log";
import { crossSiteRejection } from "@/lib/same-origin";
import { SESSION_COOKIE } from "@/lib/session";

/**
 * BFF proxy (ADR 0028 K3): the browser calls `/api/v1/...` with its cookie; the Next.js server
 * forwards to `<CETERIS_API_URL>/v1/...` with `Authorization: Bearer <token>`. The proxy does
 * not read or change bodies, so it computes nothing (AGENTS.md rule 12).
 *
 * Every request carries an `x-request-id` to the API (the browser's, or a new one) and is logged
 * as one JSON line with method, route, status and duration; never the token, cookie or body (W-03).
 */
/**
 * `x-forwarded-for` is set by the TLS proxy (Caddy) and passed on unchanged, so the API's per-IP
 * login limit (S-01) sees the browser's address rather than the web container's. The API trusts it
 * only from the edge network.
 */
const FORWARDED_REQUEST_HEADERS = ["accept", "content-type", "x-forwarded-for"];
const FORWARDED_RESPONSE_HEADERS = ["content-type", "x-request-id", "allow"];

async function proxy(request: NextRequest, context: RouteContext<"/api/v1/[...path]">) {
  if (!["GET", "HEAD"].includes(request.method)) {
    const rejected = crossSiteRejection(request);
    if (rejected) return rejected;
  }
  const started = Date.now();
  const requestId = requestIdFrom(request.headers);
  const { path } = await context.params;
  const route = `/v1/${path.map(encodeURIComponent).join("/")}`;
  const target = new URL(`${apiBaseUrl()}${route}`);
  target.search = request.nextUrl.search;

  const headers = new Headers({ "x-request-id": requestId });
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) headers.set("authorization", `Bearer ${token}`);

  const hasBody = !["GET", "HEAD"].includes(request.method);
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      // Required by Node fetch to stream a request body.
      ...(hasBody ? { duplex: "half" } : {}),
      cache: "no-store",
      redirect: "manual",
    } as RequestInit);
  } catch (error) {
    logEvent("error", "bff.upstream_unreachable", {
      request_id: requestId,
      method: request.method,
      route,
      error: errorName(error),
      duration_ms: Date.now() - started,
    });
    return unreachableResponse(requestId);
  }

  logEvent(upstream.status >= 500 ? "error" : "info", "bff.request", {
    request_id: requestId,
    method: request.method,
    route,
    status: upstream.status,
    duration_ms: Date.now() - started,
  });
  const responseHeaders = new Headers({ "x-request-id": requestId });
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new NextResponse(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
