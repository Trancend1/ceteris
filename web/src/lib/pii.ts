/**
 * Texts for the PII marks on the "Kolom" tab (ui-design.md 4.4, 6.1; F-L25, BR-77). The server
 * decides which columns are marked. Detection is a help and not a guarantee, so an unmarked file is
 * described as "no known pattern", and a profile from before Phase 25 as "not checked".
 */
import type { Schemas } from "@/lib/api/client";
import type { ColumnSummary } from "@/lib/explanation";

type PiiMark = Schemas["PiiMark"];

export const PII_KINDS: Record<PiiMark["kind"], string> = {
  nik: "NIK",
  npwp: "NPWP",
  email: "Email",
  phone: "Nomor telepon",
  person_name: "Nama orang",
  address: "Alamat",
  birth_date: "Tanggal lahir",
};

export function piiLabel(mark: PiiMark): string {
  const kind = PII_KINDS[mark.kind] ?? mark.kind;
  return mark.basis === "name" ? `Dugaan: ${kind}` : kind;
}

export function piiSummary(columns: ColumnSummary[]): { title: string; text: string } {
  if (columns.some((c) => c.pii == null)) {
    return {
      title: "PII belum diperiksa di scan ini",
      text: "Pemeriksaan data pribadi hanya berjalan saat scan dibuat. Unggah ulang data untuk memeriksanya.",
    };
  }
  const marked = columns.filter((c) => c.pii?.length).length;
  if (!marked) {
    return {
      title: "Tidak ada pola PII yang dikenali",
      text: "Pemeriksaan hanya mengenali NIK, NPWP, email, nomor seluler, dan nama kolom tertentu, jadi data pribadi lain masih mungkin ada. Nomor telepon yang terbaca sebagai angka kehilangan 0 di depan dan hanya dikenali dari nama kolomnya.",
    };
  }
  return {
    title: `${marked} kolom ditandai mungkin berisi data pribadi`,
    text: "Tanda \"Dugaan\" hanya berdasarkan nama kolom. Rata-rata dan kuartil kolom bertanda tidak disimpan. Periksa kolom ini sebelum data dibagikan.",
  };
}
