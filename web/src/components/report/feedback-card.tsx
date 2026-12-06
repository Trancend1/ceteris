"use client";

/**
 * One-click question (ui-design.md 4.4 item 6, K-5): "Apakah laporan ini mengubah keputusan
 * Anda?" saved through `POST /v1/scans/{id}/feedback` (ADR 0028 K4). A saved answer hides the
 * buttons for that scan; a failed save shows a small alert and the report stays readable.
 */
import { CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Alert, AlertAction, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { browserApi } from "@/lib/api/client";
import { call } from "@/lib/api/call";

type State = "loading" | "open" | "saving" | "answered" | "failed";

export function FeedbackCard({ scanId }: { scanId: string }) {
  const [state, setState] = useState<State>("loading");
  const [pending, setPending] = useState<boolean | null>(null);
  const thanksRef = useRef<HTMLParagraphElement>(null);
  const justAnswered = useRef(false);

  useEffect(() => {
    let alive = true;
    void call(browserApi().GET("/v1/scans/{scan_id}/feedback", { params: { path: { scan_id: scanId } } })).then(
      (result) => {
        if (alive) setState(result.ok ? "answered" : "open");
      },
    );
    return () => {
      alive = false;
    };
  }, [scanId]);

  useEffect(() => {
    if (state === "answered" && justAnswered.current) thanksRef.current?.focus(); // W5-A10
  }, [state]);

  async function answer(changed: boolean) {
    setPending(changed);
    setState("saving");
    const result = await call(
      browserApi().POST("/v1/scans/{scan_id}/feedback", {
        params: { path: { scan_id: scanId } },
        body: { changed_decision: changed },
      }),
    );
    justAnswered.current = result.ok;
    setState(result.ok ? "answered" : "failed");
  }

  if (state === "loading") return null;

  return (
    <Card data-testid="satu-klik">
      <CardHeader>
        <CardTitle className="text-base" role="heading" aria-level={2}>Apakah laporan ini mengubah keputusan Anda?</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {state === "answered" ? (
          <p ref={thanksRef} tabIndex={-1} role="status" className="outline-none">
            Terima kasih, jawaban Anda tersimpan.
          </p>
        ) : (
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="max-md:min-h-11"
              disabled={state === "saving"}
              onClick={() => void answer(true)}
            >
              Ya
            </Button>
            <Button
              variant="outline"
              className="max-md:min-h-11"
              disabled={state === "saving"}
              onClick={() => void answer(false)}
            >
              Tidak
            </Button>
          </div>
        )}
        {state === "failed" ? (
          <Alert variant="destructive" role="alert">
            <CircleAlert aria-hidden />
            <AlertTitle>Jawaban belum tersimpan.</AlertTitle>
            <AlertAction>
              <Button
                variant="outline"
                size="sm"
                className="max-md:min-h-11"
                onClick={() => pending !== null && void answer(pending)}
              >
                Coba lagi
              </Button>
            </AlertAction>
          </Alert>
        ) : null}
      </CardContent>
    </Card>
  );
}
