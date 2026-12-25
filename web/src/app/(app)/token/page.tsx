/**
 * `/token`: screen 06 Token API (ui-design.md 4.7, K-19; ADR 0032). The list is loaded on the
 * server with the session cookie; creating and revoking run in the browser through the BFF.
 */
import type { Metadata } from "next";

import { expireOn401, serverSession } from "@/lib/server-session";

import { withoutExpiredSessions } from "@/lib/web-sessions";

import { TokenManager } from "./token-manager";

export const metadata: Metadata = { title: "Token API · Ceteris" };

export default async function TokenPage() {
  const { api, path } = await serverSession();
  const result = await api.GET("/v1/tokens").catch(() => null);
  expireOn401(path, result);
  return <TokenManager initial={result?.data ? withoutExpiredSessions(result.data) : null} />;
}
