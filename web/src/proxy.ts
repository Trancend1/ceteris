import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE } from "@/lib/session";

/**
 * Optimistic session check (ui-design.md 3.2): app screens without a session cookie go to
 * `/masuk?lanjut=<route>`. The cookie itself is checked by the API on every call; an expired
 * token answers 401 and the screen ends the session. The current route is passed on as a
 * request header so server layouts can build the same `lanjut` value.
 */
const PATH_HEADER = "x-ceteris-path"; // read by src/lib/server-session.ts

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname + request.nextUrl.search;
  if (!request.cookies.get(SESSION_COOKIE)?.value) {
    const login = new URL("/masuk", request.url);
    login.searchParams.set("lanjut", path);
    return NextResponse.redirect(login);
  }
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, path);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // App screens only: not the BFF routes, the login screen, Next.js assets, or test routes.
  matcher: ["/((?!api/|_next/|masuk|uji/|favicon\\.ico).*)"],
};
