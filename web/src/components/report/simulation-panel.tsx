"use client";

/**
 * Tab "Simulasi" (ui-design.md 4.4, Phase 21; F-L07, BR-41, BR-44, BR-47): one slider per finding
 * for the share assumed fixed, then `POST /v1/scans/{id}/simulate`. The result sits next to the
 * scan's own estimate as two cards; every number, status and reason comes from the API, the UI
 * computes no difference and never phrases the result as a gain from cleaning (BR-41). Nothing is stored.
 */
import { FlaskConical } from "lucide-react";
import { useId, useRef, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { StatusValueBadge } from "@/components/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { browserApi, type Schemas } from "@/lib/api/client";
import { call, type ApiFailure } from "@/lib/api/call";
import { estimateCard, FIXED_TEXT, issueLabel, oodFlag, type Finding } from "@/lib/report-display";

const STEP = 25;

const TITLES = {
  model_unavailable: FIXED_TEXT.simulationModelUnavailable,
  profile_unavailable: FIXED_TEXT.simulationProfileUnavailable,
};

type Result = Schemas["SimulationOut"];

export function SimulationPanel({ scanId, findings }: { scanId: string; findings: Finding[] }) {
  const [shares, setShares] = useState<Record<string, number>>(() =>
    Object.fromEntries(findings.map((f) => [f.issue_type, 0])),
  );
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const baseId = useId();
  const anyChange = Object.values(shares).some((v) => v > 0);

  async function run() {
    setRunning(true);
    setFailure(null);
    const fixes = findings
      .filter((f) => shares[f.issue_type] > 0)
      .map((f) => ({ issue_type: f.issue_type, fraction: shares[f.issue_type] / 100 }));
    const response = await call(
      browserApi().POST("/v1/scans/{scan_id}/simulate", {
        params: { path: { scan_id: scanId } },
        body: { fixes },
      }),
    );
    setRunning(false);
    if (response.ok) {
      setResult(response.data as Result);
      requestAnimationFrame(() => resultRef.current?.focus());
    } else {
      setFailure(response.failure);
    }
  }

  return (
    <div className="flex flex-col gap-4" data-testid="simulasi">
      <Alert role="note">
        <FlaskConical aria-hidden />
        <AlertTitle>Simulasi</AlertTitle>
        <AlertDescription>
          <p>{FIXED_TEXT.simulationNote}</p>
        </AlertDescription>
      </Alert>

      <fieldset className="flex flex-col gap-4 rounded-lg border p-4">
        <legend className="px-1 text-sm font-medium">Bagian temuan yang diperbaiki</legend>
        <p className="text-sm text-muted-foreground">{FIXED_TEXT.simulationHint}</p>
        {findings.map((finding) => {
          const label = issueLabel(finding.issue_type);
          const valueId = `${baseId}-${finding.issue_type}`;
          return (
            <div key={finding.issue_type} className="grid grid-cols-[minmax(0,10rem)_1fr_3.5rem] items-center gap-3">
              <span className="text-sm">{label}</span>
              <Slider
                min={0}
                max={100}
                step={STEP}
                value={[shares[finding.issue_type]]}
                onValueChange={([value]) => setShares((s) => ({ ...s, [finding.issue_type]: value }))}
                thumbLabel={`${label}, bagian diperbaiki`}
                aria-describedby={valueId}
                className="max-md:py-3"
              />
              <output id={valueId} className="text-right text-sm tabular-nums">
                {shares[finding.issue_type]}%
              </output>
            </div>
          );
        })}
        <div>
          <Button onClick={() => void run()} disabled={!anyChange || running} className="max-md:min-h-11">
            Jalankan simulasi
          </Button>
        </div>
      </fieldset>

      {failure ? <ApiAlert failure={failure} titles={TITLES} onRetry={() => void run()} /> : null}

      {running ? (
        <Skeleton className="h-40 w-full" />
      ) : result ? (
        <section aria-labelledby={`${baseId}-hasil`} className="flex flex-col gap-3">
          <h3 id={`${baseId}-hasil`} ref={resultRef} tabIndex={-1} className="font-medium outline-none">
            Hasil simulasi
          </h3>
          <div className="grid gap-4 md:grid-cols-2">
            <EstimateCard
              title="Scan saat ini"
              testId="kartu-baseline"
              delta={result.baseline.delta}
              interval={result.baseline.interval_90}
              statusValue={result.baseline.status_value}
              condition={result.condition}
            />
            <EstimateCard
              title="Simulasi"
              testId="kartu-simulasi"
              delta={result.estimate.delta}
              interval={result.estimate.interval_90}
              statusValue={result.status.value}
              reasons={result.status.reasons}
              condition={result.condition}
              simulated
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Model {result.model_version}. Perubahan:{" "}
            {result.fixes.map((f) => `${issueLabel(f.issue_type)} ${Math.round(f.fraction * 100)}%`).join(", ")}.
          </p>
        </section>
      ) : null}
    </div>
  );
}

function EstimateCard({
  title,
  testId,
  delta,
  interval,
  statusValue,
  reasons,
  condition,
  simulated = false,
}: {
  title: string;
  testId: string;
  delta: number;
  interval: readonly [number, number] | number[];
  statusValue: string;
  reasons?: string[];
  condition: string;
  simulated?: boolean;
}) {
  const card = estimateCard({ delta, interval, statusValue });
  const ood = reasons ? oodFlag(reasons) : null;
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <CardDescription>
          {title} · {card.description}
        </CardDescription>
        <CardTitle className="text-2xl tabular-nums">{card.title}</CardTitle>
        <div className="flex flex-wrap gap-2">
          <StatusValueBadge value={statusValue} />
          {simulated ? <Badge variant="secondary">Simulasi</Badge> : null}
          {ood ? <Badge variant="outline">{ood.badge}</Badge> : null}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
        {card.lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">ΔAUC {condition}.</CardFooter>
    </Card>
  );
}
