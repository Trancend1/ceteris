"use client";

/**
 * "Mengapa hasilnya begini" (ui-design.md 4.4, Phase 24; F-L21, BR-66). shadcn `Card`: one container
 * whose footer keeps the condition sentence (BR-06) and the OOD flag (BR-65) next to the interval it
 * mentions; `Skeleton` and `Alert` for loading and failure, so the rest of the report stays readable.
 * Items, order and values come from `GET /v1/scans/{id}/explanation`.
 */
import { useEffect, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { call, type ApiFailure } from "@/lib/api/call";
import { browserApi } from "@/lib/api/client";
import { EXPLANATION_TEXT, explanationSections, type Explanation } from "@/lib/explanation";

export function ExplanationCard({ scanId, oodTitle }: { scanId: string; oodTitle: string }) {
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    void call(
      browserApi().GET("/v1/scans/{scan_id}/explanation", { params: { path: { scan_id: scanId } } }),
    ).then((result) => {
      if (!alive) return;
      setExplanation(result.ok ? (result.data as Explanation) : null);
      setFailure(result.ok ? null : result.failure);
    });
    return () => {
      alive = false;
    };
  }, [scanId, attempt]);

  return (
    <Card data-testid="kartu-penjelasan">
      <CardHeader>
        <CardTitle className="text-base" role="heading" aria-level={2}>
          {EXPLANATION_TEXT.title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {failure ? <ApiAlert failure={failure} onRetry={() => setAttempt((n) => n + 1)} /> : null}
        {!failure && !explanation ? <Skeleton className="h-40 w-full" /> : null}
        {explanation ? (
          <div className="flex flex-col gap-4">
            {explanationSections(explanation).map((section) => (
              <section key={section.key} className="flex flex-col gap-1 text-sm">
                <h3 className="font-medium">{section.title}</h3>
                <ul className="flex list-disc flex-col gap-1 pl-5">
                  {section.lines.map((line, i) => (
                    <li key={i}>
                      {line.parts.map((part, j) =>
                        typeof part === "string" ? (
                          part
                        ) : (
                          <code key={j} className="font-mono wrap-anywhere">
                            {part.code}
                          </code>
                        ),
                      )}
                      {line.rule ? <span className="text-muted-foreground"> ({line.rule})</span> : null}
                    </li>
                  ))}
                </ul>
                {section.note ? <p className="text-muted-foreground">{section.note}</p> : null}
              </section>
            ))}
          </div>
        ) : null}
      </CardContent>
      {explanation ? (
        <CardFooter className="text-sm text-muted-foreground">
          ΔAUC {explanation.condition}. {oodTitle}.
        </CardFooter>
      ) : null}
    </Card>
  );
}
