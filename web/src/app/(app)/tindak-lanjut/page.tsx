/**
 * `/tindak-lanjut`: screen 12 Tindak lanjut (ui-design.md 4.16, F-L26, US3.4, US3.5). Filters and
 * page live in the URL; the API orders and counts the tasks.
 */
import type { Metadata } from "next";

import { followupApiQuery, parseFollowupQuery } from "@/lib/followups";
import { expireOn401, failureOf, serverSession } from "@/lib/server-session";

import { FollowupList } from "./followup-list";

export const metadata: Metadata = { title: "Tindak lanjut · Ceteris" };

export default async function FollowupPage({ searchParams }: PageProps<"/tindak-lanjut">) {
  const query = parseFollowupQuery(await searchParams);
  const { api, path } = await serverSession();
  const result = await api.GET("/v1/followups", { params: { query: followupApiQuery(query) } }).catch(() => null);
  expireOn401(path, result);
  return (
    <FollowupList query={query} list={result?.data ?? null} failure={result?.data ? null : failureOf(result)} />
  );
}
