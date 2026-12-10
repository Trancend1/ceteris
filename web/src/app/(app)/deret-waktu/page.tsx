/**
 * `/deret-waktu`: screen 07 Katalog dataset (ui-design.md 4.10). The list, its order and every
 * count come from `GET /v1/source-datasets`; search, filters and page live in the URL so the server
 * renders each state. One extra row is requested to know whether a next page exists.
 */
import type { Metadata } from "next";

import { expireOn401, failureOf, serverSession } from "@/lib/server-session";

import { CATALOG_PAGE_SIZE as PAGE_SIZE } from "@/lib/timeseries-catalog";

import { CatalogView, type CatalogQuery } from "./catalog-view";

export const metadata: Metadata = { title: "Katalog dataset · Ceteris" };

const LEVELS = ["perlu_ditinjau", "tidak_dinilai", "tanpa_temuan"] as const;
const FRESHNESS = ["segar", "terlambat", "tidak_dinilai"] as const;

function pick<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

export default async function CatalogPage({ searchParams }: PageProps<"/deret-waktu">) {
  const params = await searchParams;
  const query: CatalogQuery = {
    q: typeof params.q === "string" ? params.q.slice(0, 200) : "",
    level: pick(params.tingkat, LEVELS),
    freshness: pick(params.kesegaran, FRESHNESS),
    page: Math.max(1, Number.parseInt(typeof params.halaman === "string" ? params.halaman : "1", 10) || 1),
  };
  const { api, path } = await serverSession();
  const result = await api
    .GET("/v1/source-datasets", {
      params: {
        query: {
          q: query.q || undefined,
          level: query.level,
          freshness: query.freshness,
          limit: PAGE_SIZE + 1,
          offset: (query.page - 1) * PAGE_SIZE,
        },
      },
    })
    .catch(() => null);
  expireOn401(path, result);
  const rows = result?.data ?? null;
  return (
    <CatalogView
      query={query}
      rows={rows ? rows.slice(0, PAGE_SIZE) : null}
      failure={rows ? null : failureOf(result)}
      hasNext={Boolean(rows && rows.length > PAGE_SIZE)}
    />
  );
}
