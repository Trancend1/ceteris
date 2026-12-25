"use client";

/**
 * 03 Laporan (ui-design.md 4.4), block order from `dashboard-01`: header actions, experimental
 * band (BR-35), leakage alert, four `SectionCards`, the explanation (Phase 24), chart G1, `Tabs` with
 * the findings table and effort (Phase 21), the what-if simulation, the column profile (Phase 24), input warnings and model notes, then the one-click question (K-5).
 *
 * Every number comes from `ScanReport`; ΔAUC is never shown without its interval and condition
 * sentence (BR-06), and the interval always sits next to the OOD flag (BR-65).
 */
import { Download, FileWarning, List, ScanSearch, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";

import { CeterisChart } from "@/components/ceteris-chart";
import { DeleteScanButton } from "@/components/delete-scan";
import { ExperimentalBand } from "@/components/experimental-band";
import { CanWrite } from "@/components/role-context";
import { SiteHeader } from "@/components/site-header";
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
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Schemas } from "@/lib/api/client";
import { g1Option } from "@/lib/g1";
import {
  conditionSentence,
  deltaCard,
  fullValues,
  g1Description,
  leakageFeatures,
  oodCard,
  reasonTexts,
  statusLabel,
  thresholdCard,
  warningTexts,
  type ScanReport,
} from "@/lib/report-display";
import { cn } from "@/lib/utils";

import { ColumnsPanel } from "./columns-panel";
import { ExplanationCard } from "./explanation-card";
import { FeedbackCard } from "./feedback-card";
import { PrioritiesPanel } from "./priorities-panel";
import { SimulationPanel } from "./simulation-panel";
import { FullValuesPopover, TermPopover } from "./term-popover";

export type ReportViewProps = {
  scan: Schemas["ScanOut"];
  report: ScanReport;
  /** Focus the title: true only when screen 02 watched the scan finish (the live region is in `ScanView`). */
  announce?: boolean;
};

const TITLE_ID = "judul-laporan";
const G1_TEXT_ID = "g1-padanan-teks";

function HeaderActions({ scanId, datasetId }: { scanId: string; datasetId: string }) {
  const icon = "max-md:size-11 max-md:px-0";
  return (
    <>
      <Button asChild variant="ghost" size="sm" className={icon}>
        <Link href={`/dataset/${encodeURIComponent(datasetId)}`}>
          <List aria-hidden />
          <span className="max-md:sr-only">Daftar scan</span>
        </Link>
      </Button>
      <Button asChild variant="outline" size="sm" className={icon}>
        {/* No `download` attribute: success already arrives as an attachment, and the error and
            login pages of the route must render in the tab (Critic F-1). */}
        <a href={`/scan/${encodeURIComponent(scanId)}/ekspor`}>
          <Download aria-hidden />
          <span className="max-md:sr-only">Ekspor HTML</span>
        </a>
      </Button>
      <CanWrite>
        <Button asChild variant="outline" size="sm" className={icon}>
          <Link href={`/?dataset=${encodeURIComponent(datasetId)}`}>
            <ScanSearch aria-hidden />
            <span className="max-md:sr-only">Scan baru untuk dataset ini</span>
          </Link>
        </Button>
        <DeleteScanButton scanId={scanId} datasetId={datasetId} running={false} />
      </CanWrite>
    </>
  );
}

export function ReportView({ scan, report, announce }: ReportViewProps) {
  const focused = useRef(false);
  useEffect(() => {
    if (announce && !focused.current) {
      focused.current = true;
      document.getElementById(TITLE_ID)?.focus();
    }
  }, [announce]);

  const delta = deltaCard(report);
  const ood = oodCard(report);
  const threshold = thresholdCard(report);
  const reasons = reasonTexts(report);
  const warnings = warningTexts(report);
  const leakage = report.status.reasons.includes("target_leakage");
  const option = useMemo(() => g1Option(report), [report]);
  const description = g1Description(report);

  return (
    <>
      <SiteHeader
        title={scan.dataset_name || scan.dataset_id}
        titleId={TITLE_ID}
        actions={<HeaderActions scanId={scan.id} datasetId={scan.dataset_id} />}
      />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6" data-testid="laporan">
        {report.model.experimental ? <ExperimentalBand>KL-02, KL-04 (BR-35)</ExperimentalBand> : null}

        {leakage ? (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden />
            <AlertTitle>Ada fitur yang diduga membocorkan target</AlertTitle>
            <AlertDescription>
              {leakageFeatures(report).length ? (
                <p>
                  Fitur:{" "}
                  {leakageFeatures(report).map((f, i) => (
                    <code key={f} className="font-mono">
                      {i ? ", " : ""}
                      {f}
                    </code>
                  ))}
                </p>
              ) : null}
              <p>Status tidak dapat ditentukan (BR-15, BR-33).</p>
            </AlertDescription>
          </Alert>
        ) : null}

        {/* Heading structure (Critic F-5): h1 title, h2 per section, h3 inside findings cards. */}
        <h2 className="sr-only">Ringkasan</h2>
        <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:shadow-xs md:grid-cols-2 xl:grid-cols-4">
          <Card data-testid="kartu-delta">
            <CardHeader>
              <CardDescription className="flex items-center gap-1">
                {delta.description} <TermPopover term="delta" />
              </CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">{delta.title}</CardTitle>
              <CardAction>
                <StatusValueBadge value={report.status.value} />
              </CardAction>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-1 text-sm">
              {delta.lines.map((line) => (
                <p key={line} className="tabular-nums">
                  {line}
                </p>
              ))}
              <p className="text-muted-foreground" data-testid="kalimat-kondisi">
                {conditionSentence(report)}
              </p>
              <FullValuesPopover values={fullValues(report)} />
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription>Status</CardDescription>
              <CardTitle className="text-2xl font-semibold">{statusLabel(report)}</CardTitle>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-1 text-sm">
              {reasons.map((r) => (
                <p key={r.raw}>{r.text ? `${r.text} (${r.rule})` : <code className="font-mono">{r.raw}</code>}</p>
              ))}
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription>Ambang T</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">{threshold.title}</CardTitle>
            </CardHeader>
            <CardFooter className="text-sm text-muted-foreground">{threshold.footer}</CardFooter>
          </Card>

          <Card data-testid="kartu-ood">
            <CardHeader>
              <CardDescription className="flex items-center gap-1">
                Flag OOD <TermPopover term="ood" />
              </CardDescription>
              <CardTitle className="text-2xl font-semibold">{ood.title}</CardTitle>
              <CardAction>
                <Badge variant={ood.high ? "destructive" : "outline"}>
                  {ood.high ? <TriangleAlert aria-hidden /> : null}
                  {ood.badge}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardFooter className="text-sm text-muted-foreground">{ood.footer}</CardFooter>
          </Card>
        </div>

        <ExplanationCard scanId={scan.id} oodTitle={ood.title} />

        <Card>
          <CardHeader>
            <CardTitle className="text-base" role="heading" aria-level={2}>
              Interval ΔAUC terhadap ambang
            </CardTitle>
            <CardDescription id={G1_TEXT_ID}>{description}</CardDescription>
          </CardHeader>
          <CardContent>
            <CeterisChart option={option} ariaLabel={description} labelledBy={G1_TEXT_ID} height={160} />
            <p className="mt-2 text-sm text-muted-foreground">{conditionSentence(report)}</p>
          </CardContent>
        </Card>

        <h2 className="sr-only">Rincian</h2>
        <Tabs defaultValue="temuan" className="gap-4">
          <TabsList className="max-md:h-auto max-md:w-full max-md:flex-wrap">
            <TabsTrigger value="temuan" className="max-md:min-h-11">
              Temuan
            </TabsTrigger>
            {report.findings.length ? (
              <TabsTrigger value="simulasi" className="max-md:min-h-11">
                Simulasi
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="kolom" className="max-md:min-h-11">
              Kolom
            </TabsTrigger>
            <TabsTrigger value="peringatan" className="max-md:min-h-11">
              Peringatan input
              <Badge variant="secondary" className={cn("ml-1", !warnings.length && "opacity-60")}>
                <span aria-hidden>{warnings.length}</span>
                <span className="sr-only">{warnings.length} peringatan</span>
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="model" className="max-md:min-h-11">
              Keterangan model
            </TabsTrigger>
          </TabsList>
          <TabsContent value="temuan">
            {report.findings.length ? (
              <PrioritiesPanel scanId={scan.id} findings={report.findings} />
            ) : (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyTitle>Tidak ada temuan yang dilaporkan</EmptyTitle>
                </EmptyHeader>
              </Empty>
            )}
          </TabsContent>
          {report.findings.length ? (
            <TabsContent value="simulasi">
              <SimulationPanel scanId={scan.id} findings={report.findings} />
            </TabsContent>
          ) : null}
          <TabsContent value="kolom">
            <ColumnsPanel scanId={scan.id} />
          </TabsContent>
          <TabsContent value="peringatan" className="flex flex-col gap-3">
            {warnings.length ? (
              warnings.map((w) => (
                // Static notes, not alerts: role="alert" made NVDA read all of them again each time the
                // tab was opened (G8 03-5).
                <Alert key={w.raw} role="note">
                  <FileWarning aria-hidden />
                  <AlertTitle>{w.text ?? <code className="font-mono">{w.raw}</code>}</AlertTitle>
                  {w.text ? (
                    <AlertDescription>
                      <p>
                        {w.detail ? <code className="font-mono">{w.detail}</code> : null}
                        {w.rule ? <span> ({w.rule})</span> : null}
                      </p>
                    </AlertDescription>
                  ) : null}
                </Alert>
              ))
            ) : (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyTitle>Tidak ada peringatan input</EmptyTitle>
                </EmptyHeader>
              </Empty>
            )}
          </TabsContent>
          <TabsContent value="model">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-lg border p-4 text-sm">
              <dt className="text-muted-foreground">Versi model</dt>
              <dd className="font-mono">{report.model.version}</dd>
              <dt className="text-muted-foreground">Versi skema profil</dt>
              <dd className="font-mono">{report.model.profile_schema_version}</dd>
              <dt className="text-muted-foreground">Versi skema laporan</dt>
              <dd className="font-mono">{report.schema_version}</dd>
              <dt className="text-muted-foreground">ID scan</dt>
              <dd className="font-mono break-all">{report.scan_id}</dd>
            </dl>
          </TabsContent>
        </Tabs>

        <FeedbackCard scanId={scan.id} />
      </div>
    </>
  );
}
