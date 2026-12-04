# ADR 0024: Batasan riset diberlakukan sebagai batasan modul, bukan batasan platform

- **Status:** **Diterima dengan koreksi** oleh pemilik repo 04/12/2026. Prinsipnya mengikuti arahan 17/11/2026 ([ADR 0022](0022-identitas-platform-dan-empat-domain.md) K2). Koreksi: AC-11 dipindah ke tingkat riset; penanda tafsiran memakai **[T]**. Butir rule engine di K3 diputuskan 04/12/2026 lewat ADR 0023 W-1.
- **Tanggal:** 17/11/2026 (diusulkan); 04/12/2026 (diterima)
- **Rilis terdampak:** dokumen produk dan aturan agent. Kode, artefak, `ScanReport`, dan rencana analisis tidak berubah.
- **Rujukan:** [product.md](../product.md) bagian 3; [business-rules.md](../business-rules.md) bagian 1–9; [architecture.md](../architecture.md) bagian 7; [domain/glossary.md](../domain/glossary.md); [AGENTS.md](../../AGENTS.md) bagian 1 dan 3
- **ADR terkait:** [ADR 0022](0022-identitas-platform-dan-empat-domain.md) (identitas), [ADR 0023](0023-batas-terusan-dan-ceteris.md) (batas Terusan), [ADR 0025](0025-register-penyesuaian-dan-pertanyaan-terbuka.md) (penyesuaian).

## Konteks

### Batasan yang mengikat seluruh produk padahal berasal dari pertanyaan penelitian **[F]**

| Lokasi | Isi | Kaitan dengan riset yang tertulis di dokumen |
| --- | --- | --- |
| `product.md` 3.1 | Fitur masuk hanya bila menghasilkan atau mengonsumsi estimasi dampak | R0 ditambah syarat "menjawab minimal satu RQ" |
| `product.md` 3.4 | Profiling, validasi rule, dan deteksi anomali di luar scope | Alasan: "bukan inti" |
| `product.md` 3.4 | ΔF1, regresi, learner selain LightGBM di luar scope | Alasan: "butuh riset tersendiri setara skripsi" |
| `product.md` 3.4 | Time series dan teks di luar scope | Alasan: "di luar korpus yang divalidasi" |
| BR-07 | "Satu metrik untuk riset dan produk: ΔAUC" | Mengikat produk ke metrik riset secara eksplisit |
| BR-11 | Target satu kolom kategorikal, 2–20 kelas | Sama dengan cakupan korpus riset |
| `glossary.md` | *Intelligence* = tahu temuan mana yang penting | Definisi yang berpusat pada dampak |
| `AGENTS.md` bagian 1 | Ceteris menaksir kerugian kekotoran data "mulai dari ΔAUC model" | Definisi proyek bagi agent |

**[T] Tafsiran:** keempat alasan di `product.md` 3.4 merujuk ke korpus atau riset yang tervalidasi. Bahwa batasan ini *didorong* oleh skripsi adalah tafsiran, karena dokumen tidak menyatakannya secara langsung. Yang pasti **[F]**: tidak satu pun batasan ini membedakan antara modul mesin dampak dan platform.

### Preseden yang sudah ada **[F]**

`product.md` 3.3 sudah memisahkan cakupan bukti:
- skripsi membuktikan hanya mode *learned*;
- mode *exact* dan *cost* divalidasi lewat jalur sendiri;
- produk hanya menampilkan klaim yang buktinya ada (BR-64).

Artinya, pemisahan per modul sudah dikenal, tetapi belum diterapkan pada aturan scope dan daftar di luar scope.

## Keputusan

### K1. Tiga tingkat batasan **[K, pemilik repo 04/12/2026]**

| Tingkat | Berlaku untuk | Isi |
| --- | --- | --- |
| **Platform** | Semua modul Ceteris | BR-64 dan BR-65 (klaim mengikuti bukti); BR-70–BR-73 (source-faithful, privasi); AC-5–AC-7, AC-10, AC-12; NFR-1–NFR-10; prinsip "kejujuran sebagai fitur" (`product.md` 1); penanda [F]/[K]/[T] |
| **Modul dampak *learned*** | Mesin estimasi ΔAUC dan turunannya (status, potensi pemulihan, gate) | BR-01–BR-07; BR-10–BR-17 (kontrak input scan); BR-20–BR-24; BR-30–BR-35; BR-40–BR-45; BR-50–BR-54; BR-60–BR-63; AC-1–AC-4, AC-8, AC-9; kontrak `ScanReport` |
| **Riset** | Eksperimen, epoch, dan skripsi | BR-80–BR-86; AC-11 (store offline untuk data riset); `analysis-plan.md` dan rencana epoch; korpus OpenML; register klaim KL-01–KL-10 untuk mode *learned* |

- Penomoran BR tidak berubah. Klasifikasi ini ditambahkan sebagai kolom atau penanda, **bukan** dengan menulis ulang aturan.
- Koreksi 04/12/2026: versi usulan menempatkan AC-11 di tingkat platform. AC-11 mengatur store offline untuk `corruption_run` dan retrain, jadi ia milik riset.
- AC-10 (kontrak berversi) berlaku untuk semua modul; kontrak `ScanReport` 1.0 sendiri milik modul dampak. Modul baru membawa kontraknya sendiri atau menaikkan versi `ScanReport` sesuai BR-60. Pemeriksaan per aturan dikerjakan di ADR 0025 A-06.

### K2. Aturan scope dua tingkat **[K, pemilik repo 04/12/2026]**

- **Platform:** sebuah fitur masuk bila ia menghasilkan atau memakai **penilaian data yang bisa ditindaklanjuti** (definisi kerja di ADR 0022 K4) dan mematuhi batasan tingkat platform.
- **Modul dampak:** aturan `product.md` 3.1 yang sekarang tetap berlaku untuk modul ini, termasuk syarat RQ yang lebih ketat untuk R0.

### K3. Daftar di luar scope dipisah per tingkat **[K, pemilik repo 04/12/2026]**

| Hal (`product.md` 3.4) | Untuk platform | Untuk modul dampak |
| --- | --- | --- |
| Menggantikan profiling, validasi rule, deteksi anomali | Profiling dan deteksi anomali nilai menjadi kapabilitas platform (ADR 0022 K1). Kualitas struktural tidak dihitung ulang; Ceteris membaca sinyal Terusan (ADR 0023 K1). Ceteris **tidak** menggantikan rule engine pipeline; validasi saat ingest tetap di Terusan (ADR 0023 W-1) | Tetap di luar scope |
| ΔF1, regresi, learner lain | Tidak relevan di tingkat platform | Tetap di luar scope sampai ada riset baru |
| Time series dan teks | **Masuk calon scope**, dengan jalur validasi sendiri (K4) | Tetap di luar scope |
| Auto-apply fix | Tetap di luar scope (BR-70) | Tetap di luar scope |
| Penjelasan berbasis LLM | Tetap di luar scope sampai dievaluasi | Tetap di luar scope |
| Klaim "pertama" | Tetap dilarang | Tetap dilarang |

### K4. Modul baru membawa buktinya sendiri **[K, konsekuensi BR-64 dan preseden `product.md` 3.3]**

Modul penilaian baru, misalnya kualitas deret waktu, menampilkan klaim hanya setelah klaim itu tercatat di register klaim beserta buktinya. Modul baru:
- tidak meminjam bukti mode *learned*;
- tidak mengubah rencana analisis yang sudah dibekukan.

### K5. Riset tetap utuh **[K, ADR 0022 K2 dan BR-86]**

- Seluruh batasan tingkat riset dan modul dampak berlaku seperti sekarang untuk R0 dan epoch 1.
- ADR ini tidak membuka klaim baru, tidak mengubah `ScanReport`, dan tidak mengubah aturan AGENTS.md bagian 3 untuk modul dampak.

## Konsekuensi

- `product.md` bagian 1–3, `glossary.md`, dan `AGENTS.md` bagian 1 dan 3 perlu disusun ulang menurut tiga tingkat ini (ADR 0025 A-01 sampai A-03, A-06).
- Agent yang bekerja di repository harus bisa membedakan aturan platform dari aturan modul. Tanpa itu, fitur platform baru akan ditolak oleh aturan modul dampak, misalnya karena "tidak menghasilkan estimasi dampak".
- BR-07 ("satu metrik untuk riset dan produk") dibaca sebagai aturan modul dampak. Teksnya perlu diubah agar tidak terbaca sebagai aturan platform.

## Alternatif yang ditolak

- **Menghapus batasan riset dari dokumen produk.** Klaim mode *learned* kehilangan pagar buktinya, dan BR-64 tidak bisa ditegakkan.
- **Membiarkan batasan riset berlaku untuk seluruh platform.** Kapabilitas yang ditetapkan ADR 0022 K1 (profiling, deteksi anomali, data Terusan) tetap di luar scope.
- **Repository terpisah per modul sekarang.** Belum ada modul kedua. Keputusan repository tunggal ([ADR 0016](0016-paket-keputusan-pra-r1.md)) tetap berlaku sampai ada alasan baru.
