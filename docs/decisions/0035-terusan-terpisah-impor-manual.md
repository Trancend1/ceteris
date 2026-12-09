# ADR 0035: Ceteris dan Terusan terpisah dulu; dataset dipindahkan manual

- **Status:** K1 dan K2 **diterima [K]** oleh pemilik repo 09/12/2026. K3 adalah **usulan agent [T]** yang berlaku setelah disetujui di G9 bersama draf Phase 17 ([ADR 0034](0034-discovery-ekosistem-phase-17.md)).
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
- **[F]** Isi berkas ekspor (kolom persis, apakah frekuensi dan satuan ikut) belum diperiksa karena belum ada berkas yang diunduh.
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

### K3. Bentuk jalur manual **(usulan agent [T], disetujui di G9)**

| # | Usulan | Alasan |
| --- | --- | --- |
| K3.1 | **Jalur masuk:** layar unggah baru di Web UI (layar 09), juga lewat API dan CLI Ceteris, mengikuti pola unggah scan | Pola yang sudah ada; E1 dan E2 bisa mengunggah sendiri tanpa admin |
| K3.2 | **Berkas utama:** ekspor observasi Data Explorer untuk satu dataset Terusan. Format persisnya dikunci setelah satu contoh ekspor diperiksa (kolom wajib minimal: indikator, wilayah, periode, nilai; satuan bila ada) | Satu unggahan = satu dataset, padanan "satu penilaian = satu dataset" di ADR 0023 K2 |
| K3.3 | **Metadata seri** (frekuensi, jeda rilis, ID dataset Terusan, tanggal data) dibaca dari berkas bila ada; bila tidak, **diisi pengunggah** dari halaman dataset Terusan. Tanpa frekuensi, kesegaran tidak dinilai (`frequency_unknown`, BR-94) | Kesegaran tetap bisa dinilai tanpa API; Ceteris tidak menebak frekuensi |
| K3.4 | **Sinyal Data Quality Terusan:** berkas ekspor Data Quality boleh ikut diunggah (opsional) dan ditampilkan apa adanya sebagai sinyal | Tetap membaca sinyal Terusan tanpa menghitung ulang (AGENTS.md butir 13) |
| K3.5 | **Berkas unggahan diperlakukan seperti snapshot scan:** dipakai worker lalu dihapus (`purge_snapshots`); yang disimpan hanya hasil penilaian (BR-97, AC-6) | Ceteris tetap tidak memegang salinan lake (ADR 0023 K3) |
| K3.6 | **Penjadwalan berkala (F-L23) ditunda** bersama adapter API: tanpa sumber yang bisa dibaca ulang, penilaian ulang terjadi saat berkas baru diunggah. Notifikasi per rilis untuk E3 ikut tidak berlaku sampai itu | Menjadwalkan ulang unggahan berarti menyimpan data mentah lebih lama (AC-6) |
| K3.7 | **Tanggal dan asal data dicatat** di laporan: `source.ingest = manual_upload`, hash berkas, ID dataset Terusan, dan tanggal data yang dinyatakan pengunggah | Jejak tetap bisa dilacak tanpa API; pengguna tahu penilaian berlaku untuk data per tanggal berapa |

## Konsekuensi

- **Sprint G tidak lagi terhalang OpenAPI Terusan.** Phase 18 menjadi impor ekspor Terusan; risiko "OpenAPI belum terbit" di `execution-plan.md` bagian 5 pindah ke ADR baru di masa depan.
- **Risiko baru:** format ekspor Terusan bisa berubah tanpa pemberitahuan. Mitigasinya, impor memvalidasi kolom wajib dan menolak berkas yang tidak dikenali dengan pesan jelas, tanpa penilaian parsial (pola kontrak input BR-10).
- **Ukuran keberhasilan A2.1 (cakupan penilaian)** bergantung pada seberapa sering pengguna mengunggah, bukan pada jadwal otomatis. Ini dicatat saat target ditetapkan setelah G10.
- **E3 (pengelola data Terusan)** kehilangan penilaian otomatis per rilis sampai adapter API ada; ia tetap bisa mengunggah ekspor sendiri.
- Draf yang disesuaikan: ADR 0034 bagian A.4, B, C, D; `product.md` 4.3 dan 5; `architecture.md` 2, 4, 6.6, 9, 11; `business-rules.md` BR-90, BR-94, BR-97; `ui-design.md` 4.10–4.12; glosarium; `execution-plan.md` Phase 18–20, 25, dan bagian 5.

## Alternatif yang ditolak

- **Menunggu API Terusan sebelum Sprint G.** Menahan seluruh platform data intelligence pada fitur yang belum terjadwal di Terusan.
- **Membaca lake Parquet langsung lewat DuckDB.** ADR 0023 K2 mensyaratkan ADR baru, dan pemilik repo memilih memisahkan kedua sistem.
- **Folder impor di server yang diisi admin.** Menambah peran operasional dan tidak memungkinkan E1 dan E2 mengunggah sendiri.
