# Rencana Eksekusi Ceteris

Dokumen ini menurunkan roadmap di [product.md](product.md) bagian 5 menjadi **sprint dan phase** yang berurutan, lengkap dengan scope, deliverable, dan kriteria selesai. Ia tidak mengubah roadmap, aturan, atau arsitektur; bila bertentangan, dokumen sumber menang ([AGENTS.md](../AGENTS.md) bagian 2).

Penanda: **[F]** fakta terverifikasi · **[K]** keputusan desain · **[T]** terbuka.

**Status dokumen:**
- **Sprint A–D (Phase 0–11, G1–G7):** disetujui pemilik repo pada 10/11/2026 **[K]** dan selesai 07/12/2026 **[F]**. Isinya tidak diubah oleh revisi ini, kecuali penanda "gerbang terakhir" pada G7.
- **Sprint E–H (Phase 12–21, G8–G11):** keputusan KP-1 dan KP-3 sampai KP-8 serta penambahan kontrak `/v1` disetujui pemilik repo 07/12/2026 **[K]** ([ADR 0029](decisions/0029-paket-keputusan-pra-produksi.md)); pemilik repo meminta debt dikerjakan lebih dulu, dan keadaan tiap debt dicatat di register audit. Gerbang G8–G11 tetap **[T]** sampai disetujui pemilik repo. Isinya disusun dari audit pasca-G7, yaitu [production-readiness-plan.md](production-readiness-plan.md). Audit itu memuat bukti kode, register debt (ID `U-`, `D-`, `B-`, `S-`, `W-`, `Q-`, `T-`), dan alasan pemilihan stack. Dokumen ini hanya memuat urutan, scope, deliverable, dan kriteria selesai, dan merujuk ID debt tanpa mengulang buktinya.

## 1. Prinsip

1. **Berurutan.** Satu phase dimulai hanya setelah kriteria selesai phase sebelumnya terpenuhi. Tidak ada tanggal atau durasi; yang ada hanya rilis, gerbang, dan kriteria keluar (AGENTS.md bagian 4). Pengecualian:
   - jalur riset epoch 1 berjalan sejajar dengan Phase 6–8 ([ADR 0015](decisions/0015-epoch-1-sejajar-sprint-c.md)) dan sesudahnya;
   - phase yang ditandai "sejajar" di peta bagian 2, karena berkas yang disentuhnya tidak beririsan.
2. **Tujuan akhir rencana adalah R1 produksi (G11).** Satu instans Ceteris yang dioperasikan tim, berisi web dan API, berjalan di produksi dengan rilis, cadangan, pemantauan, dan keamanan yang terbukti. Kriteria keluar R1 di `product.md` 5 terpenuhi. *Revisi 07/12/2026 (draf); sebelumnya: "gerbang terakhir adalah Web UI R1 (G7)".* Gate CI (R2), konektor (R3), dashboard dan trust (R4), serta modul ekosistem Terusan tetap di luar rencana ini.
3. **Desain mendahului visual.** Tidak ada kode UI, instalasi Next.js, mockup visual, atau komponen sebelum dokumen desain UI disetujui (G6). Phase 9 hanya menghasilkan dokumen; Phase 10–11 hanya boleh dimulai setelah persetujuan tertulis pemilik repo. Sejak G6, layar atau perilaku UI baru dicatat lebih dulu sebagai revisi `ui-design.md`, baru kemudian dikodekan.
4. **Klaim mengikuti bukti.** Semua angka mode learned berlabel *eksperimental* sampai G3 (BR-35). Hasil negatif diterima dan dilaporkan apa adanya. Kesiapan produksi **tidak** membuka klaim baru: label eksperimental tetap tampil sesuai [register klaim](claims-register.md).
5. **Tidak membangun fitur rilis berikutnya sebelum rilis berjalan selesai.** Selama Sprint E–H, fitur R2+ (F-L06–F-L15) dan fitur ekosistem tanpa ID (ADR 0025 A-05) tidak dibangun. *Revisi 07/12/2026 (draf); sebelumnya: "tidak membangun fitur R1+ selama R0 berjalan".* Satu-satunya pengecualian adalah KP-3: pembatasan laju login dan CLI pengguna, sebagai kebutuhan keamanan minimum.
6. **Pertahankan yang berjalan.** Sprint E–H tidak menulis ulang komponen yang lolos G1–G7. Perubahannya hanya perbaikan, penambahan non-merusak, dan pengerasan. Kontrak `ScanReport` 1.0 dan OpenAPI `/v1` hanya boleh bertambah (AC-10). Setiap penambahan butuh persetujuan pemilik repo (AGENTS.md bagian 8).
7. **Produksi dibuktikan, bukan dinyatakan.** Setiap kriteria produksi (deploy, cadangan, alert, rollback, beban) selesai hanya bila sudah **dijalankan** di staging atau produksi dan buktinya tercatat.

## 2. Peta sprint, phase, dan gerbang

```text
Sprint A  Fondasi dan data riset                              [selesai]
  Phase 0  Fondasi repo
  Phase 1  Data, korupsi, run store, learner
  Phase 2  Profil kualitas data           ──► G1
Sprint B  Bukti ilmiah (R0)                                   [selesai]
  Phase 3  Pilot dan scan eksperimental   ──► G2
  Phase 4  Korpus penuh dan artefak v1    ──► G3
  Phase 5  Validasi data kotor asli       ──► G4  ──► tinjauan H1
Sprint C  Platform R1                                         [selesai]
  Phase 6  Keputusan pra-R1 dan backlog
  Phase 7  API, worker, registry
  Phase 8  Histori, login, self-host      ──► G5
Sprint D  Web UI R1                                           [selesai]
  Phase 9  Desain UI (dokumen saja)       ──► G6  (persetujuan pemilik repo)
  Phase 10 Fondasi UI
  Phase 11 Implementasi F-L02             ──► G7
─────────────────────────────── draf [T] mulai di sini ───────────────────────────────
Sprint E  Stabilisasi R1
  Phase 12 Keputusan pra-produksi dan kebersihan repo
  Phase 13 Ketahanan backend          ┐ sejajar
  Phase 14 Kesiapan produksi web      ┘           ──► G8   R1 stabil
Sprint F  Paket deploy dan CI/CD
  Phase 15 Paket deploy lengkap
  Phase 16 Rilis, staging, dan deploy             ──► G9   Staging dari image rilis
Sprint G  Operasi dan keamanan
  Phase 17 Observabilitas dan KPI     ┐
  Phase 18 Cadangan dan retensi       ├ sejajar
  Phase 19 Keamanan dan beban         ┘           ──► G10  Production readiness review
Sprint H  Go-live
  Phase 20 Peluncuran produksi
  Phase 21 Masa stabil dan uji pengguna R1        ──► G11  R1 produksi
```

Gerbang G1–G4 didefinisikan di [product.md](product.md) bagian 5.1 dan G5–G7 di bagian 5.3. Baris gerbang di bawah hanya mengaitkan gerbang dengan phase; definisinya tidak diulang. G8–G11 didefinisikan sementara di bagian Sprint E–H. Definisinya dipindahkan ke `product.md` 5.3 setelah disetujui (bagian 8).

**Alasan urutan Sprint E–H:**
- **E sebelum F:** image produksi pertama tidak boleh membawa bug yang sudah diketahui (B-01–B-05).
- **F sebelum G:** observabilitas, cadangan, dan uji beban butuh staging yang menyerupai produksi.
- **H hanya setelah G10.**
- **Phase 13 dan 14 sejajar:** masing-masing hanya menyentuh `server/` atau `web/`. Satu-satunya titik temu adalah snapshot OpenAPI. Phase 13 memperbaruinya lebih dulu, lalu Phase 14 meregenerasi tipe.
- **Phase 17–19 sejajar:** berkasnya terpisah (logging dan metrik, skrip operasi, auth).

## 3. Kriteria selesai yang berlaku di setiap phase

Selain kriteria khusus phase, setiap phase menunggu hal berikut:

- Build, `ruff check`, `ruff format --check`, dan `mypy` bersih; uji yang relevan lulus.
- Setiap aturan `BR-xx` yang diimplementasikan punya uji yang disebut di kolom Verifikasi, dengan ID aturan di nama atau docstring uji.
- Dokumen yang terdampak diperbarui; keputusan baru menjadi ADR di `docs/decisions/`.
- Tidak ada dependensi baru tanpa pemeriksaan lisensi dan persetujuan.
- Catatan serah-terima singkat (apa yang berubah, apa yang sengaja tidak, risiko, langkah berikutnya) dan tinjauan oleh peran yang berbeda dari pembuatnya (`WORKFLOW.md` bagian 8 dan 11).

Tambahan untuk Phase 12–21 **[T]**:

- Butir debt yang ditutup ditandai di register audit, dengan tanggal dan commit atau PR.
- Uji integrasi (Compose) dan e2e full-stack lulus sejak keduanya masuk CI (Phase 12 dan Phase 14). Phase berikutnya tidak boleh mematikannya.
- Uji AC-1–AC-12 dan uji wajib AGENTS.md bagian 6 tetap lulus. Pengerasan tidak boleh mengubah hasil scan.
- Perubahan yang memengaruhi operator (env baru, layanan baru, langkah migrasi) masuk `self-host.md` dan `CHANGELOG.md` di PR yang sama.

---

## Sprint A — Fondasi dan data riset

### Phase 0 — Fondasi repo

**Status: selesai.**

| | |
| --- | --- |
| Scope | Dokumen, aturan agent, ADR 0001–0004, kerangka paket `ceteris`, perkakas kualitas |
| Deliverable | `docs/`, `AGENTS.md`, `.mcp.json`, `pyproject.toml`, `uv.lock`, `.gitignore`, 10 modul stub, uji impor AC-3 |
| Kriteria selesai | Terpenuhi: 2 uji lulus; `ruff`, format, dan `mypy` strict bersih; semua di `main` |

### Phase 1 — Data, korupsi, run store, learner acuan

**Status: selesai; gate disetujui pemilik repo pada 11/11/2026.** Keputusan: [ADR 0008](decisions/0008-protokol-korpus-dan-semantik-korupsi.md). Hal yang dibawa ke Phase 2: sumber keacakan learner acuan (`business-rules.md` bagian 11, #11).

| | |
| --- | --- |
| Scope | F-S01 `corpus`, F-S02 `corrupt`, F-S03 `train`, F-S07 `store` |
| Deliverable | Loader OpenML-CC18 dengan hash dan lisensi tercatat; split tetap; fungsi korupsi deterministik; harness pelatihan learner acuan (LightGBM) yang mengukur ΔAUC; skema run store Parquet + DuckDB; turunan seed (BR-84); draf `configs/learner.yaml` dan `configs/corruption.yaml` |
| Kriteria selesai | Uji properti `affected_row_frac` sesuai level yang diminta (BR-82); uji determinisme (BR-03, AC-12); test set tidak pernah diubah dan korupsi hanya pada partisi latih (BR-80); unduhan ulang idempoten; setiap baris `run_log` mencatat commit dan seed; cakupan paket ≥ 80% (NFR-11) |
| Di luar scope | Profil, meta-model, scan |

### Phase 2 — Profil kualitas data dan G1

**Status: selesai; gate G1 disetujui pemilik repo pada 12/11/2026.** Keputusan dan bukti: [ADR 0010](decisions/0010-gate-g1.md). Yang dibekukan:

- learner acuan `1.0.0`;
- skema profil v1;
- parameter kontrak input;
- probe kebocoran;
- semantik korupsi K3a–K3e;
- `PROFILE_SEED`.

Hal yang dibawa ke Phase 3:

- grid level korupsi dan konfigurasi campuran (E0);
- evaluasi ambang kebocoran berbasis prior (Opsi B') pada noise class-conditional;
- bias estimator label noise pada dataset sulit;
- biaya profil per run;
- jumlah run yang gagal karena kelas kecil.

| | |
| --- | --- |
| Scope | F-S04 `dqprofile` v1 dan praproses kontrak input, F-S05 estimator label noise, kerangka pengukuran noise floor terukur (sisi `train`, F-S06); penerapan [ADR 0009](decisions/0009-paket-keputusan-g1.md): bagging di learner acuan dan probe, cleanlab untuk F-S05, mekanisme korupsi K3a–K3e pada F-S02 |
| Deliverable | `ceteris.dqprofile` v1 (satu implementasi untuk riset dan scan, AC-1); kontrak input dengan penolakan eksplisit (BR-10–BR-17); estimator label noise; harness probe noise floor |
| Syarat masuk | Ambang kolom ID dan kebocoran target ([ADR 0005](decisions/0005-ambang-kolom-id-dan-kebocoran-target.md)) dan kerangka RQ2b dan H5 ([ADR 0006](decisions/0006-kerangka-pengujian-rq2b-dan-h5.md)) sudah diputuskan |
| Kriteria selesai | Uji isolasi profil: `dqprofile` hanya menerima data kotor (BR-20, AC-2); uji impor AC-3 lulus; pelanggaran berat menghentikan scan tanpa estimasi parsial; spesifikasi learner acuan dan skema profil dibekukan sebagai versi |
| **Gerbang G1** | Lihat `product.md` 5.1. Setelah ini perubahan skema profil atau learner berarti versi baru (AGENTS.md bagian 5) |

---

## Sprint B — Bukti ilmiah (R0)

### Phase 3 — Pilot dan scan eksperimental

**Status: selesai; gate G2 disetujui pemilik repo pada 12/11/2026.** Bukti dan keputusan ada di [ADR 0011](decisions/0011-phase-3-dan-gate-g2.md).

- **Dibekukan:** [rencana analisis](analysis-plan.md) dan grid korupsi `1.0.0`, termasuk 10 campuran.
- **Diserahkan:**
  - meta-model pilot `0.1.0-pilot` (eksperimental);
  - `ScanReport` 1.0;
  - perintah `ceteris scan`.
- **Dibawa ke Phase 4:**
  - LODO bersarang;
  - OOD penuh;
  - potensi pemulihan;
  - ΔAUC relatif saat scan;
  - E1 korpus penuh.

| | |
| --- | --- |
| Scope | Pilot E0 pada 5 dataset; F-S08 (versi pilot), F-S09 baseline (a)–(d), F-S10 (prototipe kalibrator conformal), F-S13 `ceteris scan`, F-S14 status hasil |
| Deliverable | Rencana analisis bertanggal dan dibekukan (BR-86), memuat ukuran H2b dan tambahan H5 ([ADR 0006](decisions/0006-kerangka-pengujian-rq2b-dan-h5.md)); meta-model pilot; baseline; `ScanReport` v1 (Pydantic) dan CLI; status menurut BR-30–BR-35; keputusan mesin komputasi untuk korpus penuh |
| Keputusan yang harus ditutup | **[T]** BR #1 statistik noise floor dan jumlah seed probe; BR #4 kuantil conformal; BR #5 pemotongan interval di nol; arsitektur #7 mesin komputasi |
| Kriteria selesai | Uji kontrak `ScanReport` (BR-60); uji tabel status: contoh 2 dan contoh 5 di `business-rules.md` lulus persis; uji konsistensi jalur riset dan scan (BR-16); seluruh keluaran berlabel eksperimental (BR-35); pemuat artefak dipisah dari kode pelatihan agar uji AC-3 mencakupnya |
| **Gerbang G2** | Lihat `product.md` 5.1 |

### Phase 4 — Korpus penuh dan artefak v1

**Status: selesai; G3 disetujui pemilik repo 14/11/2026.** E1, LODO bersarang, laporan H1–H5, register klaim, dan artefak final `1.0.0` selesai. H1a, H1b, H2b, H4 (lemah), dan H5 lolos; H2 dan H3 gagal ([ADR 0012](decisions/0012-phase-4-dan-gate-g3.md), [register klaim](claims-register.md)).

| | |
| --- | --- |
| Scope | Pelatihan pada korpus penuh; F-S08, F-S10 (penuh, termasuk skor OOD), F-S11 evaluator LODO bersarang, F-S12 potensi pemulihan |
| Deliverable | Artefak v1 dengan metadata wajib (`profile_schema_version`, `learner_spec_version`, `corpus_snapshot`, tanggal latih, ringkasan coverage): meta-model, kalibrator, referensi OOD, laporan akurasi (MAE, coverage, Spearman per jenis korupsi, kondisi tidak andal); register klaim |
| Keputusan yang harus ditutup | **[T]** BR #2 validitas noise floor estimasi (H5); BR #3 ambang OOD tinggi dan pelebaran interval |
| Kriteria selesai | Hipotesis H1–H5 dilaporkan apa adanya, termasuk yang gagal; dataset uji LODO tidak dipakai melatih, men-tuning, atau mengkalibrasi (BR-81); versi profil dan versi artefak harus cocok, ketidakcocokan menghasilkan galat (AC-9); `ceteris scan` memuat artefak v1 tanpa melatih (AC-4); semua uji wajib AGENTS.md bagian 6 lulus |
| **Gerbang G3** | Lihat `product.md` 5.1 |

### Phase 5 — Validasi data kotor asli dan tinjauan H1

**Status: selesai; G4 disetujui pemilik repo 14/11/2026.** Epoch 0 ditutup dengan dua salinan arsip.
- E4 tidak memenuhi kriteria galat, sehingga KL-10 ditolak.
- BR-16 lolos.
- Holdout epoch 1 tersegel (15 dataset).
- Epoch 0 ditutup.
- H1 lolos, sehingga tinjauan H1 tidak memicu fallback `product.md` 5.2.

Rincian: [ADR 0014](decisions/0014-phase-5-e4-dan-holdout.md), [penutupan epoch 0](epochs/epoch-0/closure.md).

| | |
| --- | --- |
| Scope | E4 pada 3–5 pasangan data kotor-bersih nyata; uji konsistensi jalur akhir; penyegelan dataset holdout; penutupan epoch 0 ([ADR 0013](decisions/0013-epoch-eksperimen-dan-pelestarian.md)). X1 dipindah ke epoch 1 (ADR 0013 butir 3) |
| Deliverable | Laporan validasi eksternal; pembaruan laporan akurasi; `ScanReport` `schema_version` 1.0 yang dibekukan untuk dikonsumsi produk; `docs/epochs/epoch-0/` (manifest, log insight, laporan penutupan) dan arsip epoch 0 di luar git |
| Kriteria selesai | Galat ≤ 2× MAE LODO pada pasangan nyata, atau hasil negatif dilaporkan apa adanya; jalur riset dan jalur scan konsisten (BR-16); klaim akurasi pada data nyata hanya tampil sesuai bukti; daftar holdout disegel dan epoch 0 ditutup menurut kriteria tutup ADR 0013 butir 6 |
| **Gerbang G4** | Lihat `product.md` 5.1 |
| **Tinjauan H1** | Bila H1 gagal, lakukan bagian 5.2 `product.md` (klaim diganti "indikasi risiko" tanpa angka) dan tinjau ulang urutan Sprint C–D sebelum melanjutkan |

---

## Sprint C — Platform R1

**Jalur sejajar: epoch 1** ([ADR 0015](decisions/0015-epoch-1-sejajar-sprint-c.md)).
- Epoch 1 berjalan bersamaan dengan Phase 6–8 tanpa saling menahan: rencana analisis epoch 1 dibekukan, sisi model, sisi data, evaluasi pada holdout, lalu penutupan epoch 1 (ADR 0013).
- Selama Phase 7–8, platform memakai artefak `1.0.0`.
- Uji 5 ML engineer untuk kriteria keluar R1 menunggu epoch 1 ditutup.

### Phase 6 — Keputusan pra-R1 dan backlog

**Status: selesai 14/11/2026.** Semua hal terbuka berbatas "Sebelum R1" ditutup di [ADR 0016](decisions/0016-paket-keputusan-pra-r1.md), dan backlog R1 ada di [backlog/r1.md](backlog/r1.md). Draf Long-MVP tidak tersedia, sehingga backlog direkonstruksi dari dokumen repository.

| | |
| --- | --- |
| Scope | Menutup semua hal terbuka berbatas "Sebelum R1"; menulis backlog R1 |
| Deliverable | ADR untuk tiap keputusan di bawah (dengan nomor ADR berikutnya yang tersedia); user story F-L01–F-L05 beserta acceptance criteria dipindahkan dari draf Long-MVP ke backlog |
| Keputusan yang harus ditutup | **[T]** satu repository atau dipisah (arsitektur #1); versi hosted di R1 atau tidak (arsitektur #3); batas ukuran unggahan dan strategi sampling (arsitektur #5, BR #7); alias endpoint draf awal (arsitektur #6); model distribusi (product 7.2 #1) |
| Ketidaksesuaian dokumen | **[T]** F-L05 menyebut login di R1, sedangkan `architecture.md` bagian 2 menempatkan OIDC di R2. Tentukan mekanisme login R1 dan perbaiki dokumen yang keliru |
| Kriteria selesai | Tidak ada hal terbuka berbatas "Sebelum R1" yang tersisa; ADR tersimpan; dokumen yang terdampak diperbarui dalam satu tempat yang bertanggung jawab |

### Phase 7 — API, worker, dan model registry

**Status: selesai 14/11/2026** ([ADR 0018](decisions/0018-phase-7-api-worker-registry.md), [ADR 0019](decisions/0019-object-store-seaweedfs.md)). API `/v1`, worker, registry dengan gate BR-63, metadata store, object store, dan Docker Compose sudah ada. Uji AC-5, AC-6, schemathesis, dan NFR-2 indikatif lulus tanpa Docker. `docker compose up` dan uji `integration` dengan Postgres, Redis, dan SeaweedFS sungguhan juga lulus.

| | |
| --- | --- |
| Scope | F-L01 REST API dan worker antrian, F-L04 model registry |
| Deliverable | FastAPI di bawah `/v1` (`POST /datasets`, `POST /scans`, `GET /scans/{id}`, `GET /scans/{id}/report`); worker yang membungkus `ceteris.scan`; Redis Queue; Postgres; object store S3-compatible; registry artefak dengan manifest; bentuk galat `{"error": {...}}`; Docker Compose |
| Kriteria selesai | `ScanReport` identik di CLI, Python API, dan REST (AC-5; uji konsistensi jalur SDK vs API); API, antrian, dan metadata store tidak menyimpan data mentah (AC-6); akses sumber data read-only (AC-7); worker hanya membaca registry (AC-4); contract test dan uji schemathesis lulus; artefak baru hanya dirilis bila tidak lebih buruk dari yang sebelumnya (BR-63, NFR-8); NFR-2 (p95 ≤ 300 ms untuk endpoint sinkron) dan NFR-9 (trace berkorelasi `scan_id`) terpenuhi |

### Phase 8 — Histori, login, dan self-host

**Status: selesai; G5 disetujui pemilik repo 15/11/2026.** NFR-1 lolos setelah optimasi ([ADR 0020](decisions/0020-phase-8-histori-login-self-host.md)).
- Login akun lokal dan token, histori dan perbandingan (BR-61, BR-62), migrasi Alembic, TLS lewat Caddy, CI, dan panduan [self-host](self-host.md) sudah ada; semuanya tervalidasi di Docker Compose.
- Uji beban NFR-1: median 304,6 detik pada pengukuran pertama, lalu 260,7 detik setelah optimasi yang tidak mengubah hasil; batasnya 300 detik.
- Helm chart ditunda (K1).

| | |
| --- | --- |
| Scope | F-L03 histori dan perbandingan antar-scan, F-L05 login dan paket self-host |
| Deliverable | `GET /datasets/{id}/scans`; login sesuai keputusan Phase 6; paket self-host (Docker Compose, Helm chart bila diputuskan); pipeline CI dengan SAST, pemindaian dependensi dan lisensi (NFR-6) |
| Kriteria selesai | Uji beban: scan median ≤ 5 menit untuk 100.000 baris × 100 kolom (NFR-1); enkripsi dan TLS sesuai NFR-5; retensi sesuai NFR-7 bila hosted dibangun; kontrak API berversi (NFR-10, AC-10); perbandingan antar-scan hanya pada versi model yang sama dan scan lama tidak dihitung ulang otomatis (BR-61, BR-62) |
| **Gerbang G5** | Lihat `product.md` 5.3 |

---

## Sprint D — Web UI R1

### Phase 9 — Desain UI (dokumen saja)

| | |
| --- | --- |
| Scope | Desain F-L02 (unggah lewat web dan laporan HTML). **Tidak ada kode, instalasi, atau visual hi-fi.** |
| Deliverable | Dokumen desain UI di `docs/design/ui-design.md`, dengan wireframe low-fi yang digambar agent sebagai SVG ([ADR 0027](decisions/0027-wireframe-oleh-agent.md), mengubah [ADR 0021](decisions/0021-figma-manual-menggantikan-figcraft.md)) (alur pengguna dari unggah sampai laporan; arsitektur informasi; wireframe low-fidelity; inventaris komponen shadcn/ui per layar sesuai ADR 0003; spesifikasi tiap grafik ECharts; keadaan kosong, memuat, galat, dan penolakan kontrak input; aturan tampil ketidakpastian dan status `tidak_yakin`; rencana aksesibilitas; rencana pengujian UI); ADR bila ada keputusan baru |
| Keputusan yang harus ditutup | **[T]** label status UI terhadap BR-50/BR-51 dan presisi ΔAUC, tanda, koma desimal, format tanggal (ADR 0003, pedoman 7 dan 8); apakah tampilan histori (F-L03) masuk UI R1; kalimat kondisi (BR-06) dan label eksperimental (BR-35) selalu menyertai angka |
| Kriteria selesai | Setiap layar punya daftar komponen dan keadaan; setiap grafik punya data masukan yang dipetakan ke field `ScanReport`; tidak ada kebutuhan UI yang menghitung status sendiri |
| Status | **Selesai; G6 disetujui 05/12/2026** oleh pemilik repo. Paket dan serah-terima di [design/reviews/w6-paket-g6.md](design/reviews/w6-paket-g6.md). Phase 10 dan 11 boleh dimulai |
| **Gerbang G6** | Lihat `product.md` 5.3. **Tanpa G6, Phase 10 dan 11 tidak dimulai** |

### Phase 10 — Fondasi UI

| | |
| --- | --- |
| Scope | Kerangka aplikasi Next.js sesuai desain yang disetujui |
| Deliverable | Aplikasi Next.js; `components.json` dan shadcn/ui; tema dari token desain (mode terang dan gelap); pembungkus `<CeterisChart>` (tema dari CSS variable, resize, loading dan kosong, `aria` dan `decal`, impor modular); klien API dari OpenAPI; kerangka Playwright dan jalur CI |
| Kriteria selesai | Uji pembungkus grafik (tema berganti, resize saat sidebar dilipat, keadaan kosong); lint, tipe, dan build bersih; setiap komponen yang dipakai tercatat beserta alasannya (AGENTS.md butir 12); UI tidak menghitung status sendiri |
| Status | **Selesai 06/12/2026** (PR #19 dan #20 digabung). Daftar dan detail dataset (ADR 0028 K4) di `server/`; fondasi di `web/` ([web/README.md](../web/README.md)): shadcn/ui, tema terang dan gelap, `<CeterisChart>`, klien API dari OpenAPI, sesi cookie dan BFF (ADR 0028 K3), Playwright, job CI `web`. Pemilih tema di `NavUser` dan layar 00–05 dibangun di Phase 11 |

### Phase 11 — Implementasi F-L02

| | |
| --- | --- |
| Scope | Halaman unggah, status scan, dan laporan; ekspor laporan HTML |
| Deliverable | Unggah dan polling status; laporan dengan tabel temuan (shadcn + TanStack Table), grafik ECharts sesuai spesifikasi, status berupa ikon dan teks, kalimat kondisi dan label eksperimental; penanganan penolakan kontrak input; ekspor HTML |
| Kriteria selesai | Alur unggah → laporan lulus uji Playwright; tampil benar mulai lebar 390 px; dapat dinavigasi dengan papan ketik; tidak ada angka tanpa interval dan kalimat kondisi (BR-06); keluaran sesuai `ScanReport` dengan label eksperimental bila berlaku (BR-35); kebijakan retensi data ditampilkan di layar unggah bila hosted dibangun (BR-72); tinjauan aksesibilitas dan tinjauan Critic selesai |
| Status | **Selesai; G7 disetujui 07/12/2026** oleh pemilik repo (PR #21–#23). Umpan balik satu klik di `server/` (ADR 0028 K4, migrasi `0003`); layar 00–05 di `web/` ([web/README.md](../web/README.md)). Bukti kriteria selesai dan tinjauan di [design/reviews/g7-paket.md](design/reviews/g7-paket.md). Kebijakan retensi (BR-72) tidak ditampilkan karena hosted tidak dibangun. *Carry-forward* P-3, D-1, dan W5-K4 masuk register audit sebagai U-2, U-3, dan U-4 |
| **Gerbang G7** | Lihat `product.md` 5.3. Semula gerbang terakhir rencana. Sejak revisi 07/12/2026 (draf), rencana berlanjut ke Sprint E |

---

## Sprint E — Stabilisasi R1 **[T]**

**Tujuan sprint:** semua debt yang diketahui pada kode R1 ditutup sebelum ada image produksi pertama. Repo dan dokumen mencerminkan keadaan sebenarnya, dan keputusan produksi diambil di awal.

### Phase 12 — Keputusan pra-produksi dan kebersihan repo

Polanya sama dengan Phase 6: keputusan ditutup dulu, kode menyusul.

| | |
| --- | --- |
| Tujuan | Semua keputusan yang menahan Sprint E–H ditutup; dokumen, perkakas, dan CI mencerminkan keadaan R1 yang sebenarnya |
| Scope | KP-1–KP-8 (bagian 4); T-01–T-05, Q-01–Q-05, Q-07, B-12, Q-02 (job integrasi) |
| Deliverable — keputusan | ADR 0029 "paket keputusan pra-produksi", berisi KP-1–KP-8 dengan alasan dan alternatif yang ditolak. Target NFR-3 disesuaikan dengan bentuk deploy (KP-1) |
| Deliverable — dokumentasi | AGENTS.md bagian 1 dan 5; `product.md` dan `architecture.md` bagian 1 ("belum ada kode" dihapus); `architecture.md` 6.4 (`format=html` → ekspor web, ADR 0026 K6), 8 (NFR-3), dan 10 (struktur repo nyata, termasuk `validation`, `server/`, `web/`, keputusan KP-6 tentang `notebooks/`); `self-host.md` (Web UI sudah ada); glosarium "Sprint dan phase"; catatan bahwa `finding` dan `impact_estimate` dipertahankan untuk audit (B-12) |
| Deliverable — perkakas | `.gitattributes` `* text=auto eol=lf` (Q-07); `.claude/` diisi atau stub dihapus (T-04); `polars` dihapus dan `statsmodels` dipindah ke grup dependensi riset (Q-03); helper hash disatukan (Q-04); `ruff` mengecualikan atau merapikan skrip wireframe di `docs/` |
| Deliverable — CI | Job `test` menjalankan `pytest --cov=ceteris --cov=ceteris_server` dengan `fail_under` (Q-01). Job baru `integration` menjalankan `docker compose -f compose.yaml -f compose.test.yaml up` dan `pytest -m integration` di setiap PR (Q-02) |
| Kriteria selesai | ADR 0029 disetujui; CI hijau dengan gerbang cakupan dan job integrasi aktif. Cakupan `server` diukur dulu, lalu ambangnya ditetapkan dan dicatat. `ruff format --check` lulus di Windows dan Linux. `uv.lock` tanpa paket yang tidak dipakai. Tidak ada pernyataan basi yang tersisa di daftar T-01/T-02 |
| Di luar scope | Perubahan perilaku kode; perubahan `ScanReport` atau OpenAPI |
| Bergantung | G7 |

### Phase 13 — Ketahanan backend

| | |
| --- | --- |
| Tujuan | Tidak ada jalur yang diketahui menghasilkan 500 tanpa amplop, kehilangan job, scan macet, kehabisan memori, atau migrasi yang berebut |
| Scope | B-01–B-11, D-11, U-1, U-3, U-4 |
| Deliverable — core | Validasi `x-request-id`: ≤ 64 karakter dan karakter aman, selain itu dibuat baru (B-01). Penangan `Exception` umum dengan amplop `{"error":…}` dan log `trace_id` (B-02). Unggahan di-*spool* ke berkas sementara lalu di-*stream* ke object store; I/O sinkron pindah ke threadpool (B-03). Urutan tulis dengan kompensasi: objek dihapus bila insert gagal, scan `failed` bila enqueue gagal (B-04). RQ `Retry` dan `failure_ttl`, `run_scan` idempoten, dan reaper untuk scan `running` yang melewati `job_timeout` (B-05). Konteks worker dibangun sekali per proses, diukur dengan worker *forking* (B-06) |
| Deliverable — database | Layanan sekali jalan `migrate` dengan `pg_advisory_lock`; API dan worker tidak lagi bermigrasi saat mulai (D-11). Migrasi `0004` hanya menambah indeks FK dan `created_at` (B-07). `pool_pre_ping` dan `pool_recycle` (B-08). Aturan *expand–contract* untuk migrasi berikutnya dicatat di ADR 0029 |
| Deliverable — API | `current_user` diresolusi sekali; penulisan `last_used_at` dibatasi (B-09). Lapisan `services/` untuk operasi tulis tanpa mengubah kontrak (B-10). Paginasi opsional non-merusak pada daftar (B-11). **Penambahan kontrak (butuh persetujuan, AGENTS.md bagian 8):** `DELETE /v1/scans/{id}` soft delete, yang menutup US2.1 butir 4 (U-1); kode galat `unreadable` (U-4); nama dataset di `ScanOut` (U-3) |
| Kriteria selesai | Ada uji regresi untuk B-01–B-05, termasuk header 65 karakter terhadap Postgres di job integrasi. Memori API saat unggah 500 MB diukur dan tidak tumbuh sebanding ukuran berkas. `docker compose up` dengan API dan worker tidak lagi menjalankan dua migrasi. Snapshot OpenAPI baru hanya bertambah dan lulus uji kontrak. `ScanReport` tetap 1.0. AC-1–AC-12 lulus |
| Di luar scope | RBAC, gate, perubahan definisi status atau ΔAUC; endpoint R2 |
| Bergantung | Phase 12 (ADR 0029, gerbang cakupan, job integrasi) |

### Phase 14 — Kesiapan produksi web (UI/UX)

| | |
| --- | --- |
| Tujuan | Web UI berperilaku benar di build produksi: galat, sesi habis, jaringan putus, dan halaman tidak ditemukan punya keadaan yang dirancang; design system konsisten; uji berjalan terhadap build produksi |
| Scope | W-01–W-09, S-05, U-2, U-5 (persiapan), Q-06, W-04 |
| Deliverable — UI/UX | Revisi `ui-design.md` lebih dulu (prinsip 3) untuk keadaan global: `error.tsx`, `global-error.tsx`, `not-found.tsx`, dan `loading.tsx` dengan komponen shadcn yang sudah terpasang (`Empty`, `Alert`, `Skeleton`). Teks katalog untuk `unreadable` (U-4 dari Phase 13). Polling pertama segera untuk scan yang sudah `done` (W-07). Mode tema "Sistem" mengikuti perubahan OS (W-06). Font monospace yang benar-benar dimuat (W-05) |
| Deliverable — design system | `web/README.md` menjadi sumber tunggal inventaris komponen dan token. Duplikasi digabung: alias `ScanReport`, penanganan 401 per loader, pemetaan 422, amplop galat, pita eksperimental (W-08). Elemen buatan sendiri yang punya padanan shadcn (`Label`, `Card`) diganti, sesuai AGENTS.md butir 12. Paket `cn` diganti utilitas lokal `clsx` + `tailwind-merge` (S-05, KP-7) |
| Deliverable — keamanan web | Validasi env saat start: `CETERIS_API_URL` wajib di produksi (W-02). `poweredByHeader: false`. CSP dengan hash untuk skrip tema inline. Pengalihan login benar di belakang reverse proxy, diuji (U-2). Log galat BFF tanpa token (W-03, persiapan Phase 17). Rute `/uji/grafik` tidak ikut build produksi |
| Deliverable — uji | `next.config` `output: "standalone"`. Playwright menjalankan `next build && next start`, bukan `next dev` (W-04, Q-06). Uji statik diperketat: impor `echarts` langsung di luar `<CeterisChart>` dan ekspor, serta perbandingan terhadap `threshold`/`ood_score` (W-09) |
| Kriteria selesai | Suite Playwright lulus terhadap build produksi di CI **dan** di Windows tanpa timeout. axe WCAG 2.1 A/AA tetap bersih di layar 00–05 termasuk keadaan global baru. 390 px dan navigasi papan ketik tetap lulus. `pnpm build` menghasilkan *standalone*. Header CSP tidak memicu galat konsol |
| Di luar scope | Layar kelola token (ADR 0026 K5 tetap); layar perbandingan antar-scan (ui-design K-3); tombol hapus scan di UI, kecuali `ui-design.md` direvisi dan disetujui |
| Bergantung | Phase 12 (KP-7); snapshot OpenAPI Phase 13 untuk `unreadable` dan field baru |

**Gerbang G8 — R1 stabil [T].** Butir P0 dan P1 di register audit bagian 2.1, 2.3, 2.5, dan 2.6 tertutup atau berstatus *risk accepted* tertulis. Job integrasi dan e2e build produksi hijau di CI. Penambahan kontrak `/v1` disetujui dan snapshot diperbarui. Tinjauan Critic atas Phase 12–14 selesai. Pemilik repo menyetujui.

---

## Sprint F — Paket deploy dan CI/CD **[T]**

**Tujuan sprint:** satu paket yang dapat dipasang dari klon bersih atau dari image rilis, dengan staging yang menyerupai produksi dan rollback yang terbukti.

### Phase 15 — Paket deploy lengkap

| | |
| --- | --- |
| Tujuan | `docker compose up` dari klon bersih menyajikan web dan API lewat TLS, dengan konfigurasi aman sebagai bawaan |
| Scope | D-01, D-03, D-05–D-10, S-04 |
| Deliverable — infrastruktur | `web/Dockerfile` multi-stage (standalone, non-root, `HEALTHCHECK`). Compose menambah layanan `web` dan `migrate`; healthcheck untuk semua layanan dan `depends_on` berbasis kesehatan; Redis dengan AOF, volume, dan `requirepass` (D-06); identitas SeaweedFS non-admin (S-04); tag image pihak ketiga dipin sampai digest (D-09). Caddyfile merutekan `/v1/*`, `/docs`, dan `/openapi.json` ke API dan selainnya ke web, dengan HSTS, `nosniff`, `Referrer-Policy`, dan `frame-ancestors` (D-07) |
| Deliverable — image Python | Multi-stage: `uv` tidak ikut image akhir, tanpa `chown` ganda, base dipin digest, tanpa `apt-get upgrade` yang tidak reprodusibel, dan `HEALTHCHECK` (D-08). Uvicorn dengan `--proxy-headers`, `--forwarded-allow-ips`, dan jumlah worker yang dapat diatur (D-10). Ukuran image dicatat sebelum dan sesudah |
| Deliverable — konfigurasi | `.env.example` lengkap. `CETERIS_ENV=production` membuat API, worker, dan web menolak start bila rahasia bawaan dev dipakai atau env wajib kosong (D-03). `GET /v1/health/ready` memeriksa DB, Redis, dan S3 (penambahan non-merusak, D-05) |
| Deliverable — uji | Job CI `e2e-stack`: Compose penuh dengan TLS CA internal, lalu Playwright alur masuk → unggah → laporan → ekspor terhadap server asli dan worker asli (menutup risiko 1 g7-paket). Trivy untuk image web |
| Kriteria selesai | Dari klon bersih: `cp .env.example .env`, isi rahasia, lalu `docker compose up -d` menyajikan layar 00–05 dan `/v1` di `https://<domain>`. Start dengan rahasia bawaan ditolak di mode produksi (diuji). Kedua image lolos Trivy. Header keamanan diverifikasi otomatis. `e2e-stack` hijau. `self-host.md` diperbarui |
| Di luar scope | Kubernetes/Helm (ADR 0020 K1); pemisahan image API dan worker, kecuali ukuran terukur menuntutnya (ADR 0018) |
| Bergantung | G8; KP-1 |

### Phase 16 — Rilis, staging, dan deploy

| | |
| --- | --- |
| Tujuan | Setiap rilis dapat dilacak ke commit, dipasang tanpa build di server, dan di-rollback |
| Scope | D-02, D-14, Q-05, S-06, T-05 (panduan rilis) |
| Deliverable — versi | Satu sumber versi semver di `pyproject.toml`, dibaca `ceteris.__version__` dan disinkronkan ke `web/package.json`. `CHANGELOG.md` (Q-05) |
| Deliverable — CI/CD | Workflow `release` saat tag `v*`: build, Trivy, SBOM CycloneDX dari Trivy, publikasi image ke GHCR, dan aset rilis berupa bundel artefak model plus checksum (D-14, KP-5). Workflow `deploy` per GitHub Environment: staging dari tag secara otomatis, produksi dengan persetujuan manual. Urutannya: `migrate`, lalu `compose pull && up -d` di VM lewat SSH, lalu uji asap |
| Deliverable — rantai pasok | Dependabot untuk pip, npm, GitHub Actions, dan Docker. Secret scanning dan push protection aktif. `CODEOWNERS`. Semua action dipin ke SHA. Semgrep dan pip-audit dipin versinya (S-06) |
| Deliverable — dokumentasi | `docs/release.md`: membuat rilis, rollback, aturan migrasi *expand–contract*, dan menerbitkan artefak model ke registry dengan gate BR-63 |
| Kriteria selesai | Tag `v1.0.0-rc.1` menghasilkan image dan SBOM di GHCR. Staging terpasang dari image itu tanpa `--build`. Rollback ke rc sebelumnya **dilatih** dan durasinya dicatat. Artefak `1.0.0` terpasang di registry staging dari aset rilis. `e2e-stack` lulus terhadap staging |
| Di luar scope | Deploy produksi (Phase 20); penandatanganan image (setelah G11) |
| Bergantung | Phase 15; VM dan domain staging (KP-2) |

**Gerbang G9 — Staging dari image rilis [T].** Staging dipasang dari tag lewat workflow `deploy`. Uji asap dan `e2e-stack` lulus terhadap staging. Rollback terbukti. Pemilik repo menyetujui.

---

## Sprint G — Operasi dan keamanan **[T]**

**Tujuan sprint:** operator tahu lebih dulu bila ada masalah, data bisa dipulihkan, serangan yang diketahui tertutup, dan performa terbukti di mesin setara produksi. Ketiga phase berjalan sejajar setelah G9.

### Phase 17 — Observabilitas dan KPI

| | |
| --- | --- |
| Tujuan | Kegagalan layanan, antrian, dan disk terdeteksi sebelum pengguna melapor. Setiap scan dapat ditelusuri. KPI R1 terbaca |
| Scope | D-12, W-03, U-7; NFR-9 penuh |
| Deliverable — log dan jejak | Log JSON untuk uvicorn (akses), worker, dan BFF web, dengan `trace_id` dan `scan_id`. Rotasi log Docker. `trace_id` diteruskan dari web → API → worker |
| Deliverable — metrik dan alert | `/metrics` internal, tidak diekspos Caddy, berisi latensi per rute, kedalaman antrian, durasi scan, dan hitungan gagal per kode (`prometheus-client`, KP-7). Alert minimum: API tidak siap, antrian menumpuk, laju gagal scan, disk > 80%, sertifikat TLS dan token mendekati kedaluwarsa, dan cadangan gagal, dikirim ke kanal yang ditetapkan KP-4. *Profile* Compose `observability` opsional (KP-4) |
| Deliverable — KPI produk | CLI `ceteris_server.kpi` yang menghitung KPI `product.md` 6.2 dari metadata store tanpa data mentah (AC-6): aktivasi, pemakaian berulang, tingkat OOD, tingkat penolakan input, waktu ke laporan, dan north star dari `scan_feedback` |
| Deliverable — dokumentasi | `docs/runbook.md`: gejala → diagnosis → tindakan untuk setiap alert |
| Kriteria selesai | Setiap alert dipicu sekali di staging dan sampai ke kanalnya. Satu scan ditelusuri dari permintaan web sampai worker lewat satu `trace_id`. Laporan KPI berjalan di staging. Uji membuktikan kata sandi, token, dan isi baris data tidak pernah masuk log (NFR-5, AC-6) |
| Bergantung | G9; KP-4, KP-7 |

### Phase 18 — Cadangan, retensi, dan pemulihan

| | |
| --- | --- |
| Tujuan | Metadata dan object store dapat dipulihkan ke titik yang konsisten; data mentah tidak disimpan lebih lama dari kebijakan |
| Scope | D-04, D-13 |
| Deliverable — cadangan | Layanan `backup` terjadwal yang mengambil `pg_dump` dan salinan volume object store dalam satu set, lalu mengirimnya terenkripsi ke lokasi offsite dengan restic (KP-7). Skrip `restore`. Target RPO dan RTO ditetapkan di KP-8 |
| Deliverable — retensi | Job `retention` yang menghapus snapshot lebih tua dari N hari dan snapshot scan yang di-soft-delete. Estimasi, profil agregat, dan laporan tetap disimpan (AC-6, `architecture.md` 6.3). Kebijakan retensi tampil di layar unggah lewat teks katalog, sesuai revisi `ui-design.md` (KP-8) |
| Deliverable — dokumentasi | `docs/backup-restore.md` |
| Kriteria selesai | Latihan restore penuh ke VM kosong berhasil, dan durasinya dicatat terhadap RTO. Laporan lama tetap terbuka setelah restore. Uji retensi otomatis lulus (analog NFR-7). Snapshot scan yang belum selesai tidak pernah dihapus (diuji) |
| Bergantung | G9; KP-7, KP-8 |

### Phase 19 — Keamanan dan beban

| | |
| --- | --- |
| Tujuan | Permukaan serangan yang diketahui tertutup; NFR performa terbukti di staging |
| Scope | S-01–S-03, U-5; NFR-1, NFR-2, NFR-3 (target dari KP-1) |
| Deliverable — authN | Pembatasan laju login per IP dan per akun di Redis, lockout sementara, dan pesan yang seragam (S-01, KP-3). Opsi masa berlaku token API: bawaannya tetap "sampai dicabut" (ADR 0020 K3), ditambah pembersihan token kedaluwarsa (S-03) |
| Deliverable — authZ dan siklus hidup | CLI `user` dengan subperintah `list`, `disable`, `enable`, dan `reset-password`. Mengganti kata sandi mencabut semua token sesi (S-02). Kesetaraan pengguna R1 tetap berlaku; RBAC di R2 (F-L09) |
| Deliverable — tinjauan | Threat model STRIDE singkat di `docs/security.md`. Pindai DAST dasar terhadap staging. Audit dependensi terakhir |
| Deliverable — beban dan aksesibilitas | NFR-1 diukur di VM staging; NFR-2 diukur dengan Locust (KP-7); NFR-3 diukur sesuai target KP-1. Uji pembaca layar manual (NVDA) pada layar 00–05 (U-5) |
| Kriteria selesai | Brute force terhadap login terbatasi (diuji). NFR-1 median ≤ 5 menit dan NFR-2 p95 ≤ 300 ms di staging, atau hasil negatif dilaporkan apa adanya beserta rencananya. Temuan DAST berseveritas tinggi ditutup. Temuan pembaca layar dicatat dan yang P1 ditutup |
| Di luar scope | RBAC, OIDC, audit log (F-L09, R2) |
| Bergantung | G9; KP-3, KP-7 |

**Gerbang G10 — Production readiness review [T].** Daftar periksa ditandatangani pemilik repo:
- semua P0 dan P1 di register audit tertutup atau berstatus *risk accepted* tertulis;
- alert, cadangan, restore, dan rollback sudah dijalankan dan buktinya tercatat;
- NFR-1 dan NFR-2 sudah diukur;
- runbook, panduan rilis, panduan restore, dan dokumen keamanan lengkap;
- tinjauan Critic atas Sprint E–G selesai.

---

## Sprint H — Go-live **[T]**

### Phase 20 — Peluncuran produksi

| | |
| --- | --- |
| Tujuan | Instans produksi berjalan dari rilis `v1.0.0` dengan pemantauan dan cadangan aktif sejak awal |
| Scope | Provisioning VM produksi dengan disk terenkripsi (NFR-5); DNS dan sertifikat ACME; rahasia di `.env` yang tidak pernah di-commit atau di secret manager; akun admin pertama; artefak `1.0.0` diterbitkan dari aset rilis dengan label eksperimental (BR-35); deploy `v1.0.0` lewat persetujuan manual; uji asap |
| Kriteria selesai | Uji asap (masuk → unggah → laporan → ekspor) lulus di produksi. Cadangan pertama dan satu restore uji ke lingkungan terpisah berhasil. Alert terhubung. Label eksperimental tampil di setiap layar sesuai register klaim |
| Bergantung | G10; KP-2 |

### Phase 21 — Masa stabil dan uji pengguna R1

| | |
| --- | --- |
| Tujuan | Produksi stabil dan kriteria keluar R1 diukur pada pengguna nyata |
| Scope | Triase insiden dan rilis patch; pengukuran KPI R1; uji 5 ML engineer pada data sendiri (U-6) |
| Kriteria selesai | Tidak ada insiden P1 terbuka selama masa stabil yang ditetapkan pemilik repo. KPI R1 dilaporkan apa adanya, terutama tingkat OOD (`product.md` 6.2; risiko 86% `tidak_yakin` di epoch 0) |
| Bergantung | Phase 20. Uji pengguna menunggu epoch 1 ditutup, atau keputusan tertulis untuk memakai artefak `1.0.0` (ADR 0015 butir 3) |

**Gerbang G11 — R1 produksi [T].** Kriteria keluar R1 di `product.md` 5 terpenuhi: 5 ML engineer, NFR-1, NFR-5, NFR-7 sesuai KP-8, dan NFR-10. Setelah G11, R2 (F-L06–F-L09) dan rilis ekosistem (setelah discovery ADR 0025 tahap 2) direncanakan sebagai revisi berikutnya dokumen ini.

---

## 4. Hal terbuka menurut phase

| Hal terbuka **[T]** | Ditutup di |
| --- | --- |
| **Ditutup [K] 12/11/2026:** hiperparameter probe kebocoran dan ambang tetap 0,99 (BR #6, [ADR 0010](decisions/0010-gate-g1.md)) | Phase 2 (G1) |
| **Ditutup [K] 12/11/2026:** `bagging_fraction` 0,8 untuk learner acuan (BR #11, [ADR 0010](decisions/0010-gate-g1.md)) | Phase 2 (G1) |
| **Ditutup [K] 12/11/2026:** statistik noise floor dan seed probe (BR #1), kuantil conformal (BR #4), pemotongan interval (BR #5), dan mesin komputasi (arsitektur #7) ([ADR 0011](decisions/0011-phase-3-dan-gate-g2.md)) | Phase 3 (G2) |
| Inferensi tipe kolom input CSV (BR #12) | **Ditutup [K] 14/11/2026** ([ADR 0014](decisions/0014-phase-5-e4-dan-holdout.md)) |
| Lokasi arsip epoch dan jumlah dataset holdout | **Ditutup [K] 14/11/2026** ([ADR 0014](decisions/0014-phase-5-e4-dan-holdout.md)) |
| Posisi epoch 1 terhadap Sprint C | **Ditutup [K] 14/11/2026:** sejajar dengan Phase 6–8 ([ADR 0015](decisions/0015-epoch-1-sejajar-sprint-c.md)) |
| Validitas noise floor estimasi (BR #2); ambang OOD (BR #3) | **Ditutup di G3** (ADR 0012) |
| Repository tunggal atau dipisah; hosted; batas unggahan; alias endpoint; model distribusi; login R1 vs OIDC | **Ditutup [K] 14/11/2026** ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md)) |
| Batas fitur terbuka vs komersial (ADR 0016 K3) | Sebelum fitur komersial pertama (paling cepat R2) |
| Label status UI, presisi angka, tampilan histori | **Ditutup [K] 15/11/2026** ([ui-design.md](design/ui-design.md) bagian 1); desain keseluruhan tetap menunggu G6 |
| Kebutuhan UI di luar kontrak (daftar dataset, umpan balik satu klik, sampel probe, pita eksperimental di daftar scan, kelola token), ekspor HTML, ikon, tema, kit Figma | **Ditutup [K] 04/12/2026** ([ADR 0026](decisions/0026-keputusan-desain-phase-9.md)); rencana kerja menuju G6 di [design/phase-9-plan.md](design/phase-9-plan.md) |
| Flag OOD di daftar scan, scan ulang dataset yang sama, cara token sesi dibawa, bentuk dan cakupan penambahan `/v1` | **Ditutup [K] 05/12/2026** ([ADR 0028](decisions/0028-penambahan-v1-dan-sesi-web-r1.md); `ui-design.md` K-12 sampai K-15) |
| Perilaku gate saat layanan mati (`fail_mode`), keputusan gate untuk scan ditolak (BR #8), tabel effort (BR #9) | Di luar rencana ini (sebelum R2) |
| **KP-1** Bentuk produksi: satu instans yang dioperasikan CSIS dengan Compose di VM plus VM staging, Kubernetes/Helm, atau hosted multi-tenant. Target NFR-3 mengikutinya | Phase 12 (ADR 0029) |
| **KP-2** Domain, penyedia VM, lokasi data, operator; akses publik atau jaringan internal saja | Phase 12 untuk staging; paling lambat Phase 20 untuk produksi |
| **KP-3** Pembatasan laju login dan CLI siklus hidup pengguna ditarik dari F-L09 (R2); RBAC dan audit log tetap R2 | Phase 12 |
| **KP-4** Kedalaman observabilitas (minimum wajib vs *profile* Grafana) dan kanal alert | Phase 12 |
| **KP-5** Distribusi artefak model ke produksi (aset rilis plus checksum vs dibundel di image) | Phase 12 |
| **KP-6** `notebooks/` NB00–NB10: dibuat atau dihapus dari `architecture.md` 10 dan AGENTS.md 5 (domain riset, bersama pembimbing) | Phase 12 |
| **KP-7** Dependensi baru: `prometheus-client` (Apache-2.0), `clsx` + `tailwind-merge` (MIT), restic (BSD-2-Clause, alat operasi), Locust (MIT, dev) | Phase 12, per dependensi |
| **KP-8** Retensi snapshot di instans produksi (N hari), tampilannya di layar unggah, serta target RPO dan RTO | Phase 12 |

Rekomendasi agent untuk KP-1–KP-8 beserta alasannya ada di [production-readiness-plan.md](production-readiness-plan.md) bagian 3.4.

## 5. Risiko urutan

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| H1 gagal | Sprint C–D berubah isi | Tinjauan H1 di akhir Phase 5; klaim diganti "indikasi risiko" |
| Pasangan data kotor-bersih untuk E4 sulit didapat | G4 tertahan, menunda Sprint C | **Selesai:** E4 dijalankan berurutan pada pasangan CleanML sekunder, dan G4 disetujui 14/11/2026 ([ADR 0014](decisions/0014-phase-5-e4-dan-holdout.md)) |
| Estimasi kebanyakan `tidak_yakin` karena OOD | UI menampilkan terlalu banyak rentang tanpa titik; nilai produksi bagi pengguna rendah | Terbukti di epoch 0 (86% `tidak_yakin`; E4 seluruhnya OOD). Epoch 1 berjalan sejajar dan uji pengguna R1 menunggu artefak epoch 1 (ADR 0015). Sejak Phase 20, tingkat OOD diukur sebagai KPI. Go-live teknis tidak ditahan karena risiko ini, tetapi klaim tetap mengikuti bukti (BR-64) |
| Epoch 1 tertunda atau tidak menghasilkan artefak yang lebih baik | Uji pengguna R1 dan G11 tertahan, atau memakai artefak `1.0.0` | Phase produk tetap berjalan sampai G10 tanpa bergantung padanya; keputusan memakai `1.0.0` dicatat (ADR 0015 butir 3) |
| Komputasi korpus penuh (62.000–72.000 fit LightGBM) melebihi mesin yang ada | Phase 4 tertahan | Putuskan mesin di Phase 3 |
| Desain UI disetujui terlambat | Sprint D tertahan | Phase 9 hanya berisi dokumen sehingga persetujuan bisa disiapkan sejak G5 tercapai; G6 tetap mendahului Phase 10 |
| VM dan domain staging (KP-2) belum tersedia | Phase 16 dan G9 tertahan | Phase 12–15 tidak membutuhkannya; `e2e-stack` di CI menutup sebagian bukti |
| Penambahan kontrak `/v1` di Phase 13 merusak klien | Web atau SDK pengguna rusak | Hanya penambahan; uji snapshot menolak penghapusan; persetujuan per AGENTS.md bagian 8; Phase 14 meregenerasi tipe dari snapshot yang sama |
| Scope creep ke R2 (RBAC, gate, OIDC) atau ke modul Terusan | Sprint E–H melebar, produksi tertunda | Prinsip 5; KP-3 dibatasi tertulis; fitur ekosistem menunggu discovery (ADR 0025 K2) |
| Pengerasan backend mengubah hasil scan tanpa sengaja | Pelanggaran AC-5, AC-12, BR-16 | Uji determinisme, konsistensi jalur, dan contoh BR wajib tetap lulus di setiap PR Sprint E–H (bagian 3) |

## 6. Cakupan area kerja Sprint E–H

Peta ini memastikan setiap area kesiapan produksi punya phase pemilik. Isi rinci ada di tabel phase.

| Area | Phase 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20–21 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Arsitektur (sistem, struktur aplikasi, DB, API, integrasi) | ADR 0029, `architecture.md` | Migrasi `0004`, `migrate`, `services/`, penambahan `/v1` | BFF dan env | Topologi Compose, rute Caddy | — | Jejak lintas komponen | — | — | — |
| Tech stack dan tooling | KP-7, dependensi dirapikan, CI coverage dan integrasi | — | `clsx` + `tailwind-merge`, standalone | Image multi-stage | GHCR, SBOM, Dependabot | `prometheus-client` | restic | Locust | — |
| Fitur inti, authN, authZ | — | Soft delete, `unreadable`, ketahanan scan | Sesi di belakang proxy | Readiness | — | KPI | Retensi | Rate limit, siklus hidup pengguna | Uji pengguna |
| UI/UX | — | — | Keadaan global, design system, a11y | — | — | — | Teks retensi | Pembaca layar | — |
| Kualitas dan keamanan | Gerbang cakupan | Uji regresi | e2e build produksi, CSP | Trivy web, `e2e-stack`, header | Rantai pasok | Log tanpa rahasia | Uji retensi | DAST, threat model, NFR | Uji asap |
| Infrastruktur dan deploy | Job integrasi | — | — | Compose lengkap | Staging, deploy, rollback | Alert | Cadangan dan restore | — | Produksi |
| Dokumentasi | AGENTS, product, architecture, self-host | OpenAPI | `ui-design.md`, `web/README.md` | `self-host.md` | `release.md`, CHANGELOG | `runbook.md` | `backup-restore.md` | `security.md` | Catatan go-live |

## 7. Penugasan track (WORKFLOW.md bagian 6) **[T]**

| Phase | Pemilik | Pendukung | Peninjau (bukan pembuat) |
| --- | --- | --- | --- |
| 12 | Lead Orchestrator (keputusan) dan Documentation Writer | Release Captain (CI) | Critic |
| 13 | Backend Engineer | Data / Storage Engineer (migrasi) | Security, QA |
| 14 | Frontend Engineer | Product / Workflow Architect (revisi `ui-design.md`) | QA (a11y), Critic |
| 15 | Performance / Reliability Engineer | Security, Frontend Engineer (image web) | QA |
| 16 | Release Captain | Security (rantai pasok) | Lead Orchestrator |
| 17 | Performance / Reliability Engineer | Backend Engineer | QA |
| 18 | Data / Storage Engineer | Performance / Reliability Engineer | Security |
| 19 | Security / Safety Engineer | QA (beban, pembaca layar) | Critic |
| 20–21 | Release Captain | Semua | Pemilik repo |

## 8. Perubahan dokumen Sprint E–H

**[F]** Dilakukan 07/12/2026 di Phase 12: `product.md` 5.3 memuat G8–G11, glosarium memuat sprint A–H dan istilah operasi, AGENTS.md bagian 1 dan 5 serta `architecture.md` bagian 1, 6.4, 8, dan 10 diperbarui, dan status dokumen ini mencatat keputusan ADR 0029. Yang tersisa adalah tanggal persetujuan tiap gerbang G8–G11.
