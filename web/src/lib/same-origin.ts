import type { NextRequest, NextResponse } from "next/server";

import { errorResponse } from "@/lib/bff";

/**
 * CSRF guard for state-changing BFF routes (ADR 0028 K3).
 *
 * Browsers always send `Sec-Fetch-Site` and/or `Origin` on cross-site POSTs, so a request is
 * rejected when either says it came from another site. Non-browser clients send neither and are
 * not a CSRF vector. The session cookie is also `SameSite=Strict`; this check covers login, where
 * the cookie is being set rather than sent.
 */
export function crossSiteRejection(request: NextRequest): NextResponse | null {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return forbidden();

  const origin = request.headers.get("origin");
  if (origin) {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    let originHost: string | null = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      return forbidden();
    }
    if (!host || originHost !== host) return forbidden();
  }
  return null;
}

function forbidden() {
  return errorResponse(403, "forbidden", "permintaan lintas situs ditolak");
}

/** Login accepts JSON only, which a plain cross-site form cannot send without a CORS preflight. */
export function requireJson(request: NextRequest): NextResponse | null {
  const type = request.headers.get("content-type") ?? "";
  if (type.split(";")[0].trim().toLowerCase() === "application/json") return null;
  return errorResponse(415, "unsupported_media_type", "butuh application/json");
}
