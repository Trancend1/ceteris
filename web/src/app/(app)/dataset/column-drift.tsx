"use client";

/**
 * "Perubahan kolom" on screen 04 (ui-design.md 4.5, Phase 25; F-L24, BR-68): the latest finished
 * scan against another finished scan of the same dataset, from `GET /v1/scans/{id}/drift`. shadcn
 * `Select` for the other scan, `Table` with `<ul>` cards below 768 px, `Badge` per change, `Button`
 * for the columns without a mark. Marks, differences and order come from the API.
 */
import { useEffect, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { call, type ApiFailure } from "@/lib/api/call";
import { browserApi } from "@/lib/api/client";
import { DRIFT_CHANGES, DRIFT_NOTES, DRIFT_TEXT, driftNumbers, type Drift, type DriftColumn } from "@/lib/drift";
import { formatDateTime } from "@/lib/format";

import type { ScanSummary } from "./history";

const HEADERS = ["Kolom", "Perubahan", "Kosong", "Nilai unik", "Median", "Q1 – Q3"];
const rowCount = (n: number) => `${n.toLocaleString("id-ID")} baris`;

function Changes({ column }: { column: DriftColumn }) {
  return (
    <div className="flex flex-col items-start gap-1">
      {column.changes.length ? (
        <span className="flex flex-wrap gap-1.5">
          {column.changes.map((code) => (
            <Badge key={code} variant="secondary">
              {DRIFT_CHANGES[code] ?? code}
            </Badge>
          ))}
        </span>
      ) : null}
      {column.notes.map((code) => (
        <span key={code} className="text-sm text-muted-foreground">
          {DRIFT_NOTES[code] ?? code}
        </span>
      ))}
      {!column.changes.length && !column.notes.length ? "Tidak ditandai" : null}
    </div>
  );
}

function Rows({ columns }: { columns: DriftColumn[] }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-lg border md:block">
        <Table data-testid="tabel-perubahan-kolom">
          <TableHeader className="bg-muted">
            <TableRow>
              {HEADERS.map((label) => (
                <TableHead key={label} scope="col">
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {columns.map((c) => {
              const n = driftNumbers(c);
              return (
                <TableRow key={c.name}>
                  <TableCell className="whitespace-normal">
                    <code className="font-mono wrap-anywhere">{c.name}</code>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <Changes column={c} />
                  </TableCell>
                  <TableCell className="whitespace-normal tabular-nums">{n.missing}</TableCell>
                  <TableCell className="whitespace-normal tabular-nums">{n.unique}</TableCell>
                  <TableCell className="whitespace-normal tabular-nums">{n.median}</TableCell>
                  <TableCell className="whitespace-normal tabular-nums">{n.quartiles}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden" data-testid="kartu-perubahan-kolom">
        {columns.map((c) => {
          const n = driftNumbers(c);
          return (
            <li key={c.name} className="rounded-lg border p-4">
              <h3 className="font-medium">
                <code className="font-mono wrap-anywhere">{c.name}</code>
              </h3>
              <div className="mt-2 text-sm">
                <Changes column={c} />
              </div>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm tabular-nums *:[dt]:text-muted-foreground">
                <dt>Kosong</dt>
                <dd>{n.missing}</dd>
                <dt>Nilai unik</dt>
                <dd>{n.unique}</dd>
                <dt>Median</dt>
                <dd>{n.median}</dd>
                <dt>Q1 – Q3</dt>
                <dd>{n.quartiles}</dd>
              </dl>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Result({ drift }: { drift: Drift }) {
  const [all, setAll] = useState(false);
  const { before, after, columns, n_changed } = drift;
  const shown = all ? columns : columns.filter((c) => c.changes.length);
  const unjudged = columns.filter((c) => c.notes.length).length;
  return (
    <>
      <div className="flex flex-col gap-1 text-sm">
        <p role="status">
          {n_changed ? `${n_changed} dari ${columns.length} kolom ditandai berubah.` : DRIFT_TEXT.none}
          {unjudged ? ` ${unjudged} kolom tidak bisa dinilai sepenuhnya.` : ""}
        </p>
        <p className="text-muted-foreground tabular-nums">
          Sebelum: {formatDateTime(before.created_at)}, {rowCount(before.n_rows)}. Sesudah:{" "}
          {formatDateTime(after.created_at)}, {rowCount(after.n_rows)}.
        </p>
      </div>
      {shown.length ? <Rows columns={shown} /> : null}
      {columns.length > n_changed ? (
        <Button variant="outline" className="self-start max-md:min-h-11" onClick={() => setAll((v) => !v)}>
          {all ? "Tampilkan yang ditandai saja" : "Tampilkan semua kolom"}
        </Button>
      ) : null}
      <p className="text-sm text-muted-foreground">{DRIFT_TEXT.limits}</p>
    </>
  );
}

type Loaded = { key: string; drift: Drift | null; failure: ApiFailure | null };

export function ColumnDrift({ scans }: { scans: ScanSummary[] }) {
  const [latest, ...others] = scans.filter((s) => s.status === "done");
  const [against, setAgainst] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = `${against ?? ""}/${attempt}`;

  useEffect(() => {
    let alive = true;
    void call(
      browserApi().GET("/v1/scans/{scan_id}/drift", {
        params: { path: { scan_id: latest.id }, query: against ? { against } : {} },
      }),
    ).then((result) => {
      if (!alive) return;
      setLoaded({
        key,
        drift: result.ok ? result.data : null,
        failure: result.ok ? null : result.failure,
      });
    });
    return () => {
      alive = false;
    };
  }, [latest.id, against, key]);

  // An answer for an earlier choice is never shown under the new one.
  const current = loaded?.key === key ? loaded : null;
  const failure = current?.failure ?? null;
  const unavailable = failure?.kind === "http" && failure.error.code === "column_profile_unavailable";

  return (
    <section aria-labelledby="judul-perubahan-kolom" className="flex flex-col gap-3" data-testid="perubahan-kolom">
      <h2 id="judul-perubahan-kolom" className="text-base font-medium">
        {DRIFT_TEXT.title}
      </h2>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Label htmlFor="pemilih-pembanding">Bandingkan dengan</Label>
        {/* Without a choice the server takes the previous finished scan, which is `others[0]`. */}
        <Select value={against ?? others[0].id} onValueChange={setAgainst}>
          <SelectTrigger id="pemilih-pembanding" className="w-full sm:w-64 max-md:min-h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {others.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                Scan {formatDateTime(s.created_at)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {unavailable ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{DRIFT_TEXT.unavailable}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : failure ? (
        <ApiAlert failure={failure} onRetry={() => setAttempt((n) => n + 1)} />
      ) : current?.drift ? (
        <Result key={key} drift={current.drift} />
      ) : (
        <Skeleton className="h-32 w-full" />
      )}
    </section>
  );
}
