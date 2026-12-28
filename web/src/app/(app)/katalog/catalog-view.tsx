"use client";

/**
 * 07 Katalog dataset (ui-design.md 4.10, Phase 24; F-L22, BR-67). Components (AGENTS.md rule 12):
 * `InputGroup` for the search with its icon, `Select` for the filters (same picker as screen 04),
 * `Table` with `<ul>` cards below 768 px (W5-A9), `Pagination`, `Badge` for type, status and levels,
 * and `Empty`/`Alert` for the empty and error states. Every type keeps its own condition: there is
 * no combined score, and the impact estimate is only shown in the report with its condition sentence.
 */
import { LibraryBig, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef } from "react";

import { ApiAlert } from "@/components/api-alert";
import { ExperimentalBand } from "@/components/experimental-band";
import { CanWrite } from "@/components/role-context";
import { SiteHeader } from "@/components/site-header";
import { ExecStatusBadge, StatusValueBadge } from "@/components/status-badges";
import { TrustLevelBadge } from "@/components/trust-badges";
import { Badge } from "@/components/ui/badge";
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
import { STATUS_VALUE, type StatusValue } from "@/lib/catalog";
import { formatDateTime } from "@/lib/format";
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

const TYPE_LABEL = { scan: "Scan", "deret-waktu": "Deret waktu" } as const;
type TypeFilter = keyof typeof TYPE_LABEL;

export type CatalogQuery = {
  q: string;
  type?: TypeFilter;
  mine: boolean;
  status?: StatusValue;
  level?: TrustLevel;
  freshness?: FreshnessValue;
  page: number;
};

type Row = Schemas["CatalogItem"];

function href(query: CatalogQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.type) params.set("jenis", query.type);
  if (query.mine) params.set("pengunggah", "saya");
  if (query.status) params.set("status", query.status);
  if (query.level) params.set("tingkat", query.level);
  if (query.freshness) params.set("kesegaran", query.freshness);
  if (query.page > 1) params.set("halaman", String(query.page));
  const text = params.toString();
  return text ? `/katalog?${text}` : "/katalog";
}

const title = (row: Row) => row.name || row.id;
const uploader = (row: Row) => row.uploaded_by ?? "Tidak tercatat";

function TypeBadge({ row }: { row: Row }) {
  return <Badge variant="secondary">{TYPE_LABEL[row.type === "scan" ? "scan" : "deret-waktu"]}</Badge>;
}

/** Latest condition by the rules of its own type (BR-67), with the experimental label (BR-35). */
function Condition({ row }: { row: Row }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {row.scan ? (
        row.scan.status_value ? (
          <StatusValueBadge value={row.scan.status_value} />
        ) : (
          <ExecStatusBadge status={row.scan.scan_status} />
        )
      ) : null}
      {row.timeseries ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Jumlah seri per tingkat">
          {TRUST_LEVELS.map((level) => (
            <li key={level} className="flex items-center gap-1">
              <TrustLevelBadge level={level} />
              <span className="tabular-nums">{row.timeseries?.levels[level]}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {row.timeseries?.n_terlambat ? (
        <span className="text-xs text-muted-foreground tabular-nums">{row.timeseries.n_terlambat} seri terlambat</span>
      ) : null}
      {row.experimental ? <Badge variant="outline">Eksperimental</Badge> : null}
    </div>
  );
}

function RowLink({ row, className }: { row: Row; className?: string }) {
  const [to, label] = row.scan
    ? [`/scan/${encodeURIComponent(row.scan.scan_id)}`, row.scan.scan_status === "done" ? "Lihat laporan" : "Lihat status"]
    : [`/deret-waktu/${encodeURIComponent(row.id)}`, "Lihat penilaian"];
  return (
    <Link className={`underline underline-offset-4 ${className ?? ""}`} href={to}>
      {label}
      <span className="sr-only"> {title(row)}</span>
    </Link>
  );
}

function Filter({
  label,
  all,
  value,
  options,
  onChange,
}: {
  label: string;
  all: string;
  value: string | undefined;
  options: readonly (readonly [string, string])[];
  onChange: (value: string | undefined) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label id={id}>{label}</Label>
      <Select value={value ?? ALL} onValueChange={(next) => onChange(next === ALL ? undefined : next)}>
        <SelectTrigger aria-labelledby={id} className="w-full md:w-48 max-md:min-h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{all}</SelectItem>
          {options.map(([key, text]) => (
            <SelectItem key={key} value={key}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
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
  const searchId = useId();
  // Uncontrolled and keyed by `q`: the box always shows the search in the URL (back/forward).
  const search = useRef<HTMLInputElement>(null);
  const filtered = Boolean(query.q || query.type || query.mine || query.status || query.level || query.freshness);

  function go(next: Partial<CatalogQuery>) {
    // A filter change keeps what is typed in the box, as a submit would.
    const q = search.current?.value.trim() ?? query.q;
    router.push(href({ ...query, q, ...next, page: next.page ?? 1 }));
  }

  return (
    <>
      <SiteHeader title="Katalog dataset" />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        {rows?.some((row) => row.experimental) ? (
          <ExperimentalBand title={TS_TEXT.catalogExperimentalTitle}>{TS_TEXT.catalogExperimentalText}</ExperimentalBand>
        ) : null}

        <form
          role="search"
          className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            go({});
          }}
        >
          <div className="flex flex-1 flex-col gap-2 md:min-w-64">
            <Label htmlFor={searchId}>Cari nama atau ID dataset</Label>
            <InputGroup className="max-md:min-h-11">
              <InputGroupAddon>
                <Search aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                key={query.q}
                ref={search}
                id={searchId}
                type="search"
                name="q"
                defaultValue={query.q}
                maxLength={200}
              />
            </InputGroup>
          </div>
          <Filter
            label="Jenis"
            all="Semua jenis"
            value={query.type}
            options={Object.entries(TYPE_LABEL)}
            // Filters of the other type would leave an empty list, so they go.
            onChange={(type) =>
              go({ type: type as TypeFilter | undefined, status: undefined, level: undefined, freshness: undefined })
            }
          />
          <Filter
            label="Pengunggah"
            all="Semua pengunggah"
            value={query.mine ? "saya" : undefined}
            options={[["saya", "Milik saya"]]}
            onChange={(value) => go({ mine: value === "saya" })}
          />
          {query.type !== "deret-waktu" ? (
            <Filter
              label="Status scan"
              all="Semua status"
              value={query.status}
              options={Object.entries(STATUS_VALUE).map(([key, { label }]) => [key, label] as const)}
              onChange={(status) => go({ type: "scan", status: status as StatusValue | undefined })}
            />
          ) : null}
          {query.type !== "scan" ? (
            <>
              <Filter
                label="Tingkat"
                all="Semua tingkat"
                value={query.level}
                options={TRUST_LEVELS.map((level) => [level, TRUST_LEVEL[level].label] as const)}
                onChange={(level) => go({ type: "deret-waktu", level: level as TrustLevel | undefined })}
              />
              <Filter
                label="Kesegaran"
                all="Semua kesegaran"
                value={query.freshness}
                options={Object.entries(FRESHNESS)}
                onChange={(value) => go({ type: "deret-waktu", freshness: value as FreshnessValue | undefined })}
              />
            </>
          ) : null}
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
              <EmptyContent className="flex-row flex-wrap justify-center">
                <Button asChild className="max-md:min-h-11">
                  <Link href="/">Scan baru</Link>
                </Button>
                <Button asChild variant="outline" className="max-md:min-h-11">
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
                    <TableHead scope="col">Jenis</TableHead>
                    <TableHead scope="col">Kondisi terakhir</TableHead>
                    <TableHead scope="col">Diperbarui</TableHead>
                    <TableHead scope="col">Pengunggah</TableHead>
                    <TableHead scope="col">
                      <span className="sr-only">Tautan</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={`${row.type}:${row.id}`}>
                      <TableCell className="whitespace-normal">
                        <span className="font-medium wrap-anywhere">{title(row)}</span>
                        {row.name ? (
                          <span className="block font-mono text-xs text-muted-foreground wrap-anywhere">{row.id}</span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <TypeBadge row={row} />
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <Condition row={row} />
                      </TableCell>
                      <TableCell className="tabular-nums">{formatDateTime(row.updated_at)}</TableCell>
                      <TableCell className="whitespace-normal wrap-anywhere">{uploader(row)}</TableCell>
                      <TableCell>
                        <RowLink row={row} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="flex flex-col gap-3 md:hidden" data-testid="kartu-katalog">
              {rows.map((row) => (
                <li key={`${row.type}:${row.id}`} className="flex flex-col gap-2 rounded-lg border p-4">
                  <h2 className="font-medium wrap-anywhere">{title(row)}</h2>
                  <Condition row={row} />
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">Jenis</dt>
                    <dd>
                      <TypeBadge row={row} />
                    </dd>
                    <dt className="text-muted-foreground">Diperbarui</dt>
                    <dd className="tabular-nums">{formatDateTime(row.updated_at)}</dd>
                    <dt className="text-muted-foreground">Pengunggah</dt>
                    <dd className="wrap-anywhere">{uploader(row)}</dd>
                  </dl>
                  <RowLink row={row} className="inline-flex min-h-11 items-center self-start" />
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
