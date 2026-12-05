# ADR 0022: Identitas Ceteris sebagai platform data intelligence dan pemisahan empat domain

- **Status:** **Diterima dengan koreksi** oleh pemilik repo 04/12/2026, setelah observasi portal Terusan dengan login ([ADR 0023](0023-batas-terusan-dan-ceteris.md) bagian Konteks). K1 dan K2 berasal dari arahan 17/11/2026; K3 dan K4 diputuskan 04/12/2026; K5 ditambahkan 04/12/2026.
- **Tanggal:** 17/11/2026 (diusulkan); 04/12/2026 (diterima)
- **Rilis terdampak:** semua rilis. R0 dan epoch 1 tidak berubah.
- **Rujukan:** [product.md](../product.md) bagian 1–3; [architecture.md](../architecture.md) bagian 2 dan 7; [domain/glossary.md](../domain/glossary.md); [AGENTS.md](../../AGENTS.md) bagian 1; [ADR 0016](0016-paket-keputusan-pra-r1.md) K7
- **ADR terkait:**
  - [ADR 0023](0023-batas-terusan-dan-ceteris.md): batas tanggung jawab Terusan–Ceteris;
  - [ADR 0024](0024-batasan-riset-sebagai-batasan-modul.md): batasan riset diberlakukan sebagai batasan modul;
  - [ADR 0025](0025-register-penyesuaian-dan-pertanyaan-terbuka.md): register penyesuaian dan pertanyaan terbuka.

## Konteks

### Yang tertulis di repository **[F]**

- **Visi:** Ceteris adalah platform *data quality intelligence* yang menilai temuan kualitas data dari dampaknya pada model, metrik, dan bisnis (`product.md` bagian 1).
- **Inti produk:** estimasi dampak. Semua fitur lain memberi masukan ke estimasi itu atau memakainya (`product.md` bagian 1 butir 1).
- **Aturan scope:** sebuah fitur masuk hanya bila menghasilkan atau mengonsumsi estimasi dampak (`product.md` bagian 3.1).
- **Di luar scope** (`product.md` bagian 3.4):
  - menggantikan profiling, validasi rule, dan deteksi anomali;
  - data time series dan teks.
- **Glosarium:** *intelligence* berarti tahu temuan mana yang penting, bukan menemukan lebih banyak hal yang kotor.
- **Bagian 1–3 `product.md` tidak berubah sejak commit pertama repository (10/11/2026).** Diperiksa dengan membandingkan commit pertama dengan versi sekarang.
- **Tidak ada penyebutan** Terusan, CSIS, data lake sebagai platform, data reservoir, atau ekosistem di repository ini, termasuk di riwayat git.
- **Dokumen perencanaan awal juga tidak menyebutnya.** Dokumen sumber `product.md` (dokumen perencanaan "Data Quality Impact — Skripsi & Produk", termasuk tab draft-0 dan Long-MVP) tidak menyebut Terusan atau CSIS.
  - Draft-0 menempatkan platform sebagai *impact layer* di antara lapisan storage (warehouse/lake), lapisan kualitas struktural, dan konsumen.
  - Draft-0 menyatakan platform tidak menjadi storage, catalog, orkestrator, atau pengganti rule engine.

### Yang disampaikan pemilik repo 17/11/2026

- Ceteris dimaksudkan sebagai kelanjutan ekosistem data CSIS lewat Terusan (terusan.csis.or.id):
  - **Terusan:** *data reservoir* atau *data lake*;
  - **Ceteris:** *data intelligence platform* untuk profiling, penilaian kualitas, deteksi anomali, analisis, dan insight yang bisa ditindaklanjuti.
- Kedua platform bersifat komplementer, tidak bersaing.
- Skripsi menyempurnakan **satu fitur** Ceteris dan bukan tujuan akhir produk. Divergensi antara skripsi dan arah platform dapat diterima.

### Masalah

Niat strategis di atas tidak pernah masuk ke dokumen. Akibatnya **[F]**:
- Batasan yang lahir dari pertanyaan penelitian tertulis sebagai batasan seluruh produk (rincian di ADR 0024).
- Arsitektur tidak menyebut Terusan (rincian di ADR 0023).
- Urutan rilis R1–R5 disusun dari persona ML engineer (`product.md` bagian 2.2), bukan dari pengguna ekosistem CSIS.

Ini bukan pergeseran bertahap. Dokumen sudah sempit sejak hari pertama, dan niat yang lebih luas tidak pernah ditulis.

## Keputusan

### K1. Identitas platform **[K, arahan pemilik repo 17/11/2026]**

- Ceteris adalah **platform data intelligence** di ekosistem data CSIS.
- Terusan adalah **data lake** ekosistem itu.
- Keduanya komplementer. Batas tanggung jawabnya ditetapkan di ADR 0023.

### K2. Skripsi sebagai use case, bukan batas platform **[K, arahan pemilik repo 17/11/2026]**

- Skripsi menyempurnakan satu fitur: mesin dampak mode *learned* (estimasi ΔAUC).
- Skripsi tidak harus selaras dengan arah platform atau dengan Terusan.
- Batasan riset berlaku untuk modul yang diteliti, bukan untuk platform (rincian di ADR 0024).

### K3. Empat domain dengan tanggung jawab terpisah **[K, pemilik repo 04/12/2026]**

| Domain | Pertanyaan yang dijawab | Sumber kebenaran sekarang **[F]** | Pemilik keputusan |
| --- | --- | --- | --- |
| **Riset (skripsi)** | Apakah ΔAUC bisa ditaksir dari profil kualitas data, dengan interval terkalibrasi? | `analysis-plan.md` dan rencana analisis epoch 1 (draf), `business-rules.md` BR-01–BR-35 dan BR-80–BR-86, `claims-register.md`, `docs/epochs/` | Pemilik repo dan pembimbing |
| **Produk** | Untuk siapa, masalah apa, urutan apa? | `product.md`, `backlog/r1.md` | Pemilik repo |
| **Platform (engineering)** | Bagaimana dibangun, dijalankan, dan diamankan? | `architecture.md`, `execution-plan.md`, `self-host.md`, ADR di `docs/decisions/` | Pemilik repo |
| **Ekosistem (Terusan–Ceteris)** | Apa yang dikerjakan Terusan, apa yang dikerjakan Ceteris, dan lewat jalur apa? | ADR 0023 | Pemilik repo, yang juga memutuskan untuk Terusan **[K, 04/12/2026]** |

Aturan antar-domain:
1. **Riset tidak mengikat produk.** Batasan riset hanya mengikat modul yang ia validasi (ADR 0024).
2. **Produk tidak mengubah riset yang sedang berjalan.** Rencana analisis yang dibekukan, epoch, dan gerbang G1–G4 tidak berubah karena keputusan produk (BR-86, ADR 0013).
3. **Platform melayani produk dan ekosistem.** Batasan arsitektur AC-1–AC-12 tetap berlaku untuk semua modul.
4. **Ekosistem menentukan batas.** Keputusan yang melintasi Terusan dan Ceteris dicatat di ADR, bukan di salah satu repository saja.

### K4. Definisi kerja "data intelligence" **[K, pemilik repo 04/12/2026; ditinjau ulang setelah discovery P-01]**

> **Data intelligence** adalah lapisan yang membaca data dari sumbernya, termasuk data lake seperti Terusan, tanpa mengubahnya, lalu menghasilkan penilaian yang bisa ditindaklanjuti: apa kondisi data ini, apa yang janggal, seberapa penting, dan seberapa yakin penilaian itu.

- Koreksi 04/12/2026: versi usulan menulis "dari data lake". Ceteris juga menerima unggahan CSV/Parquet (`POST /v1/scans`), jadi data lake hanyalah salah satu sumber.
- Definisi ini mempertahankan dua prinsip yang sudah ada: **kejujuran sebagai fitur** dan **source-faithful advisory** (`product.md` bagian 1).
- Estimasi dampak tetap salah satu jenis penilaian, tetapi bukan satu-satunya.

### K5. Cakupan analisis dan insight tetap luas **[K, pemilik repo 04/12/2026]**

- Observasi 04/12/2026 menemukan bahwa Terusan sudah punya *Assistant* berbasis LLM dan *Portal* berisi dashboard serta analisis tematik (ADR 0023 bagian Konteks) **[F]**.
- Ceteris tetap mencakup analisis dan insight, berdampingan dengan keduanya. Pembatasnya ada di ADR 0023 K5: insight Ceteris selalu bertumpu pada hasil penilaiannya sendiri.

## Matriks keselarasan empat domain

Keterangan kolom terakhir:
- **Titik temu:** keempat domain sejalan.
- **Perbedaan sah:** berbeda karena tujuannya berbeda, dan dapat diterima.
- **Divergensi:** perlu penyesuaian; nomor A-xx merujuk ADR 0025.

| Aspek | Riset (skripsi) | Produk (dokumen sekarang) | Platform (implementasi sekarang) | Ekosistem (Terusan–Ceteris) | Penilaian |
| --- | --- | --- | --- | --- | --- |
| Tujuan | Membuktikan mode *learned* ΔAUC (`product.md` 3.3) **[F]** | Estimasi dampak sebagai inti (`product.md` 1) **[F]** | Scan, API, registry, histori untuk ΔAUC **[F]** | Lapisan intelligence di atas data lake **[K, K1]** | **Divergensi:** produk dan platform belum mencerminkan K1 (A-01, A-02) |
| Pengguna | Peneliti, penguji (`product.md` 2.2) **[F]** | P1 ML engineer sebagai *wedge*; P2–P4 di R3–R4 **[F]** | Akun lokal dan token; unggah CSV/Parquet **[F]** | Pengguna Terusan, termasuk peneliti CSIS **[T]**: belum diverifikasi, butuh discovery | **Divergensi:** persona ekosistem belum ada (A-03, P-01) |
| Bentuk data | Tabular, klasifikasi 2–20 kelas, kolom target wajib (BR-11) **[F]** | Sama; time series dan teks di luar scope (`product.md` 3.4) **[F]** | CSV/Parquet, wajib `--target` **[F]** | Observasi indikator × periode × wilayah, dokumen, regulasi, berita ([Terusan](https://terusan.csis.or.id/docs/running-it)) **[F]**; observasi 04/12/2026: 50 dataset pertama semuanya deret waktu agregat, tanpa data tabular berlabel **[F]** | **Divergensi:** bentuk data utama Terusan tidak bisa diproses modul yang ada (ADR 0023 K4, A-05) |
| Ukuran keberhasilan | H1–H5, coverage, MAE (`analysis-plan.md`) **[F]** | Kriteria keluar R1–R5 (`product.md` 5) **[F]** | NFR-1–NFR-10 **[F]** | Belum didefinisikan **[T]** | **Perbedaan sah** untuk riset; **divergensi** untuk ekosistem (P-03) |
| Scope kualitas data | Hanya dampak kekotoran pada ΔAUC **[F]** | Profiling dan deteksi anomali di luar scope **[F]** | Profil hanya dipakai sebagai input meta-model; tidak ada profiling mandiri **[F]** | Profiling, penilaian kualitas, deteksi anomali sebagai kapabilitas inti **[K, K1]**; Terusan sudah menilai kualitas struktural, Ceteris membangun di atas sinyalnya (ADR 0023 K1) **[K]** | **Divergensi utama** (ADR 0024, A-02) |
| Prinsip data | Korupsi hanya di partisi latih; test set tidak diubah (BR-80) **[F]** | Tidak menulis ke sumber, tidak memperbaiki diam-diam (BR-70) **[F]** | Akses sumber read-only (AC-7); data mentah tidak disimpan (AC-6) **[F]** | Terusan: berkas mentah tidak diubah, tidak ada koreksi diam-diam, revisi disimpan ([Terusan](https://terusan.csis.or.id/about)) **[F]** | **Titik temu kuat:** prinsip kejujuran dan source-faithful sejalan |
| Integrasi sumber | Korpus OpenML (`ceteris.corpus`) **[F]** | Konektor warehouse/lake generik di R3 (F-L10) **[F]** | Belum ada adapter **[F]** | Terusan menyediakan API `/v1` dan OData v4 dengan token ([Terusan](https://terusan.csis.or.id/docs/excel-odata)) **[F]** | **Divergensi:** Terusan tidak disebut; F-L10 baru di R3 (ADR 0023, A-04) |
| Klaim | Dibatasi register klaim; eksperimental sampai bukti (BR-35, BR-64) **[F]** | Sama **[F]** | `model.experimental` di `ScanReport` **[F]** | Terusan: setiap angka bisa dilacak ke sumbernya ([Terusan](https://terusan.csis.or.id/about)) **[F]** | **Titik temu:** disiplin klaim dan provenance sejalan |
| Urutan kerja | Epoch dan gerbang G1–G4 (ADR 0013) **[F]** | R0 → R5; rencana eksekusi berhenti di G7 **[F]** | Phase 0–8 selesai; Phase 9 draf **[F]** | Tidak ada di roadmap **[F]** | **Divergensi:** roadmap belum memuat jalur ekosistem (A-07, A-08) |
| Persona web UI | — | F-L02: unggah dan laporan untuk P1 **[F]** | Desain Phase 9 untuk P1 **[F]** | Pengguna Terusan **[T]** | **Perbedaan sah** setelah A-08 diputuskan 04/12/2026: Phase 10–11 tetap untuk P1; persona ekosistem menyusul lewat discovery (P-01) |

## Konsekuensi

- **Tidak ada yang berubah untuk R0, epoch 1, dan analisis yang sudah dibekukan.** Skripsi berjalan sesuai rencana.
- Dokumen produk dan arsitektur perlu diubah (daftar di ADR 0025). Perubahan itu tidak dilakukan di ADR ini.
- Hubungan Terusan–Ceteris belum bisa dijadikan fitur sebelum pertanyaan terbuka ADR 0025 dijawab, terutama siapa penggunanya dan keputusan apa yang mereka ambil.
- AGENTS.md bagian 1, yang mendefinisikan Ceteris sebagai penaksir kerugian "mulai dari ΔAUC model", perlu diselaraskan setelah ADR ini diterima.

## Alternatif yang ditolak

- **Membiarkan dokumen apa adanya.** Arah platform akan terus diturunkan dari kebutuhan riset, dan Terusan tetap tidak muncul di keputusan apa pun.
- **Memperluas scope riset agar mencakup Terusan.** Bertentangan dengan K2 dan BR-86. Rencana analisis yang dibekukan tidak boleh berubah karena kebutuhan produk.
- **Menjadikan Ceteris bagian dari Terusan.** Bertentangan dengan K1, yang menetapkan dua platform komplementer dengan tanggung jawab berbeda.
