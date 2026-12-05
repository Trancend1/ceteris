import { NextResponse, type NextRequest } from "next/server";

import { crossSiteRejection } from "@/lib/same-origin";
import { apiBaseUrl, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";

/**
 * "Keluar" (ui-design.md 3.2): revoke the token at `POST /v1/auth/logout`, then clear the cookie.
 * The cookie is cleared even when the API call fails.
 */
export async function POST(request: NextRequest) {
  const rejected = crossSiteRejection(request);
  if (rejected) return rejected;

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      await fetch(`${apiBaseUrl()}/v1/auth/logout`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        cache: "no-store",
      });
    } catch {
      // The cookie is removed below regardless (ui-design.md 3.2).
    }
  }
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  return response;
}
