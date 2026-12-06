"use client";

/**
 * Polling for screen 02 (ui-design.md 4.3, C-5):
 * - `GET /v1/scans/{id}` 2 s after the screen opens, then the delay grows ×1.5 up to 10 s;
 * - stops on `done` or `failed`, on leaving the screen, and while the tab is hidden; when the
 *   tab shows again one request goes out at once and the delay returns to 2 s;
 * - network errors and 5xx do not stop polling; after 3 in a row the network alert shows and the
 *   delay stays at 10 s;
 * - 401 stops polling and ends the session; 404 shows "not found";
 * - on `done` the report is fetched once; 409 `not_ready` triggers one more poll.
 * The UI never changes the status it reads (4.3).
 */
import { useCallback, useEffect, useRef, useState } from "react";

import type { Schemas } from "@/lib/api/client";
import { browserApi } from "@/lib/api/client";
import { call, type ApiFailure } from "@/lib/api/call";

export const FIRST_DELAY_MS = 2000;
export const MAX_DELAY_MS = 10_000;
export const GROWTH = 1.5;
export const FAILURES_BEFORE_ALERT = 3;

export type ScanOut = Schemas["ScanOut"];
export type ScanReport = Schemas["ScanReport"];

export type PollingState = {
  scan: ScanOut | null;
  report: ScanReport | null;
  notFound: boolean;
  /** Consecutive network or 5xx failures. */
  failures: number;
  reportFailure: ApiFailure | null;
};

const INITIAL: PollingState = { scan: null, report: null, notFound: false, failures: 0, reportFailure: null };

export function useScanPolling(scanId: string) {
  const [state, setState] = useState<PollingState>(INITIAL);
  const pollNow = useRef<() => void>(() => {});
  const reloadReport = useRef<() => void>(() => {});

  useEffect(() => {
    const api = browserApi();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = FIRST_DELAY_MS;
    let failures = 0;
    let stopped = false;
    let inFlight = false;

    const schedule = (ms: number) => {
      clearTimeout(timer);
      if (!stopped && document.visibilityState !== "hidden") timer = setTimeout(tick, ms);
    };

    async function fetchReport() {
      const result = await call(
        api.GET("/v1/scans/{scan_id}/report", { params: { path: { scan_id: scanId } } }),
      );
      if (stopped) return;
      if (result.ok) {
        stopped = true;
        setState((s) => ({ ...s, report: result.data as ScanReport, reportFailure: null }));
        return;
      }
      const { failure } = result;
      if (failure.kind === "http" && failure.status === 401) {
        stopped = true;
        return;
      }
      if (failure.kind === "http" && failure.status === 409) {
        schedule(delay); // one more poll (C-5)
        return;
      }
      stopped = true;
      setState((s) => ({ ...s, reportFailure: failure }));
    }

    async function tick() {
      if (inFlight || stopped) return;
      inFlight = true;
      const result = await call(api.GET("/v1/scans/{scan_id}", { params: { path: { scan_id: scanId } } }));
      inFlight = false;
      if (stopped) return;

      if (!result.ok) {
        const { failure } = result;
        if (failure.kind === "http" && failure.status === 401) {
          stopped = true;
          return;
        }
        if (failure.kind === "http" && failure.status === 404) {
          stopped = true;
          setState((s) => ({ ...s, notFound: true }));
          return;
        }
        failures += 1;
        setState((s) => ({ ...s, failures }));
        delay = failures >= FAILURES_BEFORE_ALERT ? MAX_DELAY_MS : Math.min(delay * GROWTH, MAX_DELAY_MS);
        schedule(delay);
        return;
      }

      failures = 0;
      const scan = result.data;
      setState((s) => ({ ...s, scan, failures: 0 }));
      if (scan.status === "done") {
        await fetchReport();
        return;
      }
      if (scan.status === "failed") {
        stopped = true;
        return;
      }
      delay = Math.min(delay * GROWTH, MAX_DELAY_MS);
      schedule(delay);
    }

    const onVisibility = () => {
      if (stopped) return;
      if (document.visibilityState === "hidden") {
        clearTimeout(timer);
      } else {
        delay = FIRST_DELAY_MS;
        void tick();
      }
    };

    pollNow.current = () => {
      clearTimeout(timer);
      void tick();
    };
    reloadReport.current = () => {
      stopped = false;
      setState((s) => ({ ...s, reportFailure: null }));
      void fetchReport();
    };

    document.addEventListener("visibilitychange", onVisibility);
    schedule(FIRST_DELAY_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [scanId]);

  const retry = useCallback(() => pollNow.current(), []);
  const retryReport = useCallback(() => reloadReport.current(), []);
  return { ...state, retry, retryReport };
}
