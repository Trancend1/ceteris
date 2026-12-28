"use client";

/**
 * 12 Tindak lanjut (ui-design.md 4.16). Components (AGENTS.md rule 12): `Select` for the filters
 * and `Pagination` as on screen 11, `Table` with `<ul>` cards below 768 px (W5-A9), `Badge` for the
 * marks, `Sheet` (in `FollowupButton`) for the details, `Empty` and `Alert` for the states. Order
 * and total come from the API.
 */
import { ListChecks } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId } from "react";

import { ApiAlert } from "@/components/api-alert";
import { FollowupButton, FollowupMarks } from "@/components/followup/followup-panel";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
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
import {
  datasetLabel,
  FOLLOWUP_KINDS,
  FOLLOWUP_PAGE_SIZE,
  FOLLOWUP_STATUS,
  FOLLOWUP_STATUSES,
  FOLLOWUP_TEXT,
  followupHref,
  kindLabel,
  parseFollowupQuery,
  seriesLabel,
  type Followup,
  type FollowupQuery,
} from "@/lib/followups";
import { formatDateTime } from "@/lib/format";

const COUNT_ID = "jumlah-tugas";
const ANY = "bawaan";

function Filter({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | null;
  /** The first option is the default, stored as no value in the URL. */
  options: [string, string][];
  onChange: (value: string | undefined) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label id={id}>{label}</Label>
      <Select value={value ?? ANY} onValueChange={(next) => onChange(next === ANY ? undefined : next)}>
        <SelectTrigger aria-labelledby={id} className="w-full max-md:min-h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([code, text]) => (
            <SelectItem key={code} value={code}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Assignee({ followup }: { followup: Followup }) {
  const person = followup.assignee;
  if (!person) return <span className="text-muted-foreground">{FOLLOWUP_TEXT.noAssignee}</span>;
  return (
    <>
      <span className="break-all">{person.email}</span>
      {person.can_act ? null : <span className="block text-xs text-muted-foreground">{FOLLOWUP_TEXT.cannotAct}</span>}
    </>
  );
}

function Where({ followup }: { followup: Followup }) {
  const series = seriesLabel(followup);
  return (
    <>
      <span className="break-words">{datasetLabel(followup)}</span>
      {series ? (
        <span className="block text-xs break-words text-muted-foreground">
          {series}
          {followup.period ? <span className="font-mono"> · {followup.period}</span> : null}
        </span>
      ) : null}
    </>
  );
}

export function FollowupList({
  query,
  list,
  failure,
}: {
  query: FollowupQuery;
  list: Schemas["FollowupListOut"] | null;
  failure: ApiFailure | null;
}) {
  const router = useRouter();
  const filtered = Boolean(query.status || query.assignee || query.source || query.kind || query.dataset);
  const pages = Math.max(1, Math.ceil((list?.total ?? 0) / FOLLOWUP_PAGE_SIZE));

  /** Change one URL filter and go back to the first page. */
  function go(name: string, value: string | undefined) {
    const params = Object.fromEntries(new URL(followupHref(query), "http://x").searchParams);
    router.push(followupHref(parseFollowupQuery({ ...params, halaman: undefined, [name]: value })));
  }

  const details = (followup: Followup) => (
    <FollowupButton
      followup={followup}
      label="Rincian"
      onChanged={() => router.refresh()}
      focusAfterChange={COUNT_ID}
    />
  );

  return (
    <>
      <SiteHeader title="Tindak lanjut" />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <p className="text-sm text-muted-foreground">{FOLLOWUP_TEXT.intro}</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" role="group" aria-label="Filter">
          <Filter
            label="Status"
            value={query.status}
            options={[
              [ANY, "Belum selesai"],
              ...FOLLOWUP_STATUSES.map((code): [string, string] => [code, FOLLOWUP_STATUS[code]]),
              ["semua", "Semua status"],
            ]}
            onChange={(value) => go("status", value)}
          />
          <Filter
            label="Penanggung jawab"
            value={query.assignee}
            options={[
              [ANY, "Semua"],
              ["saya", "Ditugaskan ke saya"],
              ["kosong", FOLLOWUP_TEXT.noAssignee],
            ]}
            onChange={(value) => go("untuk", value)}
          />
          <Filter
            label="Jenis dataset"
            value={query.source}
            options={[
              [ANY, "Semua"],
              ["scan", "Scan"],
              ["deret-waktu", "Deret waktu"],
            ]}
            onChange={(value) => go("jenis", value)}
          />
          <Filter
            label="Temuan"
            value={query.kind}
            options={[[ANY, "Semua"], ...FOLLOWUP_KINDS.map((code): [string, string] => [code, kindLabel(code)])]}
            onChange={(value) => go("temuan", value)}
          />
        </div>
        {query.dataset ? (
          <p className="text-sm">
            Hanya dataset <code className="font-mono break-all">{query.dataset}</code>.{" "}
            <Link className="underline underline-offset-4" href={followupHref({ ...query, dataset: null, page: 1 })}>
              Tampilkan semua dataset
            </Link>
          </p>
        ) : null}

        {list ? (
          <p id={COUNT_ID} tabIndex={-1} role="status" className="text-sm font-medium tabular-nums outline-none">
            {list.total} tugas
          </p>
        ) : null}
        {list === null ? (
          <ApiAlert failure={failure ?? { kind: "network" }} onRetry={() => router.refresh()} />
        ) : list.items.length === 0 && query.page > 1 ? (
          <p className="text-sm text-muted-foreground">
            {FOLLOWUP_TEXT.pastEnd}{" "}
            <Link className="underline underline-offset-4" href={followupHref({ ...query, page: 1 })}>
              Halaman pertama
            </Link>
          </p>
        ) : list.items.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ListChecks aria-hidden />
              </EmptyMedia>
              <EmptyTitle role="heading" aria-level={2}>
                {filtered ? FOLLOWUP_TEXT.noMatch : FOLLOWUP_TEXT.empty}
              </EmptyTitle>
            </EmptyHeader>
            {filtered ? (
              <EmptyContent>
                <Button asChild variant="outline" className="max-md:min-h-11">
                  <Link href="/tindak-lanjut">Hapus filter</Link>
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-lg border md:block">
              <Table data-testid="tabel-tindak-lanjut">
                <TableHeader className="bg-muted">
                  <TableRow>
                    <TableHead scope="col">Temuan</TableHead>
                    <TableHead scope="col">Dataset</TableHead>
                    <TableHead scope="col">Status</TableHead>
                    <TableHead scope="col">Penanggung jawab</TableHead>
                    <TableHead scope="col">Terakhir terlihat</TableHead>
                    <TableHead scope="col">
                      <span className="sr-only">Aksi</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.items.map((followup) => (
                    <TableRow key={followup.id}>
                      <TableCell className="whitespace-normal">
                        <span className="flex flex-wrap items-center gap-2">
                          {kindLabel(followup.kind)}
                          <FollowupMarks followup={followup} />
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <Where followup={followup} />
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{FOLLOWUP_STATUS[followup.status]}</Badge>
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <Assignee followup={followup} />
                      </TableCell>
                      <TableCell className="tabular-nums">{formatDateTime(followup.last_seen_at)}</TableCell>
                      <TableCell className="text-right">{details(followup)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="flex flex-col gap-3 md:hidden" data-testid="kartu-tindak-lanjut">
              {list.items.map((followup) => (
                <li key={followup.id} className="flex flex-col gap-3 rounded-lg border p-4">
                  <h2 className="font-medium">{kindLabel(followup.kind)}</h2>
                  <div className="flex flex-wrap gap-2 empty:hidden">
                    <FollowupMarks followup={followup} />
                  </div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">Dataset</dt>
                    <dd>
                      <Where followup={followup} />
                    </dd>
                    <dt className="text-muted-foreground">Status</dt>
                    <dd>{FOLLOWUP_STATUS[followup.status]}</dd>
                    <dt className="text-muted-foreground">Penanggung jawab</dt>
                    <dd>
                      <Assignee followup={followup} />
                    </dd>
                    <dt className="text-muted-foreground">Terakhir terlihat</dt>
                    <dd className="tabular-nums">{formatDateTime(followup.last_seen_at)}</dd>
                  </dl>
                  {details(followup)}
                </li>
              ))}
            </ul>
            {pages > 1 ? (
              <Pagination aria-label="Halaman tindak lanjut">
                <PaginationContent>
                  {query.page > 1 ? (
                    <PaginationItem>
                      <PaginationPrevious
                        className="max-md:min-h-11"
                        text="Sebelumnya"
                        aria-label="Halaman sebelumnya"
                        href={followupHref({ ...query, page: query.page - 1 })}
                      />
                    </PaginationItem>
                  ) : null}
                  <PaginationItem>
                    <PaginationLink
                      isActive
                      size="default"
                      className="max-md:min-h-11"
                      href={followupHref(query)}
                      aria-label={`Halaman ${query.page} dari ${pages}`}
                    >
                      {query.page} dari {pages}
                    </PaginationLink>
                  </PaginationItem>
                  {query.page < pages ? (
                    <PaginationItem>
                      <PaginationNext
                        className="max-md:min-h-11"
                        text="Berikutnya"
                        aria-label="Halaman berikutnya"
                        href={followupHref({ ...query, page: query.page + 1 })}
                      />
                    </PaginationItem>
                  ) : null}
                </PaginationContent>
              </Pagination>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
