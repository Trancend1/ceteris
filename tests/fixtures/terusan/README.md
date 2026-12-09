# Fixture ekspor Data Explorer (sintetis)

Berkas `observations-page-*.csv` di folder ini **sintetis**: angka, ID indikator, dan sumbernya
dikarang untuk uji, bukan data Terusan. Kolomnya mengikuti contoh ekspor 09/12/2026
([ADR 0035](../../../docs/decisions/0035-terusan-terpisah-impor-manual.md), `architecture.md` 4).

| Isi | Untuk menguji |
| --- | --- |
| 5 seri: tahunan (`sint-pdb`), kuartalan (`sint-ekspor`), bulanan (`sint-inflasi`), dan harga beras bulanan di 2 wilayah (`sint-harga`, dengan `commodity_id`) | Pemecahan menjadi seri per kunci (BR-90) dan frekuensi dari bentuk `period` (BR-94) |
| `sint-pdb` 2015 berstatus `missing` | Observasi `missing` tidak dihitung sebagai titik |
| Halaman 2 mengulang 3 baris terakhir halaman 1 | Gabungan halaman: `observation_id` sama dihitung sekali (ADR 0035 K3.2) |
| Maksimal 50 baris per halaman | Batas ekspor Data Explorer |

Bila contoh ekspor nyata masuk ke repository, uji ulang modul `ceteris.terusan` dengan berkas itu;
format `period_start`/`period_end` di fixture ini adalah anggapan (tanggal ISO, akhir inklusif).
