"use client";

/**
 * 08 Penilaian dataset (ui-design.md 4.11). Components (AGENTS.md rule 12): `Card` as
 * `SectionCards` for the counts per level (pattern of screen 03), `Table` for the series list with
 * semantic headers, `Accordion` to open the reasons per series (keyboard and `aria-expanded`
 * built in), `Badge` with icons for level, freshness and finding kind, `Tooltip` for the plain
 * meaning of a finding kind, and `Alert` for the experimental band, pending uploads and errors.
 * Everything shown comes from the API; the UI computes no level or count (rule 12). No series
 * chart: Ceteris keeps no series values (BR-97, AC-6).
 */
import { CircleAlert, ExternalLink, FileUp, FileX, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { ApiAlert } from "@/components/api-alert";
import { ExperimentalBand } from "@/components/experimental-band";
import { SiteHeader } from "@/components/site-header";
import { FreshnessBadge, TrustLevelBadge } from "@/components/trust-badges";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { browserApi, type Schemas } from "@/lib/api/client";
import { call } from "@/lib/api/call";
import { API_ERRORS, translate } from "@/lib/catalog";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  ASSESSMENT_ERROR_TITLES,
  FINDING_KINDS,
  FREQUENCY,
  methodSentence,
  REASON_SOURCE,
  formatScore,
  TRUST_LEVEL,
  TRUST_LEVELS,
  TRUST_REASONS,
  TS_TEXT,
  UPLOAD_REJECTIONS,
  type Frequency,
} from "@/lib/timeseries-catalog";

type Detail = Schemas["SourceDatasetDetailOut"];
type Upload = Schemas["AssessmentOut"];
type Series = Schemas["DatasetSeriesOut"];

const POLL_MS = 3000;

function seriesLabel(series: Series): string {
  const key = series.series_key;
  return [key.indicator_id, key.geo_id, key.commodity_id].filter(Boolean).join(" · ");
}

function seriesId(series: Series): string {
  const key = series.series_key;
  return [key.indicator_id, key.geo_id, key.commodity_id ?? "", key.unit].join("|");
}

function FindingKind({ kind }: { kind: string }) {
  const known = FINDING_KINDS[kind];
  if (!known) return <Badge variant="outline">{kind}</Badge>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" tabIndex={0} data-finding-kind={kind}>
          {known.label}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        {known.hint} ({known.rule})
      </TooltipContent>
    </Tooltip>
  );
}

function reasonText(code: string): string {
  return FINDING_KINDS[code]?.label ?? TRUST_REASONS[code]?.text ?? code;
}

function SeriesReasons({ series }: { series: Series }) {
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div>
        <h4 className="mb-2 font-medium">Alasan tingkat</h4>
        {series.trust.reasons.length === 0 ? (
          <p className="text-muted-foreground">Semua penilaian berjalan tanpa temuan di periode terbaru.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {series.trust.reasons.map((reason, index) => (
              <li key={`${reason.code}-${index}`} className="flex flex-wrap items-baseline gap-x-2">
                <span>{reasonText(reason.code)}</span>
                {reason.period ? <span className="font-mono">{reason.period}</span> : null}
                <span className="text-muted-foreground">
                  · {REASON_SOURCE[reason.source] ?? reason.source}
                  {TRUST_REASONS[reason.code]?.rule ? ` · ${TRUST_REASONS[reason.code].rule}` : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {series.findings.length > 0 ? (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Temuan</TableHead>
                <TableHead scope="col">Periode</TableHead>
                <TableHead scope="col" className="text-right">
                  Skor
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Besar pergeseran
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {series.findings.map((finding, index) => (
                <TableRow key={`${finding.kind}-${finding.period}-${index}`}>
                  <TableCell>
                    <FindingKind kind={finding.kind} />
                  </TableCell>
                  <TableCell className="font-mono">{finding.period}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatScore(finding.score)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {finding.kind === "level_shift" ? formatScore(finding.shift) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Observasi dinilai</dt>
        <dd className="tabular-nums">{series.n_obs}</dd>
        <dt className="text-muted-foreground">Observasi kosong dari sumber</dt>
        <dd className="tabular-nums">{series.n_missing}</dd>
        <dt className="text-muted-foreground">Dari unggahan</dt>
        <dd>
          data {formatDate(series.data_as_of)}, dinilai {formatDateTime(series.assessed_at)}
        </dd>
        <dt className="text-muted-foreground">Sinyal kualitas dari sumber</dt>
        <dd>
          {series.source_signals.length === 0
            ? "Tidak ada"
            : series.source_signals.map((signal) => `${signal.code}: ${signal.detail}`).join("; ")}
        </dd>
      </dl>
    </div>
  );
}

function UploadProblem({ upload }: { upload: Upload }) {
  const error = upload.error;
  if (!error) return null;
  const details = error.details ?? [];
  return (
    <Alert variant="destructive" role="alert" data-testid="unggahan-gagal">
      <CircleAlert aria-hidden />
      <AlertTitle>{ASSESSMENT_ERROR_TITLES[error.code] ?? error.message}</AlertTitle>
      <AlertDescription>
        <p>Unggahan {formatDateTime(upload.created_at)}</p>
        {details.length ? (
          <ul className="list-disc pl-4">
            {details.map((detail) => {
              const item = translate(String(detail), UPLOAD_REJECTIONS);
              return (
                <li key={item.raw}>
                  {item.text ?? item.raw}
                  {item.text && item.detail ? <code className="ml-1 font-mono break-all">{item.detail}</code> : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}

/** Refresh the server data while any recent upload is still queued or running. */
function useRefreshWhilePending(datasetId: string, pending: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!pending) return;
    let stopped = false;
    const timer = window.setInterval(async () => {
      if (document.hidden) return;
      const result = await call(
        browserApi().GET("/v1/source-datasets/{dataset_id}/assessments", {
          params: { path: { dataset_id: datasetId }, query: { limit: 5 } },
        }),
      );
      if (stopped || !result.ok) return;
      if (!result.data.some((u) => u.status === "queued" || u.status === "running")) {
        stopped = true;
        window.clearInterval(timer);
        router.refresh();
      }
    }, POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [datasetId, pending, router]);
}

export function DatasetAssessment({ detail, uploads, highlight }: { detail: Detail; uploads: Upload[]; highlight: string | null }) {
  const pending = uploads.filter((u) => u.status === "queued" || u.status === "running");
  useRefreshWhilePending(detail.dataset_id, pending.length > 0);
  const watched = highlight ? uploads.find((u) => u.id === highlight) : undefined;
  const failed = watched?.status === "failed" ? watched : uploads[0]?.status === "failed" ? uploads[0] : undefined;
  const title = detail.name ?? detail.dataset_id;

  return (
    <>
      <SiteHeader
        title={title}
        actions={
          <>
            {detail.source_url ? (
              <Button asChild variant="outline" size="sm" className="max-md:min-h-11">
                <a href={detail.source_url} target="_blank" rel="noreferrer">
                  <ExternalLink aria-hidden /> Buka di sumber
                  <span className="sr-only"> (tab baru)</span>
                </a>
              </Button>
            ) : null}
            <Button asChild size="sm" className="max-md:min-h-11">
              <Link href={`/deret-waktu/unggah?dataset=${encodeURIComponent(detail.dataset_id)}`}>
                <FileUp aria-hidden /> Unggah
                <span className="sr-only"> data seri untuk dataset ini</span>
              </Link>
            </Button>
          </>
        }
      />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <ExperimentalBand title={TS_TEXT.experimentalTitle}>{TS_TEXT.experimentalText}</ExperimentalBand>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
          <dt className="text-muted-foreground">ID dataset</dt>
          <dd className="font-mono">{detail.dataset_id}</dd>
          <dt className="text-muted-foreground">Tanggal data</dt>
          <dd>{detail.data_as_of ? formatDate(detail.data_as_of) : "—"}</dd>
          <dt className="text-muted-foreground">Penilaian terakhir</dt>
          <dd>{detail.last_assessed_at ? formatDateTime(detail.last_assessed_at) : "—"}</dd>
          <dt className="text-muted-foreground">Versi aturan</dt>
          <dd className="font-mono">{detail.rule_version ?? "—"}</dd>
          <dt className="text-muted-foreground">Unggahan digabung</dt>
          <dd className="tabular-nums">{detail.n_uploads}</dd>
        </dl>

        {pending.length > 0 ? (
          <Alert role="status" data-testid="unggahan-berjalan">
            <LoaderCircle aria-hidden className="motion-safe:animate-spin" />
            <AlertTitle>{TS_TEXT.pending}</AlertTitle>
          </Alert>
        ) : null}
        {failed ? <UploadProblem upload={failed} /> : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="ringkasan-tingkat">
          {TRUST_LEVELS.map((level) => (
            <Card key={level} className="@container/card">
              <CardHeader>
                <CardDescription>
                  <TrustLevelBadge level={level} />
                </CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums">
                  {detail.levels[level]}
                  <span className="sr-only"> seri {TRUST_LEVEL[level].label.toLowerCase()}</span>
                </CardTitle>
              </CardHeader>
            </Card>
          ))}
          <Card className="@container/card">
            <CardHeader>
              <CardDescription>Seri terlambat</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">{detail.n_terlambat}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        {detail.series.length === 0 ? (
          <p className="text-sm text-muted-foreground">{TS_TEXT.noSeries}</p>
        ) : (
          <>
            <section aria-labelledby="judul-seri" className="flex flex-col gap-3">
              <h2 id="judul-seri" className="text-base font-medium">
                Seri ({detail.n_series})
              </h2>
              <div className="overflow-x-auto rounded-lg border">
                <Table data-testid="tabel-seri">
                  <TableHeader className="bg-muted">
                    <TableRow>
                      <TableHead scope="col">Indikator</TableHead>
                      <TableHead scope="col">Wilayah</TableHead>
                      <TableHead scope="col">Satuan</TableHead>
                      <TableHead scope="col">Frekuensi</TableHead>
                      <TableHead scope="col">Tingkat</TableHead>
                      <TableHead scope="col">Kesegaran</TableHead>
                      <TableHead scope="col" className="text-right">
                        Temuan
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.series.map((series) => (
                      <TableRow key={seriesId(series)}>
                        <TableCell>
                          {series.series_key.indicator_id}
                          {series.series_key.commodity_id ? (
                            <span className="block text-xs text-muted-foreground">{series.series_key.commodity_id}</span>
                          ) : null}
                        </TableCell>
                        <TableCell>{series.series_key.geo_id}</TableCell>
                        <TableCell>{series.series_key.unit}</TableCell>
                        <TableCell>{series.frequency ? FREQUENCY[series.frequency as Frequency] : "Tidak diketahui"}</TableCell>
                        <TableCell>
                          <TrustLevelBadge level={series.trust.level} />
                        </TableCell>
                        <TableCell>
                          <FreshnessBadge value={series.freshness.value} lag={series.freshness.lag_periods} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{series.findings.length}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="text-sm text-muted-foreground">{TS_TEXT.noValues}</p>
            </section>

            <section aria-labelledby="judul-alasan" className="flex flex-col gap-3">
              <h2 id="judul-alasan" className="text-base font-medium">
                Alasan per seri
              </h2>
              <Accordion type="multiple" className="rounded-lg border px-4" data-testid="alasan-seri">
                {detail.series.map((series) => (
                  <AccordionItem key={seriesId(series)} value={seriesId(series)}>
                    <AccordionTrigger className="max-md:min-h-11">
                      <span className="flex flex-wrap items-center gap-2">
                        <span>{seriesLabel(series)}</span>
                        <span className="text-muted-foreground">({series.series_key.unit})</span>
                        <TrustLevelBadge level={series.trust.level} />
                      </span>
                    </AccordionTrigger>
                    <AccordionContent>
                      <SeriesReasons series={series} />
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </section>

            <section aria-labelledby="judul-metode" className="flex flex-col gap-2 text-sm text-muted-foreground">
              <h2 id="judul-metode" className="text-base font-medium text-foreground">
                Cara temuan dibuat
              </h2>
              <ul className="list-disc pl-4">
                {methodSentence(detail.parameters).map((sentence) => (
                  <li key={sentence}>{sentence}</li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </>
  );
}

export function DatasetNetwork() {
  const router = useRouter();
  return (
    <>
      <SiteHeader title="Penilaian dataset" />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <ApiAlert failure={{ kind: "network" }} onRetry={() => router.refresh()} />
      </div>
    </>
  );
}

export function DatasetNotFound() {
  return (
    <>
      <SiteHeader title="Penilaian dataset" />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileX aria-hidden />
            </EmptyMedia>
            <EmptyTitle role="heading" aria-level={2}>
              Dataset belum pernah diunggah
            </EmptyTitle>
            <EmptyDescription>{API_ERRORS.notFound}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild className="max-md:min-h-11">
              <Link href="/deret-waktu">Katalog dataset</Link>
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    </>
  );
}
