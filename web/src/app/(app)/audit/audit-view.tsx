"use client";

/**
 * 11 Audit (ui-design.md 4.14, US8.5). Components (AGENTS.md rule 12): `Select` for the action
 * filter and `Pagination` as on screen 07, `Table` with `<ul>` cards below 768 px (W5-A9), `Sheet`
 * for the details so the reader keeps their place in the list, `Empty` and `Alert` for the states.
 */
import { ScrollText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId } from "react";

import { ApiAlert } from "@/components/api-alert";
import { SiteHeader } from "@/components/site-header";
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
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ADMIN_TEXT, AUDIT_ACTIONS, isAuditAction, type AuditAction } from "@/lib/admin-catalog";
import type { ApiFailure } from "@/lib/api/call";
import type { Schemas } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";

const ALL = "semua";

export type AuditQuery = { action?: AuditAction; page: number };

type Event = Schemas["AuditEventOut"];

function href({ action, page }: AuditQuery): string {
  const params = new URLSearchParams();
  if (action) params.set("tindakan", action);
  if (page > 1) params.set("halaman", String(page));
  const text = params.toString();
  return text ? `/audit?${text}` : "/audit";
}

const actionLabel = (event: Event) => (isAuditAction(event.action) ? AUDIT_ACTIONS[event.action] : event.action);

function actorLabel({ actor, via }: Event): string {
  if (actor) return actor.email ?? actor.user_id;
  return via === "cli" ? "CLI operator" : "Tidak diketahui";
}

/** A stored value as text, numbers with a decimal comma; an absent or empty field shows as "—". */
function valueText(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") return String(value).replace(".", ",");
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

function Details({ event }: { event: Event }) {
  const fields = [...new Set([...Object.keys(event.before ?? {}), ...Object.keys(event.after ?? {})])];
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="max-md:min-h-11">
          Rincian
          <span className="sr-only">
            {" "}
            {actionLabel(event)}, {event.target}
          </span>
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto max-sm:w-full" data-testid="rincian-audit">
        <SheetHeader>
          <SheetTitle>{actionLabel(event)}</SheetTitle>
          <SheetDescription>
            {actorLabel(event)}, {formatDateTime(event.at)}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted-foreground">ID peristiwa</dt>
            <dd className="font-mono break-all">{event.id}</dd>
            <dt className="text-muted-foreground">Kode</dt>
            <dd className="font-mono break-all">{event.action}</dd>
            <dt className="text-muted-foreground">Target</dt>
            <dd className="font-mono break-all">{event.target}</dd>
            <dt className="text-muted-foreground">Asal</dt>
            <dd>{event.via === "cli" ? "CLI" : "API"}</dd>
            <dt className="text-muted-foreground">ID token</dt>
            <dd className="font-mono break-all">{event.actor?.token_id ?? "—"}</dd>
          </dl>
          {fields.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Field</TableHead>
                  <TableHead scope="col">Sebelum</TableHead>
                  <TableHead scope="col">Sesudah</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fields.map((field) => (
                  <TableRow key={field}>
                    <TableHead scope="row" className="h-auto py-2 align-top font-mono break-all whitespace-normal">
                      {field}
                    </TableHead>
                    <TableCell className="align-top break-all whitespace-normal">{valueText(event.before?.[field])}</TableCell>
                    <TableCell className="align-top break-all whitespace-normal">{valueText(event.after?.[field])}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-muted-foreground">Tidak ada nilai yang dicatat untuk tindakan ini.</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function AuditView({
  query,
  rows,
  failure,
  hasNext,
}: {
  query: AuditQuery;
  rows: Event[] | null;
  failure: ApiFailure | null;
  hasNext: boolean;
}) {
  const router = useRouter();
  const filterId = useId();
  return (
    <>
      <SiteHeader title="Audit" />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <p className="text-sm text-muted-foreground">{ADMIN_TEXT.auditIntro}</p>
        <div className="flex flex-col gap-2">
          <Label id={filterId}>Tindakan</Label>
          <Select
            value={query.action ?? ALL}
            onValueChange={(value) => router.push(href({ action: isAuditAction(value) ? value : undefined, page: 1 }))}
          >
            <SelectTrigger aria-labelledby={filterId} className="w-full md:w-64 max-md:min-h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Semua tindakan</SelectItem>
              {Object.entries(AUDIT_ACTIONS).map(([code, label]) => (
                <SelectItem key={code} value={code}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {rows === null ? (
          <ApiAlert failure={failure ?? { kind: "network" }} onRetry={() => router.refresh()} />
        ) : rows.length === 0 && query.page > 1 ? (
          <p className="text-sm text-muted-foreground" role="status">
            {ADMIN_TEXT.auditPastEnd}{" "}
            <Link className="underline underline-offset-4" href={href({ ...query, page: 1 })}>
              Halaman pertama
            </Link>
          </p>
        ) : rows.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ScrollText aria-hidden />
              </EmptyMedia>
              <EmptyTitle role="heading" aria-level={2}>
                {query.action ? ADMIN_TEXT.auditNoMatch : ADMIN_TEXT.auditEmpty}
              </EmptyTitle>
            </EmptyHeader>
            {query.action ? (
              <EmptyContent>
                <Button asChild variant="outline" className="max-md:min-h-11">
                  <Link href="/audit">Hapus filter</Link>
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-lg border md:block">
              <Table data-testid="tabel-audit">
                <TableHeader className="bg-muted">
                  <TableRow>
                    <TableHead scope="col">Waktu</TableHead>
                    <TableHead scope="col">Pelaku</TableHead>
                    <TableHead scope="col">Tindakan</TableHead>
                    <TableHead scope="col">Target</TableHead>
                    <TableHead scope="col">
                      <span className="sr-only">Aksi</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((event) => (
                    <TableRow key={event.id}>
                      <TableCell className="tabular-nums">{formatDateTime(event.at)}</TableCell>
                      <TableCell>{actorLabel(event)}</TableCell>
                      <TableCell>{actionLabel(event)}</TableCell>
                      <TableCell className="font-mono text-xs break-all whitespace-normal">{event.target}</TableCell>
                      <TableCell className="text-right">
                        <Details event={event} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="flex flex-col gap-3 md:hidden" data-testid="kartu-audit">
              {rows.map((event) => (
                <li key={event.id} className="flex flex-col gap-2 rounded-lg border p-4">
                  <h2 className="font-medium">{actionLabel(event)}</h2>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">Waktu</dt>
                    <dd className="tabular-nums">{formatDateTime(event.at)}</dd>
                    <dt className="text-muted-foreground">Pelaku</dt>
                    <dd className="break-all">{actorLabel(event)}</dd>
                    <dt className="text-muted-foreground">Target</dt>
                    <dd className="font-mono text-xs break-all">{event.target}</dd>
                  </dl>
                  <div>
                    <Details event={event} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        {rows !== null && (query.page > 1 || hasNext) ? (
          <Pagination aria-label="Halaman audit">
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
