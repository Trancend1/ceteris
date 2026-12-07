/**
 * Shared responses of the Next.js server routes (BFF, ADR 0028 K3; W-08).
 *
 * - Error bodies use the `/v1` envelope `{ error: { code, message, details } }`.
 * - Route handler redirects carry a relative `Location`, so they stay on the public origin behind
 *   a reverse proxy instead of the internal host in `request.url` (U-2). (Proxy redirects are made
 *   relative by Next.js itself and must stay absolute there.)
 */
import { NextResponse } from "next/server";

import { UPSTREAM_UNREACHABLE } from "@/lib/session";

export function errorResponse(
  status: number,
  code: string,
  message: string,
  init: { details?: unknown[]; headers?: HeadersInit } = {},
): NextResponse {
  return NextResponse.json({ error: { code, message, details: init.details ?? [] } }, { status, headers: init.headers });
}

export function unreachableResponse(requestId: string): NextResponse {
  return errorResponse(503, UPSTREAM_UNREACHABLE, "layanan tidak tersedia", {
    headers: { "x-request-id": requestId },
  });
}

/** Redirect to an in-app path with a relative `Location` (RFC 9110 allows relative references). */
export function relativeRedirect(path: string, status: 303 | 307 = 307): NextResponse {
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) {
    throw new Error("relativeRedirect needs an in-app path");
  }
  return new NextResponse(null, { status, headers: { location: path, "cache-control": "no-store" } });
}
