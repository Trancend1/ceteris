"use client";

/**
 * 13 Kebijakan gate (ui-design.md 4.17; US3.6, F-L06). Components (AGENTS.md rule 12): `Card` and
 * `Field` for the form, `RadioGroup` for the either-or choice, `Checkbox` for the decisions to send,
 * `Dialog` for the secret that is shown once, `Alert` for BR-51 and errors. Limits are the server's
 * (BR-50); the form only checks that the threshold is a number. The webhook secret lives only in
 * component state while its dialog is open (static test in `e2e/static.spec.ts`).
 */
import { Copy, Info, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { useRole } from "@/components/role-context";
import { SiteHeader } from "@/components/site-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { call, fieldErrors, type ApiFailure } from "@/lib/api/call";
import { browserApi, type Schemas } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import {
  DECISIONS,
  GATE_DECISIONS,
  GATE_TEXT,
  ON_REJECTED,
  parseThreshold,
  thresholdText,
  type GateDecision,
  type GatePolicy,
  type OnRejected,
} from "@/lib/gate-catalog";

const FIELDS = ["threshold", "webhook_url"] as const;
type Errors = Partial<Record<(typeof FIELDS)[number], string>>;
const SAVE_TIMEOUT_MS = 30_000;

function DecisionText({ code }: { code: GateDecision }) {
  return (
    <span>
      <code className="font-mono">{code}</code>: {GATE_DECISIONS[code]}
    </span>
  );
}

/** What a viewer sees: the same values without a form (ui-design.md 4.15). */
function PolicyFacts({ policy }: { policy: GatePolicy }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 text-sm md:grid-cols-[auto_1fr]" data-testid="kebijakan-baca">
      <dt className="text-muted-foreground">Ambang ΔAUC</dt>
      <dd className="tabular-nums">{thresholdText(policy.threshold) || GATE_TEXT.thresholdDefault}</dd>
      <dt className="text-muted-foreground">{GATE_TEXT.onRejected}</dt>
      <dd>
        <DecisionText code={policy.on_rejected} />
      </dd>
      <dt className="text-muted-foreground">Alamat webhook</dt>
      <dd className="break-all">{policy.webhook_url ?? GATE_TEXT.webhookNone}</dd>
      {policy.webhook_url ? (
        <>
          <dt className="text-muted-foreground">{GATE_TEXT.notifyOn}</dt>
          <dd>{policy.notify_on.length ? `${policy.notify_on.join(", ")}, error` : GATE_TEXT.notifyNone}</dd>
        </>
      ) : null}
    </dl>
  );
}

function SecretDialog({ secret, onClose, onClosed }: { secret: string | null; onClose: () => void; onClosed: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(secret ?? "");
      setCopied(GATE_TEXT.secretCopied);
    } catch {
      input.current?.select();
      setCopied(GATE_TEXT.secretCopyFailed);
    }
  }

  return (
    <Dialog open={secret !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-testid="dialog-rahasia"
        // A stray click must not throw away text that cannot be shown again.
        onInteractOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          input.current?.select();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          setCopied("");
          onClosed();
        }}
      >
        <DialogHeader>
          <DialogTitle>{GATE_TEXT.secretTitle}</DialogTitle>
          <DialogDescription>{GATE_TEXT.secretText}</DialogDescription>
        </DialogHeader>
        <Alert>
          <TriangleAlert aria-hidden />
          <AlertTitle>{GATE_TEXT.secretOnce}</AlertTitle>
        </Alert>
        <Field>
          <FieldLabel htmlFor="rahasia-webhook">Rahasia</FieldLabel>
          <Input
            id="rahasia-webhook"
            ref={input}
            readOnly
            value={secret ?? ""}
            className="font-mono"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <p role="status" className="text-sm text-muted-foreground">
          {copied}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={() => void copy()} className="max-md:min-h-11">
            <Copy aria-hidden />
            Salin
          </Button>
          <Button onClick={onClose} className="max-md:min-h-11">
            Selesai
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const valuesOf = (policy: GatePolicy) => ({
  threshold: thresholdText(policy.threshold),
  onRejected: policy.on_rejected,
  webhook: policy.webhook_url ?? "",
  notifyOn: policy.notify_on,
});

function PolicyForm({ policy, onSaved }: { policy: GatePolicy; onSaved: (policy: GatePolicy) => void }) {
  const [values, setValues] = useState(() => valuesOf(policy));
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const submit = useRef<HTMLButtonElement>(null);

  /** The answer replaces the form, so nothing may change while a save is running. */
  function edit(patch: Partial<typeof values>) {
    if (saving) return;
    setValues((current) => ({ ...current, ...patch }));
    setMessage("");
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    setMessage("");
    setFailure(null);
    const threshold = parseThreshold(values.threshold);
    if (threshold === undefined) {
      setErrors({ threshold: GATE_TEXT.thresholdNotNumber });
      return;
    }
    setErrors({});
    setSaving(true);
    const result = await call(
      browserApi().PUT("/v1/datasets/{dataset_id}/gate-policy", {
        params: { path: { dataset_id: policy.dataset_id } },
        signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
        body: {
          threshold,
          on_rejected: values.onRejected,
          webhook_url: values.webhook.trim() || null,
          notify_on: values.notifyOn,
        },
      }),
    );
    setSaving(false);
    if (result.ok) {
      const { webhook_secret: issued, ...saved } = result.data;
      setValues(valuesOf(saved));
      onSaved(saved);
      // With a secret, the message waits until its dialog has closed: a live region behind a modal
      // is not announced (G8 06-8).
      if (issued) setSecret(issued);
      else setMessage(GATE_TEXT.saved);
      return;
    }
    const { failure: f } = result;
    const found: Errors =
      f.kind !== "http" || f.status !== 422
        ? {}
        : f.error.code === "webhook_blocked"
          ? { webhook_url: f.error.message }
          : fieldErrors(f.error.details, FIELDS);
    setErrors(found);
    if (Object.keys(found).length === 0) setFailure(f);
  }

  const describe = (...ids: (string | false | undefined)[]) => ids.filter(Boolean).join(" ");
  return (
    <form onSubmit={(event) => void save(event)} noValidate className="flex flex-col gap-6" data-testid="formulir-kebijakan">
      <FieldGroup>
        <Field data-invalid={errors.threshold ? true : undefined}>
          <FieldLabel htmlFor="ambang">{GATE_TEXT.threshold}</FieldLabel>
          <Input
            id="ambang"
            inputMode="decimal"
            autoComplete="off"
            value={values.threshold}
            onChange={(event) => edit({ threshold: event.target.value })}
            aria-invalid={errors.threshold ? true : undefined}
            aria-describedby={describe("ambang-ket", errors.threshold && "ambang-galat")}
            className="max-md:min-h-11 md:max-w-40"
          />
          <FieldDescription id="ambang-ket">{GATE_TEXT.thresholdHint}</FieldDescription>
          {errors.threshold ? <FieldError id="ambang-galat">{errors.threshold}</FieldError> : null}
        </Field>

        <FieldSet>
          <FieldLegend variant="label" id="ditolak-label">
            {GATE_TEXT.onRejected}
          </FieldLegend>
          <RadioGroup
            aria-labelledby="ditolak-label"
            value={values.onRejected}
            onValueChange={(value) => edit({ onRejected: value as OnRejected })}
          >
            {ON_REJECTED.map((code) => (
              <Field key={code} orientation="horizontal" className="max-md:min-h-11">
                <RadioGroupItem id={`ditolak-${code}`} value={code} />
                <FieldLabel htmlFor={`ditolak-${code}`} className="font-normal">
                  <DecisionText code={code} />
                </FieldLabel>
              </Field>
            ))}
          </RadioGroup>
        </FieldSet>

        <Field data-invalid={errors.webhook_url ? true : undefined}>
          <FieldLabel htmlFor="webhook">{GATE_TEXT.webhook}</FieldLabel>
          <Input
            id="webhook"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            maxLength={2000}
            placeholder="https://"
            value={values.webhook}
            onChange={(event) => edit({ webhook: event.target.value })}
            aria-invalid={errors.webhook_url ? true : undefined}
            aria-describedby={describe("webhook-ket", "webhook-rahasia-ket", errors.webhook_url && "webhook-galat")}
            className="max-md:min-h-11"
          />
          <FieldDescription id="webhook-ket">{GATE_TEXT.webhookHint}</FieldDescription>
          <FieldDescription id="webhook-rahasia-ket">{GATE_TEXT.webhookSecretHint}</FieldDescription>
          {errors.webhook_url ? <FieldError id="webhook-galat">{errors.webhook_url}</FieldError> : null}
        </Field>

        <FieldSet aria-describedby="kirim-ket">
          <FieldLegend variant="label">{GATE_TEXT.notifyOn}</FieldLegend>
          <FieldGroup data-slot="checkbox-group">
            {DECISIONS.map((code) => (
              <Field key={code} orientation="horizontal" className="max-md:min-h-11">
                <Checkbox
                  id={`kirim-${code}`}
                  checked={values.notifyOn.includes(code)}
                  onCheckedChange={(checked) =>
                    edit({ notifyOn: DECISIONS.filter((d) => (d === code ? checked === true : values.notifyOn.includes(d))) })
                  }
                />
                <FieldLabel htmlFor={`kirim-${code}`} className="font-normal">
                  <DecisionText code={code} />
                </FieldLabel>
              </Field>
            ))}
          </FieldGroup>
          <FieldDescription id="kirim-ket">{GATE_TEXT.notifyHint}</FieldDescription>
        </FieldSet>
      </FieldGroup>

      {failure ? <ApiAlert failure={failure} /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button ref={submit} type="submit" className="max-md:min-h-11" aria-busy={saving} aria-disabled={saving}>
          Simpan
        </Button>
        <p role="status" className="text-sm" data-testid="status-kebijakan">
          {message}
        </p>
      </div>

      <SecretDialog
        secret={secret}
        onClose={() => setSecret(null)}
        onClosed={() => {
          submit.current?.focus();
          window.setTimeout(() => setMessage(GATE_TEXT.saved), 150);
        }}
      />
    </form>
  );
}

export function GatePolicyScreen({ dataset, initial }: { dataset: Schemas["DatasetSummary"]; initial: GatePolicy }) {
  const [policy, setPolicy] = useState(initial);
  const readOnly = useRole() === "viewer";
  return (
    <>
      <SiteHeader title={`Kebijakan gate · ${dataset.name}`} />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <div className="flex flex-col gap-2 text-sm text-muted-foreground">
          <p>
            {GATE_TEXT.usage} <code className="font-mono">ceteris gate periksa</code>. {GATE_TEXT.effect}
          </p>
          <p data-testid="kebijakan-diubah">
            {policy.updated_at ? `Terakhir diubah ${formatDateTime(policy.updated_at)}.` : GATE_TEXT.neverSet}
          </p>
          <Link
            href={`/dataset/${encodeURIComponent(dataset.id)}`}
            className="w-fit text-foreground underline underline-offset-4 max-md:inline-flex max-md:min-h-11 max-md:items-center"
          >
            Kembali ke daftar scan
          </Link>
        </div>
        <Alert role="note">
          <Info aria-hidden />
          <AlertTitle>{GATE_TEXT.materialTitle}</AlertTitle>
          <AlertDescription>{GATE_TEXT.materialText}</AlertDescription>
        </Alert>
        <Card className="max-w-3xl">
          <CardContent>
            {readOnly ? <PolicyFacts policy={policy} /> : <PolicyForm policy={policy} onSaved={setPolicy} />}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
