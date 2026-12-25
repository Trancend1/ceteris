"use client";

/**
 * 02 Status scan (ui-design.md 4.3). Shows `ScanOut` as the API returns it; input-contract
 * rejections are translated codes from the worker, never a judgement made here.
 */
import { CircleAlert, Clock, FileX, RotateCcw, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { DeleteScanButton } from "@/components/delete-scan";
import { ReportView } from "@/components/report/report-view";
import { CanWrite } from "@/components/role-context";
import { SiteHeader } from "@/components/site-header";
import { ExecStatusBadge } from "@/components/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { browserApi, type Schemas } from "@/lib/api/client";
import { call } from "@/lib/api/call";
import {
  API_ERRORS,
  CONTRACT_REJECTION_FOOTER,
  CONTRACT_REJECTIONS,
  FIXED_TEXT,
  scanErrorTitle,
  translate,
} from "@/lib/catalog";
import { formatDateTime, formatElapsed } from "@/lib/format";

import { FAILURES_BEFORE_ALERT, useScanPolling, type ScanOut } from "./use-scan-polling";

/** 3 × median NFR-1 (ui-design.md 4.3, W5-K5). */
export const STALE_AFTER_MS = 15 * 60 * 1000;

type Dataset = Schemas["DatasetSummary"];

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

function useDataset(datasetId: string | undefined): Dataset | null {
  const [dataset, setDataset] = useState<Dataset | null>(null);
  useEffect(() => {
    if (!datasetId) return;
    let alive = true;
    void call(browserApi().GET("/v1/datasets/{dataset_id}", { params: { path: { dataset_id: datasetId } } })).then(
      (result) => {
        if (alive && result.ok) setDataset(result.data);
      },
    );
    return () => {
      alive = false;
    };
  }, [datasetId]);
  return dataset;
}

export function ScanView({ scanId }: { scanId: string }) {
  const polling = useScanPolling(scanId);
  const { scan, report, notFound, failures, reportFailure } = polling;
  const dataset = useDataset(scan?.dataset_id);
  const active = scan?.status === "queued" || scan?.status === "running" || (!scan && !notFound);
  const now = useNow(active);

  // One live region stays mounted across 02 and 03, so the transition is announced (Critic F-3).
  const live = (
    <p className="sr-only" role="status" data-testid="pengumuman-scan">
      {report && polling.watched ? "Scan selesai, laporan dibuka" : ""}
    </p>
  );

  if (report && scan) {
    return (
      <>
        {live}
        <ReportView scan={scan} report={report} announce={polling.watched} />
      </>
    );
  }

  return (
    <>
      {live}
      <SiteHeader
        title="Status scan"
        actions={
          scan ? (
            <CanWrite>
              <DeleteScanButton
                scanId={scan.id}
                datasetId={scan.dataset_id}
                running={scan.status === "queued" || scan.status === "running"}
              />
            </CanWrite>
          ) : null
        }
      />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        {failures >= FAILURES_BEFORE_ALERT ? (
          <ApiAlert failure={{ kind: "network" }} onRetry={polling.retry} />
        ) : null}
        {notFound ? (
          <NotFound />
        ) : (
          <>
            <StatusCard scanId={scanId} scan={scan} now={now} />
            {scan && active && now - Date.parse(scan.created_at) > STALE_AFTER_MS ? (
              <Alert role="status">
                <Clock aria-hidden />
                <AlertTitle>Scan berjalan lebih lama dari biasanya</AlertTitle>
                <AlertDescription>
                  <p>{FIXED_TEXT.staleScan}</p>
                  <p>
                    ID scan: <code className="font-mono">{scanId}</code>
                  </p>
                </AlertDescription>
              </Alert>
            ) : null}
            {scan?.status === "failed" ? <FailedAlert scan={scan} dataset={dataset} /> : null}
            {scan?.status === "done" && reportFailure ? (
              <ApiAlert failure={reportFailure} onRetry={polling.retryReport} />
            ) : null}
            {scan?.status !== "failed" ? <ReportSkeleton /> : null}
          </>
        )}
      </div>
    </>
  );
}

function StatusCard({ scanId, scan, now }: { scanId: string; scan: ScanOut | null; now: number }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2" role="heading" aria-level={2}>
          {/* Only the status label is announced; the timer stays outside (W5-A2). */}
          <span aria-live="polite" aria-atomic="true" className="inline-flex items-center gap-2">
            {scan ? <ExecStatusBadge status={scan.status} /> : <span className="sr-only">Memuat status scan</span>}
            {scan?.status === "queued" ? <span>Menunggu giliran</span> : null}
            {scan?.status === "running" ? <span>Sedang dipindai</span> : null}
            {scan?.status === "done" ? <span>Membuka laporan</span> : null}
            {scan?.status === "failed" ? <span>Scan gagal</span> : null}
          </span>
          {!scan || scan.status === "queued" || scan.status === "running" ? <Spinner aria-hidden /> : null}
        </CardTitle>
        <CardDescription className="flex flex-col gap-1">
          <span>
            ID scan: <code className="font-mono break-all">{scanId}</code>
          </span>
          {scan ? <span>Dibuat {formatDateTime(scan.created_at)}</span> : null}
          {scan?.status === "running" && scan.started_at ? (
            <span>Berjalan {formatElapsed(now - Date.parse(scan.started_at))}</span>
          ) : null}
        </CardDescription>
      </CardHeader>
    </Card>
  );
}

function FailedAlert({ scan, dataset }: { scan: ScanOut; dataset: Dataset | null }) {
  const error = scan.error ?? { code: "internal", message: "", details: [] };
  const { title, hint } = scanErrorTitle(error);
  const reupload = dataset
    ? `/?${new URLSearchParams({ nama: dataset.name, target: dataset.target })}`
    : "/";

  if (error.code === "input_contract") {
    const reasons = (error.details ?? []).map((d) => translate(String(d), CONTRACT_REJECTIONS));
    return (
      <Alert variant="destructive" role="alert">
        <CircleAlert aria-hidden />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>
          <ul className="list-disc space-y-1 pl-5">
            {reasons.map((r, i) => (
              <li key={i} data-reason-code={r.code ?? undefined}>
                {r.text ?? <code className="font-mono">{r.raw}</code>}
                {r.text && r.rule ? <span> ({r.rule})</span> : null}
                {r.text && r.detail ? (
                  <>
                    {" "}
                    <code className="font-mono">{r.detail}</code>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
          <p>{CONTRACT_REJECTION_FOOTER}</p>
          <p>Tidak ada estimasi yang dibuat untuk data ini.</p>
          <CanWrite>
            <Button asChild variant="outline" size="sm" className="mt-2 max-md:min-h-11">
              <Link href={reupload}>
                <RotateCcw aria-hidden /> Unggah ulang
              </Link>
            </Button>
          </CanWrite>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="destructive" role="alert">
      <CircleAlert aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        {error.message ? (
          <p>
            <code className="font-mono">{error.message}</code>
          </p>
        ) : null}
        {hint ? <p>{hint}</p> : null}
        <CanWrite>
          <Button asChild variant="outline" size="sm" className="mt-2 max-md:min-h-11">
            <Link href="/">
              <Upload aria-hidden /> Scan baru
            </Link>
          </Button>
        </CanWrite>
      </AlertDescription>
    </Alert>
  );
}

function NotFound() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileX aria-hidden />
        </EmptyMedia>
        <EmptyTitle>Scan tidak ditemukan</EmptyTitle>
        <EmptyDescription>{API_ERRORS.notFound}</EmptyDescription>
      </EmptyHeader>
      <CanWrite>
        <EmptyContent>
          <Button asChild className="max-md:min-h-11">
            <Link href="/">Scan baru</Link>
          </Button>
        </EmptyContent>
      </CanWrite>
    </Empty>
  );
}

function ReportSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
      <Skeleton className="h-40" />
      <Skeleton className="h-48" />
    </div>
  );
}
