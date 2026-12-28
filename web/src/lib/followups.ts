/**
 * Text catalogue and URL state for the follow-up of findings (ui-design.md 4.16, 6.1; BR-57).
 * Codes come from `server/ceteris_server/followups.py`; the UI never decides a status itself.
 */
import type { Schemas } from "@/lib/api/client";
import { ISSUE_TYPES } from "@/lib/catalog";
import { FINDING_KINDS } from "@/lib/timeseries-catalog";

export type Followup = Schemas["FollowupOut"];
export type FollowupStatus = Followup["status"];
export type FollowupKind = Followup["kind"];

export const FOLLOWUP_STATUS: Record<FollowupStatus, string> = {
  open: "Terbuka",
  in_progress: "Dikerjakan",
  reported: "Dilaporkan ke sumber",
  accepted: "Diterima apa adanya",
  resolved: "Selesai",
  false_alarm: "Alarm palsu",
};
export const FOLLOWUP_STATUSES = Object.keys(FOLLOWUP_STATUS) as FollowupStatus[];

/** Statuses that still wait for someone: the default filter and the sidebar count (F-L27). */
export const UNFINISHED: FollowupStatus[] = ["open", "in_progress"];

/** Every kind once: the type check fails here when the server adds one. */
const KIND_LABEL: Record<FollowupKind, string> = {
  missing: ISSUE_TYPES.missing,
  duplicate_exact: ISSUE_TYPES.duplicate_exact,
  duplicate_conflict: ISSUE_TYPES.duplicate_conflict,
  outlier: ISSUE_TYPES.outlier,
  label_noise: ISSUE_TYPES.label_noise,
  spike: FINDING_KINDS.spike.label,
  level_shift: FINDING_KINDS.level_shift.label,
  cross_region_outlier: FINDING_KINDS.cross_region_outlier.label,
  stale: "Seri terlambat",
};
export const FOLLOWUP_KINDS = Object.keys(KIND_LABEL) as FollowupKind[];

export const kindLabel = (kind: FollowupKind): string => KIND_LABEL[kind];

export function seriesLabel(followup: Followup): string | null {
  const key = followup.series;
  return key ? [key.indicator_id, key.geo_id, key.commodity_id].filter(Boolean).join(" · ") : null;
}

export const datasetLabel = (followup: Followup) => followup.dataset_name ?? followup.dataset_id;

type SeriesKey = NonNullable<Followup["series"]>;

/** Match a series finding to its follow-up; a late series has one, whatever the period (BR-57). */
export function findingKey(series: SeriesKey, kind: string, period: string | null | undefined): string {
  return JSON.stringify([
    series.indicator_id,
    series.geo_id,
    series.commodity_id ?? null,
    series.unit,
    kind,
    kind === "stale" ? null : (period ?? null),
  ]);
}

export const NOTE_MAX = 500;
export const FOLLOWUP_PAGE_SIZE = 50;

export type FollowupQuery = {
  /** `null` is the default (unfinished), `"semua"` every status. */
  status: FollowupStatus | "semua" | null;
  assignee: "saya" | "kosong" | null;
  source: "scan" | "deret-waktu" | null;
  kind: FollowupKind | null;
  dataset: string | null;
  page: number;
};

type Params = Record<string, string | string[] | undefined>;

function oneOf<T extends string>(value: string | string[] | undefined, known: readonly T[]): T | null {
  return known.find((item) => item === value) ?? null;
}

/** Filters from the address; unknown values are ignored. */
export function parseFollowupQuery(params: Params): FollowupQuery {
  const page = Number.parseInt(typeof params.halaman === "string" ? params.halaman : "1", 10);
  const dataset = typeof params.dataset === "string" ? params.dataset : "";
  return {
    status: oneOf(params.status, [...FOLLOWUP_STATUSES, "semua" as const]),
    assignee: oneOf(params.untuk, ["saya", "kosong"] as const),
    source: oneOf(params.jenis, ["scan", "deret-waktu"] as const),
    kind: oneOf(params.temuan, FOLLOWUP_KINDS),
    dataset: dataset && dataset.length <= 64 ? dataset : null,
    page: Math.min(Math.max(1, page || 1), 1_000_000),
  };
}

export function followupHref(query: FollowupQuery): string {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.assignee) params.set("untuk", query.assignee);
  if (query.source) params.set("jenis", query.source);
  if (query.kind) params.set("temuan", query.kind);
  if (query.dataset) params.set("dataset", query.dataset);
  if (query.page > 1) params.set("halaman", String(query.page));
  const text = params.toString();
  return text ? `/tindak-lanjut?${text}` : "/tindak-lanjut";
}

/** The same filters as `GET /v1/followups` parameters. */
export function followupApiQuery(query: FollowupQuery) {
  return {
    ...(query.status === "semua" ? {} : { status: query.status ? [query.status] : UNFINISHED }),
    ...(query.assignee ? { assignee: query.assignee === "saya" ? "me" : "none" } : {}),
    ...(query.source ? { source: query.source === "scan" ? ("scan" as const) : ("series" as const) } : {}),
    ...(query.kind ? { kind: [query.kind] } : {}),
    ...(query.dataset ? { dataset_id: query.dataset } : {}),
    limit: FOLLOWUP_PAGE_SIZE,
    offset: (query.page - 1) * FOLLOWUP_PAGE_SIZE,
  };
}

/** Sent on `window` after a change so the sidebar count is read again. */
export const FOLLOWUP_CHANGED = "ceteris:tindak-lanjut";

export const FOLLOWUP_TEXT = {
  intro: "Temuan yang perlu ditangani, dari semua dataset. Status tindak lanjut tidak mengubah hasil scan, gate, atau tingkat seri.",
  empty: "Tidak ada tugas yang belum selesai",
  noMatch: "Tidak ada tugas yang cocok",
  pastEnd: "Halaman ini kosong.",
  reopened: "Muncul lagi",
  reopenedHint: "Jenis temuan ini ada lagi di hasil baru setelah ditandai selesai. Barisnya belum tentu sama.",
  absent: "Tidak muncul di hasil terbaru",
  belongs: "Tindak lanjut melekat ke dataset, bukan ke satu hasil. Status di sini adalah status saat ini.",
  noteHint: "Jangan menempelkan data mentah atau data pribadi. Catatan terbaca semua akun dan tidak bisa dihapus.",
  saved: "Perubahan tersimpan.",
  nothing: "Belum ada yang diubah.",
  noAssignee: "Belum ada",
  cannotAct: "Akun ini nonaktif atau bukan editor lagi.",
  system: "Sistem, karena temuan muncul lagi",
  noHistory: "Belum ada perubahan.",
  loadFailed: "Status tindak lanjut gagal dimuat.",
  assigneesFailed: "Daftar akun gagal dimuat, jadi penanggung jawab tidak bisa diganti sekarang.",
  changedHint: "Keadaan terbaru sudah dimuat dan catatan Anda masih ada. Periksa, lalu simpan lagi.",
} as const;

export const FOLLOWUP_ERROR_TITLES: Record<string, string> = {
  followup_changed: "Tugas ini baru saja diubah orang lain",
  assignee_invalid: "Penanggung jawab harus akun editor atau admin yang aktif",
};
