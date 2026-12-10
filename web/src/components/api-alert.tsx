"use client";

/**
 * Cross-screen error states (ui-design.md 3.2): network failure and unexpected errors as an
 * `Alert` with "Coba lagi"; data already on screen stays. Codes with a catalogue title (for
 * example 503 `unavailable` when the scan queue is down) show that title instead of the API message.
 */
import { CircleAlert, WifiOff } from "lucide-react";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ApiFailure } from "@/lib/api/call";
import { API_ERROR_TITLES, API_ERRORS } from "@/lib/catalog";

export function ApiAlert({
  failure,
  onRetry,
  titles,
}: {
  failure: ApiFailure;
  onRetry?: () => void;
  /** Screen-specific titles by error code, checked before the shared catalogue. */
  titles?: Record<string, string>;
}) {
  const network = failure.kind === "network";
  return (
    <Alert variant={network ? "default" : "destructive"} role="alert">
      {network ? <WifiOff aria-hidden /> : <CircleAlert aria-hidden />}
      <AlertTitle>
        {network
          ? API_ERRORS.network
          : (titles?.[failure.error.code] ?? API_ERROR_TITLES[failure.error.code] ?? failure.error.message)}
      </AlertTitle>
      {!network ? (
        <AlertDescription>
          Kode galat: <code className="font-mono">{failure.error.code}</code> (HTTP {failure.status})
        </AlertDescription>
      ) : null}
      {onRetry ? (
        <AlertAction>
          <Button variant="outline" size="sm" onClick={onRetry} className="max-md:min-h-11">
            Coba lagi
          </Button>
        </AlertAction>
      ) : null}
    </Alert>
  );
}
