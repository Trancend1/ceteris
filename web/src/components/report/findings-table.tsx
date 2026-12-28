"use client";

/**
 * Findings table (ui-design.md 4.4): shadcn `Table` + TanStack Table, one row per `Finding` in the
 * API's order. No sorting, no total row, no share of ΔAUC (BR-41–BR-43); `null` potential shows
 * no number with a visible footnote (BR-45). Below 768 px rows become a list of cards (W5-A9).
 * The last column opens the follow-up panel of the finding (Phase 26, 4.16).
 * Rows from `GET /v1/scans/{id}/priorities` carry an effort level, shown as its own column (BR-46).
 */
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";

import { FollowupButton } from "@/components/followup/followup-panel";
import type { useScanFollowups } from "@/components/followup/use-scan-followups";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FOLLOWUP_TEXT } from "@/lib/followups";
import {
  effortLabel,
  FIXED_TEXT,
  issueLabel,
  recoveryText,
  rowsAffected,
  sourceLabel,
  type FindingRow,
} from "@/lib/report-display";

import { TermPopover } from "./term-popover";

const features = tableFeatures({});
const helper = createColumnHelper<typeof features, FindingRow>();

const FOOTNOTE_ID = "catatan-pemulihan";

function RecoveryCell({ finding }: { finding: FindingRow }) {
  const text = recoveryText(finding);
  if (text) return <span className="tabular-nums">{text}</span>;
  return (
    <span>
      —
      <sup>
        <a href={`#${FOOTNOTE_ID}`} aria-label="Catatan kaki 1: potensi pemulihan ideal tidak ditampilkan">
          1
        </a>
      </sup>
    </span>
  );
}

const baseColumns = helper.columns([
  helper.accessor("issue_type", { header: "Jenis temuan", cell: (info) => issueLabel(info.getValue()) }),
  helper.accessor("rows_affected_pct", {
    header: "Baris terdampak",
    cell: (info) => <span className="tabular-nums">{rowsAffected(info.row.original)}</span>,
  }),
  helper.accessor("observed_or_estimated", {
    header: "Sumber",
    cell: (info) => <Badge variant="outline">{sourceLabel(info.row.original)}</Badge>,
  }),
  helper.accessor("recovery_potential", {
    header: () => (
      <span className="inline-flex items-center gap-1">
        Potensi pemulihan ideal <TermPopover term="pemulihan" />
      </span>
    ),
    cell: (info) => <RecoveryCell finding={info.row.original} />,
  }),
]);

const effortColumns = helper.columns([
  ...baseColumns,
  helper.accessor("effort", {
    header: "Perkiraan effort",
    cell: (info) => <Badge variant="outline">{effortLabel(info.getValue() ?? "")}</Badge>,
  }),
]);

/** Follow-ups by issue type (Phase 26, BR-57); `null` while loading. */
export type FindingFollowups = ReturnType<typeof useScanFollowups>;

function FollowupCell({ finding, state }: { finding: FindingRow; state: FindingFollowups }) {
  if (state.followups === null) return <Skeleton className="h-8 w-24" />;
  const followup = state.followups.get(finding.issue_type);
  return followup ? <FollowupButton followup={followup} onChanged={state.reload} /> : "—";
}

export function FindingsTable({ findings, followups }: { findings: FindingRow[]; followups: FindingFollowups }) {
  const withEffort = findings.length > 0 && findings.every((f) => f.effort);
  const table = useTable({ features, columns: withEffort ? effortColumns : baseColumns, data: findings });
  const hasNull = findings.some((f) => f.recovery_potential == null);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{FIXED_TEXT.findingsOrder}</p>

      <div className="hidden overflow-hidden rounded-lg border md:block">
        <Table data-testid="tabel-temuan">
          <TableHeader className="bg-muted">
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead key={header.id} scope="col">
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                ))}
                <TableHead scope="col">Tindak lanjut</TableHead>
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getAllCells().map((cell) => (
                  <TableCell key={cell.id}>
                    <table.FlexRender cell={cell} />
                  </TableCell>
                ))}
                <TableCell>
                  <FollowupCell finding={row.original} state={followups} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden" data-testid="kartu-temuan">
        {findings.map((finding, i) => (
          <li key={i} className="rounded-lg border p-4">
            <h3 className="font-medium">{issueLabel(finding.issue_type)}</h3>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Baris terdampak</dt>
              <dd className="tabular-nums">{rowsAffected(finding)}</dd>
              <dt className="text-muted-foreground">Sumber</dt>
              <dd>{sourceLabel(finding)}</dd>
              <dt className="text-muted-foreground">Potensi pemulihan ideal</dt>
              <dd>
                <RecoveryCell finding={finding} />
              </dd>
              {finding.effort ? (
                <>
                  <dt className="text-muted-foreground">Perkiraan effort</dt>
                  <dd>{effortLabel(finding.effort)}</dd>
                </>
              ) : null}
              <dt className="self-center text-muted-foreground">Tindak lanjut</dt>
              <dd>
                <FollowupCell finding={finding} state={followups} />
              </dd>
            </dl>
          </li>
        ))}
      </ul>

      {followups.failed ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground" role="status">
          {FOLLOWUP_TEXT.loadFailed}
          <Button variant="outline" size="sm" className="max-md:min-h-11" onClick={followups.reload}>
            Coba lagi
          </Button>
        </div>
      ) : null}
      {hasNull ? (
        <p id={FOOTNOTE_ID} className="text-sm text-muted-foreground">
          ¹ {FIXED_TEXT.recoveryNullFootnote}
        </p>
      ) : null}
    </div>
  );
}
