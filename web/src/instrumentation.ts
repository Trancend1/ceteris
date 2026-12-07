/**
 * Server start-up and error hooks (W-02, W-03).
 *
 * - `register` checks the environment once. In production (`NODE_ENV=production`, i.e. `next start`
 *   or the standalone server) a missing `CETERIS_API_URL` or a malformed value stops the server
 *   instead of silently pointing at a development default.
 * - `onRequestError` writes one JSON line per server error with the route and the error digest
 *   (the code shown on the error page); never the message, headers, cookies or body.
 */
import type { Instrumentation } from "next";

import { errorName, logEvent } from "@/lib/log";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { checkEnvironment } = await import("@/lib/env-check");
    checkEnvironment();
  }
}

export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const digest =
    typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined;
  const requestId = request.headers["x-request-id"];
  logEvent("error", "web.request_error", {
    method: request.method,
    route: context.routePath,
    route_type: context.routeType,
    error: errorName(error),
    digest,
    request_id: typeof requestId === "string" ? requestId : undefined,
  });
};
