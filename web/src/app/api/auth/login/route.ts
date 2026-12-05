import { NextResponse, type NextRequest } from "next/server";

import { crossSiteRejection, requireJson } from "@/lib/same-origin";
import { apiBaseUrl, secondsUntil, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";

/**
 * Login through the Next.js server (ADR 0028 K3): forward the credentials to
 * `POST /v1/auth/login`, keep the issued token in an httpOnly cookie, and return only
 * non-secret fields to the browser.
 */
export async function POST(request: NextRequest) {
  const rejected = crossSiteRejection(request) ?? requireJson(request);
  if (rejected) return rejected;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "validation", message: "permintaan tidak sah", details: [] } },
      { status: 422 },
    );
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${apiBaseUrl()}/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { error: { code: "unavailable", message: "layanan tidak tersedia", details: [] } },
      { status: 503 },
    );
  }

  const payload = await upstream.json().catch(() => null);
  if (!upstream.ok || !payload?.token) {
    return NextResponse.json(payload ?? { error: { code: "http", message: "galat", details: [] } }, {
      status: upstream.ok ? 502 : upstream.status,
    });
  }

  const response = NextResponse.json({ expires_at: payload.expires_at ?? null }, { status: 200 });
  response.cookies.set(
    SESSION_COOKIE,
    String(payload.token),
    sessionCookieOptions(secondsUntil(payload.expires_at)),
  );
  return response;
}
