# Paket tinjauan G10: platform data intelligence (Sprint G)

- **Tanggal:** 10/12/2026
- **Status:** **[T] menunggu keputusan pemilik repo.** Agent tidak menandai G10 lulus. Syarat yang belum terpenuhi: verifikasi persona (G10-10). Uji ekspor nyata (G10-01) lulus untuk seri bulanan (S1) dan 34 seri provinsi (S2), dengan empat temuan baru (G10-25 s.d. G10-28); G10-26 dan G10-27 sudah diputuskan dan diterapkan. Butir bagian 4 lainnya diputuskan pemilik repo 11/12/2026; yang masih menunggu uji coba: G10-10, G10-19, G10-25, G10-28.
- **Gerbang:** G10, "Fitur yang lolos G9 berjalan end-to-end di lingkungan lokal: ekspor Terusan diunggah, dinilai, lalu ditampilkan. Klaim tiap modul sesuai register. Tinjauan Critic selesai. Pemilik repo menyetujui" ([execution-plan.md](../../execution-plan.md) G10); verifikasi persona dengan 2–5 pengguna ([ADR 0034](../../decisions/0034-discovery-ekosistem-phase-17.md) A4.1).
- **Cabang:** `feat/g10-gate` dari `main` 44ea967. Perubahan belum di-commit.

## Cara memakai paket ini

Isi kolom **Keputusan** dengan **Setuju**, **Tolak**, atau **Ubah: …**. Butir bertanda **wajib** harus diputuskan sebelum G10 lulus. Keputusan K-a–K-d sudah diambil pemilik repo 10/12/2026 dan tidak dibuka ulang di sini (bagian 2).

## 1. Syarat gerbang

| # | Syarat | Keadaan | Bukti | Wajib | Keputusan |
| --- | --- | --- | --- | --- | --- |
| G10-01 | Ekspor nyata diunggah, dinilai, dan ditampilkan secara lokal | **Lulus untuk S1 [F]** (10/12/2026). Delapan halaman "Export page" seri `USLTBONDNET42218` (dataset `swzg1g8k`, 390 observasi) diekspor lewat Chrome pengguna. Kolomnya cocok dengan K3.2 tanpa penyesuaian. CLI, layar 09 → 08 → 07, unggahan kedua (K-c), jalur penolakan, dan AC-6 diuji; rincian dan bukti di [g10/README.md](g10/README.md). S2 juga dijalankan: indikator migrasi netto 34 provinsi (dataset `mdc0h2fv`) dinilai dan BR-93 berjalan; percobaan pertama (indikator pengangguran) ditolak karena `unit` kosong (G10-26) | [g10/](g10/) | Ya | |
| G10-02 | Klaim sesuai register | KT-01–KT-04 tetap tertutup; layar 07–08 berlabel eksperimental; uji statis memastikan teks UI deret waktu tidak menyebut sistem sumber dan tidak memakai "terpercaya", "valid", "benar" | `web/e2e/static.spec.ts`; [claims-register.md](../../claims-register.md) 1A | Ya | |
| G10-03 | Tinjauan Critic | Selesai; empat temuan diperbaiki, satu ditunda (C-5), satu diterima sebagai batas uji (bagian 5) | Bagian 5 | Ya | |
| G10-10 | Verifikasi persona dengan 2–5 pengguna | **Belum dijalankan.** Panduan, formulir A2.1–A2.3, dan lembar tinjauan parameter disiapkan di [g10-uji-coba.md](g10-uji-coba.md). Narasumber belum ditentukan (A1.5) | — | Ya | |

## 2. Keputusan pemilik repo yang sudah diterapkan (10/12/2026)

| # | Keputusan | Diterapkan di |
| --- | --- | --- |
| K-a | `AssessmentReport` 1.1 dengan `parameters.shift_threshold` (non-merusak); laporan 1.0 tetap terbaca | `ceteris/timeseries.py`, `tests/contracts/assessment_report_1.1.schema.json`, `architecture.md` 6.6 |
| K-b | Jeda rilis dalam hari | `business-rules.md` BR-94 dan Contoh 7, `ui-design.md` 4.12 |
| K-c | "Terbaru per seri" = `data_as_of` terbaru, lalu waktu unggah | `server/ceteris_server/catalog.py`, ADR 0035 K4, `architecture.md` 6.4 |
| K-d | Pratinjau dibatasi 20 MB total, dengan pengecualian AC-6 | `settings.preview_max_bytes`, `assessments.py`, `architecture.md` bagian 7 AC-6 |

## 3. Temuan audit dan perbaikannya

Tiga audit baca-saja (domain, server, web) atas `main` 44ea967. Semua perbaikan di bawah sudah diuji (bagian 6).

| # | Temuan | Perbaikan | Uji |
| --- | --- | --- | --- |
| G10-04 | Alasan penolakan `invalid_value` mengutip isi sel, padahal AC-6 dan G9-26 melarang | Alasan hanya menyebut kode, berkas, baris, dan kolom. **Penyimpangan kecil:** `unknown_status` masih mengutip nilai kolom `status`, karena itu kode status, bukan nilai observasi | `tests/test_terusan.py`, `tests/test_server_phase20.py::test_g10_rejected_upload_stores_no_cell_value` |
| G10-06 | Hanya masukan kesegaran pertama yang hilang yang dilaporkan | Semua dilaporkan, urut `frequency_unknown`, `release_lag_unknown`, `coverage_unconfirmed`, `no_observations` (BR-96) | `tests/test_timeseries.py::test_br94_reports_every_missing_input` |
| G10-07 | Konflik `observation_id` yang sama dilaporkan berkali-kali (kunci React ganda di layar) | Dilaporkan sekali per ID. **Penyimpangan dari rencana:** pembandingan tetap atas seluruh baris, bukan hanya nilai dan status, agar perbedaan periode atau wilayah tidak lolos diam-diam | `tests/test_terusan.py::test_k3_2_conflict_is_reported_once_per_observation_id` |
| G10-08 | Katalog memilih "terbaru" menurut waktu unggah, sehingga unggahan susulan berisi data lama menimpa seri baru; `n_uploads` menghitung semua unggahan; nama dataset bisa diambil dari unggahan yang ditolak | K-c; `n_uploads` = unggahan yang menyumbang seri; nama hanya dari unggahan selesai; seri membawa `rule_version`, `parameters`, `first_period`, `last_period` | `tests/test_server_phase20.py` (uji `test_g10_*`) |
| G10-09 | Worker menghapus berkas di `finally`, sehingga job ulang RQ tidak bisa membaca berkasnya lagi | Berkas dihapus hanya setelah status akhir; galat tak terduga diulang selama `_retries_left()` > 0, lalu ditutup `failed` (`internal`) | `tests/test_server_g10.py` |
| G10-12 | ID dataset `.`, `..`, dan `unggah` diterima (yang terakhir menutupi halaman `/deret-waktu/unggah`); nama dataset menerima karakter kendali; pesan 413 menyebut sisa anggaran per berkas | 422 dengan `loc` ke isiannya; pesan 413 menyebut batas total | `tests/test_server_phase20.py` |
| G10-13 | Docstring AC-13 di `assessments.py` keliru; downgrade migrasi 0006 kehilangan data tanpa catatan; tidak ada indeks `status` | Docstring dikoreksi; catatan *lossy*; migrasi 0007 indeks `assessment.status` | `tests/test_server_g10.py::test_g10_migrations_0006_0007_upgrade_rows_and_downgrade` |
| G10-14 | Web: galat HTTP tampil sebagai "server tidak terjangkau"; layar 08 hilang seluruhnya bila daftar unggahan gagal; polling tanpa batas jeda dan tanpa pengumuman; formulir 09 kehilangan fokus saat pratinjau dimuat ulang atau setelah "Batal"; alert tidak tertaut ke isian; 503 menyebut "antrean scan"; tidak ada tampilan kartu di bawah 768 px; tanggal data bergeser oleh zona waktu; kalimat metode keempat salah arti; besar pergeseran dibulatkan seperti skor | Semua diperbaiki ([ui-design.md](../ui-design.md) 4.11, 4.12, 6.1) | `web/e2e/timeseries.spec.ts` (10 skenario baru), `web/e2e/a11y.spec.ts`, `web/e2e/static.spec.ts` |
| G10-15 | API tiruan e2e berbeda dari server (kesegaran tidak mengikuti isian, periode lonjakan di luar rentang seri, `source_url` selalu ada) | Disamakan dengan aturan server | Rangkaian e2e penuh |

## 4. Butir terbuka yang perlu keputusan

| # | Butir | Usulan agent | Wajib | Keputusan |
| --- | --- | --- | --- | --- |
| G10-05 | **Tafsir sebaran BR-92.** Teks BR-92 menulis 1,4826 × MAD residu di dalam segmen. Implementasi memakai penyebut BR-91, termasuk pengganti 1,2533 × rata-rata simpangan saat MAD = 0. Tafsir harfiah sudah dicoba: seri bolak-balik (1, 2, 1, 2, …) ikut ditandai pergeseran level, karena MAD = 0 tetapi median kedua segmen berbeda. Perbaikan itu dibatalkan; perilaku Phase 19 dipertahankan | Tetapkan tafsir implementasi (dengan pengganti BR-91) dan perbarui teks BR-92 | Ya |**Tafsir implementasi**, pemilik repo 11/12/2026: penyebut BR-91 dengan pengganti 1,2533 × rata-rata simpangan; teks BR-92 diperbarui |
| G10-16 | **Zona waktu tanggal penilaian** (BR-94 memakai "tanggal unggahan"). Server memakai tanggal UTC; unggahan antara 00.00 dan 07.00 WIB jatuh di tanggal sebelumnya | Tetapkan UTC dan tulis di BR-94; ubah hanya bila uji coba menunjukkan selisih yang berarti | Tidak |**Setuju (UTC)**, pemilik repo 11/12/2026; ditulis di BR-94 |
| G10-17 | **BR-93 dengan satuan campuran.** Aturan menyebut "tidak dinilai bila satuan antarwilayah berbeda"; implementasi mengelompokkan per satuan, sehingga wilayah dengan satuan mayoritas tetap dinilai | Tetapkan perilaku implementasi (dinilai per kelompok satuan, minimal 5 wilayah per kelompok) dan perbarui teks | Tidak |**Pertahankan kode**, pemilik repo 11/12/2026. Koreksi: usulan semula keliru menyebut implementasi mengelompokkan per satuan; kode melewati seluruh indikator bila satuan campuran (`test_br93_mixed_units_are_not_assessed`). Teks BR-93 dipertegas |
| G10-18 | **Sebaran antarwilayah nol** (semua wilayah bernilai sama kecuali satu). Implementasi memakai pengganti BR-91; bila itu juga nol, tidak dinilai | Setujui | Tidak |**Setuju**, pemilik repo 11/12/2026; ditulis di BR-93 |
| G10-19 | **Parameter usulan BR-90–BR-95** (bagian 11 butir 14) | Tetap usulan sampai uji coba; ditinjau dengan lembar di [g10-uji-coba.md](g10-uji-coba.md) bagian 5 | Tidak |**Tetap usulan sampai uji coba**, pemilik repo 11/12/2026 |
| G10-20 | **Klaim KT-01–KT-04** | Tetap tertutup. KT-01 dan KT-04 bisa diusulkan dibuka setelah G10-05 diputuskan dan G10-01 lulus; KT-03 menunggu ekspor nyata; KT-02 menunggu data uji coba | Ya |**Tetap tertutup**, pemilik repo 11/12/2026; ditinjau ulang setelah uji coba |
| G10-21 | **Performa katalog (NFR-2, p95 ≤ 300 ms).** Diukur lokal di SQLite: `GET /v1/source-datasets` median 222 ms dengan 1.000 unggahan selesai, dan 975 ms dengan 5.000; layar 08 14–22 ms. Katalog membaca semua laporan selesai setiap permintaan | Terima sebagai risiko untuk skala uji coba; tabel ringkasan per dataset baru diusulkan lewat ADR bila jumlah unggahan mendekati 1.000 | Tidak |**Diterima sebagai risiko**, pemilik repo 11/12/2026 |
| G10-22 | **Sinyal kualitas dari sumber (K3.4)** belum bisa diunggah karena kolom ekspornya belum diketahui | *Carry-forward* ke Sprint I | Tidak |**Carry-forward ke Sprint I**, pemilik repo 11/12/2026 |
| G10-23 | **Ekspor per seri praktis?** (ADR 0035 K4 opsi b/c) | Data S1: satu seri bulanan 32 tahun = 8 halaman, kurang dari 1 menit. Dataset yang sama memuat 704 seri (sekitar 306.798 observasi, kira-kira 6.100 halaman), jadi ekspor satu dataset utuh lewat "Export page" tidak praktis. Usulan: uji coba memakai seri pilihan, dan kebutuhan ekspor massal (opsi b/c) dibawa ke Sprint I | Tidak |**Carry-forward ke Sprint I**, pemilik repo 11/12/2026; uji coba memakai seri pilihan |
| G10-24 | **Label `tanpa_temuan` padahal ada temuan lama.** Di S1, seri bertingkat `tanpa_temuan` menampilkan 60 di kolom Temuan karena semua temuannya di luar 8 periode terbaru (BR-95). Pengguna bisa membacanya sebagai pertentangan | Ganti label tampilan menjadi "Tanpa temuan terbaru" dan judul kolom menjadi "Temuan (seluruh seri)"; kode `tanpa_temuan` tetap. Butuh persetujuan karena menyentuh teks BR-95 dan katalog UI 6.1 | Tidak |**Ubah teks**, pemilik repo 11/12/2026. Diterapkan: "Tanpa temuan terbaru" dan kolom "Temuan (seluruh seri)"; kode `tanpa_temuan` dan kontrak tetap |
| G10-25 | **Laju temuan lonjakan tinggi pada seri arus bersih yang volatil.** Di S1, 60 dari 390 observasi (15%) ditandai lonjakan dengan *w* = 4 dan ambang 3,5 | Bahan G10-19: tinjau *w* dan ambang dengan seri uji coba sebelum KT-01 dibuka | Tidak |**Bahan G10-19**, pemilik repo 11/12/2026 |
| G10-26 | **Kolom `unit` kosong di ekspor sumber.** Indikator pengangguran terbuka BPS tingkat provinsi (`dockhyhh`) diekspor dengan `unit` kosong di semua 314 baris, sehingga BR-90 menolak seluruh unggahan. Indikator lain di dataset yang sama (`uyrjok2e`) bersatuan. Belum diketahui berapa banyak indikator yang begitu. Pesan penolakan juga mengulang alasan yang sama per baris | Pilihan: (a) tetap tolak, dan alasan dikelompokkan per kolom ("`unit` kosong di 314 baris"); (b) terima `unit` kosong sebagai satu satuan "tanpa satuan" dalam kunci seri, dengan alasan di laporan. Menyentuh BR-90 dan K3.2, jadi butuh keputusan. Usulan agent: (b) bersama perbaikan pesan (a) | Ya |**(b)**, pemilik repo 10/12/2026. Diterapkan: `unit` kosong diterima dengan sinyal `unit_missing`, BR-93 dilewati, pesan `empty_cell` diringkas per kolom. Ekspor yang tadinya ditolak kini dinilai ([g10/README.md](g10/README.md)) |
| G10-27 | **Frekuensi lima tahunan terbaca tahunan.** Data sensus/SUPAS (1971, 1980, 1985, …, 2015) punya `period` berbentuk tahun, sehingga BR-94 menganggapnya tahunan. Akibatnya semua seri `terlambat` 9 periode, celah antartahun tidak dihitung kosong, dan lonjakan serta pergeseran level membandingkan titik berjarak 5–9 tahun. Isian frekuensi pengunggah hanya berlaku bila frekuensi tidak terbaca dan tidak punya pilihan lima tahunan | Pilihan: kenali jarak antarperiode yang tetap (misalnya selalu 5 tahun) sebagai frekuensi tersendiri, atau izinkan pengunggah menimpa frekuensi. Menyentuh BR-94, jadi butuh keputusan | Ya |**Kenali jarak tetap**, pemilik repo 10/12/2026; aturan deteksi "3 jarak terakhir" dan kontrak 1.2 dengan `period_step` disetujui. Diterapkan (`ts-0.2`): 32 dari 34 seri migrasi terbaca "tiap 5 tahun" dan terlambat 1 periode (2020); Aceh (tanpa 2005) dan satu provinsi berobservasi tunggal tetap per tahun ([g10/README.md](g10/README.md)) |
| G10-28 | **BR-93 pada angka absolut.** Pada migrasi netto (satuan orang), 3–7 dari 26–34 provinsi ditandai pencilan di setiap periode karena ukuran provinsi berbeda jauh, bukan karena data salah | Bahan G10-19: batasi BR-93 ke satuan rasio atau persen, atau biarkan dengan catatan di kalimat metode. Diputuskan sebelum KT-02 dibuka | Tidak |**Tunda ke uji coba**, pemilik repo 11/12/2026; diputuskan bersama G10-19 sebelum KT-02 dibuka; dicatat [T] di BR-93 |

## 5. Tinjauan Critic

Tinjauan independen oleh subagent peninjau kode atas diff cabang, tanpa diberi kesimpulan agent. Temuan dan tindak lanjutnya:

| # | Temuan Critic | Tindak lanjut |
| --- | --- | --- |
| C-1 | Laporan 1.0 yang tersimpan tersaji dengan `shift_threshold` 3,0 yang tidak pernah dicatat, sehingga tidak sesuai skema 1.0 dan menyatakan parameter tanpa bukti | **Diperbaiki.** Field opsional; diisi worker 1.1, tidak diserialisasi bila kosong. Uji `test_g10_stored_1_0_reports_are_served_without_an_invented_threshold` dan `test_contract_1_0_reports_still_validate` |
| C-2 | Polling layar 08 berhenti diam-diam pada 4xx, sehingga spinner tampil terus | **Diperbaiki.** Polling berhenti dan memuat ulang data server sekali |
| C-3 | API tiruan memeriksa berkas sebelum isian (server sebaliknya), tidak menolak karakter kendali dan panjang isian, dan mengurutkan seri hanya menurut tingkat | **Diperbaiki.** Urutan, validasi, dan urutan seri disamakan. Seri tiruan tetap tiga seri tetap, jadi penggabungan lintas unggahan hanya diuji di uji server |
| C-4 | Heading rincian seri melompat dari h2 ke h4 | **Diperbaiki** (h3) |
| C-5 | Galat S3 sementara dibungkus `ObjectStoreError` dan langsung menutup penilaian `snapshot` tanpa coba ulang | **Tidak diubah [T].** Perilaku ini sama dengan jalur scan (`worker.py`); mengubahnya menyentuh kedua jalur. Usulan: tangani bersama di Sprint J |
| C-6 | Uji coba ulang menambal `_read_and_store` utuh, tidak meniru galat tulis basis data di dalamnya | Diterima sebagai batas uji. Kasus penilaian ditutup *reaper* saat job ulang tertunda aman: job ulang berhenti pada status `failed` |

Peninjau tidak menjalankan uji dan tidak membaca diff `terusan.py`, `timeseries.py`, dan dokumen; bagian itu dicakup uji di bagian 6.

## 6. Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `uv run ruff check .`, `ruff format --check .` | Lulus |
| `uv run mypy` | Lulus (44 berkas) |
| `uv run pytest -q` (penuh) | 419 lulus, 2 *deselected* |
| `pnpm typecheck`, `pnpm lint` | Lulus |
| `pnpm test:e2e` (build produksi, axe terang dan gelap) | 144 uji lulus |
| Uji lokal dengan ekspor nyata | S1 dan S2 lulus (G10-01, [g10/README.md](g10/README.md)) |

## 7. Keputusan akhir

| | |
| --- | --- |
| Keputusan G10 | |
| Tanggal | |
| Catatan | |
