import { NextResponse, type NextRequest } from "next/server";

import { apiBaseUrl } from "@/lib/env";
import { errorName, logEvent, requestIdFrom } from "@/lib/log";
import { crossSiteRejection } from "@/lib/same-origin";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";

/**
 * "Keluar" (ui-design.md 3.2): revoke the token at `POST /v1/auth/logout`, then clear the cookie.
 * The cookie is cleared even when the API call fails; the failure is logged without the token (W-03).
 */
export async function POST(request: NextRequest) {
  const rejected = crossSiteRejection(request);
  if (rejected) return rejected;

  const requestId = requestIdFrom(request.headers);
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      const upstream = await fetch(`${apiBaseUrl()}/v1/auth/logout`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "x-request-id": requestId },
        cache: "no-store",
      });
      logEvent(upstream.status >= 500 ? "error" : "info", "bff.logout", {
        request_id: requestId,
        status: upstream.status,
      });
    } catch (error) {
      // The cookie is removed below regardless (ui-design.md 3.2).
      logEvent("error", "bff.upstream_unreachable", {
        request_id: requestId,
        method: "POST",
        route: "/v1/auth/logout",
        error: errorName(error),
      });
    }
  }
  const response = new NextResponse(null, { status: 204, headers: { "x-request-id": requestId } });
  response.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  return response;
}
