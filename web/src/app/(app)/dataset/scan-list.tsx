"use client";

/**
 * 04 Daftar scan, histori dataset (ui-design.md 4.5, revisi Phase 15; ADR 0031): comparison cards,
 * trend chart G3, then the scan table. ΔAUC and the interval always sit next to the OOD flag read
 * from `status_reasons` (K-18, BR-65), under one condition sentence (BR-06). G2 stays out (K-12).
 * Rows keep the API order; consecutive rows with the same model version are grouped under
 * "Model <versi>" without reordering (W4-03), and rows without a model version fall in
 * "Tanpa hasil" (W5-K6). Every row links to `/scan/{id}`.
 */
import {
  createPaginatedRowModel,
  rowPaginationFeature,
  tableFeatures,
  useTable,
  createColumnHelper,
} from "@tanstack/react-table";
import { ChevronLeft, ChevronRight, CircleCheck, List, ScanSearch, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ExperimentalBand } from "@/components/experimental-band";
import { CanWrite } from "@/components/role-context";
import { SiteHeader } from "@/components/site-header";
import { ExecStatusBadge, StatusValueBadge } from "@/components/status-badges";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Schemas } from "@/lib/api/client";
import { FIXED_TEXT } from "@/lib/catalog";
import { formatDateTime, formatDelta, formatInterval } from "@/lib/format";

import { ColumnDrift } from "./column-drift";
import { ComparisonCards, OodBadge, TrendCard, type Comparison, type ScanSummary } from "./history";

type Dataset = Schemas["DatasetSummary"];

export const PAGE_SIZE = 10;

const features = tableFeatures({ rowPaginationFeature, paginatedRowModel: createPaginatedRowModel() });
const helper = createColumnHelper<typeof features, ScanSummary>();
const columns = helper.columns([
  helper.accessor("created_at", { header: "Tanggal" }),
  helper.accessor("status", { header: "Status eksekusi" }),
  helper.accessor("status_value", { header: "Status scan" }),
  helper.accessor("model_version", { header: "Versi model" }),
  helper.accessor("delta", { header: "ΔAUC" }),
  helper.accessor("interval_90", { header: "Interval 90%" }),
  helper.accessor("status_reasons", { header: "Flag OOD" }),
]);

/** ΔAUC cell: the point, or none for `tidak_yakin` (BR-33); "—" without a result. */
function DeltaText({ row }: { row: ScanSummary }) {
  if (row.delta == null) return <>—</>;
  if (row.status_value === "tidak_yakin") {
    return (
      <>
        <span aria-hidden>—</span>
        <span className="sr-only">Tanpa titik estimasi</span>
      </>
    );
  }
  return <>{formatDelta(row.delta)}</>;
}

const intervalText = (row: ScanSummary) => (row.interval_90 ? formatInterval(row.interval_90) : "—");
const ood = (row: ScanSummary) => (row.status_reasons ? <OodBadge reasons={row.status_reasons} /> : "—");

type Group = { label: string; rows: ScanSummary[] };

/** Split consecutive rows by model version; order is untouched. */
export function groupByModel(rows: ScanSummary[]): Group[] {
  const groups: Group[] = [];
  for (const row of rows) {
    const label = row.model_version ? `Model ${row.model_version}` : "Tanpa hasil";
    const last = groups.at(-1);
    if (last && last.label === label) last.rows.push(row);
    else groups.push({ label, rows: [row] });
  }
  return groups;
}

function linkText(row: ScanSummary) {
  return row.status === "done" ? "Buka laporan" : "Lihat scan";
}

function ScanLink({ row }: { row: ScanSummary }) {
  const date = formatDateTime(row.created_at);
  return (
    <Button asChild variant="outline" size="sm" className="max-md:min-h-11">
      <Link href={`/scan/${encodeURIComponent(row.id)}`} aria-label={`${linkText(row)} scan ${date}`}>
        {linkText(row)}
      </Link>
    </Button>
  );
}

function Band() {
  return <ExperimentalBand>Status scan berlabel eksperimental (KL-04, K-7).</ExperimentalBand>;
}

export function NoDatasets() {
  return (
    <>
      <SiteHeader title="Daftar scan" />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <Band />
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <List aria-hidden />
            </EmptyMedia>
            <EmptyTitle>Belum ada dataset</EmptyTitle>
            <EmptyDescription>Dataset muncul di sini setelah scan pertamanya dimulai.</EmptyDescription>
          </EmptyHeader>
          <CanWrite>
            <EmptyContent>
              <Button asChild className="max-md:min-h-11">
                <Link href="/">Scan baru</Link>
              </Button>
            </EmptyContent>
          </CanWrite>
        </Empty>
      </div>
    </>
  );
}

export function ScanList({
  datasets,
  dataset,
  scans,
  comparison,
  deleted = false,
}: {
  datasets: Dataset[];
  dataset: Dataset;
  scans: ScanSummary[];
  comparison: Comparison | null;
  /** Arrived from "Hapus scan" (`?dihapus=1`, ui-design.md 4.8). */
  deleted?: boolean;
}) {
  const router = useRouter();
  // Shown once: the flag is dropped from the URL without a new request. The note is put into an
  // already-mounted status region after the page appears, because a live region that already holds
  // its text when it mounts is not announced by screen readers (G8 04-8).
  const [showDeleted, setShowDeleted] = useState(false);
  useEffect(() => {
    if (!deleted) return;
    window.history.replaceState(null, "", window.location.pathname);
    const timer = window.setTimeout(() => setShowDeleted(true), 150);
    return () => window.clearTimeout(timer);
  }, [deleted]);
  const table = useTable({
    features,
    columns,
    data: scans,
    initialState: { pagination: { pageIndex: 0, pageSize: PAGE_SIZE } },
  });
  const pageRows = table.getRowModel().rows.map((r) => r.original);
  const groups = groupByModel(pageRows);
  const pageCount = Math.max(1, table.getPageCount());
  const pageIndex = table.state.pagination.pageIndex;
  const options = datasets.some((d) => d.id === dataset.id) ? datasets : [dataset, ...datasets];

  return (
    <>
      <SiteHeader
        title={`Daftar scan · ${dataset.name}`}
        actions={
          <>
            <Button asChild size="sm" variant="outline" className="max-md:size-11 max-md:px-0">
              <Link href={`/dataset/${encodeURIComponent(dataset.id)}/kebijakan-gate`}>
                <ShieldCheck aria-hidden />
                <span className="max-md:sr-only">Kebijakan gate</span>
              </Link>
            </Button>
            <CanWrite>
              <Button asChild size="sm" className="max-md:size-11 max-md:px-0">
                <Link href={`/?dataset=${encodeURIComponent(dataset.id)}`}>
                  <ScanSearch aria-hidden />
                  <span className="max-md:sr-only">Scan baru untuk dataset ini</span>
                </Link>
              </Button>
            </CanWrite>
          </>
        }
      />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <Band />
        <div role="status">
          {showDeleted ? (
            <Alert role="none" data-testid="scan-dihapus">
              <CircleCheck aria-hidden />
              <AlertTitle>{FIXED_TEXT.scanDeleted}</AlertTitle>
            </Alert>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Label htmlFor="pemilih-dataset">Dataset</Label>
          <Select
            value={dataset.id}
            onValueChange={(id) => router.push(`/dataset/${encodeURIComponent(id)}`)}
          >
            <SelectTrigger id="pemilih-dataset" className="w-full sm:w-72 max-md:min-h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {scans.some((s) => s.delta != null) ? (
          <p className="text-sm text-muted-foreground" data-testid="kalimat-kondisi">
            {FIXED_TEXT.historyCondition}
          </p>
        ) : null}

        {scans.length ? (
          <section aria-labelledby="judul-perbandingan" className="flex flex-col gap-3">
            <h2 id="judul-perbandingan" className="text-base font-medium">
              Perbandingan dengan scan sebelumnya
            </h2>
            <ComparisonCards comparison={comparison} scans={scans} />
          </section>
        ) : null}

        {comparison ? <ColumnDrift key={comparison.latest.scan_id} scans={scans} /> : null}

        {scans.length ? <TrendCard scans={scans} /> : null}

        {scans.length ? <h2 className="text-base font-medium">Daftar scan</h2> : null}

        {scans.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>Belum ada scan untuk dataset ini</EmptyTitle>
            </EmptyHeader>
            <CanWrite>
              <EmptyContent>
                <Button asChild className="max-md:min-h-11">
                  <Link href={`/?dataset=${encodeURIComponent(dataset.id)}`}>Scan baru untuk dataset ini</Link>
                </Button>
              </EmptyContent>
            </CanWrite>
          </Empty>
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-lg border md:block">
              <Table data-testid="tabel-scan">
                <TableHeader className="bg-muted">
                  <TableRow>
                    {table.getHeaderGroups()[0].headers.map((header) => (
                      <TableHead key={header.id} scope="col">
                        <table.FlexRender header={header} />
                      </TableHead>
                    ))}
                    <TableHead scope="col">
                      <span className="sr-only">Tautan</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                {groups.map((group, g) => (
                  <TableBody key={`${group.label}-${g}`}>
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                      <TableHead scope="rowgroup" colSpan={8} className="font-medium">
                        {group.label}
                      </TableHead>
                    </TableRow>
                    {group.rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="tabular-nums">{formatDateTime(row.created_at)}</TableCell>
                        <TableCell>
                          <ExecStatusBadge status={row.status} />
                        </TableCell>
                        <TableCell>{row.status_value ? <StatusValueBadge value={row.status_value} /> : "—"}</TableCell>
                        <TableCell className="font-mono">{row.model_version ?? "—"}</TableCell>
                        <TableCell className="tabular-nums">
                          <DeltaText row={row} />
                        </TableCell>
                        <TableCell className="tabular-nums">{intervalText(row)}</TableCell>
                        <TableCell>{ood(row)}</TableCell>
                        <TableCell className="text-right">
                          <ScanLink row={row} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                ))}
              </Table>
            </div>

            <div className="flex flex-col gap-4 md:hidden" data-testid="kartu-scan">
              {groups.map((group, g) => (
                <section key={`${group.label}-${g}`} className="flex flex-col gap-2">
                  <h2 className="text-sm font-medium">{group.label}</h2>
                  <ul className="flex flex-col gap-3">
                    {group.rows.map((row) => (
                      <li key={row.id} className="rounded-lg border p-4">
                        <h3 className="font-medium tabular-nums">{formatDateTime(row.created_at)}</h3>
                        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                          <dt className="text-muted-foreground">Status eksekusi</dt>
                          <dd>
                            <ExecStatusBadge status={row.status} />
                          </dd>
                          <dt className="text-muted-foreground">Status scan</dt>
                          <dd>{row.status_value ? <StatusValueBadge value={row.status_value} /> : "—"}</dd>
                          <dt className="text-muted-foreground">Versi model</dt>
                          <dd className="font-mono">{row.model_version ?? "—"}</dd>
                          <dt className="text-muted-foreground">ΔAUC</dt>
                          <dd className="tabular-nums">
                            <DeltaText row={row} />
                          </dd>
                          <dt className="text-muted-foreground">Interval 90%</dt>
                          <dd className="tabular-nums">{intervalText(row)}</dd>
                          <dt className="text-muted-foreground">Flag OOD</dt>
                          <dd>{ood(row)}</dd>
                        </dl>
                        <div className="mt-3">
                          <ScanLink row={row} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            {pageCount > 1 ? (
              <nav aria-label="Halaman daftar scan" className="flex items-center justify-end gap-2">
                <span className="text-sm text-muted-foreground" role="status">
                  Halaman {pageIndex + 1} dari {pageCount}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="aria-disabled:opacity-50 max-md:size-11"
                  aria-label="Halaman sebelumnya"
                  aria-disabled={!table.getCanPreviousPage() || undefined}
                  onClick={() => table.getCanPreviousPage() && table.previousPage()}
                >
                  <ChevronLeft aria-hidden />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="aria-disabled:opacity-50 max-md:size-11"
                  aria-label="Halaman berikutnya"
                  aria-disabled={!table.getCanNextPage() || undefined}
                  onClick={() => table.getCanNextPage() && table.nextPage()}
                >
                  <ChevronRight aria-hidden />
                </Button>
              </nav>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
