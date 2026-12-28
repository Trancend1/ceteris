"use client";

import { useCallback, useEffect, useState } from "react";

import { call } from "@/lib/api/call";
import { browserApi } from "@/lib/api/client";
import type { Followup } from "@/lib/followups";

/** Follow-ups of the findings in one scan, by issue type (screen 03, ui-design.md 4.4). */
export function useScanFollowups(scanId: string) {
  const [state, setState] = useState<{ byKind: Map<string, Followup>; failed: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    void call(browserApi().GET("/v1/followups", { params: { query: { scan_id: scanId } } })).then((result) => {
      if (!alive) return;
      setState(
        result.ok
          ? { byKind: new Map(result.data.items.map((item) => [item.kind, item])), failed: false }
          : { byKind: new Map(), failed: true },
      );
    });
    return () => {
      alive = false;
    };
  }, [scanId, attempt]);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { followups: state?.byKind ?? null, failed: state?.failed ?? false, reload };
}
