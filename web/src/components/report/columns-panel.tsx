"use client";

/**
 * Tab "Kolom" (ui-design.md 4.4, Phase 24; F-L20, BR-18): the stored column profile from
 * `GET /v1/scans/{id}/columns` in file order. shadcn `Table` with `<ul>` cards below 768 px, the
 * same pattern as the findings; `Badge` for the role; `Empty` for scans made before Phase 24, which
 * are not recomputed (BR-61). An `Alert` sums up the PII marks and each mark is a `Badge` (Phase 25,
 * F-L25, BR-77); no mark never reads as "no PII". Aggregates only: the API sends no minimum, maximum or category name.
 */
import { useEffect, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { call, type ApiFailure } from "@/lib/api/call";
import { browserApi } from "@/lib/api/client";
import { COLUMN_KINDS, columnStats, EXPLANATION_TEXT, type ColumnSummary } from "@/lib/explanation";
import { formatPercent } from "@/lib/format";
import { piiLabel, piiSummary } from "@/lib/pii";

const outliers = (c: ColumnSummary) => (c.outlier_pct == null ? "—" : formatPercent(c.outlier_pct));
const unique = (c: ColumnSummary) => c.n_unique.toLocaleString("id-ID");

function ColumnName({ column }: { column: ColumnSummary }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <code className="font-mono wrap-anywhere">{column.name}</code>
      {column.role === "target" ? <Badge variant="secondary">Target</Badge> : null}
      {column.role === "dropped" ? <Badge variant="outline">Dikeluarkan</Badge> : null}
      {column.leakage_suspected ? <Badge variant="outline">Diduga membocorkan target</Badge> : null}
      {(column.pii ?? []).map((mark) => (
        <Badge key={mark.kind} variant="outline" data-pii={mark.kind}>
          {piiLabel(mark)}
        </Badge>
      ))}
    </span>
  );
}

function StatCells({ column }: { column: ColumnSummary }) {
  const stats = columnStats(column);
  if ("hidden" in stats) {
    return (
      <TableCell colSpan={2} className="text-muted-foreground">
        {stats.hidden}
      </TableCell>
    );
  }
  return (
    <>
      <TableCell className="tabular-nums">{stats.spread}</TableCell>
      <TableCell className="tabular-nums">{stats.quartiles}</TableCell>
    </>
  );
}

function ColumnCard({ column }: { column: ColumnSummary }) {
  const stats = columnStats(column);
  return (
    <li className="rounded-lg border p-4">
      <h3 className="font-medium">
        <ColumnName column={column} />
      </h3>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm *:[dt]:text-muted-foreground">
        <dt>Jenis</dt>
        <dd>{COLUMN_KINDS[column.kind] ?? column.kind}</dd>
        <dt>Kosong</dt>
        <dd className="tabular-nums">{formatPercent(column.missing_pct)}</dd>
        <dt>Nilai unik</dt>
        <dd className="tabular-nums">{unique(column)}</dd>
        <dt>Pencilan</dt>
        <dd className="tabular-nums">{outliers(column)}</dd>
        {"hidden" in stats ? (
          <>
            <dt>Sebaran</dt>
            <dd>{stats.hidden}</dd>
          </>
        ) : (
          <>
            <dt>Rata-rata ± simpangan baku</dt>
            <dd className="tabular-nums">{stats.spread}</dd>
            <dt>Q1 / median / Q3</dt>
            <dd className="tabular-nums">{stats.quartiles}</dd>
          </>
        )}
      </dl>
    </li>
  );
}

export function ColumnsPanel({ scanId }: { scanId: string }) {
  const [columns, setColumns] = useState<ColumnSummary[] | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    void call(browserApi().GET("/v1/scans/{scan_id}/columns", { params: { path: { scan_id: scanId } } })).then(
      (result) => {
        if (!alive) return;
        setColumns(result.ok ? result.data.columns : null);
        setFailure(result.ok ? null : result.failure);
      },
    );
    return () => {
      alive = false;
    };
  }, [scanId, attempt]);

  if (failure?.kind === "http" && failure.error.code === "column_profile_unavailable") {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>{EXPLANATION_TEXT.columnsUnavailable}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }
  if (failure) return <ApiAlert failure={failure} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!columns) return <Skeleton className="h-48 w-full" />;

  const pii = piiSummary(columns);
  return (
    <div className="flex flex-col gap-3">
      <Alert data-testid="ringkasan-pii">
        <AlertTitle>{pii.title}</AlertTitle>
        <AlertDescription>
          <p>{pii.text}</p>
        </AlertDescription>
      </Alert>
      <p className="text-sm text-muted-foreground">
        Angka agregat per kolom, dalam urutan berkas. Nilai asli, minimum, dan maksimum tidak disimpan (BR-18).
      </p>
      <div className="hidden overflow-hidden rounded-lg border md:block">
        <Table data-testid="tabel-kolom">
          <TableHeader className="bg-muted">
            <TableRow>
              {["Kolom", "Jenis", "Kosong", "Nilai unik", "Pencilan", "Rata-rata ± simpangan baku", "Q1 / median / Q3"].map(
                (label) => (
                  <TableHead key={label} scope="col">
                    {label}
                  </TableHead>
                ),
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {columns.map((c) => (
              <TableRow key={c.name}>
                <TableCell className="whitespace-normal">
                  <ColumnName column={c} />
                </TableCell>
                <TableCell>{COLUMN_KINDS[c.kind] ?? c.kind}</TableCell>
                <TableCell className="tabular-nums">{formatPercent(c.missing_pct)}</TableCell>
                <TableCell className="tabular-nums">{unique(c)}</TableCell>
                <TableCell className="tabular-nums">{outliers(c)}</TableCell>
                <StatCells column={c} />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden" data-testid="kartu-kolom">
        {columns.map((c) => (
          <ColumnCard key={c.name} column={c} />
        ))}
      </ul>
    </div>
  );
}
