"use client";

/**
 * Upload form (ui-design.md 4.2). The API rejects only format (415) and size (413) here; the
 * input-contract checks BR-10 and BR-11 run in the worker and show on screen 02.
 *
 * - Client checks for extension and size block sending; the server stays the judge (W5-K10, K11).
 * - Retry without duplicate datasets (C-7): the created `dataset_id` is reused while name and
 *   target are unchanged.
 * - The upload uses XMLHttpRequest because `fetch` has no upload progress.
 */
import { CircleAlert, FileUp, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { browserApi } from "@/lib/api/client";
import { call, fieldErrors as validationErrors, toResult, type ApiFailure } from "@/lib/api/call";
import { API_ERRORS, CONTRACT_REJECTIONS, retentionNotice } from "@/lib/catalog";
import { formatMegabytes } from "@/lib/format";

export type LockedDataset = { id: string; name: string; target: string };

export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024; // ADR 0016 K5, server/ceteris_server/settings.py
const ACCEPTED = [".csv", ".parquet", ".pq"]; // BR-10, server/ceteris_server/api.py

type Phase =
  | { kind: "idle" }
  | { kind: "creating" }
  | { kind: "uploading"; loaded: number; total: number }
  | { kind: "failed"; failure: ApiFailure };

type FieldErrors = Partial<Record<"name" | "target", string>>;

function extension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

function baseName(name: string): string {
  const dot = name.lastIndexOf(".");
  return (dot > 0 ? name.slice(0, dot) : name).slice(0, 200);
}

function clientRejection(file: File | null): "too_large" | "format" | null {
  if (!file) return null;
  if (!ACCEPTED.includes(extension(file.name))) return "format";
  if (file.size > MAX_UPLOAD_BYTES) return "too_large";
  return null;
}

type Upload = { promise: Promise<{ status: number; body: unknown } | null>; abort: () => void };

function sendScan(datasetId: string, file: File, onProgress: (loaded: number, total: number) => void): Upload {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<{ status: number; body: unknown } | null>((resolve, reject) => {
    xhr.open("POST", "/api/v1/scans");
    xhr.setRequestHeader("accept", "application/json");
    xhr.upload.onprogress = (event) => onProgress(event.loaded, event.lengthComputable ? event.total : file.size);
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      resolve({ status: xhr.status, body });
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.onabort = () => resolve(null);
    const form = new FormData();
    form.set("dataset_id", datasetId);
    form.set("file", file, file.name);
    xhr.send(form);
  });
  return { promise, abort: () => xhr.abort() };
}

export function UploadForm({
  locked,
  lookup,
  initialName,
  initialTarget,
  retentionDays,
}: {
  locked: LockedDataset | null;
  lookup: "none" | "not_found" | "network";
  initialName: string;
  initialTarget: string;
  /** From `CETERIS_RETENTION_DAYS` on the server (D-13, KP-8). */
  retentionDays: number;
}) {
  const router = useRouter();
  const ids = {
    file: useId(),
    fileAlert: useId(),
    retention: useId(),
    name: useId(),
    target: useId(),
    reason: useId(),
  };
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<Upload | null>(null);
  const createdRef = useRef<LockedDataset | null>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const mounted = useRef(true);

  // Leaving the screen cancels the upload, so a finished upload never navigates from elsewhere (Critic F-2).
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      uploadRef.current?.abort();
    };
  }, []);

  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState(locked?.name ?? initialName);
  const [nameTouched, setNameTouched] = useState(Boolean(initialName));
  const [target, setTarget] = useState(locked?.target ?? initialTarget);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [dragging, setDragging] = useState(false);

  const rejection = clientRejection(file);
  const busy = phase.kind === "creating" || phase.kind === "uploading";
  const blockedReason = !file
    ? "Pilih berkas CSV atau Parquet lebih dulu."
    : rejection === "format"
      ? CONTRACT_REJECTIONS.format_unsupported.text
      : rejection === "too_large"
        ? API_ERRORS.uploadTooLarge
        : !name.trim() || !target.trim()
          ? "Isi nama dataset dan kolom target."
          : null;
  const failure = phase.kind === "failed" ? phase.failure : null;
  const serverRejection =
    failure?.kind === "http" && (failure.status === 413 || failure.status === 415) ? failure : null;
  const fileInvalid = Boolean(rejection || serverRejection);

  function chooseFile(next: File | null) {
    setFile(next);
    setPhase({ kind: "idle" });
    if (next && !locked && !nameTouched) setName(baseName(next.name));
  }

  async function ensureDataset(): Promise<string | null> {
    if (locked) return locked.id;
    const cached = createdRef.current;
    if (cached && cached.name === name.trim() && cached.target === target.trim()) return cached.id;
    setPhase({ kind: "creating" });
    const result = await call(
      browserApi().POST("/v1/datasets", { body: { name: name.trim(), target: target.trim() } }),
    );
    if (result.ok) {
      createdRef.current = { id: result.data.id, name: result.data.name, target: result.data.target };
      return result.data.id;
    }
    const { failure } = result;
    if (failure.kind === "http" && failure.status === 422) {
      setFieldErrors(validationErrors(failure.error.details, ["name", "target"] as const));
    }
    setPhase({ kind: "failed", failure });
    return null;
  }

  function start(event: React.FormEvent) {
    event.preventDefault();
    void submit();
  }

  async function submit() {
    if (busy || blockedReason || !file) return;
    setFieldErrors({});
    const datasetId = await ensureDataset();
    if (!datasetId || !mounted.current) return;

    setPhase({ kind: "uploading", loaded: 0, total: file.size });
    const upload = sendScan(datasetId, file, (loaded, total) =>
      setPhase({ kind: "uploading", loaded, total }),
    );
    uploadRef.current = upload;
    let response: { status: number; body: unknown } | null;
    try {
      response = await upload.promise;
    } catch {
      if (!mounted.current) return;
      setPhase({ kind: "failed", failure: { kind: "network" } });
      return;
    } finally {
      uploadRef.current = null;
    }
    if (!mounted.current) return;
    if (response === null) {
      setPhase({ kind: "idle" }); // cancelled; the dataset is kept for the retry (C-7)
      submitRef.current?.focus(); // the cancel button unmounts; keep focus in the form (Critic F-4)
      return;
    }
    const result = toResult<{ id: string }>(response.status, response.body);
    if (result.ok) {
      router.push(`/scan/${encodeURIComponent(result.data.id)}`);
      return;
    }
    setPhase({ kind: "failed", failure: result.failure });
  }

  const progressText =
    phase.kind === "uploading"
      ? `${formatMegabytes(phase.loaded).replace(" MB", "")} dari ${formatMegabytes(phase.total)}`
      : "";

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>{locked ? `Scan baru untuk ${locked.name}` : "Unggah data untuk dipindai"}</CardTitle>
        <CardDescription>
          Ceteris membaca berkas tanpa mengubahnya. Pemeriksaan kontrak input berjalan setelah unggah.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={start} noValidate>
          <FieldGroup>
            {lookup === "not_found" ? (
              <Alert variant="destructive" role="alert">
                <CircleAlert aria-hidden />
                <AlertTitle>{API_ERRORS.notFound}</AlertTitle>
              </Alert>
            ) : null}
            {lookup === "network" ? <ApiAlert failure={{ kind: "network" }} onRetry={() => router.refresh()} /> : null}

            <Field data-invalid={fileInvalid || undefined}>
              <FieldLabel htmlFor={ids.file}>Berkas data</FieldLabel>
              <div
                data-dragging={dragging || undefined}
                className="flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-6 text-center focus-within:ring-[3px] focus-within:ring-ring/50 data-dragging:border-primary data-dragging:bg-muted"
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  if (!busy) chooseFile(e.dataTransfer.files[0] ?? null);
                }}
              >
                <FileUp className="size-8 text-muted-foreground" aria-hidden />
                <p className="text-sm text-muted-foreground">
                  Tarik berkas ke sini atau pilih dari perangkat. CSV atau Parquet, sampai 500 MB.
                </p>
                <Input
                  ref={inputRef}
                  id={ids.file}
                  type="file"
                  accept=".csv,.parquet,.pq"
                  disabled={busy}
                  className="max-w-sm max-md:min-h-11"
                  aria-invalid={fileInvalid || undefined}
                  aria-describedby={fileInvalid ? `${ids.fileAlert} ${ids.retention}` : ids.retention}
                  onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
                />
                {file ? (
                  <p className="max-w-full truncate text-sm" title={file.name}>
                    <span className="sr-only">Berkas terpilih: </span>
                    <span className="font-medium">{file.name}</span> · {formatMegabytes(file.size)}
                  </p>
                ) : null}
              </div>
              <FieldDescription id={ids.retention} data-testid="retensi">
                {retentionNotice(retentionDays)}
              </FieldDescription>
              {rejection === "format" || serverRejection?.status === 415 ? (
                <Alert variant="destructive" role="alert" id={ids.fileAlert}>
                  <CircleAlert aria-hidden />
                  <AlertTitle>{CONTRACT_REJECTIONS.format_unsupported.text}</AlertTitle>
                  <AlertDescription>
                    <span>
                      Aturan {CONTRACT_REJECTIONS.format_unsupported.rule}
                      {serverRejection?.error.details?.length ? (
                        <>
                          {" · "}
                          <code className="font-mono">{String(serverRejection.error.details?.[0])}</code>
                        </>
                      ) : null}
                    </span>
                  </AlertDescription>
                </Alert>
              ) : null}
              {rejection === "too_large" || serverRejection?.status === 413 ? (
                <Alert variant="destructive" role="alert" id={ids.fileAlert}>
                  <CircleAlert aria-hidden />
                  <AlertTitle>{API_ERRORS.uploadTooLarge}</AlertTitle>
                  <AlertDescription>Batas unggah lewat web adalah 500 MB per berkas (ADR 0016 K5).</AlertDescription>
                </Alert>
              ) : null}
            </Field>

            <Field data-invalid={!!fieldErrors.name || undefined}>
              <FieldLabel htmlFor={ids.name}>Nama dataset</FieldLabel>
              <Input
                id={ids.name}
                value={name}
                readOnly={Boolean(locked)}
                maxLength={200}
                className="max-md:min-h-11"
                aria-invalid={!!fieldErrors.name || undefined}
                aria-describedby={fieldErrors.name ? `${ids.name}-error` : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameTouched(true);
                }}
              />
              {locked ? <FieldDescription>Terkunci karena scan baru untuk dataset yang sama.</FieldDescription> : null}
              {fieldErrors.name ? <FieldError id={`${ids.name}-error`}>{fieldErrors.name}</FieldError> : null}
            </Field>

            <Field data-invalid={!!fieldErrors.target || undefined}>
              <FieldLabel htmlFor={ids.target}>Kolom target</FieldLabel>
              <Input
                id={ids.target}
                value={target}
                readOnly={Boolean(locked)}
                maxLength={200}
                className="max-md:min-h-11"
                aria-invalid={!!fieldErrors.target || undefined}
                aria-describedby={
                  fieldErrors.target ? `${ids.target}-error ${ids.target}-hint` : `${ids.target}-hint`
                }
                onChange={(e) => setTarget(e.target.value)}
              />
              <FieldDescription id={`${ids.target}-hint`}>
                Ketik nama kolom persis seperti di berkas; Ceteris tidak membaca header sebelum scan.
              </FieldDescription>
              {fieldErrors.target ? (
                <FieldError id={`${ids.target}-error`}>{fieldErrors.target}</FieldError>
              ) : null}
            </Field>

            {phase.kind === "uploading" ? (
              <Field>
                <FieldLabel>Mengunggah</FieldLabel>
                <Progress
                  value={phase.total ? Math.round((phase.loaded / phase.total) * 100) : 0}
                  aria-label="Kemajuan unggah"
                  getValueLabel={() => progressText}
                />
                <FieldDescription aria-hidden>{progressText}</FieldDescription>
              </Field>
            ) : null}

            {failure && !serverRejection && !(failure.kind === "http" && failure.status === 422) ? (
              <ApiAlert failure={failure} onRetry={() => void submit()} />
            ) : null}

            <Field orientation="horizontal" className="flex-wrap">
              <Button
                ref={submitRef}
                type="submit"
                className="aria-disabled:opacity-50 max-md:min-h-11"
                aria-disabled={Boolean(blockedReason) || busy || undefined}
                aria-busy={busy || undefined}
                aria-describedby={blockedReason ? ids.reason : undefined}
              >
                {busy ? <Spinner aria-hidden /> : null}
                Mulai scan
              </Button>
              {phase.kind === "uploading" ? (
                <Button type="button" variant="outline" className="max-md:min-h-11" onClick={() => uploadRef.current?.abort()}>
                  <X aria-hidden /> Batal
                </Button>
              ) : null}
              {blockedReason ? (
                <p id={ids.reason} className="text-sm text-muted-foreground">
                  {blockedReason}
                </p>
              ) : null}
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
