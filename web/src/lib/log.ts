/**
 * Structured server logs for the web (W-03): one JSON object per line on stdout (info) or stderr
 * (error), so the container runtime can collect them. Callers pass only non-secret fields: never
 * tokens, cookies, `Authorization` headers, or request or response bodies.
 */

type Level = "info" | "warn" | "error";
type Fields = Record<string, string | number | boolean | null | undefined>;

const REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;

/** Reuse a well-formed incoming `x-request-id`, otherwise make a new one. */
export function requestIdFrom(headers: Headers): string {
  const incoming = headers.get("x-request-id")?.trim();
  return incoming && REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
}

/** Name of an error without its message, which may echo user input. */
export function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

export function logEvent(level: Level, event: string, fields: Fields = {}): void {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, service: "ceteris-web", event, ...fields });
  if (level === "info") console.log(line);
  else console.error(line);
}
