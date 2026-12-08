"use client";

/**
 * Screen 04 history blocks (ui-design.md 4.5 and 5 G3, revisi Phase 15; ADR 0031):
 * - comparison cards for the latest finished scan against the previous one, from `comparison`
 *   (K-17). The point difference from the API is never shown and no direction words are used
 *   (K-16, BR-64);
 * - trend chart G3 for one model version at a time (BR-62).
 * Status and the OOD flag are read from `status_value` and `status_reasons` (K-18, BR-65); the UI
 * computes no status, threshold or difference.
 */
import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { CeterisChart } from "@/components/ceteris-chart";
import { FullValuesPopover } from "@/components/report/term-popover";
import { StatusValueBadge } from "@/components/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Schemas } from "@/lib/api/client";
import { FIXED_TEXT, STATUS_VALUE, comparisonNote, type StatusValue } from "@/lib/catalog";
import { formatDateTime } from "@/lib/format";
import { g3Description, g3Option, type TrendPoint } from "@/lib/g3";
import { estimateCard, estimateFullValues, oodFlag } from "@/lib/report-display";

/** Row of `GET /v1/datasets/{id}/scans` (the generated history type uses `number[]` intervals). */
export type ScanSummary = Omit<Schemas["ScanSummary"], "interval_90"> & { interval_90: number[] | null };
type Point = Omit<Schemas["ScanPoint"], "interval_90"> & { interval_90: number[] };
export type Comparison = Omit<Schemas["Comparison"], "latest" | "previous"> & {
  latest: Point;
  previous: Point | null;
};

const statusLabel = (value: string) => STATUS_VALUE[value as StatusValue]?.label ?? value;

/** OOD flag next to every interval (BR-65): read from the reasons, never from a score. */
export function OodBadge({ reasons }: { reasons: readonly string[] }) {
  const flag = oodFlag(reasons);
  return (
    <Badge variant={flag.high ? "destructive" : "outline"} data-ood={flag.high ? "tinggi" : "rendah"}>
      {flag.high ? <TriangleAlert aria-hidden /> : null}
      {flag.badge}
    </Badge>
  );
}

function PointCard({
  heading,
  point,
  createdAt,
  note,
  reestimated = false,
  testId,
}: {
  heading: string;
  point: Point;
  createdAt: string | undefined;
  note?: string;
  reestimated?: boolean;
  testId: string;
}) {
  const view = { delta: point.delta, interval: point.interval_90, statusValue: point.status_value };
  const card = estimateCard(view);
  const flag = oodFlag(point.status_reasons);
  const date = createdAt ? formatDateTime(createdAt) : point.scan_id;
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <CardDescription>
          {heading} · {card.description}
        </CardDescription>
        <CardTitle className="text-2xl font-semibold tabular-nums">{card.title}</CardTitle>
        <CardAction className="flex flex-col items-end gap-1">
          <StatusValueBadge value={point.status_value} />
          {reestimated ? <Badge variant="outline">Diestimasi ulang</Badge> : null}
        </CardAction>
      </CardHeader>
      <CardFooter className="flex-col items-start gap-1 text-sm">
        <p className="tabular-nums">
          {date} · model <span className="font-mono">{point.model_version}</span>
        </p>
        {card.lines.map((line) => (
          <p key={line} className="tabular-nums">
            {line}
          </p>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">Flag OOD</span>
          <OodBadge reasons={point.status_reasons} />
        </div>
        <p className="text-muted-foreground">{flag.footer}</p>
        {note ? <p className="text-muted-foreground">{note}</p> : null}
        <div className="flex flex-wrap items-center gap-4">
          <FullValuesPopover values={estimateFullValues(view)} />
          <Button asChild variant="link" size="sm" className="h-auto p-0 max-md:min-h-11">
            <Link
              href={`/scan/${encodeURIComponent(point.scan_id)}`}
              aria-label={`${reestimated ? "Buka laporan asli" : "Buka laporan"} scan ${date}`}
            >
              {reestimated ? "Buka laporan asli" : "Buka laporan"}
            </Link>
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}

export function ComparisonCards({ comparison, scans }: { comparison: Comparison | null; scans: ScanSummary[] }) {
  const createdAt = (id: string) => scans.find((s) => s.id === id)?.created_at;
  if (!comparison) {
    return (
      <Empty className="border" data-testid="perbandingan-kosong">
        <EmptyHeader>
          <EmptyTitle>Perbandingan</EmptyTitle>
          <EmptyDescription>{FIXED_TEXT.comparisonEmpty}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const { latest, previous, basis } = comparison;
  return (
    <div
      className="grid grid-cols-1 gap-4 *:data-[slot=card]:shadow-xs md:grid-cols-2 xl:grid-cols-3"
      data-testid="perbandingan"
      data-basis={basis}
    >
      <PointCard heading="Scan terbaru" point={latest} createdAt={createdAt(latest.scan_id)} testId="kartu-terbaru" />
      {basis === "unavailable" || !previous ? (
        <Alert className="md:col-span-1 xl:col-span-2" data-testid="perbandingan-tidak-tersedia">
          <TriangleAlert aria-hidden />
          <AlertTitle>{FIXED_TEXT.comparisonUnavailable}</AlertTitle>
          <AlertDescription>
            <p>{comparison.note}</p>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <PointCard
            heading="Scan sebelumnya"
            point={previous}
            createdAt={createdAt(previous.scan_id)}
            note={comparisonNote(basis, latest.model_version, comparison.previous_model_version)}
            reestimated={basis === "reestimated"}
            testId="kartu-sebelumnya"
          />
          <Card data-testid="kartu-perubahan">
            <CardHeader>
              <CardDescription>Perubahan status</CardDescription>
              <CardTitle className="text-2xl font-semibold">
                {comparison.status_changed ? "Status berubah" : "Status tetap"}
              </CardTitle>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-2 text-sm">
              <p className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground">Sebelumnya</span>
                <StatusValueBadge value={previous.status_value} />
              </p>
              <p className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground">Terbaru</span>
                <StatusValueBadge value={latest.status_value} />
              </p>
              <p className="sr-only">
                Status sebelumnya {statusLabel(previous.status_value)}, status terbaru {statusLabel(latest.status_value)}.
              </p>
            </CardFooter>
          </Card>
        </>
      )}
    </div>
  );
}

const G3_TEXT_ID = "g3-padanan-teks";

/** Model versions of finished scans, in API order (newest first). */
export function trendVersions(scans: ScanSummary[]): string[] {
  const versions: string[] = [];
  for (const s of scans) {
    if (s.status === "done" && s.model_version && !versions.includes(s.model_version)) versions.push(s.model_version);
  }
  return versions;
}

/** Finished scans of one model version as chart points; other versions are left out (BR-62). */
export function trendPoints(scans: ScanSummary[], version: string): TrendPoint[] {
  return scans.flatMap((s) =>
    s.status === "done" && s.model_version === version && s.delta != null && s.interval_90 && s.status_value
      ? [
          {
            id: s.id,
            createdAt: s.created_at,
            delta: s.delta,
            interval: [s.interval_90[0], s.interval_90[1]] as [number, number],
            statusValue: s.status_value,
            ood: oodFlag(s.status_reasons ?? []).high,
          },
        ]
      : [],
  );
}

export function TrendCard({ scans }: { scans: ScanSummary[] }) {
  const versions = useMemo(() => trendVersions(scans), [scans]);
  // Default: the newest version with a trend to draw, else the newest version (ui-design.md 5 G3).
  const [version, setVersion] = useState(
    () => versions.find((v) => trendPoints(scans, v).length >= 2) ?? versions[0] ?? "",
  );
  const points = useMemo(() => trendPoints(scans, version), [scans, version]);
  const enough = points.length >= 2;
  const option = useMemo(() => (enough ? g3Option(points) : null), [enough, points]);
  const description = enough ? g3Description(points, version) : "Satu versi model per grafik.";

  return (
    <Card data-testid="kartu-tren">
      <CardHeader>
        <CardTitle className="text-base" role="heading" aria-level={2}>
          Tren ΔAUC per versi model
        </CardTitle>
        <CardDescription id={G3_TEXT_ID}>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {versions.length > 1 ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Label htmlFor="pemilih-versi">Versi model</Label>
            <Select value={version} onValueChange={setVersion}>
              <SelectTrigger id="pemilih-versi" className="w-full sm:w-64 max-md:min-h-11" data-testid="pemilih-versi">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {versions.map((v) => (
                  <SelectItem key={v} value={v}>
                    Model {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        <CeterisChart
          option={option}
          ariaLabel={description}
          labelledBy={enough ? G3_TEXT_ID : undefined}
          emptyTitle="Tren belum tersedia"
          emptyDescription={FIXED_TEXT.trendEmpty}
          height={240}
        />
      </CardContent>
    </Card>
  );
}
