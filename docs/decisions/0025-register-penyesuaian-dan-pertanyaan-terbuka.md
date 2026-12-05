# ADR 0025: Register penyesuaian dan pertanyaan terbuka arah platform

- **Status:** **Diterima dengan koreksi** oleh pemilik repo 04/12/2026 (tahap 0 selesai). Register ini mencatat penyesuaian yang **belum dikerjakan**. Tidak ada dokumen, kode, atau roadmap di luar ADR yang diubah oleh ADR 0022–0025.
- **Tanggal:** 17/11/2026 (diusulkan); 04/12/2026 (diterima, register disesuaikan dengan observasi portal Terusan)
- **Rilis terdampak:** dokumen produk, arsitektur, aturan agent, dan roadmap setelah G5
- **Rujukan:** [product.md](../product.md); [architecture.md](../architecture.md); [execution-plan.md](../execution-plan.md); [backlog/r1.md](../backlog/r1.md); [claims-register.md](../claims-register.md); [AGENTS.md](../../AGENTS.md); [ADR 0016](0016-paket-keputusan-pra-r1.md) K7
- **ADR terkait:** [ADR 0022](0022-identitas-platform-dan-empat-domain.md) (identitas dan matriks), [ADR 0023](0023-batas-terusan-dan-ceteris.md) (batas Terusan–Ceteris), [ADR 0024](0024-batasan-riset-sebagai-batasan-modul.md) (tingkat batasan)

## Konteks

- ADR 0022–0024 menetapkan identitas platform, batas ekosistem, dan tingkat batasan.
- Agar arah pengembangan tetap selaras, perubahan yang mengikutinya perlu dicatat di satu tempat, lengkap dengan:
  - urutan pengerjaannya;
  - pertanyaan yang harus dijawab lebih dulu.
- Banyak penyesuaian bergantung pada informasi yang **belum ada di repository** (lihat P-01 sampai P-11). Penyesuaian itu tidak boleh dikerjakan berdasarkan dugaan.

## Keputusan

### K1. Register ini sumber tunggal **[K, pemilik repo 04/12/2026]**

- Penyesuaian arah platform dicatat dan dilacak di sini.
- Penyesuaian yang selesai ditandai dengan tanggal dan commit.
- Pertanyaan yang terjawab dipindah ke ADR baru sebagai **[K]**. Pengecualian: jawaban yang diberikan saat ADR 0022–0025 diterima (P-02, P-04, P-05, P-06, P-07, P-10, dan sebagian P-08) dicatat langsung di register ini, bertanggal 04/12/2026.

### K2. Urutan pengerjaan **[K, pemilik repo 04/12/2026]**

```text
Tahap 0  Persetujuan ADR 0022–0025 oleh pemilik repo          ✔ 04/12/2026
   │
Tahap 1  Tanpa menunggu discovery:   A-06 · A-03 · A-09 · A-11 · A-02 · A-04   ✔ 05/12/2026   (A-08 ✔ 04/12/2026)
   │
Tahap 2  Discovery ekosistem:        P-01 · P-03 · sisa P-08   (pemilik repo)
   │
Tahap 3  Setelah discovery:          A-01 · A-05 · A-07 · A-10
```

Riset (R0, epoch 1) berjalan sejajar dan tidak bergantung pada tahap mana pun di atas (ADR 0022 K2).

## Register penyesuaian

Status: A-08 diputuskan 04/12/2026. A-02, A-03, A-04, A-06, A-09, dan A-11 **selesai 05/12/2026** (branch `docs/platform-direction-stage-1`). Butir lain **belum dikerjakan**. Kolom "Butuh" berisi pertanyaan terbuka yang harus dijawab lebih dulu.

| ID | Domain | Dokumen atau area | Penyesuaian | Dasar | Butuh | Tahap |
| --- | --- | --- | --- | --- | --- | --- |
| A-01 | Produk | `product.md` 1, 2 | Visi menyatakan identitas platform data intelligence dan hubungannya dengan Terusan. Persona ekosistem ditambahkan **setelah** diverifikasi | ADR 0022 K1 | P-01 | 3 |
| A-02 | Produk | `product.md` 3 | Aturan scope dua tingkat; daftar di luar scope dipisah per tingkat; lapisan produk (3.2) ditinjau untuk kapabilitas penilaian di luar dampak | ADR 0024 K2, K3 | — | 1 ✔ 05/12/2026 |
| A-03 | Produk | `domain/glossary.md` | Tambah istilah *data intelligence* (definisi kerja ADR 0022 K4), *Terusan*, *data lake*, *modul*, *kualitas struktural*, *sinyal kualitas*; sesuaikan entri *data quality intelligence* | ADR 0022 K4, ADR 0023 K1 | — | 1 ✔ 05/12/2026 |
| A-04 | Platform | `architecture.md` 2, 9 | Terusan masuk konteks dan tabel integrasi sebagai sumber read-only yang juga menyediakan sinyal kualitas struktural; batas tanggung jawab dan wilayah abu-abu dirujuk ke ADR 0023 | ADR 0023 K1–K3 | — | 1 ✔ 05/12/2026 |
| A-05 | Produk dan platform | `product.md` 4 (feature index) | Calon fitur, **belum diberi ID**: adapter Terusan yang membaca data dan sinyal Data Governance; anomali nilai deret waktu (lonjakan, pergeseran level, pencilan antarwilayah); kesegaran terhadap frekuensi seri; trust signal per dataset atau seri. Celah periode, revisi, dan kualitas struktural **tidak** termasuk karena sudah dikerjakan Terusan (ADR 0023 K1, koreksi 04/12/2026). Diberi ID `F-L..` hanya bila lolos discovery dan aturan scope platform | ADR 0023 K1, K2, K4, ADR 0024 K3 | P-01, P-02 | 3 |
| A-06 | Aturan agent | `AGENTS.md` 1, 3; `business-rules.md` | Definisi proyek di bagian 1 diselaraskan; aturan bagian 3 dikelompokkan per tingkat; kolom atau penanda tingkat (platform, modul, riset) ditambahkan per BR; teks BR-07 dibatasi ke modul dampak | ADR 0024 K1 | — | 1 ✔ 05/12/2026 |
| A-07 | Roadmap | `product.md` 5; `execution-plan.md` | Jalur ekosistem dimasukkan ke roadmap. Posisi F-L10 (konektor, sekarang R3) ditinjau untuk Terusan. Rencana eksekusi setelah G7 ditulis | ADR 0023 Konsekuensi | P-01, P-03 | 3 |
| A-08 | Roadmap | `execution-plan.md` Phase 10–11 | **Diputuskan 04/12/2026 [K]:** Phase 10–11 dijalankan untuk persona P1 seperti rencana. Alasan: modul yang ada butuh data tabular berlabel, dan data itu tidak ditemukan di Silver Terusan (P-08), jadi persona ekosistem belum bisa dilayani modul sekarang. `execution-plan.md` tidak perlu diubah. Phase 9 (dokumen) dan G6 tidak terdampak | ADR 0022, matriks baris "Persona web UI" | — | 1 ✔ |
| A-09 | Produk | `backlog/r1.md`; ADR 0016 K7 | **[F]** Draf Long-MVP ada di dokumen perencanaan awal (tab "Draft-1-Long-MVP"), padahal ADR 0016 K7 mencatatnya tidak tersedia. Bandingkan dengan backlog rekonstruksi dan catat perbedaannya sebagai revisi bertanggal, sesuai aturan K7 sendiri | ADR 0016 K7 | P-11 | 1 ✔ 05/12/2026 |
| A-10 | Riset dan produk | `claims-register.md` | Tambahkan catatan bahwa klaim dikelompokkan per modul. Klaim mode *learned* tidak berlaku untuk modul lain atau data Terusan | ADR 0023 K4, ADR 0024 K4 | — | 3 |
| A-11 | Aturan agent | `AGENTS.md` 3 | Tambahkan aturan: Ceteris tidak menghitung ulang kualitas struktural yang sudah dinilai Terusan, dan insight Ceteris bertumpu pada penilaiannya sendiri. Ditambahkan 04/12/2026 | ADR 0023 K1, K5 | — | 1 ✔ 05/12/2026 |

## Pertanyaan terbuka

| ID | Pertanyaan **[T]** | Kenapa penting | Siapa yang bisa menjawab | Yang sudah diketahui **[F]** |
| --- | --- | --- | --- | --- |
| P-01 | Siapa pengguna Terusan yang akan memakai Ceteris, dan keputusan apa yang mereka ambil dari hasil penilaian? | Persona, fitur, dan UI bergantung padanya | Pemilik repo, pengguna Terusan | Terusan ditujukan untuk riset kebijakan dan analisis; visualisasi diserahkan ke alat lain ([About](https://terusan.csis.or.id/about)). Peran akun Terusan: admin, researcher, guest (observasi 04/12/2026) |
| P-02 | Apakah Ceteris juga menggantikan rule engine pipeline (validasi saat ingest)? | Menentukan scope platform (A-02) dan W-1 | Pemilik repo | Draft-0 menyatakan platform bukan pengganti rule engine. **Terjawab 04/12/2026 [K]:** kapabilitas Ceteris adalah anomali nilai, kesegaran, trust signal, dan dampak; kualitas struktural, celah periode, revisi, dan konsistensi antar-sumber milik Terusan (ADR 0023 K1). Ceteris tidak menggantikan rule engine; validasi dan karantina anomali saat ingest tetap di pipeline Terusan (ADR 0023 W-1) |
| P-03 | Apa ukuran keberhasilan ekosistem? | Kriteria keluar rilis ekosistem | Pemilik repo | Belum ada di dokumen mana pun |
| P-04 | Jalur baca: API `/v1`, OData, atau lake Parquet langsung lewat DuckDB? Berapa volume yang dibaca per penilaian? | Arsitektur adapter dan NFR | Pemilik repo (juga memutuskan untuk Terusan, P-10) | OData dibagi per halaman 5.000 baris; API memakai token ([OData](https://terusan.csis.or.id/docs/excel-odata)). Observasi 04/12/2026: tidak ada dokumen OpenAPI; dokumentasi Terusan menyebut pembacaan langsung lewat DuckDB, Python, atau R; Silver sekitar 40 juta baris. **Terjawab 04/12/2026 [K]:** API `/v1` dengan token; Terusan menerbitkan OpenAPI sebagai kontrak adapter; satu penilaian = satu dataset, dibaca seri demi seri; Parquet langsung hanya lewat ADR baru bila NFR volume tidak terpenuhi (ADR 0023 K2) |
| P-05 | Hasil penilaian Ceteris disimpan dan ditampilkan di mana (ADR 0023 W-2)? | Menentukan apakah ada jalur balik ke Terusan | Pemilik repo | **Terjawab 04/12/2026 [K]:** hanya di Ceteris (metadata store, UI, dan API Ceteris); tidak ada jalur balik ke Terusan (ADR 0023 W-2) |
| P-06 | Akses: token pengguna atau akun layanan read-only? | Keamanan (NFR-5) dan audit | Pemilik repo | Login Terusan wajib secara default ([Running it](https://terusan.csis.or.id/docs/running-it)). Observasi 04/12/2026: token `Bearer trs_…` hanya membaca sesuai akunnya, default 90 hari, paling lama satu tahun; data bertanda akses Internal. **Terjawab 04/12/2026 [K]:** satu akun layanan read-only khusus Ceteris; token sebagai secret server, 90 hari, rotasi manual dengan peringatan menjelang kedaluwarsa (ADR 0023 K2) |
| P-07 | Apakah web UI R1 tetap untuk P1 (ML engineer), atau persona utamanya berubah? | Menentukan A-08 | Pemilik repo | **Terjawab 04/12/2026 [K]:** tetap untuk P1 (A-08) |
| P-08 | Apakah Terusan memuat data tabular berlabel yang memenuhi syarat modul dampak (misalnya data mikro survei)? | Menentukan apakah modul yang ada berguna untuk Terusan sekarang | Pemeriksaan katalog Terusan dengan login | **Terjawab sebagian 04/12/2026 [F]:** 50 dataset pertama di katalog semuanya deret waktu agregat; tidak ditemukan data tabular berlabel. Belum diperiksa: 48 dataset sisanya dan rekaman tingkat kejadian di Bronze |
| P-09 | Kapan modul kedua cukup besar untuk dipisah repository? | ADR 0016 K1 (satu repository) | Pemilik repo | Belum ada modul kedua |
| P-10 | Siapa pemilik keputusan ekosistem di CSIS, dan apakah ada dokumen niat Terusan–Ceteris? | Keputusan lintas platform butuh pemilik (ADR 0022 K3) | Pemilik repo | **Terjawab 04/12/2026 [K]:** pemilik repo memutuskan untuk Ceteris dan Terusan. Dokumen niat tidak ada; ADR 0022–0025 menjadi catatannya |
| P-11 | Apa saja perbedaan isi draf Long-MVP dengan backlog R1 rekonstruksi? | Niat awal bisa hilang dari backlog | Agent, setelah diminta | Draf ada; belum dibandingkan |

## Konsekuensi

- Arah platform bisa dilacak ke satu register. Setiap perubahan dokumen yang mengikutinya merujuk ID A-xx.
- Tahap 1 bisa dikerjakan segera setelah ADR disetujui, karena tidak bergantung pada discovery.
- Fitur ekosistem tidak diberi ID dan tidak dibangun sebelum tahap 2 selesai. Ini sesuai AGENTS.md bagian 5: kode tanpa ID fitur berarti di luar scope.

## Alternatif yang ditolak

- **Langsung mengubah `product.md` dan `architecture.md` sekarang.** Banyak isinya bergantung pada P-01 dan P-02, yang jawabannya belum ada. Mengisinya sekarang berarti menulis dugaan sebagai keputusan.
- **Menahan seluruh pengembangan sampai discovery selesai.** Riset dan Phase 9 tidak bergantung pada jawaban discovery. Menahannya hanya menunda pekerjaan yang sah.
