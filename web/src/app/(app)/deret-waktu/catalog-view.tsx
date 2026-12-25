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
import { useId, useRef } from "react";

import { ApiAlert } from "@/components/api-alert";
import { ExperimentalBand } from "@/components/experimental-band";
import { CanWrite } from "@/components/role-context";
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
import type { ApiFailure } from "@/lib/api/call";
import type { Schemas } from "@/lib/api/client";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  FRESHNESS,
  TRUST_LEVEL,
  TRUST_LEVELS,
  TS_ERROR_TITLES,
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

export function CatalogView({
  query,
  rows,
  failure,
  hasNext,
}: {
  query: CatalogQuery;
  rows: Row[] | null;
  failure: ApiFailure | null;
  hasNext: boolean;
}) {
  const router = useRouter();
  const ids = { search: useId(), level: useId(), freshness: useId() };
  // Uncontrolled and keyed by `q`: the box always shows the search in the URL (back/forward).
  const search = useRef<HTMLInputElement>(null);
  const filtered = Boolean(query.q || query.level || query.freshness);

  function go(next: Partial<CatalogQuery>) {
    // A filter change keeps what is typed in the box, as a submit would.
    const q = search.current?.value.trim() ?? query.q;
    router.push(href({ ...query, q, ...next, page: next.page ?? 1 }));
  }

  return (
    <>
      <SiteHeader
        title="Katalog dataset"
        actions={
          <CanWrite>
            <Button asChild size="sm" className="max-md:min-h-11">
              <Link href="/deret-waktu/unggah">Unggah data seri</Link>
            </Button>
          </CanWrite>
        }
      />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <ExperimentalBand title={TS_TEXT.experimentalTitle}>{TS_TEXT.experimentalText}</ExperimentalBand>

        <form
          role="search"
          className="flex flex-col gap-4 md:flex-row md:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            go({});
          }}
        >
          <div className="flex flex-1 flex-col gap-2">
            <Label htmlFor={ids.search}>Cari nama atau ID dataset</Label>
            <InputGroup className="max-md:min-h-11">
              <InputGroupAddon>
                <Search aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                key={query.q}
                ref={search}
                id={ids.search}
                type="search"
                name="q"
                defaultValue={query.q}
                maxLength={200}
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
          <ApiAlert failure={failure ?? { kind: "network" }} titles={TS_ERROR_TITLES} onRetry={() => router.refresh()} />
        ) : rows.length === 0 && query.page > 1 ? (
          <p className="text-sm text-muted-foreground" role="status">
            {TS_TEXT.catalogPastEnd}{" "}
            <Link className="underline underline-offset-4" href={href({ ...query, page: 1 })}>
              Halaman pertama
            </Link>
          </p>
        ) : rows.length === 0 && !filtered ? (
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
            <CanWrite>
              <EmptyContent>
                <Button asChild className="max-md:min-h-11">
                  <Link href="/deret-waktu/unggah">Unggah data seri</Link>
                </Button>
              </EmptyContent>
            </CanWrite>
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
                  <h2 className="font-medium">{datasetTitle(row)}</h2>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">Seri</dt>
                    <dd className="tabular-nums">{row.n_series}</dd>
                    <dt className="text-muted-foreground">Terlambat</dt>
                    <dd className="tabular-nums">{row.n_terlambat}</dd>
                    <dt className="text-muted-foreground">Penilaian terakhir</dt>
                    <dd>{row.last_assessed_at ? formatDateTime(row.last_assessed_at) : "—"}</dd>
                    <dt className="text-muted-foreground">Tanggal data</dt>
                    <dd>{row.data_as_of ? formatDate(row.data_as_of) : "—"}</dd>
                  </dl>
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
                    className="max-md:min-h-11"
                    href={href({ ...query, page: query.page - 1 })}
                    text="Sebelumnya"
                    aria-label="Halaman sebelumnya"
                  />
                </PaginationItem>
              ) : null}
              <PaginationItem>
                <PaginationLink
                  className="max-md:min-h-11 max-md:min-w-11"
                  href={href(query)}
                  isActive
                  aria-label={`Halaman ${query.page}`}
                >
                  {query.page}
                </PaginationLink>
              </PaginationItem>
              {hasNext ? (
                <PaginationItem>
                  <PaginationNext
                    className="max-md:min-h-11"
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
