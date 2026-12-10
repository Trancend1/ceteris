# ADR 0035: Ceteris dan Terusan terpisah dulu; dataset dipindahkan manual

- **Status:** **Diterima [K].** K1, K2, K4, dan K5 diputuskan pemilik repo 09/12/2026; K3 dan usulan di K4 disetujui pemilik repo di G9 09/12/2026 ([g9-paket.md](../design/reviews/g9-paket.md) G9-12–G9-18).
- **Tanggal:** 09/12/2026
- **Rilis terdampak:** Sprint G (Phase 18–20) dan Sprint I (Phase 25). R0, epoch 1, Sprint F, dan modul dampak tidak berubah.
- **Mengubah:** [ADR 0023](0023-batas-terusan-dan-ceteris.md) K2 (jalur baca API `/v1` dan akun layanan) **ditunda**, tidak dibatalkan. Bagian lain ADR 0023 tetap berlaku. Draf ADR 0034 bagian B–D disesuaikan.
- **Rujukan:** [execution-plan.md](../execution-plan.md) Phase 18–20, 25; [architecture.md](../architecture.md) 2, 4, 6.6, 9, 11; [business-rules.md](../business-rules.md) 9A; [product.md](../product.md) 4.3, 5; [ui-design.md](../design/ui-design.md) 4.10–4.12

## Konteks

- **[F]** ADR 0023 K2 menetapkan jalur baca API `/v1` Terusan dengan token akun layanan, dan menjadikan OpenAPI Terusan sebagai kontrak adapter.
- **[F]** Observasi portal Terusan 09/12/2026 (akun yang sudah masuk, tanpa mengubah apa pun):
  - menu Developers menandai **"API" dan "Downloads" sebagai "Soon"**, jadi belum ada API atau OpenAPI yang bisa dipakai pengguna;
  - ekspor manual tersedia di Data Explorer ("Export page" untuk observasi yang difilter, dengan kolom yang tampil: Indicator, Place or commodity, Period, Value, Source), di daftar Datasets ("Export"), per dataset ("Copy Excel (OData) feed URL"), dan di Data Governance → Data Quality ("Export");
  - halaman dataset memuat Cadence, jadwal Refresh, Coverage, Last updated, serta Frequency dan Unit per seri;
  - Data Quality menghitung per seri: angka tanpa nilai ("Without a number"), tempat yang tidak terpetakan ("Unresolved places"), dan seri yang digantikan sumber lain ("Superseded series", dengan persentase kecocokan);
  - katalog berisi 98 dataset dan 6.837 indikator; sampel yang terlihat semuanya deret waktu agregat.
- **[F]** Contoh berkas "Export page" Data Explorer dari pemilik repo (09/12/2026, `observations-page-1.csv`):
  - CSV dengan 15 kolom: `observation_id`, `indicator_id`, `indicator_name`, `period`, `period_start`, `period_end`, `value`, `unit`, `status`, `geo_id`, `geo_name`, `commodity_id`, `commodity_name`, `source_id`, `source_url`;
  - 50 baris berisi 4 indikator dengan frekuensi campuran (tahunan, kuartalan, bulanan), satu wilayah (`IDN`), dan satu `source_id` (`fred-indonesia`);
  - satuan ikut per baris; frekuensi tidak ada sebagai kolom, tetapi terbaca dari bentuk `period` (`1950`, `1948-Q1`, `1950-12`);
  - `status` berisi `ok` atau `missing`; pada `missing`, `value` kosong;
  - ID dataset Terusan dan tanggal data tidak ada di berkas. `source_id` adalah sumber, bukan ID dataset: ID dataset FRED adalah `swzg1g8k` (URL halaman dataset).
- **[F]** Data Explorer mengekspor **satu halaman berisi 50 baris** dan tidak punya pengaturan jumlah baris per halaman. Dataset FRED berisi 306.798 angka dalam 704 seri, kira-kira 6.136 halaman. Menu "Dataset actions" tidak punya ekspor CSV seluruh dataset; yang ada "Copy dataset id", "Copy Excel (OData) feed URL", dan "Copy ingest command".
- Pemilik repo, 09/12/2026: hubungan API Ceteris–Terusan dipisah dulu; dataset dipindahkan manual.

## Keputusan

### K1. Tidak ada hubungan API Ceteris–Terusan untuk sekarang **[K, pemilik repo 09/12/2026]**

- Ceteris tidak memanggil Terusan, dan Terusan tidak memanggil Ceteris. Tidak ada token Terusan di server Ceteris.
- Dataset Terusan masuk ke Ceteris sebagai **berkas yang diekspor dari portal Terusan lalu diunggah ke Ceteris** oleh pengguna.
- Batas tanggung jawab ADR 0023 K1, K5, W-1, dan W-2 tetap berlaku: Ceteris tidak menulis ke Terusan, tidak menghitung ulang kualitas struktural yang dinilai Terusan, dan hasil penilaian hanya ada di Ceteris (AGENTS.md butir 13).

### K2. Jalur API ditunda, tidak dibatalkan **[K, pemilik repo 09/12/2026]**

- ADR 0023 K2 (API `/v1`, akun layanan read-only, OpenAPI sebagai kontrak) disimpan sebagai arah jangka panjang.
- Adapter API dibuka lagi lewat **ADR baru** setelah API Terusan terbit untuk pengguna. Sampai itu tidak ada kode klien API Terusan di repository ini.
- Usulan F-L16 di ADR 0034 berubah arti menjadi **impor ekspor Terusan** (K3). Adapter API tidak punya ID sampai ADR baru itu.

### K3. Bentuk jalur manual **[K, disetujui di G9 09/12/2026]**

| # | Usulan | Alasan |
| --- | --- | --- |
| K3.1 | **Jalur masuk:** layar unggah baru di Web UI (layar 09), juga lewat API dan CLI Ceteris, mengikuti pola unggah scan | Pola yang sudah ada; E1 dan E2 bisa mengunggah sendiri tanpa admin |
| K3.2 | **Berkas utama:** CSV ekspor Data Explorer dari satu dataset Terusan. **Kolom wajib:** `observation_id`, `indicator_id`, `period`, `period_start`, `period_end`, `value`, `unit`, `status`, `geo_id`; kolom lain dipakai untuk tampilan dan jejak. Satu unggahan boleh terdiri dari **beberapa berkas halaman**: digabung, observasi dengan `observation_id` sama dihitung sekali, dan `observation_id` sama dengan nilai berbeda membuat unggahan ditolak. Unggahan dipecah menjadi seri per (`indicator_id`, `geo_id`, `commodity_id`, `unit`) (BR-90) | Satu unggahan = satu dataset, padanan "satu penilaian = satu dataset" di ADR 0023 K2; satu halaman ekspor hanya 50 baris, jadi satu berkas jarang cukup |
| K3.3 | **Metadata.** Frekuensi **diturunkan dari bentuk `period`** dan dicek dengan jarak `period_start`–`period_end`; bila tidak dikenali, diisi pengunggah, dan tanpa itu kesegaran tidak dinilai (`frequency_unknown`, BR-94). **ID dataset Terusan, tanggal data, dan jeda rilis diisi pengunggah** dari halaman dataset Terusan, karena tidak ada di berkas | Penurunan dari bentuk periode bersifat pasti, bukan tebakan; isian pengunggah hanya untuk yang memang tidak ada di berkas |
| K3.4 | **Sinyal Data Quality Terusan:** berkas ekspor Data Quality boleh ikut diunggah (opsional) dan ditampilkan apa adanya sebagai sinyal | Tetap membaca sinyal Terusan tanpa menghitung ulang (AGENTS.md butir 13) |
| K3.5 | **Berkas unggahan diperlakukan seperti snapshot scan:** dipakai worker lalu dihapus (`purge_snapshots`); yang disimpan hanya hasil penilaian (BR-97, AC-6) | Ceteris tetap tidak memegang salinan lake (ADR 0023 K3) |
| K3.6 | **Penjadwalan berkala (F-L23) ditunda** bersama adapter API: tanpa sumber yang bisa dibaca ulang, penilaian ulang terjadi saat berkas baru diunggah. Notifikasi per rilis untuk E3 ikut tidak berlaku sampai itu | Menjadwalkan ulang unggahan berarti menyimpan data mentah lebih lama (AC-6) |
| K3.7 | **Tanggal dan asal data dicatat** di laporan: `source.ingest = manual_upload`, hash setiap berkas, ID dataset Terusan, dan tanggal data yang dinyatakan pengunggah | Jejak tetap bisa dilacak tanpa API; pengguna tahu penilaian berlaku untuk data per tanggal berapa |
| K3.8 | **Cakupan unggahan dinyatakan, tidak diandaikan.** Ceteris tidak bisa tahu apakah halaman yang diunggah memuat seluruh dataset. Pengunggah menyatakan apakah unggahannya memuat observasi terbaru setiap seri; tanpa pernyataan itu kesegaran tidak dinilai (`coverage_unconfirmed`, BR-94). Laporan menampilkan rentang periode yang benar-benar diunggah per seri | Unggahan terpotong tidak boleh terbaca sebagai seri yang terlambat; status tidak dibulatkan (AGENTS.md butir 5, prinsip yang sama) |

### K4. Ekspor per seri dulu **[K, pemilik repo 09/12/2026]**

Data Explorer mengekspor 50 baris per halaman, sehingga ekspor seluruh dataset tidak praktis (FRED: sekitar 6.136 halaman). Untuk sekarang dipakai **ekspor per seri**:

- Pengguna memfilter Data Explorer per indikator dalam satu dataset, lalu mengunggah semua halaman indikator itu sekaligus (K3.2). Satu indikator boleh mencakup banyak wilayah, sehingga pencilan antarwilayah (BR-93) tetap bisa dinilai.
- Satu dataset bisa dinilai lewat beberapa unggahan. **[K] (G9-18):** layar 07 dan 08 menampilkan penilaian terbaru per seri dari semua unggahan dengan ID dataset yang sama, beserta tanggal data unggahannya. **[K] (pemilik repo, G10 10/12/2026):** "terbaru" berarti tanggal data (`data_as_of`) terbaru, lalu waktu unggah terbaru; unggahan susulan berisi data lama tidak menggantikan seri yang lebih baru.
- **[K] (pemilik repo, G10 10/12/2026, G10-26):** kolom `unit` wajib ada di berkas (K3.2), tetapi selnya boleh kosong. Uji ekspor nyata menemukan indikator BPS tingkat provinsi tanpa satuan di semua barisnya. Seri tanpa satuan tetap dinilai dengan sinyal `unit_missing` (BR-90).
- Pilihan lain ditunda dan bisa dibuka lagi bila ekspor per seri terlalu lambat dalam uji coba G10: (b) pengguna menarik "Excel (OData) feed URL" di Excel lalu mengunggah hasilnya sebagai CSV, dengan kolom yang perlu diperiksa lebih dulu; (c) meminta tim Terusan menambah ekspor CSV seluruh dataset atau pengaturan jumlah baris per halaman.

### K5. Website netral sumber **[K, pemilik repo 09/12/2026]**

Teks yang tampil di Web UI Ceteris tidak menyebut Terusan atau sistem sumber lain. Tujuan akhir Ceteris tidak hanya untuk Terusan, sehingga layar penilaian deret waktu memakai istilah umum: grup sidebar "Deret waktu", layar "Katalog dataset", "Penilaian dataset", dan "Unggah data seri", serta tautan "Buka di sumber". Rute memakai `/deret-waktu`.

Nama Terusan tetap dipakai di dokumen internal, ADR, dan aturan, karena Terusan adalah sumber pertama dan batas tanggung jawabnya diatur ADR 0023. Di kontrak, field sinyal sumber bernama `source_signals` (bukan `terusan_signals`, G9-38); `source.system` tetap berisi identitas sumber karena tidak tampil di UI.

## Konsekuensi

- **Sprint G tidak lagi terhalang OpenAPI Terusan.** Phase 18 menjadi impor ekspor Terusan; risiko "OpenAPI belum terbit" di `execution-plan.md` bagian 5 pindah ke ADR baru di masa depan.
- **Risiko baru:** menilai dataset besar butuh banyak unggahan per seri (K4), dan format ekspor Terusan bisa berubah tanpa pemberitahuan. Mitigasinya, impor memvalidasi kolom wajib dan menolak berkas yang tidak dikenali dengan pesan jelas, tanpa penilaian parsial (pola kontrak input BR-10).
- **Ukuran keberhasilan A2.1 (cakupan penilaian)** bergantung pada seberapa sering pengguna mengunggah, bukan pada jadwal otomatis. Ini dicatat saat target ditetapkan setelah G10.
- **E3 (pengelola data Terusan)** kehilangan penilaian otomatis per rilis sampai adapter API ada; ia tetap bisa mengunggah ekspor sendiri.
- Draf yang disesuaikan: ADR 0034 bagian A.4, B, C, D; `product.md` 4.3 dan 5; `architecture.md` 2, 4, 6.6, 9, 11; `business-rules.md` BR-90, BR-94, BR-97; `ui-design.md` 4.10–4.12; glosarium; `execution-plan.md` Phase 18–20, 25, dan bagian 5.

## Alternatif yang ditolak

- **Menunggu API Terusan sebelum Sprint G.** Menahan seluruh platform data intelligence pada fitur yang belum terjadwal di Terusan.
- **Membaca lake Parquet langsung lewat DuckDB.** ADR 0023 K2 mensyaratkan ADR baru, dan pemilik repo memilih memisahkan kedua sistem.
- **Folder impor di server yang diisi admin.** Menambah peran operasional dan tidak memungkinkan E1 dan E2 mengunggah sendiri.
