"use client";

/**
 * Polling for screen 08 while an upload of the dataset is `queued` or `running` (ui-design.md 4.11,
 * same rules as screen 02, C-5):
 * - `GET /v1/source-datasets/{id}/assessments` 2 s after the screen opens; the delay grows ×1.5
 *   up to 10 s, and one request finishes before the next is scheduled;
 * - nothing is sent while the tab is hidden; when it shows again one request goes out at once and
 *   the delay returns to 2 s;
 * - network errors and 5xx do not stop polling; after 3 in a row the screen shows an alert;
 * - 401 ends the session (`call`); any other 4xx stops polling and refreshes the server data
 *   once, so the screen shows what the server now says instead of a spinner that never ends;
 * - when no upload is pending any more the server data is refreshed once and `finished` is set,
 *   so the screen can announce it.
 * The UI never changes the status it reads.
 */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { call } from "@/lib/api/call";
import { browserApi } from "@/lib/api/client";

export const FIRST_DELAY_MS = 2000;
export const MAX_DELAY_MS = 10_000;
export const GROWTH = 1.5;
export const FAILURES_BEFORE_ALERT = 3;
const RECENT = 5;

export function useUploadPolling(datasetId: string, pending: boolean) {
  const router = useRouter();
  const [failures, setFailures] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!pending) return;
    let stopped = false;
    let delay = FIRST_DELAY_MS;
    let timer: number | undefined;
    let inFlight = false;
    let misses = 0;

    const schedule = () => {
      if (stopped) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(tick, delay);
    };

    async function tick() {
      if (stopped || inFlight || document.hidden) return;
      inFlight = true;
      const result = await call(
        browserApi().GET("/v1/source-datasets/{dataset_id}/assessments", {
          params: { path: { dataset_id: datasetId }, query: { limit: RECENT } },
        }),
      );
      inFlight = false;
      if (stopped) return;
      if (result.ok) {
        misses = 0;
        setFailures(0);
        if (!result.data.some((u) => u.status === "queued" || u.status === "running")) {
          stopped = true;
          setFinished(true);
          router.refresh();
          return;
        }
      } else if (result.failure.kind === "network" || result.failure.status >= 500) {
        misses += 1;
        setFailures(misses);
      } else {
        // 401 is handled by `call`; other 4xx will not change by retrying.
        stopped = true;
        if (result.failure.status !== 401) router.refresh();
        return;
      }
      delay = misses >= FAILURES_BEFORE_ALERT ? MAX_DELAY_MS : Math.min(delay * GROWTH, MAX_DELAY_MS);
      schedule();
    }

    const onVisible = () => {
      if (document.hidden || stopped) return;
      delay = FIRST_DELAY_MS;
      window.clearTimeout(timer);
      void tick();
    };

    schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [datasetId, pending, router]);

  return { failures, finished };
}
