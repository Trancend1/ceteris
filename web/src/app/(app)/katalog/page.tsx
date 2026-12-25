/**
 * `/katalog`: screen 07 Katalog dataset (ui-design.md 4.10, Phase 24; F-L22, BR-67). Scans and time
 * series in one list. Rows, order and every status or count come from `GET /v1/catalog`; search,
 * filters and page live in the URL so the server renders each state. One extra row is requested to
 * know whether a next page exists.
 */
import type { Metadata } from "next";

import { STATUS_VALUE, type StatusValue } from "@/lib/catalog";
import { expireOn401, failureOf, serverSession } from "@/lib/server-session";
import {
  CATALOG_PAGE_SIZE as PAGE_SIZE,
  FRESHNESS,
  TRUST_LEVELS,
  type FreshnessValue,
} from "@/lib/timeseries-catalog";

import { CatalogView, type CatalogQuery } from "./catalog-view";

export const metadata: Metadata = { title: "Katalog dataset · Ceteris" };

function pick<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

export default async function CatalogPage({ searchParams }: PageProps<"/katalog">) {
  const params = await searchParams;
  const status = pick(params.status, Object.keys(STATUS_VALUE) as StatusValue[]);
  const level = pick(params.tingkat, TRUST_LEVELS);
  const freshness = pick(params.kesegaran, Object.keys(FRESHNESS) as FreshnessValue[]);
  const query: CatalogQuery = {
    q: typeof params.q === "string" ? params.q.slice(0, 200) : "",
    // A filter that belongs to one type implies it, as the API does.
    type: pick(params.jenis, ["scan", "deret-waktu"]) ?? (status ? "scan" : level || freshness ? "deret-waktu" : undefined),
    mine: params.pengunggah === "saya",
    status,
    level,
    freshness,
    page: Math.max(1, Number.parseInt(typeof params.halaman === "string" ? params.halaman : "1", 10) || 1),
  };
  const { api, path } = await serverSession();
  const result = await api
    .GET("/v1/catalog", {
      params: {
        query: {
          q: query.q || undefined,
          type: query.type === "deret-waktu" ? "timeseries" : query.type,
          mine: query.mine || undefined,
          status,
          level,
          freshness,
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
