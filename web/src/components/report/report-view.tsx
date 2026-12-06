"use client";

/**
 * 03 Laporan (ui-design.md 4.4). This first slice only opens the report route, moves focus to
 * its title and announces it (W5-A2); the report blocks follow in the next change.
 */
import { useEffect, useRef } from "react";

import { SiteHeader } from "@/components/site-header";
import type { Schemas } from "@/lib/api/client";

export type ReportViewProps = {
  scan: Schemas["ScanOut"];
  report: Schemas["ScanReport"];
  dataset: Schemas["DatasetSummary"] | null;
  /** Announce "Scan selesai, laporan dibuka" and focus the title (coming from screen 02). */
  announce?: boolean;
};

export function ReportView({ scan, dataset, announce }: ReportViewProps) {
  const titleId = "judul-laporan";
  const focused = useRef(false);
  useEffect(() => {
    if (announce && !focused.current) {
      focused.current = true;
      document.getElementById(titleId)?.focus();
    }
  }, [announce]);

  return (
    <>
      <SiteHeader title={dataset?.name ?? scan.dataset_id} titleId={titleId} />
      <p className="sr-only" role="status">
        {announce ? "Scan selesai, laporan dibuka" : ""}
      </p>
    </>
  );
}
