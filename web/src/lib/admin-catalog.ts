/**
 * Text catalogue for the roles and the admin screens 10 and 11 (ui-design.md 4.13–4.15). Codes come
 * from `server/ceteris_server/access.py` and `audit.py`; an unknown action is shown as its raw code.
 */
import type { Schemas } from "@/lib/api/client";
import type { operations } from "@/lib/api/schema";

export type Role = Schemas["MeOut"]["role"];

export const ROLE_LABEL: Record<Role, string> = { viewer: "Viewer", editor: "Editor", admin: "Admin" };
export const ROLES = Object.keys(ROLE_LABEL) as Role[];

/** Actions the API filters on; the type makes a new server action fail the type check here. */
export type AuditAction = NonNullable<
  NonNullable<operations["list_audit_events_v1_audit_events_get"]["parameters"]["query"]>["action"]
>;

export const AUDIT_ACTIONS: Record<AuditAction, string> = {
  "dataset.create": "Membuat dataset",
  "scan.create": "Membuat scan",
  "scan.delete": "Menghapus scan",
  "assessment.create": "Mengunggah data seri",
  "gate_policy.update": "Mengubah kebijakan gate",
  "followup.update": "Mengubah tindak lanjut",
  "token.create": "Membuat token",
  "token.revoke": "Mencabut token",
  "user.create": "Membuat akun",
  "user.update": "Mengubah akun",
  "user.password_reset": "Mengatur ulang kata sandi",
  "auth.login": "Masuk",
};

export function isAuditAction(value: unknown): value is AuditAction {
  return typeof value === "string" && Object.hasOwn(AUDIT_ACTIONS, value);
}

/** Rows per page on screen 11; shared by the server page and the client view. */
export const AUDIT_PAGE_SIZE = 50;

export const ADMIN_TEXT = {
  noAccessTitle: "Anda tidak punya akses ke halaman ini",
  noAccessText: "Peran akun Anda tidak mencakup halaman ini. Hubungi admin instans bila Anda membutuhkannya.",
  usersIntro: "Akun baru dibuat operator lewat CLI. Di sini admin mengubah peran dan menonaktifkan akun.",
  disableWarning: "Semua token akun ini dicabut dan pemiliknya tidak bisa masuk sampai akun diaktifkan lagi.",
  auditIntro: "Tindakan yang tercatat di instans ini, terbaru lebih dulu. Catatan tidak memuat data mentah atau isi token.",
  auditEmpty: "Belum ada peristiwa",
  auditNoMatch: "Tidak ada peristiwa yang cocok",
  auditPastEnd: "Halaman ini kosong.",
} as const;

export const ADMIN_ERROR_TITLES: Record<string, string> = {
  last_admin: "Instans harus punya minimal satu admin aktif.",
};
