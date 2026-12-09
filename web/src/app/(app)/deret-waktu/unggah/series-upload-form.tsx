"use client";

/**
 * 09 Unggah data seri (ui-design.md 4.12; ADR 0035 K3, K4). Components (AGENTS.md rule 12):
 * `Field` and `Input` (multiple files, dataset ID and name, release lag) as on screens 00 and 01,
 * `Checkbox` for the coverage statement (a deliberate yes/no with a clickable label), `Calendar`
 * in a `Popover` for the data date (shown DD/MM/YYYY, K-2), `Table` for the detected series,
 * `Select` for the frequency of series whose frequency cannot be read, and `Progress`, `Alert`
 * and `Button` as on screen 01.
 *
 * - Choosing files asks `POST /v1/assessments/preview`, which reads them and stores nothing; the
 *   preview shows a series summary, never observation values (AC-6).
 * - The API takes one uploader frequency per upload and applies it to every series whose frequency
 *   cannot be read from `period` (K3.3), so one `Select` serves all of them.
 * - The upload uses XMLHttpRequest for progress, then opens screen 08 with the upload ID.
 * - Texts never name the source system (K5).
 */
import { CalendarDays, CircleAlert, FileUp, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { id as idLocale } from "react-day-picker/locale";

import { ApiAlert } from "@/components/api-alert";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Schemas } from "@/lib/api/client";
import { fieldErrors as validationErrors, toResult, type ApiFailure } from "@/lib/api/call";
import { API_ERRORS, translate } from "@/lib/catalog";
import { formatMegabytes } from "@/lib/format";
import { FREQUENCY, TS_TEXT, UPLOAD_REJECTIONS, type Frequency } from "@/lib/timeseries-catalog";

const MAX_UPLOAD_BYTES = 500 * 1024 * 1024; // whole upload, server/ceteris_server/settings.py
const DATASET_ID = /^[A-Za-z0-9._-]{1,64}$/;
const FIELDS = ["dataset_id", "dataset_name", "data_as_of", "release_lag_days"] as const;
type FieldName = (typeof FIELDS)[number];

type Preview = Schemas["AssessmentPreviewOut"];
type PreviewState =
  | { kind: "none" }
  | { kind: "loading" }
  | { kind: "ready"; preview: Preview }
  | { kind: "rejected"; failure: ApiFailure };
type Phase = { kind: "idle" } | { kind: "uploading"; loaded: number; total: number } | { kind: "failed"; failure: ApiFailure };

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shownDate = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

type Sent = { status: number; body: unknown } | null;

function send(form: FormData, url: string, onProgress?: (loaded: number, total: number) => void) {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<Sent>((resolve, reject) => {
    xhr.open("POST", url);
    xhr.setRequestHeader("accept", "application/json");
    if (onProgress) xhr.upload.onprogress = (e) => onProgress(e.loaded, e.total);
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
    xhr.send(form);
  });
  return { promise, abort: () => xhr.abort() };
}

function filesForm(files: File[], frequency: Frequency | null): FormData {
  const form = new FormData();
  for (const file of files) form.append("files", file, file.name);
  if (frequency) form.set("frequency", frequency);
  return form;
}

function Rejection({ failure, id }: { failure: ApiFailure; id?: string }) {
  if (failure.kind !== "http" || failure.error.code !== "input_contract") return <ApiAlert failure={failure} />;
  const details = failure.error.details ?? [];
  const reasons = details.length ? details.map(String) : [failure.error.message];
  return (
    <Alert variant="destructive" role="alert" id={id} data-testid="tolak-unggahan">
      <CircleAlert aria-hidden />
      <AlertTitle>Berkas tidak dapat dinilai; tidak ada penilaian sebagian</AlertTitle>
      <AlertDescription>
        <ul className="list-disc pl-4">
          {reasons.map((raw) => {
            const item = translate(raw, UPLOAD_REJECTIONS);
            return (
              <li key={raw}>
                {item.text ?? raw}
                {item.text && item.detail ? <code className="ml-1 font-mono break-all">{item.detail}</code> : null}
                {item.text && item.rule ? <span className="text-muted-foreground"> ({item.rule})</span> : null}
              </li>
            );
          })}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

export function SeriesUploadForm({ initialDatasetId }: { initialDatasetId: string }) {
  const router = useRouter();
  const ids = {
    files: useId(),
    filesAlert: useId(),
    datasetId: useId(),
    datasetName: useId(),
    date: useId(),
    lag: useId(),
    coverage: useId(),
    frequency: useId(),
    reason: useId(),
  };
  const mounted = useRef(true);
  const uploadRef = useRef<{ abort: () => void } | null>(null);
  const previewRef = useRef<{ abort: () => void } | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      uploadRef.current?.abort();
      previewRef.current?.abort();
    };
  }, []);

  const [files, setFiles] = useState<File[]>([]);
  const [datasetId, setDatasetId] = useState(initialDatasetId);
  const [datasetName, setDatasetName] = useState("");
  const [dataDate, setDataDate] = useState<Date | undefined>();
  const [dateOpen, setDateOpen] = useState(false);
  const [lag, setLag] = useState("");
  const [coverage, setCoverage] = useState(false);
  const [frequency, setFrequency] = useState<Frequency | null>(null);
  const [preview, setPreview] = useState<PreviewState>({ kind: "none" });
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  const notCsv = files.find((f) => !f.name.toLowerCase().endsWith(".csv"));
  const tooLarge = totalBytes > MAX_UPLOAD_BYTES;
  const lagValue = lag.trim() === "" ? null : Number(lag);
  const lagInvalid = lagValue !== null && (!Number.isInteger(lagValue) || lagValue < 0 || lagValue > 3650);
  const busy = phase.kind === "uploading";
  const unknownFrequency =
    preview.kind === "ready" && preview.preview.series.some((s) => s.frequency === null || s.frequency_source === "uploader");

  const blockedReason =
    files.length === 0
      ? "Pilih berkas observasi lebih dulu."
      : notCsv
        ? UPLOAD_REJECTIONS.format_unsupported.text
        : tooLarge
          ? "Ukuran seluruh berkas lebih dari 500 MB."
          : preview.kind === "loading"
            ? "Menunggu pratinjau berkas."
            : preview.kind === "rejected"
              ? "Perbaiki berkas yang ditolak lebih dulu."
              : !DATASET_ID.test(datasetId.trim())
                ? "Isi ID dataset di sumber (huruf, angka, titik, garis bawah, atau tanda hubung)."
                : !dataDate
                  ? "Pilih tanggal data."
                  : lagInvalid
                    ? "Jeda rilis harus bilangan bulat 0 sampai 3650 hari."
                    : null;

  async function runPreview(next: File[], freq: Frequency | null) {
    previewRef.current?.abort();
    if (next.length === 0 || next.some((f) => !f.name.toLowerCase().endsWith(".csv"))) {
      setPreview({ kind: "none" });
      return;
    }
    if (next.reduce((sum, f) => sum + f.size, 0) > MAX_UPLOAD_BYTES) {
      setPreview({ kind: "none" });
      return;
    }
    setPreview({ kind: "loading" });
    const request = send(filesForm(next, freq), "/api/v1/assessments/preview");
    previewRef.current = request;
    let response: Sent;
    try {
      response = await request.promise;
    } catch {
      if (mounted.current) setPreview({ kind: "rejected", failure: { kind: "network" } });
      return;
    }
    if (!mounted.current || response === null) return;
    const result = toResult<Preview>(response.status, response.body);
    setPreview(result.ok ? { kind: "ready", preview: result.data } : { kind: "rejected", failure: result.failure });
  }

  function chooseFiles(list: FileList | null) {
    const next = list ? Array.from(list) : [];
    setFiles(next);
    setFrequency(null);
    setPhase({ kind: "idle" });
    void runPreview(next, null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || blockedReason || !dataDate) return;
    setErrors({});
    const form = filesForm(files, frequency);
    form.set("dataset_id", datasetId.trim());
    if (datasetName.trim()) form.set("dataset_name", datasetName.trim());
    form.set("data_as_of", isoDate(dataDate));
    if (lagValue !== null) form.set("release_lag_days", String(lagValue));
    form.set("coverage_confirmed", coverage ? "true" : "false");
    setPhase({ kind: "uploading", loaded: 0, total: totalBytes });
    const request = send(form, "/api/v1/assessments", (loaded, total) =>
      setPhase({ kind: "uploading", loaded, total: total || totalBytes }),
    );
    uploadRef.current = request;
    let response: Sent;
    try {
      response = await request.promise;
    } catch {
      if (mounted.current) setPhase({ kind: "failed", failure: { kind: "network" } });
      return;
    } finally {
      uploadRef.current = null;
    }
    if (!mounted.current) return;
    if (response === null) {
      setPhase({ kind: "idle" });
      return;
    }
    const result = toResult<Schemas["AssessmentOut"]>(response.status, response.body);
    if (result.ok) {
      const dataset = encodeURIComponent(result.data.source.dataset_id);
      router.push(`/deret-waktu/${dataset}?unggahan=${encodeURIComponent(result.data.id)}`);
      return;
    }
    const { failure } = result;
    if (failure.kind === "http" && failure.status === 422 && failure.error.code === "validation") {
      setErrors(validationErrors(failure.error.details, FIELDS));
    }
    setPhase({ kind: "failed", failure });
  }

  const failure = phase.kind === "failed" ? phase.failure : null;
  const progressText =
    phase.kind === "uploading" ? `${formatMegabytes(phase.loaded).replace(" MB", "")} dari ${formatMegabytes(phase.total)}` : "";

  return (
    <Card className="mx-auto w-full max-w-4xl">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Unggah observasi satu dataset
        </CardTitle>
        <CardDescription>
          Ekspor observasi dari sumber data, lalu pilih semua berkas halamannya sekaligus. Ceteris membaca berkas tanpa
          mengubahnya dan menghapusnya setelah dinilai.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} noValidate>
          <FieldGroup>
            <Field data-invalid={Boolean(notCsv || tooLarge || preview.kind === "rejected") || undefined}>
              <FieldLabel htmlFor={ids.files}>Berkas observasi</FieldLabel>
              <div className="flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-6 text-center focus-within:ring-[3px] focus-within:ring-ring/50">
                <FileUp className="size-8 text-muted-foreground" aria-hidden />
                <p className="text-sm text-muted-foreground">
                  CSV observasi dari satu dataset. Bila ekspor terbagi per halaman, pilih semua halaman.
                </p>
                <Input
                  id={ids.files}
                  type="file"
                  multiple
                  accept=".csv"
                  disabled={busy}
                  className="max-w-sm max-md:min-h-11"
                  aria-invalid={Boolean(notCsv || tooLarge || preview.kind === "rejected") || undefined}
                  aria-describedby={`${ids.files}-hint`}
                  onChange={(e) => chooseFiles(e.target.files)}
                />
                {files.length ? (
                  <p className="text-sm">
                    {files.length} berkas · {formatMegabytes(totalBytes)}
                  </p>
                ) : null}
              </div>
              <FieldDescription id={`${ids.files}-hint`}>
                Kolom wajib: observation_id, indicator_id, period, period_start, period_end, value, unit, status, geo_id.
              </FieldDescription>
              {notCsv ? (
                <Alert variant="destructive" role="alert">
                  <CircleAlert aria-hidden />
                  <AlertTitle>{UPLOAD_REJECTIONS.format_unsupported.text}</AlertTitle>
                  <AlertDescription>
                    <code className="font-mono">{notCsv.name}</code>
                  </AlertDescription>
                </Alert>
              ) : null}
              {tooLarge ? (
                <Alert variant="destructive" role="alert">
                  <CircleAlert aria-hidden />
                  <AlertTitle>Ukuran seluruh berkas lebih dari 500 MB.</AlertTitle>
                </Alert>
              ) : null}
            </Field>

            {preview.kind === "loading" ? (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner aria-hidden /> Membaca berkas…
              </p>
            ) : null}
            {preview.kind === "rejected" ? <Rejection failure={preview.failure} /> : null}
            {preview.kind === "ready" ? (
              <section aria-labelledby={`${ids.files}-preview`} className="flex flex-col gap-2">
                <h3 id={`${ids.files}-preview`} className="text-sm font-medium">
                  Seri terdeteksi ({preview.preview.series.length})
                </h3>
                <p className="text-sm text-muted-foreground">
                  {preview.preview.files.reduce((n, f) => n + f.rows, 0)} observasi dari {preview.preview.files.length} berkas;{" "}
                  {preview.preview.duplicates_dropped} observasi ganda digabung. {TS_TEXT.previewNote}
                </p>
                <div className="overflow-x-auto rounded-lg border">
                  <Table data-testid="pratinjau-seri">
                    <TableHeader className="bg-muted">
                      <TableRow>
                        <TableHead scope="col">Indikator</TableHead>
                        <TableHead scope="col">Wilayah</TableHead>
                        <TableHead scope="col">Satuan</TableHead>
                        <TableHead scope="col">Frekuensi</TableHead>
                        <TableHead scope="col">Rentang periode</TableHead>
                        <TableHead scope="col" className="text-right">
                          Observasi
                        </TableHead>
                        <TableHead scope="col" className="text-right">
                          Kosong
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.preview.series.map((s) => (
                        <TableRow key={[s.series_key.indicator_id, s.series_key.geo_id, s.series_key.commodity_id, s.series_key.unit].join("|")}>
                          <TableCell>
                            {s.series_key.indicator_id}
                            {s.series_key.commodity_id ? (
                              <span className="block text-xs text-muted-foreground">{s.series_key.commodity_id}</span>
                            ) : null}
                          </TableCell>
                          <TableCell>{s.series_key.geo_id}</TableCell>
                          <TableCell>{s.series_key.unit}</TableCell>
                          <TableCell>
                            {s.frequency ? FREQUENCY[s.frequency as Frequency] : "Tidak terbaca"}
                            {s.frequency_source === "uploader" ? (
                              <span className="block text-xs text-muted-foreground">dari isian Anda</span>
                            ) : null}
                          </TableCell>
                          <TableCell className="font-mono">
                            {s.first_period}–{s.last_period}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{s.n_obs}</TableCell>
                          <TableCell className="text-right tabular-nums">{s.n_missing}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {unknownFrequency ? (
                  <Field>
                    <FieldLabel id={ids.frequency}>Frekuensi untuk seri yang tidak terbaca</FieldLabel>
                    <Select
                      value={frequency ?? undefined}
                      onValueChange={(value) => {
                        const next = value as Frequency;
                        setFrequency(next);
                        void runPreview(files, next);
                      }}
                    >
                      <SelectTrigger aria-labelledby={ids.frequency} className="w-full md:w-56 max-md:min-h-11">
                        <SelectValue placeholder="Pilih frekuensi" />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(FREQUENCY) as Frequency[]).map((value) => (
                          <SelectItem key={value} value={value}>
                            {FREQUENCY[value]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldDescription>
                      Diisi dari halaman dataset di sumber. Tanpa frekuensi, kesegaran seri itu tidak dinilai.
                    </FieldDescription>
                  </Field>
                ) : null}
              </section>
            ) : null}

            <div className="grid gap-6 md:grid-cols-2">
              <Field data-invalid={Boolean(errors.dataset_id) || undefined}>
                <FieldLabel htmlFor={ids.datasetId}>ID dataset di sumber</FieldLabel>
                <Input
                  id={ids.datasetId}
                  value={datasetId}
                  maxLength={64}
                  className="font-mono max-md:min-h-11"
                  aria-invalid={Boolean(errors.dataset_id) || undefined}
                  aria-describedby={`${ids.datasetId}-hint${errors.dataset_id ? ` ${ids.datasetId}-error` : ""}`}
                  onChange={(e) => setDatasetId(e.target.value)}
                />
                <FieldDescription id={`${ids.datasetId}-hint`}>
                  Seperti tercantum di sumber data; tidak ada di berkas.
                </FieldDescription>
                {errors.dataset_id ? <FieldError id={`${ids.datasetId}-error`}>{errors.dataset_id}</FieldError> : null}
              </Field>
              <Field data-invalid={Boolean(errors.dataset_name) || undefined}>
                <FieldLabel htmlFor={ids.datasetName}>Nama dataset (opsional)</FieldLabel>
                <Input
                  id={ids.datasetName}
                  value={datasetName}
                  maxLength={200}
                  className="max-md:min-h-11"
                  aria-invalid={Boolean(errors.dataset_name) || undefined}
                  onChange={(e) => setDatasetName(e.target.value)}
                />
                <FieldDescription>Tampil di katalog. Tanpa nama, katalog memakai ID dataset.</FieldDescription>
                {errors.dataset_name ? <FieldError>{errors.dataset_name}</FieldError> : null}
              </Field>
              <Field data-invalid={Boolean(errors.data_as_of) || undefined}>
                <FieldLabel htmlFor={ids.date} id={`${ids.date}-label`}>
                  Tanggal data
                </FieldLabel>
                <Popover open={dateOpen} onOpenChange={setDateOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      id={ids.date}
                      type="button"
                      variant="outline"
                      className="justify-start font-normal max-md:min-h-11"
                      aria-labelledby={`${ids.date}-label ${ids.date}-value`}
                      aria-describedby={`${ids.date}-hint`}
                    >
                      <CalendarDays aria-hidden />
                      <span id={`${ids.date}-value`}>{dataDate ? shownDate(dataDate) : "Pilih tanggal"}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      locale={idLocale}
                      selected={dataDate}
                      defaultMonth={dataDate}
                      captionLayout="dropdown"
                      disabled={{ after: new Date() }}
                      onSelect={(day) => {
                        setDataDate(day);
                        setDateOpen(false);
                      }}
                    />
                  </PopoverContent>
                </Popover>
                <FieldDescription id={`${ids.date}-hint`}>Tanggal pembaruan terakhir di sumber.</FieldDescription>
                {errors.data_as_of ? <FieldError>{errors.data_as_of}</FieldError> : null}
              </Field>
              <Field data-invalid={Boolean(lagInvalid || errors.release_lag_days) || undefined}>
                <FieldLabel htmlFor={ids.lag}>Jeda rilis dalam hari (opsional)</FieldLabel>
                <Input
                  id={ids.lag}
                  inputMode="numeric"
                  value={lag}
                  className="max-md:min-h-11"
                  aria-invalid={Boolean(lagInvalid || errors.release_lag_days) || undefined}
                  aria-describedby={`${ids.lag}-hint`}
                  onChange={(e) => setLag(e.target.value)}
                />
                <FieldDescription id={`${ids.lag}-hint`}>
                  Berapa lama setelah periode berakhir datanya biasanya terbit. Tanpa jeda rilis, kesegaran tidak dinilai.
                </FieldDescription>
                {errors.release_lag_days ? <FieldError>{errors.release_lag_days}</FieldError> : null}
              </Field>
            </div>

            <Field orientation="horizontal">
              <Checkbox
                id={ids.coverage}
                checked={coverage}
                onCheckedChange={(value) => setCoverage(value === true)}
                aria-describedby={`${ids.coverage}-hint`}
              />
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor={ids.coverage}>{TS_TEXT.coverage}</FieldLabel>
                <FieldDescription id={`${ids.coverage}-hint`}>
                  Tanpa pernyataan ini, kesegaran tidak dinilai karena observasi terbaru mungkin belum ikut.
                </FieldDescription>
              </div>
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

            {failure ? (
              failure.kind === "http" && failure.status === 413 ? (
                <Alert variant="destructive" role="alert">
                  <CircleAlert aria-hidden />
                  <AlertTitle>{API_ERRORS.uploadTooLarge}</AlertTitle>
                </Alert>
              ) : failure.kind === "http" && failure.error.code === "input_contract" ? (
                <Rejection failure={failure} />
              ) : failure.kind === "http" && failure.status === 422 ? null : (
                <ApiAlert failure={failure} />
              )
            ) : null}

            <Field orientation="horizontal" className="flex-wrap">
              <Button
                type="submit"
                className="aria-disabled:opacity-50 max-md:min-h-11"
                aria-disabled={Boolean(blockedReason) || busy || undefined}
                aria-busy={busy || undefined}
                aria-describedby={blockedReason ? ids.reason : undefined}
              >
                {busy ? <Spinner aria-hidden /> : null}
                Unggah dan nilai
              </Button>
              {busy ? (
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
