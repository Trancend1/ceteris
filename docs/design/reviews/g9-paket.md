# Paket tinjauan G9: discovery ekosistem (Phase 17)

- **Tanggal:** 09/12/2026
- **Status:** **Semua butir diputuskan pemilik repo 09/12/2026**: semua usulan agent disetujui, termasuk pilihan G9-21, G9-26, dan G9-38. Jawaban diberikan dalam sesi kerja dan dicatat agent di tabel di bawah. Keputusan sudah diterapkan ke dokumen tujuannya 09/12/2026: ADR 0034 dan 0035 diterima, `AssessmentReport` dibekukan sebagai 1.0 dengan `source_signals`, BR-90–BR-97 dan KT-01–KT-04 menjadi **[K]**, serta `business-rules.md` bagian 11 butir 13 dan 15 ditutup. Persona E1–E3 tetap hipotesis sampai G10.
- **Gerbang:** G9, "Persona ekosistem, ID fitur, aturan, kontrak hasil penilaian, dan desain layar platform disetujui pemilik repo" ([execution-plan.md](../../execution-plan.md) G9).
- **Sumber:** [ADR 0034](../../decisions/0034-discovery-ekosistem-phase-17.md), [ADR 0035](../../decisions/0035-terusan-terpisah-impor-manual.md), dan draf di dokumen tujuannya (ADR 0034 D.1).

## Cara memakai paket ini

Setiap butir di bawah masih **[T]**. Isi kolom **Keputusan** dengan **Setuju**, **Tolak**, atau **Ubah: …**. Kolom "Usulan agent" hanya rekomendasi.

Setelah tabel diisi, agent:
- mengubah penanda butir yang disetujui menjadi **[K]** di dokumen tujuannya;
- mencatat butir yang ditolak di "Alternatif yang ditolak" ADR 0034 atau ADR 0035;
- menerapkan butir "Ubah" lebih dulu, lalu meminta persetujuan ulang untuk butir itu saja.

G9 lulus bila semua butir bertanda **wajib** sudah diputuskan. Butir yang bukan wajib boleh ditunda tanpa menahan Phase 18.

Yang **sudah [K]** dan tidak dibuka ulang di sini: jawaban bagian A ADR 0034 (dijawab 09/12/2026) dan ADR 0035 K1, K2, K4, K5.

## 1. Persona dan ukuran keberhasilan

| # | Butir | Usulan agent | Wajib | Keputusan |
| --- | --- | --- | --- | --- |
| G9-01 | Persona E1 peneliti kebijakan, E2 analis Portal, E3 pengelola data Terusan ([product.md](../../product.md) 2.2) | Setuju **sebagai hipotesis**. Persona tetap **[T]** sampai diverifikasi dengan 2–5 pengguna (A4.1) | Ya | Setuju |
| G9-02 | Verifikasi persona menjadi kriteria keluar G10 (ADR 0034 A4.1) | Setuju. G10 belum punya narasumber (A1.5), jadi nama orangnya perlu ditentukan sebelum Phase 20 selesai | Ya | Setuju |
| G9-03 | Ukuran keberhasilan: cakupan penilaian, penilaian ditindaklanjuti, ketepatan temuan; target setelah uji coba ([product.md](../../product.md) 6.3) | Setuju. Cakupan bergantung pada seberapa sering pengguna mengunggah (ADR 0035 Konsekuensi) | Ya | Setuju |
| G9-04 | Halaman awal tetap 01 Unggah sampai RBAC Phase 23; grup Ekosistem tampil untuk semua akun (A4.3) | Setuju | Ya | Setuju |
| G9-05 | Ceteris tidak menilai konsistensi antar-sumber; analis membandingkan seri calon dari penilaian per seri (A4.4) | Setuju | Ya | Setuju |

## 2. Fitur dan ID

Penyaringan lengkap ada di ADR 0034 bagian B, dan penomoran di bagian C. Nomor yang disetujui tidak digeser lagi.

| # | Butir | Usulan agent | Wajib | Keputusan |
| --- | --- | --- | --- | --- |
| G9-06 | F-L16 Impor ekspor Terusan (Sprint G, Phase 18) | Setuju | Ya | Setuju |
| G9-07 | F-L17 Anomali nilai deret waktu, F-L18 Kesegaran, F-L19 Trust signal (Sprint G, Phase 19–20) | Setuju | Ya | Setuju |
| G9-08 | F-L20 Profil dataset, F-L24 Drift antar-versi, F-L25 Deteksi PII (Sprint I) | Setuju **dengan catatan**: ketiganya hanya melayani P1 dan yang pertama dipangkas bila Sprint I terlalu besar | Tidak | Setuju, dengan catatan: dipangkas lebih dulu bila Sprint I terlalu besar |
| G9-09 | F-L21 Penjelasan hasil deterministik, F-L22 Katalog, F-L26 Siklus hidup temuan, F-L27 Notifikasi dan webhook (Sprint I) | Setuju | Tidak | Setuju |
| G9-10 | F-L23 Penjadwalan: nomor dicadangkan, fitur ditunda bersama adapter API (ADR 0035 K3.6) | Setuju | Ya | Setuju |
| G9-11 | B-13 Aturan atau kontrak data buatan pengguna tetap di F-L13 (R4), tidak diberi ID baru | Setuju | Ya | Setuju |

## 3. Jalur impor Terusan (ADR 0035 K3)

| # | Butir | Usulan agent | Wajib | Keputusan |
| --- | --- | --- | --- | --- |
| G9-12 | K3.1 Unggah lewat Web UI (layar 09), API, dan CLI | Setuju | Ya | Setuju |
| G9-13 | K3.2 Kolom wajib `observation_id`, `indicator_id`, `period`, `period_start`, `period_end`, `value`, `unit`, `status`, `geo_id`; beberapa berkas halaman per unggahan; ganda dihitung sekali; `observation_id` sama dengan nilai berbeda ditolak | Setuju | Ya | Setuju |
| G9-14 | K3.3 Frekuensi dari bentuk `period`; ID dataset, tanggal data, dan jeda rilis diisi pengunggah | Setuju | Ya | Setuju |
| G9-15 | K3.4 Ekspor Data Quality Terusan opsional, tampil apa adanya | Setuju. Bentuk `terusan_signals` dikunci di Phase 18 setelah satu contoh ekspor Data Quality diperiksa | Ya | Setuju |
| G9-16 | K3.5 Berkas unggahan dihapus setelah dinilai, seperti snapshot scan | Setuju | Ya | Setuju |
| G9-17 | K3.7 dan K3.8 Asal data dicatat (`manual_upload`, hash setiap berkas); kesegaran hanya dinilai bila pengunggah menyatakan cakupannya lengkap | Setuju | Ya | Setuju |
| G9-18 | Layar 07 dan 08 menggabungkan penilaian terbaru per seri dari semua unggahan satu dataset (ADR 0035 K4) | Setuju. Alternatifnya, setiap unggahan tampil sebagai penilaian terpisah, tetapi seri yang diunggah terpisah lalu tidak terlihat bersama | Ya | Setuju |

## 4. Aturan (business-rules.md 9A)

Parameter bertanda "usulan" ditinjau lagi dengan data uji coba G10 ([business-rules.md](../../business-rules.md) bagian 11 butir 14). Yang disetujui di G9 adalah definisi dan nilai awalnya.

| # | Butir | Usulan agent | Wajib | Keputusan |
| --- | --- | --- | --- | --- |
| G9-19 | BR-90 Unit seri dan lingkup; minimal 8 observasi | Setuju | Ya | Setuju |
| G9-20 | BR-91 Lonjakan: jendela 4, z robust > 3,5, dengan fallback MAD = 0 (Contoh 6) | Setuju | Ya | Setuju |
| G9-21 | BR-92 Pergeseran level: **satu titik** per seri, segmen minimal 4, ambang 3 × MAD (bagian 11 butir 13) | Setuju satu titik. Metode banyak titik (misalnya PELT) menambah dependensi dan bisa ditambah kemudian sebagai versi aturan baru | Ya | Setuju: satu titik per seri |
| G9-22 | BR-93 Pencilan antarwilayah: z robust > 3,5, minimal 5 wilayah | Setuju | Ya | Setuju |
| G9-23 | BR-94 Kesegaran, dengan alasan `frequency_unknown` dan `coverage_unconfirmed` (Contoh 7) | Setuju | Ya | Setuju |
| G9-24 | BR-95 dan BR-96 Tiga tingkat trust signal tanpa skor angka, selalu dengan alasan | Setuju | Ya | Setuju |
| G9-25 | BR-97 Determinisme dan jejak; hanya temuan yang disimpan | Setuju | Ya | Setuju |
| G9-26 | Nilai titik yang ditandai: disimpan bersama temuan, atau hanya skornya (bagian 11 butir 15) | **Hanya skor, periode, dan jenis.** Menyimpan nilai membuka jalan menyimpan seri sedikit demi sedikit (AC-6); pengguna melihat nilai di Terusan lewat tautan | Ya | Setuju: hanya jenis, periode, dan skor; nilai tidak disimpan |

## 5. Arsitektur dan kontrak

| # | Butir | Usulan agent | Wajib | Keputusan |
| --- | --- | --- | --- | --- |
| G9-27 | `AssessmentReport` terpisah dari `ScanReport` 1.0, dibekukan sebagai versi 1.0 saat G9 disetujui ([architecture.md](../../architecture.md) 6.6) | Setuju | Ya | Setuju |
| G9-28 | Modul `ceteris.terusan` (pembaca berkas, tanpa jaringan) dan `ceteris.timeseries` (architecture.md 4) | Setuju | Ya | Setuju |
| G9-29 | AC-13: modul penilaian deret waktu dan modul dampak tidak saling mengimpor, diuji di CI | Setuju | Ya | Setuju |
| G9-30 | Endpoint `/v1` baru (unggah ekspor, membaca, daftar per dataset) diajukan bersama revisi OpenAPI di Phase 18–20 | Setuju **prinsipnya**. Bentuk endpoint tetap butuh persetujuan terpisah (AC-10, AGENTS.md bagian 8) | Ya | Setuju |
| G9-38 | Nama field kontrak yang menyebut sumber: `terusan_signals` dan nilai `source.system = "terusan"` (ADR 0035 K5) | Ganti `terusan_signals` menjadi **`source_signals`** sebelum kontrak dibekukan, karena belum ada kode yang memakainya. `source.system` tetap, karena nilainya memang identitas sumber dan tidak tampil di UI | Ya | Setuju: `terusan_signals` diganti `source_signals`; `source.system` tetap |

## 6. Klaim

| # | Butir | Usulan agent | Wajib | Keputusan |
| --- | --- | --- | --- | --- |
| G9-31 | Klaim dikelompokkan per modul; KT-01–KT-04 untuk penilaian deret waktu, semuanya "belum boleh tampil" sampai G10 ([claims-register.md](../../claims-register.md) 1A) | Setuju | Ya | Setuju |
| G9-32 | Kata "terpercaya", "valid", atau "benar" tidak dipakai untuk tingkat trust signal | Setuju | Ya | Setuju |

## 7. Desain layar

Wireframe low-fi, angka ilustrasi, digambar dengan `docs/design/wireframes/build_wireframes.py` seperti layar 00–05 (ADR 0027). Teks layar netral sumber dan tidak menyebut Terusan (ADR 0035 K5, sudah **[K]**).

| Layar | Wireframe | Keadaan lain |
| --- | --- | --- |
| 07 Katalog dataset | [07-katalog-dataset](../exports/07-katalog-dataset.png) | [kosong](../exports/07-katalog-dataset--kosong.png), [390](../exports/07-katalog-dataset--390.png) |
| 08 Penilaian dataset | [08-penilaian-dataset](../exports/08-penilaian-dataset.png) | [390](../exports/08-penilaian-dataset--390.png) |
| 09 Unggah data seri | [09-unggah-data-seri](../exports/09-unggah-data-seri.png) | [galat-kolom](../exports/09-unggah-data-seri--galat-kolom.png), [390](../exports/09-unggah-data-seri--390.png) |

| # | Butir | Usulan agent | Wajib | Keputusan |
| --- | --- | --- | --- | --- |
| G9-33 | Sidebar dua grup "Scan" dan "Deret waktu"; Token API pindah ke menu akun ([ui-design.md](../ui-design.md) 4.9) | Setuju | Ya | Setuju |
| G9-34 | Layar 07, 08, dan 09 sesuai ui-design.md 4.10–4.12 dan wireframe di atas | Setuju | Ya | Setuju |
| G9-35 | Layar 08 **tanpa grafik seri** di versi pertama (AC-6) | Setuju. Grafik dirancang ulang hanya bila ada keputusan bahwa seri boleh ditampilkan tanpa disimpan | Ya | Setuju |
| G9-36 | Label dan ikon trust signal: "Perlu ditinjau" (`flag`), "Tanpa temuan" (`circle-minus`), "Tidak dinilai" (`circle-dashed`); tanpa warna merah | Setuju | Ya | Setuju |
| G9-37 | Komponen shadcn/ui baru yang dipasang saat layarnya dibangun: `input-group`, `pagination`, `accordion`, `calendar`, `checkbox` | Setuju. Kelimanya ada di registry `@shadcn` dan belum terpasang di `web/` | Ya | Setuju |

## 8. Yang tidak diputuskan di G9

- **Nilai parameter akhir BR-90–BR-95:** ditinjau dengan data uji coba G10 (bagian 11 butir 14).
- **Target ukuran keberhasilan:** ditetapkan setelah uji coba G10 (G9-03).
- **Adapter API Terusan:** lewat ADR baru setelah API Terusan terbit (ADR 0035 K2).
- **Ekspor seluruh dataset** lewat feed OData atau ekspor CSV dari Terusan: dibuka lagi bila ekspor per seri terlalu lambat di uji coba G10 (ADR 0035 K4).

## 9. Keputusan akhir

| | |
| --- | --- |
| Keputusan G9 | **Disetujui**: semua butir G9-01–G9-38 disetujui sesuai usulan agent |
| Tanggal | 09/12/2026 |
| Catatan | Pilihan eksplisit: BR-92 satu titik (G9-21); nilai titik tidak disimpan (G9-26); `terusan_signals` diganti `source_signals` (G9-38). Butir yang boleh ditunda (G9-08, G9-09) ikut disetujui. Keputusan sudah diterapkan ke dokumen tujuan; Phase 18 boleh dimulai |
