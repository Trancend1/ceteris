"use client";

/**
 * Tab "Temuan" with effort (ui-design.md 4.4, Phase 21; F-L08, BR-43, BR-46): rows come from
 * `GET /v1/scans/{id}/priorities` in the report's order. The effort filter is applied by the
 * server; the UI never filters, sorts or combines effort with recovery potential (BR-42).
 * If the endpoint fails the table falls back to the report's findings without the effort column.
 */
import { useEffect, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { useScanFollowups } from "@/components/followup/use-scan-followups";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { browserApi, type Schemas } from "@/lib/api/client";
import { call, type ApiFailure } from "@/lib/api/call";
import { EFFORT_LEVELS } from "@/lib/catalog";
import { FIXED_TEXT, type Finding } from "@/lib/report-display";

import { FindingsTable } from "./findings-table";

type Effort = "rendah" | "sedang" | "tinggi";
const LEVELS = Object.keys(EFFORT_LEVELS) as Effort[];

export function PrioritiesPanel({ scanId, findings }: { scanId: string; findings: Finding[] }) {
  const [efforts, setEfforts] = useState<Effort[]>([]);
  const [rows, setRows] = useState<Schemas["PriorityFinding"][] | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const followups = useScanFollowups(scanId);

  useEffect(() => {
    let alive = true;
    void call(
      browserApi().GET("/v1/scans/{scan_id}/priorities", {
        params: { path: { scan_id: scanId }, query: efforts.length ? { effort: efforts } : {} },
      }),
    ).then((result) => {
      if (!alive) return;
      if (result.ok) {
        setRows(result.data.findings);
        setFailure(null);
      } else {
        // Never leave rows of an earlier filter under a pressed filter button.
        setRows(null);
        setFailure(result.failure);
      }
    });
    return () => {
      alive = false;
    };
  }, [scanId, efforts, attempt]);

  if (failure && rows === null) {
    return (
      <div className="flex flex-col gap-3">
        <ApiAlert failure={failure} onRetry={() => setAttempt((n) => n + 1)} />
        <p className="text-sm text-muted-foreground">{FIXED_TEXT.effortUnavailable}</p>
        <FindingsTable findings={findings} followups={followups} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <span id="filter-effort" className="text-sm font-medium">
          Saring menurut perkiraan effort
        </span>
        <ToggleGroup
          type="multiple"
          variant="outline"
          aria-labelledby="filter-effort"
          value={efforts}
          onValueChange={(value: string[]) => setEfforts(LEVELS.filter((l) => value.includes(l)))}
        >
          {LEVELS.map((level) => (
            <ToggleGroupItem key={level} value={level} className="max-md:min-h-11">
              {EFFORT_LEVELS[level]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <p className="text-sm text-muted-foreground">{FIXED_TEXT.effortNote}</p>
      {rows === null ? (
        <Skeleton className="h-32 w-full" />
      ) : rows.length ? (
        <FindingsTable findings={rows} followups={followups} />
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{FIXED_TEXT.effortEmpty}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  );
}
