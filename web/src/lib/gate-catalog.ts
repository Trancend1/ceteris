/**
 * Text catalogue for screen 13 (ui-design.md 4.17, 6.1). Decision names are the codes the CLI and the
 * webhook use, followed by what they mean for the pipeline. The rules are the server's
 * (`server/ceteris_server/gate.py`, BR-50, BR-51, BR-56).
 */
import type { Schemas } from "@/lib/api/client";

export type GatePolicy = Schemas["GatePolicyOut"];
export type GateDecision = GatePolicy["notify_on"][number];
export type OnRejected = GatePolicy["on_rejected"];

export const GATE_DECISIONS: Record<GateDecision, string> = {
  allow: "pipeline lanjut",
  warn: "pipeline lanjut dengan peringatan",
  block: "pipeline berhenti",
};
export const DECISIONS = Object.keys(GATE_DECISIONS) as GateDecision[];
export const ON_REJECTED: OnRejected[] = ["warn", "block"];

export const GATE_TEXT = {
  usage: "Dipakai saat pipeline CI memeriksa data untuk dataset ini dengan",
  effect: "Perubahan berlaku untuk pemeriksaan berikutnya; keputusan yang sudah ada tidak berubah.",
  neverSet: "Belum pernah diatur; nilai bawaan berlaku.",
  materialTitle: "Data berstatus material masih memberi warn, bukan block",
  materialText:
    "Klaim interval dan status belum dibuka, sehingga estimasi model tidak pernah menghentikan pipeline. Hanya data yang ditolak kontrak input yang bisa memberi block, bila Anda memilihnya di bawah.",
  threshold: "Ambang ΔAUC (opsional)",
  thresholdHint:
    "Antara 0,01 dan 1. Kosongkan untuk memakai ambang T dari setiap scan. Bila T lebih besar daripada isian ini, T yang dipakai.",
  thresholdDefault: "Ambang T dari setiap scan",
  thresholdNotNumber: "Tulis angka, misalnya 0,02.",
  onRejected: "Bila data ditolak kontrak input",
  webhook: "Alamat webhook (opsional)",
  webhookHint:
    "Harus https dan alamat publik. Alamat ini terbaca semua akun dan tercatat di audit, jadi jangan memakai alamat yang memuat rahasia.",
  webhookSecretHint:
    "Rahasia penanda tangan tampil sekali, saat alamat pertama kali disimpan, dan tidak berubah bila alamat diganti. Untuk mendapat rahasia baru, kosongkan alamat, simpan, lalu isi lagi.",
  webhookNone: "Tidak ada; keputusan tidak dikirim",
  notifyOn: "Keputusan yang dikirim ke webhook",
  notifyHint: "Keputusan error, yaitu saat gate gagal memutuskan, selalu dikirim bila alamat diisi.",
  notifyNone: "Hanya error",
  saved: "Kebijakan disimpan.",
  secretTitle: "Rahasia webhook",
  secretText: "Pakai rahasia ini di penerima webhook untuk memeriksa tanda tangan kiriman.",
  secretOnce: "Rahasia ini hanya tampil sekali. Simpan sekarang; Ceteris tidak bisa menampilkannya lagi.",
  secretCopied: "Rahasia disalin.",
  secretCopyFailed: "Salin otomatis gagal; teksnya sudah dipilih, salin dengan Ctrl+C.",
} as const;

/** A stored threshold as the form shows it: every digit, decimal comma. */
export const thresholdText = (value: number | null) => (value === null ? "" : String(value).replace(".", ","));

/** Number typed with a decimal comma or point; `null` when empty, `undefined` when not a number. */
export function parseThreshold(text: string): number | null | undefined {
  const value = text.trim();
  if (!value) return null;
  return /^\d+([.,]\d+)?$/.test(value) ? Number(value.replace(",", ".")) : undefined;
}
