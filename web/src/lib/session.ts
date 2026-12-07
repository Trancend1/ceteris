/**
 * Web session rules (ADR 0028 K3, ui-design.md 3.2, K-14).
 *
 * The session token lives only in an httpOnly cookie set by the Next.js server; browser code
 * never sees it. Every browser call to `/v1` goes through the BFF proxy, which adds the
 * `Authorization` header.
 */

export const SESSION_COOKIE = "ceteris_session";

/**
 * Error code of the BFF's own 503 when the API gave no HTTP response at all. Browser code shows the
 * network alert for it; the API's own 503 `unavailable` (scan queue down) keeps its own text.
 */
export const UPSTREAM_UNREACHABLE = "upstream_unreachable";

/** Session tokens issued by `POST /v1/auth/login` live 12 hours (ADR 0016 K4, ADR 0020). */
export const SESSION_MAX_AGE_S = 12 * 60 * 60;

export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.CETERIS_INSECURE_COOKIE !== "1",
    sameSite: "strict" as const,
    path: "/",
    maxAge: Math.max(0, Math.floor(maxAgeSeconds)),
  };
}

/** Seconds until `expiresAt`, capped at the session lifetime; falls back to the lifetime. */
export function secondsUntil(expiresAt: string | null | undefined, now = Date.now()): number {
  const at = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  if (Number.isNaN(at)) return SESSION_MAX_AGE_S;
  return Math.min(SESSION_MAX_AGE_S, Math.max(0, Math.floor((at - now) / 1000)));
}

/**
 * `lanjut` accepts only an in-app relative path: starts with `/` but not `//` (and no `/\`,
 * which browsers treat like `//`). Anything else falls back to `/`.
 */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/")) return "/";
  if (value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f]/.test(value)) return "/";
  return value;
}

/** Login route that returns to `next` afterwards; `expired` shows the "Sesi habis" notice. */
export function loginUrl(next: string, expired = true): string {
  const params = new URLSearchParams({ lanjut: safeNext(next) });
  if (expired) params.set("sesi", "habis");
  return `/masuk?${params}`;
}
