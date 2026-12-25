"use client";

/**
 * 06 Token API (ui-design.md 4.7, K-19; ADR 0032): create, show once, copy and revoke API tokens
 * with the existing `/v1/tokens` endpoints. Web sessions have their own section (K-22, US8.6): others
 * can be ended here, the current one only through "Keluar". The token text lives only in component state while the dialog is open:
 * never in storage, the URL or a log (static test in `e2e/static.spec.ts`).
 */
import { Copy, KeyRound, Plus, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { SiteHeader } from "@/components/site-header";
import { Alert, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { browserApi, type Schemas } from "@/lib/api/client";
import { call, fieldErrors, type ApiFailure } from "@/lib/api/call";
import { FIXED_TEXT } from "@/lib/catalog";
import { withoutExpiredSessions } from "@/lib/web-sessions";
import { formatDateTime } from "@/lib/format";

type Token = Schemas["TokenOut"];
type Issued = Schemas["IssuedTokenOut"];

const apiTokens = (rows: Token[]) => rows.filter((t) => t.kind === "api");
const webSessions = (rows: Token[]) => rows.filter((t) => t.kind === "session");
const lastUsed = (t: Token) => (t.last_used_at ? formatDateTime(t.last_used_at) : null);
const expires = (t: Token) => (t.expires_at ? formatDateTime(t.expires_at) : "Tidak kedaluwarsa");

function LastUsed({ token }: { token: Token }) {
  const used = lastUsed(token);
  return used ? <>{used}</> : <Badge variant="outline">Belum pernah dipakai</Badge>;
}

/** Web sessions (4.7, K-22). No IP address or device is recorded, so the times tell them apart. */
function SessionSection({ sessions, onEnd }: { sessions: Token[]; onEnd: (session: Token) => void }) {
  const action = (s: Token) =>
    s.current ? (
      <Badge variant="secondary">Sesi ini</Badge>
    ) : (
      <Button
        variant="outline"
        size="sm"
        className="max-md:min-h-11"
        onClick={() => onEnd(s)}
        aria-label={`Akhiri sesi yang masuk ${formatDateTime(s.created_at)}`}
      >
        Akhiri sesi
      </Button>
    );
  return (
    <section className="flex flex-col gap-3" aria-labelledby="judul-sesi">
      <h2 id="judul-sesi" className="font-medium">
        Sesi web aktif
      </h2>
      <p className="text-sm text-muted-foreground">{FIXED_TEXT.sessionIntro}</p>
      <div className="hidden overflow-hidden rounded-lg border md:block">
        <Table data-testid="tabel-sesi">
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead scope="col">Masuk</TableHead>
              <TableHead scope="col">Terakhir dipakai</TableHead>
              <TableHead scope="col">Kedaluwarsa</TableHead>
              <TableHead scope="col">
                <span className="sr-only">Aksi</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sessions.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="tabular-nums">{formatDateTime(s.created_at)}</TableCell>
                <TableCell className="tabular-nums">
                  <LastUsed token={s} />
                </TableCell>
                <TableCell className="tabular-nums">{expires(s)}</TableCell>
                <TableCell className="text-right">{action(s)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden" data-testid="kartu-sesi">
        {sessions.map((s) => (
          <li key={s.id} className="rounded-lg border p-4">
            <h3 className="font-medium tabular-nums">Masuk {formatDateTime(s.created_at)}</h3>
            <dl className="mt-2 mb-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Terakhir dipakai</dt>
              <dd className="tabular-nums">
                <LastUsed token={s} />
              </dd>
              <dt className="text-muted-foreground">Kedaluwarsa</dt>
              <dd className="tabular-nums">{expires(s)}</dd>
            </dl>
            {action(s)}
          </li>
        ))}
      </ul>
    </section>
  );
}

function CreateDialog({
  open,
  onOpenChange,
  onCreated,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const tokenRef = useRef<HTMLInputElement>(null);

  function reset() {
    setName("");
    setError(null);
    setFailure(null);
    setIssued(null); // the token text leaves memory with the dialog (4.7)
    setCopied(null);
  }

  function change(next: boolean) {
    if (busy) return;
    if (!next) {
      if (issued) onCreated();
      reset();
    }
    onOpenChange(next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setFailure(null);
    const result = await call(browserApi().POST("/v1/tokens", { body: { name } }));
    setBusy(false);
    if (result.ok) {
      setIssued(result.data);
      requestAnimationFrame(() => tokenRef.current?.select());
      return;
    }
    const { failure: f } = result;
    if (f.kind === "http" && f.status === 422) {
      setError(fieldErrors(f.error.details, ["name"] as const).name ?? f.error.message);
    } else {
      setFailure(f);
    }
  }

  async function copy() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.token);
      setCopied("Token disalin.");
    } catch {
      tokenRef.current?.select();
      setCopied("Salin otomatis gagal; teks token sudah dipilih, salin dengan Ctrl+C.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent showCloseButton={!busy} onCloseAutoFocus={onCloseAutoFocus} data-testid="dialog-token">
        {issued ? (
          <>
            <DialogHeader>
              <DialogTitle>Token dibuat</DialogTitle>
              <DialogDescription>Token untuk “{name}”.</DialogDescription>
            </DialogHeader>
            <Alert>
              <TriangleAlert aria-hidden />
              <AlertTitle>{FIXED_TEXT.tokenOnce}</AlertTitle>
            </Alert>
            <Field>
              <FieldLabel htmlFor="teks-token">Token</FieldLabel>
              <Input
                id="teks-token"
                ref={tokenRef}
                readOnly
                value={issued.token}
                className="font-mono"
                data-testid="teks-token"
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
            <p role="status" className="text-sm text-muted-foreground" data-testid="status-salin">
              {copied}
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => void copy()} className="max-md:min-h-11">
                <Copy aria-hidden />
                Salin
              </Button>
              <Button onClick={() => change(false)} className="max-md:min-h-11">
                Selesai
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Buat token API</DialogTitle>
              <DialogDescription>Beri nama yang menjelaskan pemakainya, misalnya “CI pipeline churn”.</DialogDescription>
            </DialogHeader>
            {failure ? <ApiAlert failure={failure} /> : null}
            <FieldGroup>
              <Field data-invalid={error ? true : undefined}>
                <FieldLabel htmlFor="nama-token">Nama token</FieldLabel>
                <Input
                  id="nama-token"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={200}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "nama-token-galat" : undefined}
                  className="max-md:min-h-11"
                />
                {error ? <FieldError id="nama-token-galat">{error}</FieldError> : null}
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button
                type="submit"
                aria-busy={busy || undefined}
                aria-disabled={busy || undefined}
                className="max-md:min-h-11"
              >
                Buat
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function TokenManager({ initial }: { initial: Token[] | null }) {
  const [tokens, setTokens] = useState<Token[] | null>(initial ? apiTokens(initial) : null);
  const [sessions, setSessions] = useState<Token[]>(initial ? webSessions(initial) : []);
  const [failure, setFailure] = useState<ApiFailure | null>(initial ? null : { kind: "network" });
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<Token | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeFailure, setRevokeFailure] = useState<ApiFailure | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Both dialogs are opened from ordinary buttons, not Radix triggers, so Radix would send focus to
  // <body> on close. Focus goes back to the button that opened the dialog, or to the header "Buat
  // token" button when that one is gone (the revoked row). The status message is set only after the
  // dialog has closed: while it is open the rest of the page is aria-hidden and a live region there is
  // not announced (G8 06-6, 06-8).
  const returnFocus = useRef<HTMLElement | null>(null);
  const headerCreate = useRef<HTMLButtonElement>(null);
  const pendingMessage = useRef<string | null>(null);

  function rememberFocus() {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  function restoreFocus(event: Event) {
    event.preventDefault();
    const target = returnFocus.current?.isConnected ? returnFocus.current : headerCreate.current;
    target?.focus();
    returnFocus.current = null;
    const pending = pendingMessage.current;
    if (pending) {
      pendingMessage.current = null;
      setMessage(null);
      window.setTimeout(() => setMessage(pending), 150);
    }
  }

  function openCreate() {
    rememberFocus();
    setCreating(true);
  }

  function openRevoke(token: Token) {
    rememberFocus();
    setRevoking(token);
  }

  async function reload() {
    const result = await call(browserApi().GET("/v1/tokens"));
    if (result.ok) {
      const rows = withoutExpiredSessions(result.data);
      setTokens(apiTokens(rows));
      setSessions(webSessions(rows));
      setFailure(null);
    } else {
      setFailure(result.failure);
    }
  }

  async function revoke(event: React.MouseEvent) {
    event.preventDefault(); // keep the dialog open until the API answers
    if (!revoking || revokeBusy) return;
    setRevokeBusy(true);
    setRevokeFailure(null);
    const target = revoking;
    const result = await call(
      browserApi().DELETE("/v1/tokens/{token_id}", { params: { path: { token_id: target.id } } }),
    );
    setRevokeBusy(false);
    const gone = !result.ok && result.failure.kind === "http" && result.failure.status === 404;
    if (result.ok || gone) {
      pendingMessage.current =
        target.kind === "session"
          ? result.ok
            ? "Sesi diakhiri."
            : "Sesi sudah berakhir."
          : result.ok
            ? `Token ${target.name} dicabut.`
            : "Token sudah tidak aktif.";
      setRevoking(null);
      await reload();
    } else {
      setRevokeFailure(result.failure);
    }
  }

  const createLabel = (
    <>
      <Plus aria-hidden />
      Buat token
    </>
  );

  return (
    <>
      <SiteHeader
        title="Token API"
        actions={
          <Button ref={headerCreate} size="sm" onClick={openCreate} className="max-md:min-h-11">
            {createLabel}
          </Button>
        }
      />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <p className="text-sm text-muted-foreground">{FIXED_TEXT.tokenIntro}</p>
        <p role="status" className="text-sm" data-testid="status-token">
          {message}
        </p>
        {failure ? <ApiAlert failure={failure} onRetry={() => void reload()} /> : null}

        {tokens && tokens.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <KeyRound aria-hidden />
              </EmptyMedia>
              <EmptyTitle>Belum ada token API</EmptyTitle>
              <EmptyDescription>Buat token untuk memakai SDK, CLI, atau CI.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm" onClick={openCreate} className="max-md:min-h-11">
                {createLabel}
              </Button>
            </EmptyContent>
          </Empty>
        ) : null}

        {tokens && tokens.length ? (
          <>
            <div className="hidden overflow-hidden rounded-lg border md:block">
              <Table data-testid="tabel-token">
                <TableHeader className="bg-muted">
                  <TableRow>
                    <TableHead scope="col">Nama</TableHead>
                    <TableHead scope="col">Awalan</TableHead>
                    <TableHead scope="col">Dibuat</TableHead>
                    <TableHead scope="col">Terakhir dipakai</TableHead>
                    <TableHead scope="col">Kedaluwarsa</TableHead>
                    <TableHead scope="col">
                      <span className="sr-only">Aksi</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tokens.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.name}</TableCell>
                      <TableCell className="font-mono">{t.prefix}…</TableCell>
                      <TableCell className="tabular-nums">{formatDateTime(t.created_at)}</TableCell>
                      <TableCell className="tabular-nums">
                        <LastUsed token={t} />
                      </TableCell>
                      <TableCell className="tabular-nums">{expires(t)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => openRevoke(t)} aria-label={`Cabut token ${t.name}`}>
                          Cabut
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="flex flex-col gap-3 md:hidden" data-testid="kartu-token">
              {tokens.map((t) => (
                <li key={t.id} className="rounded-lg border p-4">
                  <h2 className="font-medium">{t.name}</h2>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">Awalan</dt>
                    <dd className="font-mono">{t.prefix}…</dd>
                    <dt className="text-muted-foreground">Dibuat</dt>
                    <dd className="tabular-nums">{formatDateTime(t.created_at)}</dd>
                    <dt className="text-muted-foreground">Terakhir dipakai</dt>
                    <dd className="tabular-nums">
                      <LastUsed token={t} />
                    </dd>
                    <dt className="text-muted-foreground">Kedaluwarsa</dt>
                    <dd className="tabular-nums">{expires(t)}</dd>
                  </dl>
                  <Button
                    variant="outline"
                    className="mt-3 min-h-11"
                    onClick={() => openRevoke(t)}
                    aria-label={`Cabut token ${t.name}`}
                  >
                    Cabut
                  </Button>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {sessions.length ? <SessionSection sessions={sessions} onEnd={openRevoke} /> : null}
      </div>

      <CreateDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={() => {
          pendingMessage.current = "Token dibuat.";
          void reload();
        }}
        onCloseAutoFocus={restoreFocus}
      />

      <AlertDialog
        open={revoking !== null}
        onOpenChange={(open) => {
          if (!open && !revokeBusy) {
            setRevoking(null);
            setRevokeFailure(null);
          }
        }}
      >
        <AlertDialogContent onCloseAutoFocus={restoreFocus} data-testid="dialog-cabut">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {revoking?.kind === "session" ? "Akhiri sesi web ini?" : `Cabut token ${revoking?.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {revoking?.kind === "session"
                ? `Browser yang memakai sesi yang masuk ${formatDateTime(revoking.created_at)} harus masuk lagi.`
                : FIXED_TEXT.tokenRevoke}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {revokeFailure ? <ApiAlert failure={revokeFailure} /> : null}
          <AlertDialogFooter>
            <AlertDialogCancel className="max-md:min-h-11">Batal</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(e) => void revoke(e)}
              aria-busy={revokeBusy || undefined}
              className="bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive dark:text-neutral-950 dark:hover:bg-destructive/90 max-md:min-h-11"
            >
              {revoking?.kind === "session" ? "Akhiri sesi" : "Cabut token"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
