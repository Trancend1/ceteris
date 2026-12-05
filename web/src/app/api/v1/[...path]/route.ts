import { NextResponse, type NextRequest } from "next/server";

import { crossSiteRejection } from "@/lib/same-origin";
import { apiBaseUrl, SESSION_COOKIE } from "@/lib/session";

/**
 * BFF proxy (ADR 0028 K3): the browser calls `/api/v1/...` with its cookie; the Next.js server
 * forwards to `<CETERIS_API_URL>/v1/...` with `Authorization: Bearer <token>`. The proxy does
 * not read or change bodies, so it computes nothing (AGENTS.md rule 12).
 */
const FORWARDED_REQUEST_HEADERS = ["accept", "content-type", "x-request-id"];
const FORWARDED_RESPONSE_HEADERS = ["content-type", "x-request-id", "allow"];

async function proxy(request: NextRequest, context: RouteContext<"/api/v1/[...path]">) {
  if (!["GET", "HEAD"].includes(request.method)) {
    const rejected = crossSiteRejection(request);
    if (rejected) return rejected;
  }
  const { path } = await context.params;
  const target = new URL(`${apiBaseUrl()}/v1/${path.map(encodeURIComponent).join("/")}`);
  target.search = request.nextUrl.search;

  const headers = new Headers();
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
  } catch {
    return NextResponse.json(
      { error: { code: "unavailable", message: "layanan tidak tersedia", details: [] } },
      { status: 503 },
    );
  }

  const responseHeaders = new Headers();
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
