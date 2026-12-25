/**
 * `/audit`: screen 11 Audit (ui-design.md 4.14), admin only. Filter and page live in the URL; one
 * extra row is requested to know whether a next page exists. A 403 becomes the no-access page.
 */
import type { Metadata } from "next";

import { NoAccess } from "@/components/no-access";
import { AUDIT_PAGE_SIZE as PAGE_SIZE, isAuditAction } from "@/lib/admin-catalog";
import { expireOn401, failureOf, serverSession } from "@/lib/server-session";

import { AuditView, type AuditQuery } from "./audit-view";

export const metadata: Metadata = { title: "Audit · Ceteris" };

export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  const { tindakan, halaman } = await searchParams;
  const query: AuditQuery = {
    action: isAuditAction(tindakan) ? tindakan : undefined,
    page: Math.max(1, Number.parseInt(typeof halaman === "string" ? halaman : "1", 10) || 1),
  };
  const { api, path } = await serverSession();
  const result = await api
    .GET("/v1/audit-events", {
      params: { query: { action: query.action, limit: PAGE_SIZE + 1, offset: (query.page - 1) * PAGE_SIZE } },
    })
    .catch(() => null);
  expireOn401(path, result);
  if (result?.response.status === 403) return <NoAccess title="Audit" />;
  const rows = result?.data ?? null;
  return (
    <AuditView
      query={query}
      rows={rows ? rows.slice(0, PAGE_SIZE) : null}
      failure={rows ? null : failureOf(result)}
      hasNext={Boolean(rows && rows.length > PAGE_SIZE)}
    />
  );
}
