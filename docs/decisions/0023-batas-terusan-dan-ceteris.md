# ADR 0023: Batas tanggung jawab Terusan (data lake) dan Ceteris (data intelligence)

- **Status:** **Diterima dengan koreksi** oleh pemilik repo 04/12/2026. Tabel K1 ditulis ulang setelah observasi portal Terusan dengan login; K5 ditambahkan. Jalur baca, identitas akses (K2), W-1, dan W-2 diputuskan 04/12/2026 oleh pemilik repo, yang juga memutuskan untuk Terusan (ADR 0022 K3).
- **Tanggal:** 17/11/2026 (diusulkan); 04/12/2026 (diterima)
- **Rilis terdampak:** belum ditetapkan. Penempatan di roadmap diusulkan di [ADR 0025](0025-register-penyesuaian-dan-pertanyaan-terbuka.md).
- **Rujukan:**
  - [architecture.md](../architecture.md) bagian 2, 7 (AC-6, AC-7), dan 9;
  - [business-rules.md](../business-rules.md) BR-64, BR-70, BR-71;
  - [product.md](../product.md) F-L10;
  - halaman publik Terusan: [About](https://terusan.csis.or.id/about), [Running it](https://terusan.csis.or.id/docs/running-it), [Excel dan Power BI (OData)](https://terusan.csis.or.id/docs/excel-odata), [Docker](https://terusan.csis.or.id/docs/docker).
- **ADR terkait:** [ADR 0022](0022-identitas-platform-dan-empat-domain.md) (identitas), [ADR 0024](0024-batasan-riset-sebagai-batasan-modul.md) (batas modul), [ADR 0025](0025-register-penyesuaian-dan-pertanyaan-terbuka.md) (penyesuaian).

## Konteks

### Terusan, menurut halaman publiknya **[F]**

- Dibaca 17/11/2026, hanya bagian yang bisa diakses **tanpa login**. Katalog, volume data, dan API di balik login **belum diperiksa**.
- **Peran:** gudang data riset berisi data publik Indonesia yang heterogen: statistik, dokumen, regulasi, berita, PDF, dan spreadsheet. Data dikumpulkan, dilestarikan, dinormalisasi, dan disajikan bersama provenance-nya.
- **Lapisan:**
  - RAW: berkas asli, tidak diubah, dan di-hash;
  - Bronze: baris yang bisa dibaca mesin;
  - Silver: observasi bertipe (indikator, periode, wilayah, nilai, satuan), dimensi, dan katalog dokumen.
- **Penyimpanan:** lake Parquet yang dikueri DuckDB, dengan katalog di PostgreSQL.
- **Akses:**
  - API JSON di `/v1` dan feed OData v4 di `/v1/odata`, memakai token API milik pengguna;
  - login wajib secara default (`AUTH_REQUIRED=true`);
  - visualisasi diserahkan ke alat lain (Power BI, Superset, Metabase, Jupyter, R).
- **Prinsip:**
  - setiap angka membawa dokumen sumber dan run pipeline yang menghasilkannya;
  - tidak ada yang diketik ulang manual dan tidak ada koreksi diam-diam;
  - nilai lama tetap tersimpan saat lembaga merevisi angka.
- **Fungsi kualitas yang sudah dikerjakan Terusan:**
  - deduplikasi seri antar-sumber berdasarkan kesamaan angka;
  - pencatatan celah sumber;
  - satu rencana modul yang menyebut validasi nilai dan karantina anomali saat ingest.

### Terusan, menurut observasi portal dengan login (04/12/2026) **[F]**

Diamati lewat portal dengan akun berperan admin, hanya dengan membaca. Angka dibulatkan dan berlaku pada tanggal pengamatan.

- **Skala:** sekitar 72 juta baris di dua lapisan (Silver sekitar 40 juta, Bronze sekitar 32 juta); sekitar 18 juta angka dalam sekitar 6.900 seri; 98 dataset; 140 sumber (78 lewat API, 31 hasil scraping, 18 unduhan massal, 13 manual), 112 di antaranya berjadwal.
- **Bentuk data:**
  - Silver berisi observasi indikator × periode × wilayah. Resolusinya harian 56%, bulanan 25%, tahunan 15%.
  - Regulasi dan dokumen tersimpan sebagai katalog dan potongan teks.
  - Rekaman tingkat kejadian (misalnya insiden kekerasan kolektif dan insiden dari pemantauan berita) sengaja **tetap di Bronze** dan tidak dinormalisasi menjadi observasi.
  - 50 dataset di halaman pertama katalog semuanya deret waktu agregat. **Tidak ditemukan data tabular berlabel** yang memenuhi syarat modul dampak (BR-11). 48 dataset sisanya dan rekaman Bronze belum diperiksa.
- **Penilaian kualitas yang sudah dikerjakan Terusan** (menu Data Governance):
  - *Data Quality:* angka yang tercetak sebagai penanda alih-alih nilai (sekitar 2,0% angka), wilayah yang tidak terpetakan (sekitar 0,2%), dan seri yang digantikan sumber lain (89 seri) beserta persentase kecocokan antar-sumber pada periode yang sama.
  - *Classifications:* cakupan kosakata per kolom; contohnya kategori indikator belum terisi di semua seri, satuan kosong di sekitar 17% angka, dan istilah dengan ejaan ganda.
  - *Schemas*, *Lineage* (Silver → Bronze → RAW → sumber, beserta pipeline tiap langkah), dan *Versions* (versi parser, dokumen yang dibaca parser lama, alamat yang menyajikan lebih dari satu isi, dan revisi angka).
  - Halaman seri punya bagian *Analytics*: angka terakhir, perubahan dari waktu ke waktu, dan celah periode (celah dihitung sebagai celah, bukan nol).
- **Analisis dan insight yang sudah ada di Terusan:**
  - *Assistant* berbasis LLM untuk mencari data di katalog, dengan peringatan bahwa jawabannya bisa keliru.
  - *Portal* berisi dashboard, artikel, dan analisis yang ditulis dalam kode (misalnya korelasi antarprovinsi).
  - Halaman "Report a problem" dengan daftar masalah diketahui dan yang sudah diperbaiki. Perbaikan masuk ke pipeline, bukan ke tabel.
- **Akses:**
  - API tanpa sesi menjawab 401, jadi login wajib.
  - Peran: admin, researcher, guest. Semua akun yang bisa masuk melihat isi gudang yang sama.
  - Token API (`Bearer trs_…`) kedaluwarsa dalam 90 hari secara default (paling lama satu tahun), hanya membaca sesuai akunnya, dan tidak bisa mengelola akun.
  - Masuk juga bisa lewat Microsoft 365.
  - Data bertanda akses *Internal*.
  - Tidak ditemukan dokumen OpenAPI (`/v1/openapi.json` menjawab 404).
- **Teknologi:** pipeline dalam Python dengan `uv`, API dalam Go, lake Parquet yang dibaca DuckDB, basis data aplikasi Postgres, dan cache Redis. Dokumentasi Terusan menyebut pembacaan langsung lewat DuckDB, Python, atau R sebagai jalur baca yang didukung.

**Akibat bagi ADR ini [F]:** tabel K1 versi 17/11/2026 menulis bahwa Terusan tidak melakukan profiling dan penilaian kualitas. Observasi di atas menunjukkan sebaliknya untuk kualitas **struktural**: kelengkapan, pemetaan wilayah, kosakata, duplikasi, lineage, dan revisi.

### Ceteris, menurut repository **[F]**

- Akses ke sumber data read-only (AC-7). Ceteris tidak menulis ke data sumber dan tidak memperbaiki diam-diam (BR-70).
- API, antrian, dan metadata store tidak menyimpan data mentah; perhitungan terjadi di worker (AC-6).
- Konektor warehouse/lake direncanakan generik (BigQuery, Snowflake, Postgres, S3/Parquet) di R3 (F-L10, `architecture.md` bagian 2 dan 9). Terusan tidak disebut.
- Input yang ada sekarang hanya CSV atau Parquet (`ceteris/scan.py`, `read_table`) dan unggahan lewat `POST /v1/scans`.
- Satu-satunya modul penilaian yang sudah jadi adalah mesin dampak mode *learned*. Modul ini butuh tabel tabular dengan kolom target klasifikasi 2–20 kelas (BR-11).

## Keputusan

### K1. Pembagian tanggung jawab: Ceteris di atas sinyal Terusan **[K, pemilik repo 04/12/2026]**

Prinsip: Terusan memiliki kualitas **struktural**. Ceteris membaca sinyal itu tanpa menghitungnya ulang, lalu menambah penilaian yang belum ada di Terusan.

| Fungsi | Terusan | Ceteris | Catatan |
| --- | --- | --- | --- |
| Mengambil data dari sumber | **Ya** | Tidak | — |
| Menyimpan berkas asli dan provenance | **Ya** | Tidak | Prinsip RAW Terusan |
| Normalisasi dan katalog | **Ya** | Tidak | Draft-0 Ceteris juga menyatakan Ceteris bukan storage atau catalog |
| Menyajikan data ke alat analisis | **Ya** | Tidak | API `/v1`, OData, pembacaan langsung |
| Kualitas struktural: kelengkapan nilai, pemetaan wilayah, kosakata dan satuan, deduplikasi antar-sumber, lineage, versi parser, revisi angka | **Ya** (sudah berjalan, menu Data Governance) | Membaca sinyalnya | Ceteris tidak menghitung ulang; sinyal Terusan menjadi masukan penilaiannya |
| Celah periode per seri | **Ya** (halaman Analytics seri) | Membaca sinyalnya | — |
| Anomali nilai: lonjakan, pergeseran level, pencilan antarwilayah | **Ya**, saat ingest (rencana, W-1) | **Ya**, setelah data tersimpan | Belum berjalan di Terusan **[F, observasi 04/12/2026]**; dua detektor diterima (W-1) |
| Kesegaran terhadap frekuensi seri (data terlambat dari jadwalnya) | Tidak | **Ya** | Terusan mencatat jadwal sumber; penilaian keterlambatan per seri belum ditemukan |
| Trust signal per dataset atau seri | Tidak | **Ya** | Menggabungkan sinyal Terusan dan penilaian Ceteris |
| Estimasi dampak (ΔAUC, metrik) | Tidak | **Ya** | Modul yang sudah ada; hanya untuk data tabular yang memenuhi syaratnya (K4) |
| Analisis dan insight | **Ya** (Portal, Assistant) | **Ya**, dibatasi K5 | ADR 0022 K5 |
| Memperbaiki data | **Tidak keduanya** | **Tidak keduanya** | Terusan memperbaiki lewat pipeline, bukan tabel; Ceteris source-faithful (BR-70) |

Koreksi 04/12/2026: versi 17/11/2026 menulis bahwa Terusan tidak melakukan profiling dan penilaian kualitas. Itu keliru untuk kualitas struktural (lihat bagian Konteks).

**Wilayah yang semula abu-abu** (diputuskan pemilik repo 04/12/2026):
- **W-1. Keduanya mendeteksi anomali [K].**
  - Pipeline Terusan tetap menjalankan rencana modul validasi nilai dan karantina anomali saat ingest, termasuk validasi keras (gagal parse, tipe, tanggal mustahil, kunci ganda).
  - Ceteris menilai anomali nilai lagi setelah data tersimpan, sebagai saran yang tidak memblokir ingest.
  - Ceteris tidak menjadi rule engine dan tidak dipanggil pipeline Terusan (menjawab ADR 0025 P-02).
  - Risiko yang diterima: dua detektor bisa memberi hasil berbeda untuk seri yang sama. **[T]** Cara Ceteris memperlakukan hasil karantina Terusan (dibaca sebagai sinyal, ditampilkan berdampingan, atau diabaikan) diputuskan saat modul anomali dirancang (ADR 0025 A-05).
- **W-2. Hasil penilaian hanya di Ceteris [K].**
  - Hasil disimpan di metadata store Ceteris dan hanya tampil lewat UI dan API Ceteris.
  - Tidak ada tampilan, atribut katalog, atau dataset hasil Ceteris di Terusan. Pengguna Terusan membuka Ceteris untuk melihat penilaian (menjawab ADR 0025 P-05).

### K2. Arah aliran data **[K]**

```text
Sumber (lembaga, API, berita)
        │
   TERUSAN   ambil → RAW → Bronze → Silver → katalog
        │    /v1  (read-only, token; satu dataset per penilaian)
        ▼
   CETERIS   profil → penilaian → anomali → dampak → trust signal
        │
Konsumen (peneliti, dashboard, model ML)      hasil hanya di Ceteris (W-2)
```

- **[K, sudah berlaku lewat BR-70 dan AC-7]** Ceteris hanya membaca dari Terusan dan tidak pernah menulis ke lake, katalog, atau berkas asli Terusan.
- **[K, pemilik repo 04/12/2026] Jalur baca: API `/v1` Terusan dengan token.** Akses, audit, dan peran Terusan tetap berlaku (AC-7, NFR-5).
  - Terusan menerbitkan dokumen OpenAPI untuk endpoint yang dibaca Ceteris. Dokumen itu menjadi kontrak adapter dan diuji dengan contract test di sisi Ceteris.
  - Unit baca: **satu penilaian = satu dataset Terusan**, dibaca bertahap seri demi seri agar memori worker terbatas. Rata-rata sekitar 2.600 angka per seri (observasi 04/12/2026).
  - Data yang dibaca tidak disimpan setelah penilaian selesai (K3).
  - OData tidak dipakai, karena halaman 5.000 baris memperlambat pembacaan dataset besar. Pembacaan langsung lake Parquet lewat DuckDB hanya dipertimbangkan bila NFR volume tidak terpenuhi lewat API, dan butuh ADR baru.
- **[K, pemilik repo 04/12/2026] Identitas akses: satu akun layanan Terusan khusus Ceteris, read-only.**
  - Semua akun Terusan melihat isi gudang yang sama (observasi 04/12/2026), jadi token per pengguna tidak membatasi akses lebih jauh.
  - Token akun layanan disimpan sebagai secret di server Ceteris. Token tidak pernah masuk log, `ScanReport`, respons API, atau UI (NFR-5).
  - Audit Terusan mencatat akun layanan; audit Ceteris mencatat pengguna Ceteris yang meminta penilaian. Keduanya bisa ditautkan lewat waktu dan dataset.
  - Masa berlaku token 90 hari (default Terusan), dirotasi manual oleh admin sebelum kedaluwarsa.
  - Ceteris memperingatkan admin saat token mendekati kedaluwarsa. Bila Terusan menolak token (401), penilaian gagal dengan pesan yang jelas; tidak ada penilaian yang diam-diam dilewati.

### K3. Ceteris tidak memegang salinan lake **[K, konsekuensi AC-6 dan peran storage di K1]**

- Ceteris tidak membuat cermin permanen data Terusan.
- Data yang dibaca untuk satu penilaian mengikuti aturan penyimpanan dan retensi worker yang sudah ada (AC-6, NFR-7).

### K4. Klaim pada data Terusan mengikuti bukti **[K, konsekuensi BR-64]**

- Mesin dampak mode *learned* divalidasi pada korpus OpenML tabular klasifikasi.
- Ceteris tidak menampilkan estimasi ΔAUC atau klaim akurasi untuk data Terusan yang tidak memenuhi syarat modul itu, karena buktinya tidak ada (BR-64).
- Data Terusan berbentuk observasi deret waktu dan dokumen. Penilaian untuk bentuk ini butuh modul baru, dan modul itu baru dirancang setelah discovery (ADR 0024 K3, ADR 0025 P-01 dan P-02).

### K5. Insight Ceteris bertumpu pada penilaiannya sendiri **[K, pemilik repo 04/12/2026]**

- Setiap insight Ceteris berangkat dari hasil penilaian Ceteris: kualitas, anomali, kesegaran, trust signal, atau dampak. Contoh: "seri ini melonjak 40% pada periode terakhir dan sumbernya terlambat dua periode" (ilustrasi).
- Analisis tematik murni, misalnya korelasi antarindikator atau antarprovinsi, tetap di Portal Terusan.
- Aturan ini mencegah Ceteris menduplikasi Portal dan Assistant Terusan, sementara cakupan insight tetap luas (ADR 0022 K5).

## Konsekuensi

- Konteks di `architecture.md` bagian 2 dan integrasi di bagian 9 perlu menyebut Terusan sebagai sumber data utama ekosistem (ADR 0025 A-04).
- F-L10, yang sekarang konektor generik di R3, perlu ditinjau: konektor Terusan bisa menjadi konektor pertama dan dijadwalkan lebih awal (ADR 0025 A-07).
- Terusan perlu menerbitkan dokumen OpenAPI untuk endpoint yang dibaca Ceteris (K2). Pekerjaan ini ada di repository Terusan, bukan di repository ini.
- Terusan perlu membuat akun layanan read-only untuk Ceteris (K2).
- Rencana modul karantina anomali di pipeline Terusan tetap berjalan (W-1). Pekerjaan ini ada di repository Terusan.
- Calon modul Ceteris pertama untuk data Terusan adalah anomali nilai dan kesegaran deret waktu (ADR 0025 A-05). Kesegaran belum dikerjakan Terusan; anomali nilai dikerjakan keduanya dengan tujuan berbeda (W-1).
- Karena hasil hanya di Ceteris (W-2), web UI Ceteris kelak perlu tampilan per dataset Terusan. Persona dan waktunya menunggu ADR 0025 P-01.

## Alternatif yang ditolak

- **Ceteris menyalin lake Terusan ke penyimpanannya sendiri.** Menggandakan fungsi storage, bertentangan dengan K1 dan AC-6, dan memutus provenance.
- **Ceteris menulis koreksi ke Terusan.** Bertentangan dengan BR-70 dan dengan prinsip Terusan yang tidak mengoreksi diam-diam.
- **Terusan membangun trust signal dan estimasi dampak sendiri.** Bertentangan dengan pembagian peran di ADR 0022 K1.
- **Hanya satu pihak yang mendeteksi anomali** (W-1, ditolak 04/12/2026). Pemilik repo memilih tetap menjalankan karantina saat ingest di Terusan dan penilaian setelah tersimpan di Ceteris.
- **Ceteris menjadi rule engine pipeline Terusan** (W-1). Menjadikan Ceteris bagian kritis pipeline dan bertentangan dengan Draft-0.
- **Terusan menampilkan atau meng-ingest hasil Ceteris** (W-2, ditolak 04/12/2026). Pemilik repo memilih jalur paling sederhana: hasil hanya di Ceteris.
- **Ceteris menghitung ulang kualitas struktural** (alternatif yang ditolak 04/12/2026). Menggandakan menu Data Governance Terusan dan berisiko memberi angka yang berbeda untuk hal yang sama.
