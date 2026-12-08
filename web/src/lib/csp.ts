/**
 * Content-Security-Policy for pages (Phase 14, keamanan web). Scripts run only with the
 * per-request nonce that `src/proxy.ts` puts in the policy; Next.js reads it from the request's
 * CSP header and adds it to its own scripts, and the root layout adds it to the theme script.
 *
 * Styles allow `'unsafe-inline'`: React writes `style` attributes during SSR and shadcn/ui, Radix
 * and ECharts position elements with inline styles. Scripts, frames, objects, forms and base URLs
 * stay locked down.
 */

/** Request header that carries the nonce from the proxy to server components. */
export const NONCE_HEADER = "x-nonce";

export function makeNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

export function contentSecurityPolicy(nonce: string, dev = process.env.NODE_ENV === "development"): string {
  return [
    "default-src 'self'",
    // `'unsafe-eval'` only for React's dev tooling; production builds do not use eval.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
