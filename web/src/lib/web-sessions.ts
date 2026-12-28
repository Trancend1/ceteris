import type { Schemas } from "@/lib/api/client";

/**
 * `GET /v1/tokens` also returns web sessions that have run out; they are no longer active, so screen
 * 06 leaves them out (ui-design.md 4.7, K-22). API tokens are never filtered here.
 */
export function withoutExpiredSessions(rows: Schemas["TokenOut"][]): Schemas["TokenOut"][] {
  const now = Date.now();
  return rows.filter((t) => t.kind !== "session" || !t.expires_at || Date.parse(t.expires_at) > now);
}
