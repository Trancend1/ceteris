/**
 * Server-side environment of the web (W-02). Read on the Next.js server only; nothing here is a
 * secret, but none of it is needed in browser code either.
 *
 * `src/instrumentation.ts` calls `envProblems()` once at start-up: in production a missing or
 * malformed value stops the server instead of silently falling back to a development default.
 */

const DEV_API_URL = "http://localhost:8000";
const DEFAULT_EXPORT_TZ = "Asia/Jakarta";
/** Upload snapshots are kept this many days unless `CETERIS_RETENTION_DAYS` says otherwise (D-13, KP-8). */
const DEFAULT_RETENTION_DAYS = 30;

type Env = Record<string, string | undefined>;

function isProduction(env: Env): boolean {
  return env.NODE_ENV === "production";
}

function validHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function validTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("id-ID", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function nonNegativeInteger(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : null;
}

/** Problems with the web's environment; empty when it is usable. Names only, never values. */
export function envProblems(env: Env = process.env): string[] {
  const problems: string[] = [];
  const api = env.CETERIS_API_URL?.trim();
  if (!api) {
    if (isProduction(env)) problems.push("CETERIS_API_URL is required in production");
  } else if (!validHttpUrl(api)) {
    problems.push("CETERIS_API_URL must be an http(s) URL");
  }
  const zone = env.CETERIS_EXPORT_TZ?.trim();
  if (zone && !validTimeZone(zone)) problems.push("CETERIS_EXPORT_TZ must be an IANA time zone");
  const retention = env.CETERIS_RETENTION_DAYS?.trim();
  if (retention && nonNegativeInteger(retention) === null) {
    problems.push("CETERIS_RETENTION_DAYS must be a whole number of days (0 turns deletion off)");
  }
  return problems;
}

/** Base URL of the Ceteris API as seen from the Next.js server (never from the browser). */
export function apiBaseUrl(env: Env = process.env): string {
  const api = env.CETERIS_API_URL?.trim();
  if (!api) {
    // Start-up validation already refused this in production; keep a loud failure as a backstop.
    if (isProduction(env)) throw new Error("CETERIS_API_URL is not set");
    return DEV_API_URL;
  }
  return api.replace(/\/+$/, "");
}

/** Time zone for dates in the HTML export; shown explicitly in the file (ui-design.md 4.6). */
export function exportZone(env: Env = process.env): string {
  return env.CETERIS_EXPORT_TZ?.trim() || DEFAULT_EXPORT_TZ;
}

/**
 * Days an uploaded file is kept for audit before automatic deletion (D-13, KP-8). Same variable
 * and meaning as the API's `CETERIS_RETENTION_DAYS`: 0 turns automatic deletion off.
 */
export function retentionDays(env: Env = process.env): number {
  const value = env.CETERIS_RETENTION_DAYS?.trim();
  const days = value ? nonNegativeInteger(value) : null;
  return days ?? DEFAULT_RETENTION_DAYS;
}
