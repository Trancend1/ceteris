# Bukti G10-01: uji end-to-end dengan ekspor nyata (10/12/2026)

Bukti uji lokal untuk [g10-paket.md](../g10-paket.md) G10-01. Berkas ekspor tidak disalin ke repo, dan bukti di sini tidak memuat nilai observasi.

## Skenario S1

- **Sumber:** Data Explorer, dataset `swzg1g8k` "FRED Indonesian series" (704 seri, sekitar 306.798 observasi, pembaruan terakhir 07/12/2026 menurut halaman dataset). Filter indikator `1pdhx664` (`USLTBONDNET42218`, bulanan).
- **Ekspor:** "Export page" diklik di setiap halaman 1–8 lewat Chrome pengguna. Hasilnya delapan CSV `observations-page-N.csv` (14,9 KB tiap halaman penuh): 390 baris, 390 `observation_id` unik, periode 1994-04 s.d. 2026-09 tanpa celah atau tumpang tindih antarhalaman. Waktu ekspor kurang dari 1 menit untuk 8 halaman.
- **Kolom:** 15 kolom, semuanya cocok dengan K3.2 (ADR 0035). Berkas memakai BOM UTF-8, `commodity_id` kosong, dan `value` bertitik desimal dengan 9 angka di belakang koma. Ketiganya terbaca tanpa penyesuaian.
- **Lingkungan:** API dan Web UI lokal (build produksi), SQLite dan object store di folder sementara, worker sinkron. `CETERIS_SOURCE_DATASET_URL=https://terusan.csis.or.id/datasets/{dataset_id}`; tautan "Buka di sumber" terbukti membuka halaman dataset yang benar.

| Langkah | Hasil | Bukti |
| --- | --- | --- |
| CLI `ceteris deret-waktu periksa` (8 berkas) | Diterima: 1 seri bulanan, 390 observasi, 0 kosong, 0 ganda | `s1-cli-periksa.json` |
| Layar 09, pratinjau 8 berkas | Satu seri terdeteksi, ringkasan tanpa nilai | (teks di log uji) |
| Unggahan 1: tanggal data 01/12/2026, tanpa jeda rilis, cakupan tidak dikonfirmasi | Selesai sekitar 3,8 detik. Tingkat `tidak_dinilai` dengan alasan `release_lag_unknown` dan `coverage_unconfirmed` (BR-96); 60 temuan lonjakan, terakhir di 2025-10, di luar 8 periode terbaru | `s1-08-upload1.png` |
| Unggahan 2: tanggal data 10/12/2026, jeda rilis 60 hari, cakupan dikonfirmasi | Menggantikan unggahan 1 (K-c). Kesegaran `segar`, tingkat `tanpa_temuan` | `s1-08-upload2.png` |
| Katalog layar 07 | Satu dataset, nama dari unggahan selesai, 1 seri `tanpa_temuan`, tanggal data 10/12/2026 | `s1-07-catalog.png` |
| Berkas rusak (nilai `1.234,5`) di layar 09 | Pratinjau menolak dengan kode BR-90 `invalid_value` tanpa mengutip sel; tombol kirim nonaktif | `s1-09-rejected.png` |
| Berkas rusak lewat `POST /v1/assessments` | `failed`, `input_contract`, pesan tanpa isi sel; object store kosong setelahnya; layar 08 menampilkan "Berkas ditolak" | `s1-08-failed.png` |
| Berkas tanpa kolom `unit` (CLI) | Ditolak `missing_columns` | — |
| Pemeriksaan AC-6 | Tidak satu pun dari 303 nilai berbeda di ekspor, dan tidak juga `1.234,5`, ditemukan di berkas basis data | — |

`s1-laporan-ringkas.json` memuat ringkasan tiap penilaian: parameter, sumber, kesegaran, tingkat, alasan, dan jumlah temuan per jenis. Daftar temuan per periode tidak disalin karena `shift` diturunkan dari nilai.

Jeda rilis 60 hari dan tanggal data di unggahan adalah nilai uji, bukan nilai dari sumber.

## Skenario S2 (antarwilayah, BR-93)

**Percobaan pertama, ditolak.** Indikator `dockhyhh` *Tingkat Pengangguran Terbuka menurut Jenis Kelamin dan Kabupaten/Kota — Perempuan* (dataset `mdc0h2fv` "BPS statistical tables", filter tingkat provinsi): 7 halaman, 314 baris, 38 provinsi, 2017–2025. Kolom `unit` kosong di **semua** baris, jadi CLI menolak seluruh unggahan (BR-90 `empty_cell`). Pesan memuat 20 alasan pertama lalu "dan 294 lainnya", satu alasan per baris untuk masalah yang sama. Bukti: `s2-tpt-cli-ditolak.json`. Lihat G10-26 di paket.

**Setelah keputusan G10-26 (b).** Ekspor yang sama diperiksa ulang: CLI menerima 38 seri bersatuan kosong (`s2-tpt-cli-periksa.json`). Unggahan lewat layar 09 (tanggal data 10/12/2026, jeda 365 hari, cakupan dikonfirmasi) dinilai: pratinjau dan layar 08 menampilkan "Tanpa satuan", rincian seri menampilkan sinyal satuan kosong, dan BR-93 tidak berjalan (11 lonjakan, 8 pergeseran level, 0 pencilan antarwilayah; 38 sinyal `unit_missing`). Dataset `mdc0h2fv` kini menggabungkan dua unggahan (72 seri). Bukti: `s2-tpt-08-upload.png`, `s2-tpt-laporan-ringkas.json`.

**Percobaan kedua.** Indikator `uyrjok2e` *Migrasi Seumur Hidup — Migrasi Netto* (dataset `mdc0h2fv`, satuan "Orang", pembaruan terakhir 28/09/2026 menurut halaman indikator): 6 halaman, 262 baris, 262 ID unik, 34 provinsi, tahun 1971, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015.

| Langkah | Hasil | Bukti |
| --- | --- | --- |
| CLI | Diterima: 34 seri, frekuensi `annual` dari bentuk `period`, 0 ganda | `s2-cli-periksa.json` |
| Layar 09, pratinjau 6 berkas | 34 seri, ringkasan tanpa nilai | `s2-09-preview.png` |
| Unggah: tanggal data 10/12/2026, jeda rilis 365 hari, cakupan dikonfirmasi | Selesai sekitar 6,3 detik. Semua 34 seri `perlu_ditinjau` dan `terlambat` 9 periode (alasan `stale` periode 2024) | `s2-08-upload.png` |
| BR-93 | Berjalan: 45 temuan pencilan antarwilayah di kesembilan periode (3–7 provinsi per periode). Juga 12 lonjakan dan 11 pergeseran level; 8 seri `too_short` | `s2-laporan-ringkas.json` |
| Katalog layar 07 | Dataset kedua tampil: 34 seri, 34 `perlu_ditinjau`, 34 terlambat | `s2-07-catalog.png` |

**Setelah keputusan G10-27 (jarak tetap, laporan 1.2, `ts-0.2`).** Ekspor migrasi yang sama diunggah ulang (tanggal data 10/12/2026, jeda 365 hari). 32 dari 34 seri terbaca `period_step` 5: layar 08 menampilkan "Tahunan, tiap 5 tahun" dan "Terlambat 1 periode" (periode yang diharapkan 2020). Dua seri tetap berjarak 1: Aceh, karena tahun 2005 tidak ada sehingga 3 jarak terakhir tidak sama, dan satu provinsi dengan satu observasi. Bukti: `s2-08-step.png`, `s2-jarak-laporan-ringkas.json`.

Dua hal dari S2 dicatat sebagai butir terbuka sebelum keputusan (G10-27, G10-28 di paket): seri lima tahunan terbaca tahunan, dan BR-93 membandingkan angka absolut antar provinsi yang ukurannya berbeda.
