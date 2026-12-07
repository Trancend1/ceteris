import type { NextConfig } from "next";

/**
 * Security headers for every response (Phase 14, keamanan web). The Content-Security-Policy needs a
 * per-request nonce, so it is set in `src/proxy.ts`; `frame-ancestors 'none'` there is mirrored by
 * `X-Frame-Options` here for older browsers and non-page routes. HSTS belongs to the TLS proxy.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
];

const nextConfig: NextConfig = {
  // The Docker image runs `.next/standalone/server.js` (web/Dockerfile, D-01).
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
