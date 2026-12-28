"use client";

/**
 * Follow-up panel (ui-design.md 4.16, BR-57), shared by screens 03, 08 and 12. Components
 * (AGENTS.md rule 12): `Sheet` so the reader keeps their place, `Select` for status and assignee,
 * `Textarea` for the note, `Badge` for the marks, `Alert` and `Skeleton` for the states. The parent
 * is told about changes only when the panel closes: refreshing earlier could remove the row, and
 * the panel with it, once the task leaves the filter.
 */
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { CanWrite } from "@/components/role-context";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { call, type ApiFailure } from "@/lib/api/call";
import { browserApi, type Schemas } from "@/lib/api/client";
import {
  datasetLabel,
  FOLLOWUP_CHANGED,
  FOLLOWUP_ERROR_TITLES,
  FOLLOWUP_STATUS,
  FOLLOWUP_STATUSES,
  FOLLOWUP_TEXT,
  kindLabel,
  NOTE_MAX,
  seriesLabel,
  type Followup,
  type FollowupStatus,
} from "@/lib/followups";
import { formatDateTime, formatPercent } from "@/lib/format";
import { formatUnit } from "@/lib/timeseries-catalog";

type Detail = Schemas["FollowupDetailOut"];
type Person = Schemas["PersonOut"];
type Event = Schemas["FollowupEventOut"];

const NOBODY = "kosong";
/** The panel stays open while saving, so a request that never answers must end. */
const SAVE_TIMEOUT_MS = 30_000;

const getDetail = (id: string) =>
  call(browserApi().GET("/v1/followups/{followup_id}", { params: { path: { followup_id: id } } }));

/** "Muncul lagi" and "Tidak muncul di hasil terbaru", in the list and in the panel. */
export function FollowupMarks({ followup }: { followup: Followup }) {
  return (
    <>
      {followup.reopened ? <Badge variant="outline">{FOLLOWUP_TEXT.reopened}</Badge> : null}
      {followup.present ? null : <Badge variant="secondary">{FOLLOWUP_TEXT.absent}</Badge>}
    </>
  );
}

function Facts({ detail }: { detail: Detail }) {
  const series = seriesLabel(detail);
  const result = detail.last_scan_id
    ? { href: `/scan/${encodeURIComponent(detail.last_scan_id)}`, text: "Buka scan terakhir yang memuatnya" }
    : detail.source === "series"
      ? { href: `/deret-waktu/${encodeURIComponent(detail.dataset_id)}`, text: "Buka penilaian dataset" }
      : null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2 empty:hidden">
        <FollowupMarks followup={detail} />
      </div>
      {detail.reopened ? <p className="text-muted-foreground">{FOLLOWUP_TEXT.reopenedHint}</p> : null}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Status</dt>
        <dd>{FOLLOWUP_STATUS[detail.status]}</dd>
        <dt className="text-muted-foreground">Penanggung jawab</dt>
        <dd className="break-all">
          {detail.assignee?.email ?? FOLLOWUP_TEXT.noAssignee}
          {detail.assignee && !detail.assignee.can_act ? (
            <span className="block text-muted-foreground">{FOLLOWUP_TEXT.cannotAct}</span>
          ) : null}
        </dd>
        {series && detail.series ? (
          <>
            <dt className="text-muted-foreground">Seri</dt>
            <dd className="break-words">
              {series} ({formatUnit(detail.series.unit)})
            </dd>
          </>
        ) : null}
        {detail.period ? (
          <>
            <dt className="text-muted-foreground">Periode</dt>
            <dd className="font-mono">{detail.period}</dd>
          </>
        ) : null}
        {detail.rows_affected_pct != null ? (
          <>
            <dt className="text-muted-foreground">Baris terdampak</dt>
            <dd className="tabular-nums">{formatPercent(detail.rows_affected_pct)} di hasil terakhir yang memuatnya</dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">Terakhir terlihat</dt>
        <dd className="tabular-nums">unggahan {formatDateTime(detail.last_seen_at)}</dd>
      </dl>
      {result ? (
        <Link className="underline underline-offset-4" href={result.href}>
          {result.text}
        </Link>
      ) : null}
      <p className="text-muted-foreground">{FOLLOWUP_TEXT.belongs}</p>
    </div>
  );
}

const personText = (person: Person | null) => person?.email ?? FOLLOWUP_TEXT.noAssignee;

function History({ events }: { events: Event[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-medium">Riwayat</h3>
      {events.length === 0 ? (
        <p className="text-muted-foreground">{FOLLOWUP_TEXT.noHistory}</p>
      ) : (
        <ol className="flex flex-col gap-3" data-testid="riwayat-tindak-lanjut">
          {events.map((event, index) => (
            <li key={`${event.at}-${index}`} className="flex flex-col gap-1 border-l-2 pl-3">
              <span className="break-all text-muted-foreground">
                {formatDateTime(event.at)}, {event.actor?.email ?? FOLLOWUP_TEXT.system}
              </span>
              {event.status_before !== event.status_after ? (
                <span>
                  Status: {FOLLOWUP_STATUS[event.status_before]} → {FOLLOWUP_STATUS[event.status_after]}
                </span>
              ) : null}
              {event.assignee_before?.id !== event.assignee_after?.id ? (
                <span className="break-all">
                  Penanggung jawab: {personText(event.assignee_before)} → {personText(event.assignee_after)}
                </span>
              ) : null}
              {event.note ? <p className="break-words whitespace-pre-wrap">{event.note}</p> : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ChangeForm({
  detail,
  note,
  onNote,
  onDetail,
  onSaving,
}: {
  detail: Detail;
  note: string;
  onSaving: (saving: boolean) => void;
  onNote: (note: string) => void;
  onDetail: (detail: Detail) => void;
}) {
  const ids = useId();
  const [status, setStatus] = useState<FollowupStatus>(detail.status);
  const [assignee, setAssignee] = useState(detail.assignee?.id ?? NOBODY);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [peopleFailed, setPeopleFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    void call(browserApi().GET("/v1/followups/assignees")).then((result) => {
      if (!alive) return;
      if (result.ok) setPeople(result.data);
      else setPeopleFailed(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // The current assignee stays selectable even when the account can no longer be assigned.
  const current = detail.assignee;
  const options = [...(people ?? [])];
  if (current && !options.some((p) => p.id === current.id)) options.unshift(current);

  function adopt(next: Detail) {
    setStatus(next.status);
    setAssignee(next.assignee?.id ?? NOBODY);
    onDetail(next);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    const text = note.trim();
    if (status === detail.status && assignee === (current?.id ?? NOBODY) && !text) {
      setFailure(null);
      setMessage(FOLLOWUP_TEXT.nothing);
      return;
    }
    setSaving(true);
    onSaving(true);
    setMessage("");
    const result = await call(
      browserApi().PATCH("/v1/followups/{followup_id}", {
        params: { path: { followup_id: detail.id } },
        signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
        body: {
          version: detail.version,
          status,
          ...(assignee === (current?.id ?? NOBODY) ? {} : { assignee_id: assignee === NOBODY ? null : assignee }),
          ...(text ? { note: text } : {}),
        },
      }),
    );
    if (result.ok) {
      setFailure(null);
      setMessage(FOLLOWUP_TEXT.saved);
      onNote("");
      adopt(result.data);
    } else {
      setFailure(result.failure);
      if (result.failure.kind === "http" && result.failure.error.code === "followup_changed") {
        const latest = await getDetail(detail.id);
        // The list behind the panel is out of date as well.
        if (latest.ok) adopt(latest.data);
        else setFailure(latest.failure);
      }
    }
    setSaving(false);
    onSaving(false);
  }

  const changed = failure?.kind === "http" && failure.error.code === "followup_changed";
  return (
    <form className="flex flex-col gap-4 rounded-lg border p-4" onSubmit={save} data-testid="ubah-tindak-lanjut">
      <h3 className="font-medium">Ubah</h3>
      {changed ? (
        <Alert role="alert">
          <CircleAlert aria-hidden />
          <AlertTitle>{FOLLOWUP_ERROR_TITLES.followup_changed}</AlertTitle>
          <AlertDescription>{FOLLOWUP_TEXT.changedHint}</AlertDescription>
        </Alert>
      ) : failure ? (
        <ApiAlert failure={failure} titles={FOLLOWUP_ERROR_TITLES} />
      ) : null}
      <div className="flex flex-col gap-2">
        <Label id={`${ids}-status`}>Status</Label>
        <Select value={status} onValueChange={(value) => setStatus(value as FollowupStatus)} disabled={saving}>
          <SelectTrigger aria-labelledby={`${ids}-status`} className="w-full max-md:min-h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FOLLOWUP_STATUSES.map((code) => (
              <SelectItem key={code} value={code}>
                {FOLLOWUP_STATUS[code]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-2">
        <Label id={`${ids}-pic`}>Penanggung jawab</Label>
        <Select value={assignee} onValueChange={setAssignee} disabled={people === null || saving}>
          <SelectTrigger aria-labelledby={`${ids}-pic`} className="w-full max-md:min-h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NOBODY}>{FOLLOWUP_TEXT.noAssignee}</SelectItem>
            {options.map((person) => (
              <SelectItem key={person.id} value={person.id}>
                {person.email}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {peopleFailed ? <p className="text-muted-foreground">{FOLLOWUP_TEXT.assigneesFailed}</p> : null}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${ids}-note`}>Catatan (opsional)</Label>
        <Textarea
          id={`${ids}-note`}
          value={note}
          maxLength={NOTE_MAX}
          readOnly={saving}
          aria-describedby={`${ids}-hint`}
          onChange={(event) => onNote(event.target.value)}
        />
        <p id={`${ids}-hint`} className="text-muted-foreground">
          {FOLLOWUP_TEXT.noteHint} Maksimal {NOTE_MAX} karakter.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="max-md:min-h-11" aria-busy={saving} aria-disabled={saving}>
          Simpan
        </Button>
        <p role="status">{message}</p>
      </div>
    </form>
  );
}

function PanelBody({
  id,
  onChanged,
  onSaving,
}: {
  id: string;
  onChanged: () => void;
  onSaving: (saving: boolean) => void;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [note, setNote] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    void getDetail(id).then((result) => {
      if (!alive) return;
      if (result.ok) setDetail(result.data);
      setFailure(result.ok ? null : result.failure);
    });
    return () => {
      alive = false;
    };
  }, [id, attempt]);

  if (failure) return <ApiAlert failure={failure} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!detail) return <Skeleton className="h-64 w-full" />;
  return (
    <>
      <Facts detail={detail} />
      <CanWrite>
        <ChangeForm
          detail={detail}
          note={note}
          onNote={setNote}
          onSaving={onSaving}
          onDetail={(next) => {
            setDetail(next);
            onChanged();
          }}
        />
      </CanWrite>
      <History events={detail.events} />
    </>
  );
}

/** Button that opens the panel of one follow-up; its text is the status unless `label` is given. */
export function FollowupButton({
  followup,
  label,
  onChanged,
  onOpenChange,
  focusAfterChange,
}: {
  followup: Followup;
  label?: string;
  /** Called once when the panel closes after a change. */
  onChanged: () => void;
  onOpenChange?: (open: boolean) => void;
  /** Element that takes the focus after a change, when the button itself may disappear. */
  focusAfterChange?: string;
}) {
  const [open, setOpen] = useState(false);
  const saving = useRef(false);
  const changed = useRef(false);
  const name = [kindLabel(followup.kind), seriesLabel(followup), followup.period].filter(Boolean).join(", ");
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        // Closing during a save would hide its result and drop the note.
        if (!next && saving.current) return;
        setOpen(next);
        onOpenChange?.(next);
        if (!next && changed.current) onChanged();
      }}
    >
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="max-md:min-h-11" data-followup={followup.id}>
          {label ?? FOLLOWUP_STATUS[followup.status]}
          <span className="sr-only">
            {" "}
            {label ? `${name}, ${datasetLabel(followup)}` : `(tindak lanjut ${name}, ${datasetLabel(followup)})`}
          </span>
        </Button>
      </SheetTrigger>
      <SheetContent
        className="overflow-y-auto max-sm:w-full sm:max-w-md"
        data-testid="panel-tindak-lanjut"
        onCloseAutoFocus={(event) => {
          const target = changed.current && focusAfterChange ? document.getElementById(focusAfterChange) : null;
          changed.current = false;
          if (!target) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <SheetHeader>
          <SheetTitle>{kindLabel(followup.kind)}</SheetTitle>
          <SheetDescription className="break-words">{datasetLabel(followup)}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-4 pb-4 text-sm">
          <PanelBody
            id={followup.id}
            onSaving={(value) => {
              saving.current = value;
            }}
            onChanged={() => {
              changed.current = true;
              window.dispatchEvent(new Event(FOLLOWUP_CHANGED));
            }}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
