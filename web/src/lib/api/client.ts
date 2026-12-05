/**
 * Typed `/v1` clients generated from the frozen contract `tests/contracts/openapi_v1.json`
 * (`pnpm api:types`). The UI shows what the API returns and computes no status of its own
 * (AGENTS.md rule 12).
 */
import createClient from "openapi-fetch";

import { apiBaseUrl } from "@/lib/session";

import type { components, paths } from "./schema";

export type Schemas = components["schemas"];

/** Browser client: goes through the BFF proxy (`/api/v1/...`), the cookie carries the session. */
export function browserApi() {
  return createClient<paths>({ baseUrl: "/api", credentials: "same-origin" });
}

/** Server client: calls the API directly with the session token read from the cookie. */
export function serverApi(token: string | undefined) {
  return createClient<paths>({
    baseUrl: apiBaseUrl(),
    headers: token ? { authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
}
