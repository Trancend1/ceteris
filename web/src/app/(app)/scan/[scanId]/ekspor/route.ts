/**
 * `/scan/{scan_id}/ekspor`: downloads the HTML export (ui-design.md 4.6, K-9). Data is fetched on
 * the Next.js server with the session cookie (ADR 0028 K3); `GET /v1/scans/{id}/report?format=html`
 * stays 501 and `/v1` is unchanged.
 */
import { NextResponse, type NextRequest } from "next/server";

import { serverApi } from "@/lib/api/client";
import { API_ERRORS } from "@/lib/catalog";
import { buildExportHtml, exportErrorHtml } from "@/lib/export-html";
import type { ScanReport } from "@/lib/report-display";
import { loginUrl, SESSION_COOKIE } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Time zone for dates in the file; shown explicitly (4.6). */
function exportZone(): string {
  return process.env.CETERIS_EXPORT_TZ || "Asia/Jakarta";
}

function errorPage(status: number, title: string, message: string) {
  return new NextResponse(exportErrorHtml(title, message), {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function GET(request: NextRequest, context: RouteContext<"/scan/[scanId]/ekspor">) {
  const { scanId } = await context.params;
  const api = serverApi(request.cookies.get(SESSION_COOKIE)?.value);
  const path = { params: { path: { scan_id: scanId } } };

  let scanResult, reportResult;
  try {
    [scanResult, reportResult] = await Promise.all([
      api.GET("/v1/scans/{scan_id}", path),
      api.GET("/v1/scans/{scan_id}/report", path),
    ]);
  } catch {
    return errorPage(503, "Ekspor gagal", API_ERRORS.network);
  }
  for (const result of [scanResult, reportResult]) {
    if (result.response.status === 401) {
      return NextResponse.redirect(new URL(loginUrl(`/scan/${scanId}`), request.url));
    }
  }
  if (scanResult.response.status === 404 || reportResult.response.status === 404) {
    return errorPage(404, "Laporan tidak ditemukan", API_ERRORS.notFound);
  }
  if (reportResult.response.status === 409) {
    return errorPage(409, "Laporan belum tersedia", API_ERRORS.notReady);
  }
  if (!scanResult.data || !reportResult.data) {
    return errorPage(502, "Ekspor gagal", `HTTP ${reportResult.response.status}`);
  }

  const dataset = await api
    .GET("/v1/datasets/{dataset_id}", { params: { path: { dataset_id: scanResult.data.dataset_id } } })
    .catch(() => null);

  const html = buildExportHtml({
    report: reportResult.data as ScanReport,
    scan: scanResult.data,
    datasetName: dataset?.data?.name ?? null,
    exportedAt: new Date().toISOString(),
    zone: exportZone(),
  });
  const filename = `ceteris-${scanId.replace(/[^A-Za-z0-9_-]/g, "_")}.html`;
  return new NextResponse(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
