"use client";

/**
 * 07 Katalog dataset (ui-design.md 4.10). Components (AGENTS.md rule 12): `InputGroup` for the
 * search with its icon, `Select` for the level and freshness filters (same picker as screen 04),
 * `Table` with `<ul>` cards below 768 px (W5-A9), `Pagination`, `Badge` with icons for the levels,
 * and `Empty`/`Alert` for the empty and error states. The UI computes no level or count itself.
 */
import { LibraryBig, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { ExperimentalBand } from "@/components/experimental-band";
import { SiteHeader } from "@/components/site-header";
import { TrustLevelBadge } from "@/components/trust-badges";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Schemas } from "@/lib/api/client";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  FRESHNESS,
  TRUST_LEVEL,
  TRUST_LEVELS,
  TS_TEXT,
  type FreshnessValue,
  type TrustLevel,
} from "@/lib/timeseries-catalog";

const ALL = "semua";

export type CatalogQuery = { q: string; level?: TrustLevel; freshness?: FreshnessValue; page: number };

type Row = Schemas["SourceDatasetOut"];

function href(query: CatalogQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.level) params.set("tingkat", query.level);
  if (query.freshness) params.set("kesegaran", query.freshness);
  if (query.page > 1) params.set("halaman", String(query.page));
  const text = params.toString();
  return text ? `/deret-waktu?${text}` : "/deret-waktu";
}

function LevelCounts({ row }: { row: Row }) {
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Jumlah seri per tingkat">
      {TRUST_LEVELS.map((level) => (
        <li key={level} className="flex items-center gap-1">
          <TrustLevelBadge level={level} />
          <span className="tabular-nums">{row.levels[level]}</span>
        </li>
      ))}
    </ul>
  );
}

function datasetTitle(row: Row): string {
  return row.name ?? row.dataset_id;
}

export function CatalogView({ query, rows, hasNext }: { query: CatalogQuery; rows: Row[] | null; hasNext: boolean }) {
  const router = useRouter();
  const ids = { search: useId(), level: useId(), freshness: useId() };
  const [q, setQ] = useState(query.q);
  const filtered = Boolean(query.q || query.level || query.freshness);

  function go(next: Partial<CatalogQuery>) {
    router.push(href({ ...query, ...next, page: next.page ?? 1 }));
  }

  return (
    <>
      <SiteHeader
        title="Katalog dataset"
        actions={
          <Button asChild size="sm" className="max-md:min-h-11">
            <Link href="/deret-waktu/unggah">Unggah data seri</Link>
          </Button>
        }
      />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <ExperimentalBand title={TS_TEXT.experimentalTitle}>{TS_TEXT.experimentalText}</ExperimentalBand>

        <form
          role="search"
          className="flex flex-col gap-4 md:flex-row md:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            go({ q: q.trim() });
          }}
        >
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor={ids.search}>Cari nama atau ID dataset</Label>
            <InputGroup className="max-md:min-h-11">
              <InputGroupAddon>
                <Search aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                id={ids.search}
                type="search"
                value={q}
                maxLength={200}
                onChange={(event) => setQ(event.target.value)}
              />
            </InputGroup>
          </div>
          <div className="flex flex-col gap-2">
            <Label id={ids.level}>Tingkat</Label>
            <Select
              value={query.level ?? ALL}
              onValueChange={(value) => go({ level: value === ALL ? undefined : (value as TrustLevel) })}
            >
              <SelectTrigger aria-labelledby={ids.level} className="w-full md:w-48 max-md:min-h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Semua tingkat</SelectItem>
                {TRUST_LEVELS.map((level) => (
                  <SelectItem key={level} value={level}>
                    {TRUST_LEVEL[level].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label id={ids.freshness}>Kesegaran</Label>
            <Select
              value={query.freshness ?? ALL}
              onValueChange={(value) => go({ freshness: value === ALL ? undefined : (value as FreshnessValue) })}
            >
              <SelectTrigger aria-labelledby={ids.freshness} className="w-full md:w-56 max-md:min-h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Semua kesegaran</SelectItem>
                {(Object.keys(FRESHNESS) as FreshnessValue[]).map((value) => (
                  <SelectItem key={value} value={value}>
                    {FRESHNESS[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" variant="outline" className="max-md:min-h-11">
            Cari
          </Button>
        </form>

        {rows === null ? (
          <ApiAlert failure={{ kind: "network" }} onRetry={() => router.refresh()} />
        ) : rows.length === 0 && !filtered && query.page === 1 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <LibraryBig aria-hidden />
              </EmptyMedia>
              <EmptyTitle role="heading" aria-level={2}>
                {TS_TEXT.catalogEmpty}
              </EmptyTitle>
              <EmptyDescription>{TS_TEXT.catalogEmptyText}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild className="max-md:min-h-11">
                <Link href="/deret-waktu/unggah">Unggah data seri</Link>
              </Button>
            </EmptyContent>
          </Empty>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground" role="status">
            {TS_TEXT.catalogNoMatch}
          </p>
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-lg border md:block">
              <Table data-testid="tabel-katalog">
                <TableHeader className="bg-muted">
                  <TableRow>
                    <TableHead scope="col">Dataset</TableHead>
                    <TableHead scope="col" className="text-right">
                      Seri
                    </TableHead>
                    <TableHead scope="col">Seri per tingkat</TableHead>
                    <TableHead scope="col" className="text-right">
                      Terlambat
                    </TableHead>
                    <TableHead scope="col">Penilaian terakhir</TableHead>
                    <TableHead scope="col">Tanggal data</TableHead>
                    <TableHead scope="col">
                      <span className="sr-only">Tautan</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.dataset_id}>
                      <TableCell>
                        <span className="font-medium">{datasetTitle(row)}</span>
                        {row.name ? (
                          <span className="block font-mono text-xs text-muted-foreground">{row.dataset_id}</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{row.n_series}</TableCell>
                      <TableCell>
                        <LevelCounts row={row} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{row.n_terlambat}</TableCell>
                      <TableCell>{row.last_assessed_at ? formatDateTime(row.last_assessed_at) : "—"}</TableCell>
                      <TableCell>{row.data_as_of ? formatDate(row.data_as_of) : "—"}</TableCell>
                      <TableCell>
                        <Link
                          className="underline underline-offset-4"
                          href={`/deret-waktu/${encodeURIComponent(row.dataset_id)}`}
                        >
                          Lihat penilaian<span className="sr-only"> {datasetTitle(row)}</span>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="flex flex-col gap-3 md:hidden" data-testid="kartu-katalog">
              {rows.map((row) => (
                <li key={row.dataset_id} className="flex flex-col gap-2 rounded-lg border p-4">
                  <span className="font-medium">{datasetTitle(row)}</span>
                  <span className="text-sm text-muted-foreground">
                    {row.n_series} seri · {row.n_terlambat} terlambat · data{" "}
                    {row.data_as_of ? formatDate(row.data_as_of) : "—"}
                  </span>
                  <LevelCounts row={row} />
                  <Link
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                    href={`/deret-waktu/${encodeURIComponent(row.dataset_id)}`}
                  >
                    Lihat penilaian<span className="sr-only"> {datasetTitle(row)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        {rows !== null && (query.page > 1 || hasNext) ? (
          <Pagination aria-label="Halaman katalog">
            <PaginationContent>
              {query.page > 1 ? (
                <PaginationItem>
                  <PaginationPrevious
                    href={href({ ...query, page: query.page - 1 })}
                    text="Sebelumnya"
                    aria-label="Halaman sebelumnya"
                  />
                </PaginationItem>
              ) : null}
              <PaginationItem>
                <PaginationLink href={href(query)} isActive aria-label={`Halaman ${query.page}`}>
                  {query.page}
                </PaginationLink>
              </PaginationItem>
              {hasNext ? (
                <PaginationItem>
                  <PaginationNext
                    href={href({ ...query, page: query.page + 1 })}
                    text="Berikutnya"
                    aria-label="Halaman berikutnya"
                  />
                </PaginationItem>
              ) : null}
            </PaginationContent>
          </Pagination>
        ) : null}
      </div>
    </>
  );
}
