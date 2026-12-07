import { NextResponse, type NextRequest } from "next/server";

import { contentSecurityPolicy, makeNonce, NONCE_HEADER } from "@/lib/csp";
import { loginUrl, SESSION_COOKIE } from "@/lib/session";

/**
 * Runs before every page:
 * - Content-Security-Policy with a fresh nonce per request (Phase 14, keamanan web).
 * - Optimistic session check (ui-design.md 3.2): app screens without a session cookie go to
 *   `/masuk?lanjut=<route>`. Next.js turns a proxy redirect to the request's own origin into a
 *   relative `Location`, so it stays on the public origin behind a reverse proxy (U-2, tested in
 *   e2e/production.spec.ts). The cookie itself is checked by the API on every call; an expired
 *   token answers 401 and the screen ends the session.
 * - The current route is passed on as a request header so server layouts can build the same
 *   `lanjut` value.
 */
const PATH_HEADER = "x-ceteris-path"; // read by src/lib/server-session.ts

/** Screens that do not need a session: the login screen and the test-only routes. */
const PUBLIC_PAGES = /^\/(masuk|uji)(\/|$)/;

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname + request.nextUrl.search;
  const nonce = makeNonce();
  const csp = contentSecurityPolicy(nonce);

  let response: NextResponse;
  if (!PUBLIC_PAGES.test(request.nextUrl.pathname) && !request.cookies.get(SESSION_COOKIE)?.value) {
    response = NextResponse.redirect(new URL(loginUrl(path, false), request.url));
  } else {
    const headers = new Headers(request.headers);
    headers.set(PATH_HEADER, path);
    headers.set(NONCE_HEADER, nonce);
    headers.set("content-security-policy", csp);
    response = NextResponse.next({ request: { headers } });
  }
  response.headers.set("content-security-policy", csp);
  return response;
}

export const config = {
  // Pages only: not the BFF routes, Next.js internals and assets, or the favicon.
  matcher: ["/((?!api/|_next/|favicon\\.ico).*)"],
};
