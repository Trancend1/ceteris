# Arsitektur Ceteris

Dokumen ini menjelaskan **bagaimana** Ceteris disusun: komponen, alur data, tanggung jawab tiap lapisan, batasan yang tidak boleh dilanggar, kebutuhan non-fungsional, dan integrasi. Alasan produknya ada di [product.md](product.md); aturan angka dan keputusan ada di [business-rules.md](business-rules.md); istilah ada di [domain/glossary.md](domain/glossary.md).

Penanda: **[F]** fakta terverifikasi · **[K]** keputusan desain · **[T]** terbuka. Tanpa penanda berarti **[K]**.

## 1. Status dan prinsip

**[F] Status per 07/12/2026:** R0 (paket Python) dan R1 (API, worker, registry, Web UI, deploy Docker Compose) sudah dibangun. Bagian yang berlaku untuk R0 ditandai **R0**; bagian R2+ adalah arsitektur sasaran. Bentuk produksi: satu instans Compose di satu VM ditambah staging ([ADR 0029](decisions/0029-paket-keputusan-pra-produksi.md) KP-1). Paket deploy itu diparkir sampai sprint kesiapan produksi; selama fase fitur, pengembangan berjalan lokal tanpa Docker ([ADR 0030](decisions/0030-fitur-dulu-produksi-di-sprint-akhir.md), [development.md](development.md)).

Empat prinsip menurunkan semua keputusan di bawah:

1. **Satu jalur kode untuk riset dan produk.** Profil yang dipakai melatih meta-model dihitung oleh kode yang sama dengan profil saat scan.
2. **Artefak berversi sebagai satu-satunya sambungan riset → produk.** Produk memuat artefak; produk tidak menjalankan kode eksperimen.
3. **Data diproses di lingkungan pengguna.** Perhitungan terjadi di worker; default deployment adalah lokal atau self-host.
4. **Satu kontrak keluaran.** `ScanReport` sama persis di CLI, Python API, dan REST API.

## 2. Konteks

| Aktor atau sistem | Interaksi | Mulai |
| --- | --- | --- |
| Peneliti | Menjalankan pipeline eksperimen dan merilis artefak model | R0 |
| ML engineer (P1) | `ceteris scan` dari notebook atau CI; membaca laporan | R0 |
| Sistem CI (GitHub Actions, GitLab CI) | Memanggil gate sebelum training atau deploy | R2 |
| Kanal notifikasi (Slack, email) | Menerima peringatan gate | R3+ (ditunda, Phase 26) |
| Identity provider | Login pengguna (OIDC). R1 memakai akun lokal dan token API ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K4) | R2 |
| Data engineer (P2) | Mendaftarkan koneksi, mengatur promotion gate | R3 |
| Warehouse/lake (BigQuery, Snowflake, Postgres, S3/Parquet) | Sumber data yang dipindai, **read-only** | R3 |
| Terusan (data lake ekosistem CSIS) | Sumber data dan **sinyal kualitas struktural** (menu Data Governance). Sejak 09/12/2026 **tanpa hubungan API**: pengguna mengekspor dataset dan ekspor Data Quality dari portal Terusan lalu mengunggahnya ke Ceteris ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md)). Ceteris tidak menulis ke Terusan dan hasil penilaian tetap di Ceteris. Batas tanggung jawab di [ADR 0023](decisions/0023-batas-terusan-dan-ceteris.md) | Belum ditetapkan ([ADR 0025](decisions/0025-register-penyesuaian-dan-pertanyaan-terbuka.md) A-07) |
| Tools kualitas data (Soda, Great Expectations) | Sumber temuan yang diimpor | R3 |
| Head of data (P3), konsumen data (P4) | Health score, trust signal API | R4 |

## 3. Kontainer

![Arsitektur kontainer Ceteris](diagrams/arsitektur-kontainer.png)

*Delapan kontainer sasaran (R1 ke atas). Worker adalah fokus: semua perhitungan profil dan estimasi terjadi di sana. Sumber: [diagrams/src/arsitektur-kontainer.html](diagrams/src/arsitektur-kontainer.html).*

| Kontainer | Teknologi | Tanggung jawab | Tidak boleh | Mulai |
| --- | --- | --- | --- | --- |
| SDK/CLI | Paket `ceteris` (Typer) | Scan lokal, atau memanggil API; hasil `ScanReport` sama di kedua mode | Menghasilkan struktur keluaran yang berbeda dari API | R0 |
| Worker | Python, paket `ceteris` | Membaca data, kontrak input, profil, estimasi, status, prioritas; menulis hasil | Menulis ke sumber data; melatih meta-model | R1 |
| API | FastAPI | Autentikasi, validasi permintaan, kebijakan, membuat job, menyajikan laporan dan keputusan gate | Menghitung profil atau estimasi | R1 |
| Antrian | Redis Queue | Job scan dan job terjadwal | Menyimpan data mentah | R1 |
| Metadata store | Postgres | Dataset, scan, temuan, estimasi, kebijakan, audit | Menyimpan data mentah yang dipindai | R1 |
| Object store | S3-compatible (SeaweedFS untuk self-host; [ADR 0019](decisions/0019-object-store-seaweedfs.md)) | Snapshot Parquet data yang dipindai, laporan HTML | — | R1 |
| Model registry | Bucket object store + manifest ([ADR 0018](decisions/0018-phase-7-api-worker-registry.md)) | Artefak meta-model, kalibrator, referensi OOD, laporan akurasi; gate rilis BR-63 | Menerima artefak tanpa metadata wajib | R1 |
| Web UI | Next.js + shadcn/ui (kerangka) + ECharts (grafik; [ADR 0003](decisions/0003-web-ui-shadcn.md)) | Laporan, dashboard, pengaturan kebijakan | Menghitung status sendiri | R1 |
| Reverse proxy | Caddy | TLS 1.2+ ke luar host; satu-satunya layanan yang dibuka ke jaringan pada self-host ([ADR 0020](decisions/0020-phase-8-histori-login-self-host.md) K2) | Menyimpan data atau menghitung apa pun | R1 |

Pada **R0** hanya ada SDK/CLI. Model registry digantikan folder rilis, metadata store dan object store digantikan run store Parquet + DuckDB.

## 4. Komponen paket `ceteris`

Paket `ceteris` adalah isi worker dan CLI. Draft memakai nama kerja `dqimpact`; nama paket dan perintah diganti menjadi `ceteris`, sedangkan nama skema profil `dqprofile` v1 dipertahankan.

| Modul | Fitur | Tanggung jawab | Dipakai jalur | Menjadi (R1+) |
| --- | --- | --- | --- | --- |
| `ceteris.corpus` | F-S01 | Unduh, saring, split, catat lisensi | Riset | Pipeline retrain meta-model |
| `ceteris.corrupt` | F-S02 | Fungsi korupsi deterministik | Riset | Pipeline retrain |
| `ceteris.train` | F-S03, F-S06 | Learner acuan, AUC, noise floor terukur | Riset | Pipeline retrain |
| `ceteris.dqprofile` | F-S04, F-S05, F-S06 | Praproses kontrak input, quality profile, label noise, noise floor estimasi | Riset **dan** scan | Dipakai worker tanpa perubahan |
| `ceteris.store` | F-S07 | Skema Parquet/DuckDB, run log, experiment registry | Riset | Store offline |
| `ceteris.metamodel` | F-S08, F-S09 | Melatih meta-model dan baseline; menulis artefak | Riset | Pipeline retrain |
| `ceteris.artifact` | F-S08 (muat), F-S10 | Format dan pemuat artefak; cek versi profil (AC-9) dan integritas kalibrasi; dipisah dari `metamodel` agar jalur scan tidak membawa kode pelatihan (Phase 3) | Scan (hanya membaca); riset (menulis lewat `metamodel`) | Model registry |
| `ceteris.uncertainty` | F-S10 | Interval conformal, skor OOD | Riset **dan** scan | Impact Engine |
| `ceteris.evaluate` | F-S11 | LODO bersarang, uji statistik; ringkasan pilot E0 | Riset | Uji regresi sebelum rilis artefak |
| `ceteris.recovery` | F-S12 | Potensi pemulihan per temuan | Riset **dan** scan | Prioritizer (F-L08) |
| `ceteris.scan` | F-S13, F-S14 | Orkestrasi scan, status, `ScanReport` (Pydantic), CLI | Scan | Worker scan + REST API |
| `ceteris.seeding` | F-S07 | Turunan seed deterministik (BR-84) | Riset **dan** scan | Dipakai worker tanpa perubahan |
| `ceteris.experiment` | F-S01–F-S03, F-S07 | Orkestrasi satu run riset: korpus → korupsi → ΔAUC → run store; ikut dilarang di jalur scan karena mengimpor `corpus` dan `corrupt` | Riset | Pipeline retrain |

Komponen yang ditambahkan di worker sesudah R0: **adapter** (membaca CSV, Parquet, atau tabel warehouse ke format standar; F-L10), **reporter** (laporan HTML; F-L02), dan **exact engine** (hitung ulang metrik dengan dan tanpa temuan; F-L12).

**Phase 17, [K] sejak G9 09/12/2026** ([ADR 0034](decisions/0034-discovery-ekosistem-phase-17.md) D-2; [g9-paket.md](design/reviews/g9-paket.md)). Dua modul baru di samping modul yang ada, tanpa mengubahnya (prinsip 6 `execution-plan.md`):

| Modul | Fitur usulan | Tanggung jawab | Dipakai jalur | Tidak boleh |
| --- | --- | --- | --- | --- |
| `ceteris.terusan` | F-L16 | Pembaca **berkas ekspor** Terusan ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md)): satu atau beberapa berkas CSV ekspor Data Explorer dari satu dataset digabung dan dideduplikasi per `observation_id`, lalu dipecah menjadi seri per (`indicator_id`, `geo_id`, `commodity_id`, `unit`). Frekuensi diturunkan dari bentuk `period`; ID dataset, tanggal data, dan jeda rilis dari isian pengunggah. Ekspor Data Quality opsional dibaca sebagai sinyal. Validasi kolom wajib; berkas tak dikenal atau observasi ganda dengan nilai berbeda ditolak tanpa penilaian parsial | Worker (penilaian Terusan) | Membuka koneksi jaringan ke Terusan; menyimpan seri ke object store atau metadata store di luar snapshot unggahan yang dihapus (AC-6, AC-7) |
| `ceteris.timeseries` | F-L17–F-L19 | Lonjakan, pergeseran level, pencilan antarwilayah, kesegaran, dan tingkat trust signal (BR-90–BR-97); menyusun `AssessmentReport` | Worker | Mengimpor modul dampak atau kode eksperimen (AC-13); menghitung ulang kualitas struktural Terusan (AGENTS.md butir 13) |
| `ceteris.pii` | F-L25 | Menandai kolom yang mungkin berisi data pribadi (BR-77); dipanggil `ceteris.dqprofile.column_profile` | Worker | Mengembalikan, menyimpan, atau mencatat nilai; memengaruhi profil v1 |
| `ceteris.drift` | F-L24 | Membandingkan dua profil kolom tersimpan (BR-68) | API | Membaca data mentah; memengaruhi ΔAUC, status, atau gate |

Kolom berkas ekspor Data Explorer **[F]** (contoh 09/12/2026): `observation_id`, `indicator_id`, `indicator_name`, `period`, `period_start`, `period_end`, `value`, `unit`, `status`, `geo_id`, `geo_name`, `commodity_id`, `commodity_name`, `source_id`, `source_url`. Kolom wajib usulan ada di ADR 0035 K3.2. Klien API Terusan ditunda ke ADR baru (ADR 0035 K2).

### 4.1 Tanggung jawab per lapisan

| Lapisan produk | Komponen | Menerima | Menghasilkan | Bergantung pada |
| --- | --- | --- | --- | --- |
| **Scan** | Adapter, `dqprofile` | Data kotor + nama kolom target | Profil v1, temuan, peringatan input | — |
| **Impact Engine** | `metamodel` (muat), `uncertainty`, status di `scan` | Profil v1 + artefak model | ΔAUC, ΔAUC relatif, interval 90%, skor OOD, status | Scan |
| **Control** | `recovery`, gate di API, simulator | Estimasi + temuan + kebijakan | Urutan temuan, keputusan allow/warn/block, hasil simulasi | Impact Engine |
| **Trust** | API + metadata store | Estimasi per tabel, hasil aktual dari pengguna | Trust signal, health score, akurasi lapangan | Impact Engine |
| **Translate** | Cost model | Estimasi + cost model pengguna | Dampak rupiah beserta asumsinya | Impact Engine |

Ketergantungan hanya satu arah: Scan → Impact Engine → lapisan konsumen. Lapisan konsumen tidak saling memanggil dan tidak menghitung ulang estimasi.

## 5. Alur data

### 5.1 Offline ke online

![Alur data offline ke online](diagrams/alur-data.png)

*Pipeline riset (offline) menghasilkan artefak berversi; jalur scan (online) memuatnya. Sumber: [diagrams/src/alur-data.html](diagrams/src/alur-data.html).*

**Offline (riset, R0).**

1. `corpus` mengunduh dataset OpenML-CC18, menyaringnya, dan membuat split tetap → dataset dasar D₀.
2. `corrupt` menyuntikkan korupsi ke partisi latih → dataset kotor Dₖ ([BR-80](business-rules.md#9-aturan-eksperimen)).
3. `train` melatih learner acuan pada D₀ dan Dₖ, lalu mengukur ΔAUC pada test set bersih ([BR-01](business-rules.md#1-ukuran-dasar)).
4. `dqprofile` menghitung profil **hanya dari Dₖ** ([BR-20](business-rules.md#3-estimasi-dan-interval)).
5. Pasangan (profil, ΔAUC) ditulis ke run store.
6. `evaluate` menjalankan LODO bersarang atas meta-model dan baseline.
7. Artefak v1 dirilis di G3: meta-model, kalibrator, referensi OOD, laporan akurasi.

**Online (scan).**

1. Data kotor pengguna melewati kontrak input; pelanggaran berat menghentikan scan tanpa estimasi parsial.
2. `dqprofile` menghitung profil dan noise floor estimasi.
3. Meta-model dimuat dari artefak dan memberi ΔAUC; `uncertainty` memberi interval dan skor OOD.
4. Status ditentukan menurut [BR-30 sampai BR-35](business-rules.md#4-status-hasil-scan).
5. `recovery` menghitung potensi pemulihan per temuan.
6. `ScanReport` ditulis.

**Umpan balik (R4).** Hasil aktual yang dilaporkan pengguna dan profil anonim (dengan izin) dikirim ke riset sebagai kandidat validasi eksternal. Umpan balik **tidak** mengubah korpus pelatihan yang sudah dibekukan; ia masuk lewat rilis artefak berikutnya.

### 5.2 Alur utama: gate CI

![Sequence gate CI](diagrams/sequence-gate.png)

*Pipeline CI meminta keputusan gate untuk data latih baru. Scan berjalan asinkron; CI melakukan polling. Sumber: [diagrams/src/sequence-gate.html](diagrams/src/sequence-gate.html).*

1. CI memanggil `POST /v1/gate/check` dengan dataset dan kebijakan.
2. API membuat `gate_run` dan `scan` berstatus *queued*, memasukkan job ke antrian, lalu menjawab `202` dengan `gate_run_id`.
3. Worker menjalankan alur online di atas dan menulis temuan, estimasi, dan keputusan.
4. CI melakukan polling `GET /v1/gate/{gate_run_id}` sampai keputusan tersedia.
5. Keputusan mengikuti [BR-50 dan BR-51](business-rules.md#6-gate), disertai alasan dan tautan laporan.

## 6. Kontrak dan penyimpanan

### 6.1 `ScanReport` v1

Kontrak penghubung antara R0 dan produk. Struktur yang ditulis `ceteris scan` sama dengan respons `GET /v1/scans/{id}/report`.

```json
{
  "schema_version": "1.0",
  "scan_id": "scn_01H...",
  "model": {"version": "1.0.0", "experimental": false, "profile_schema_version": "v1"},
  "estimate": {"metric": "auc", "delta": 0.031, "delta_relative": 0.09,
               "interval_90": [0.012, 0.050], "ood_score": 0.42},
  "status": {"value": "material", "threshold": 0.010, "noise_floor_estimated": 0.004,
             "reasons": ["interval_above_threshold"]},
  "findings": [{"issue_type": "label_noise", "column": null, "rows_affected_pct": 7.1,
                "observed_or_estimated": "estimated", "recovery_potential": 0.022}],
  "input_warnings": ["id_column_dropped: customer_id"],
  "condition": "dibanding model yang dilatih pada versi bersih dan dievaluasi pada data bersih"
}
```

Angka di atas adalah ilustrasi. Nilai `status.value` yang sah: `material`, `tidak_material`, `tidak_yakin`.

**[K]** Implementasi `schema_version` "1.0" di Phase 3 (`ceteris.scan.ScanReport`, Pydantic; ADR 0011):

- **`status.reasons`:** wajib berisi minimal satu alasan:
  - `interval_above_threshold`;
  - `interval_below_threshold`;
  - `interval_crosses_threshold`;
  - `ood_high`;
  - `target_leakage`.
- **`estimate.delta_relative`:** diisi oleh meta-model ΔAUC relatif terpisah bila artefak memuatnya; null bila tidak (artefak pilot). Pemakaiannya diputuskan di G3 (ADR 0012 G3-4).
- **`findings`:** sejak Phase 4 berisi temuan yang ada beserta potensi pemulihan ideal (F-S12, `ceteris.recovery`, ADR 0012). Urutannya menurut potensi, atau menurut volume bila artefak menetapkan `finding_order = volume` (fallback H2b). `column` null untuk temuan tingkat dataset, dan `recovery_potential` boleh null.
- **Field tak dikenal:** ditolak.
- **Snapshot skema JSON:** disimpan di `tests/contracts/scan_report_<versi>.schema.json`. Mengubah skema tanpa menaikkan versi membuat uji kontrak gagal (BR-60, AC-10).

### 6.2 Artefak riset → produk

| Artefak | Isi | Format | Siap di | Sebelum siap, produk memakai |
| --- | --- | --- | --- | --- |
| `dqprofile` v1 | Kode perhitungan profil | Modul Python | G1 | Dibangun bersama sejak awal |
| Spesifikasi learner acuan | Versi LightGBM, parameter, protokol split | YAML | G1 | Langsung dipakai |
| Meta-model pilot | Meta-model dari 5 dataset pilot. Satu folder berisi `model.txt` (LightGBM), `metadata.json`, `calibration.parquet` (residu LODO per dataset), `ood_reference.parquet`, dan `learner.yaml` (ADR 0011) | `.txt` LightGBM + metadata | G2 | Model dummy berbasis aturan |
| Meta-model v1 + kalibrator | Korpus penuh + skor kalibrasi conformal. Format folder sama dengan pilot; skor kalibrasi = residu LODO bersarang, dan metadata menambah `meta_params`, `calibration_basis`, `relative_quantile`, `finding_order`. Opsional `model_relative.txt` dan `calibration_relative.parquet` untuk ΔAUC relatif (ADR 0012) | `.txt` + `.parquet` | G3 | Meta-model pilot, berlabel eksperimental |
| Referensi OOD | Profil korpus pelatihan untuk jarak kNN | `.parquet` | G3 | Profil pilot |
| Laporan akurasi | MAE, coverage, Spearman per jenis korupsi; kondisi tidak andal | Tabel + ringkasan | G3, diperbarui G4 | Tidak ada; klaim akurasi tidak tampil |

Metadata wajib setiap artefak model: `profile_schema_version`, `learner_spec_version`, `corpus_snapshot`, tanggal latih, ringkasan coverage.

### 6.3 Penyimpanan

| Store | Isi | Teknologi | Mulai |
| --- | --- | --- | --- |
| Run store (offline) | `corpus_dataset`, `experiment_config`, `corruption_run`, `noise_floor` (satu baris per seed, terukur atau estimasi; Phase 3), `baseline_d_run` (baseline (d) per run; Phase 3), `ablation_run` (satu baris per run campuran dan jenis yang dipulihkan; Phase 4), `lodo_result` (prediksi, interval, dan skor OOD LODO bersarang, satu berkas per metode dan dataset uji; Phase 4), `run_log`; berkas pendamping `lodo_recovery.parquet` dan `lodo_timing.parquet` | Parquet + DuckDB | R0 |
| Metadata store (online) | `dataset`, `scan`, `finding`, `impact_estimate`, `model_version`, `scan_profile` (fitur profil agregat untuk BR-62), `app_user`, `api_token` (R1); `assessment` (jejak unggahan ekspor deret waktu dan ringkasan seri tanpa nilai, Phase 18; sejak migrasi 0006 di Phase 20 ada kolom `source_dataset_name` opsional, dan `release_lag_days` boleh kosong; migrasi 0007 di G10 menambah indeks `status`); `gate_policy`, `gate_run`, `audit_event` (migrasi 0008, Phase 22); `app_user.role`, `audit_event.via`, dan `gate_run.webhook_status` (migrasi 0009, Phase 23; BR-74, BR-75); `scan_column_profile` (migrasi 0010, Phase 24; agregat per kolom dengan versi sendiri, BR-18); `followup`, `followup_event` (migrasi 0011, Phase 26; tindak lanjut temuan dan riwayatnya, BR-57); simulasi what-if tidak disimpan (BR-47); `source_connection` (R3); `feedback`, `trust_signal`, `data_contract` (R4); `cost_model` (R5). Skema lewat migrasi Alembic (ADR 0020) | Postgres | R1 |
| Object store | Snapshot data yang dipindai (dirujuk lewat `snapshot_uri`), laporan HTML; berkas unggahan deret waktu di `assessments/<id>/` sampai penilaiannya berstatus akhir, lalu dihapus (ADR 0035 K3.5; sejak audit G10 tidak dihapus sebelum status akhir tersimpan agar job ulang bisa membacanya) | S3-compatible | R1 |

`impact_estimate.finding_id = null` berarti estimasi total scan. Estimasi dipertahankan untuk audit, sehingga scan dihapus lewat *soft delete* (`deleted_at`).

### 6.4 API

Semua endpoint di bawah `/v1` memakai bearer token (sesi login atau token API; `GET /v1/health`, `GET /v1/health/ready`, dan `POST /v1/auth/login` terbuka; ADR 0020, ADR 0029), tanpa alias endpoint draf awal ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K6), dan mengembalikan galat dalam bentuk `{"error": {"code", "message", "details"}}`.

| Endpoint | Fungsi | Fitur | Rilis |
| --- | --- | --- | --- |
| `POST /datasets` | Mendaftarkan dataset dan kolom target | F-L01 | R1 |
| `POST /scans` · `GET /scans/{id}` · `DELETE /scans/{id}` | Membuat scan (202), membaca statusnya, dan menghapusnya (*soft delete*, ADR 0029) | F-L01 | R1 |
| `GET /scans/{id}/report` | `ScanReport` v1 dalam JSON. `?format=html` mengembalikan 501: ekspor HTML dibuat Web UI ([ADR 0026](decisions/0026-keputusan-desain-phase-9.md) K6) | F-L01, F-L02 | R1 |
| `GET /datasets` · `GET /datasets/{id}` | Daftar dan detail dataset ([ADR 0028](decisions/0028-penambahan-v1-dan-sesi-web-r1.md) D-4) | F-L02 | R1 |
| `GET /datasets/{id}/scans` | Histori dan perbandingan terakhir | F-L03 | R1 |
| `GET /scans/{id}/feedback` · `POST /scans/{id}/feedback` | Jawaban satu klik "mengubah keputusan?" ([ADR 0028](decisions/0028-penambahan-v1-dan-sesi-web-r1.md) D-4) | F-L02 | R1 |
| `GET /health` · `GET /health/ready` | Liveness dan readiness (basis data, object store, antrian) | — | R1 |
| `POST /auth/login` · `POST /auth/logout` · `GET /me` | Login akun lokal (token sesi 12 jam) dan identitas pemanggil, termasuk `role` sejak Phase 23 | F-L05 | R1 |
| `POST /tokens` · `GET /tokens` · `DELETE /tokens/{id}` | Token API pribadi (SDK, CI) dan sesi web milik sendiri. Sejak Phase 24, `current` menandai token yang dipakai permintaan ini | F-L05 | R1 |
| `POST /assessments` · `GET /assessments/{id}` · `GET /source-datasets/{dataset_id}/assessments` | Unggah berkas halaman ekspor deret waktu satu dataset sumber beserta isian pengunggah (202), membaca status, jejak, dan ringkasan seri, serta daftar unggahan per ID dataset sumber, terbaru dulu ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md) K3, K4). Disetujui pemilik repo 10/12/2026. `GET /assessments/{id}/report` menyajikan `AssessmentReport` 1.2 (6.6; laporan 1.0 dan 1.1 yang tersimpan tetap tersaji apa adanya) setelah penilaian selesai, `409 not_ready` sebelumnya (Phase 19) | F-L16–F-L19 | Sprint G |
| `POST /assessments/preview` · `GET /source-datasets` · `GET /source-datasets/{dataset_id}` | **[K] (pemilik repo 10/12/2026, Phase 20)** Pratinjau berkas sebelum diunggah: berkas dibaca di proses API lalu dibuang, tanpa menyimpan apa pun dan tanpa nilai observasi di respons (AC-6). Katalog dataset sumber yang punya minimal satu unggahan selesai, dengan pencarian ID atau nama, filter tingkat dan kesegaran, dan halaman; dan penilaian satu dataset, yaitu hasil terbaru per seri dari semua unggahan selesai (ADR 0035 K4). Keduanya dihitung dari laporan yang tersimpan, tanpa tabel baru. Tautan "Buka di sumber" dibentuk dari templat `CETERIS_SOURCE_DATASET_URL` (`{dataset_id}` diganti ID ter-*encode*); tanpa templat, `source_url` bernilai `null`. **[K] (pemilik repo, G10 10/12/2026):** pratinjau dibatasi `CETERIS_PREVIEW_MAX_BYTES` (20 MB bawaan) dan di atasnya ditolak `413 preview_too_large` sementara unggahan tetap bisa dikirim (pengecualian AC-6, bagian 7); "terbaru per seri" berarti `data_as_of` terbaru, lalu waktu unggah (ADR 0035 K4); setiap seri membawa `rule_version`, `parameters`, `first_period`, dan `last_period` unggahan asalnya; `n_uploads` menghitung unggahan yang menyumbang seri; nama dataset hanya dari unggahan selesai; ID dataset harus diawali huruf atau angka dan bukan `unggah` (422) | F-L19 | Sprint G |
| `GET /scans/{id}/priorities` | **[K] (pemilik repo 11/12/2026, Phase 21)** Temuan dalam urutan laporan dengan perkiraan effort (BR-46); filter `effort` diterapkan server. `ScanReport` tidak berubah | F-L08 | R2 |
| `POST /scans/{id}/simulate` | **[K] (pemilik repo 11/12/2026, Phase 21)** Simulasi what-if sinkron dari profil tersimpan dengan versi model dan ambang scan itu (BR-44, BR-47); berlabel `simulasi`, tidak disimpan. Galat 409 `not_ready`/`profile_unavailable`, 422, 503 `model_unavailable` | F-L07 | R2 |
| `POST /gate/check` · `GET /gate/{gate_run_id}` | **[K] (pemilik repo 11/12/2026, Phase 22)** Meminta dan membaca keputusan gate: `allow`, `warn`, `block`, atau `error` dengan alasan dan tautan laporan (BR-50–BR-52, BR-55, BR-56). Klien CI: `ceteris gate periksa` | F-L06 | R2 |
| `GET /datasets/{id}/gate-policy` · `PUT /datasets/{id}/gate-policy` | **[K] (pemilik repo 11/12/2026, Phase 22)** Kebijakan gate per dataset: ambang ≥ 0,01, `on_rejected`, webhook bertanda tangan HMAC, `notify_on`; perubahan tercatat di `audit_event` (BR-54) | F-L06 | R2 |
| `GET /users` · `PATCH /users/{id}` | **[K] (pemilik repo 25/12/2026, Phase 23)** Khusus admin: daftar akun, dan mengubah `role` atau `disabled`. Menonaktifkan akun mencabut semua tokennya; `409 last_admin` menjaga admin aktif terakhir (BR-76). Akun dibuat dan kata sandi diatur ulang tetap lewat CLI | F-L09 | R2 |
| `GET /audit-events` | **[K] (pemilik repo 25/12/2026, Phase 23)** Khusus admin: peristiwa audit terbaru lebih dulu, dengan filter `action`, `actor_user_id`, `target`, serta `limit` (bawaan 50, maksimum 200) dan `offset` (BR-75) | F-L09 | R2 |
| `GET /scans/{id}/columns` | **[K] (pemilik repo 25/12/2026, Phase 24)** Profil kolom agregat beserta versinya (BR-18). `404 column_profile_unavailable` untuk scan sebelum Phase 24 atau yang profilnya gagal dihitung | F-L20 | R2 |
| `GET /scans/{id}/drift` | **[K] (pemilik repo 29/12/2026, Phase 25)** Perubahan kolom terhadap scan `against`, bawaannya scan selesai sebelumnya (BR-68); dihitung saat diminta. `404 drift_no_previous` tanpa pembanding, `404 column_profile_unavailable` bila salah satu scan tanpa profil, `422 drift_not_comparable` bila pembanding belum selesai atau dari dataset lain | F-L24 | R2 |
| `GET /scans/{id}/explanation` | **[K] (pemilik repo 25/12/2026, Phase 24)** Butir penjelasan terurut `{section, code, values}` dengan `condition` dan `experimental` (BR-66). `ScanReport` tetap 1.0 | F-L21 | R2 |
| `GET /catalog` | **[K] (pemilik repo 25/12/2026, Phase 24)** Dataset scan dan deret waktu dalam satu daftar (BR-67); filter `q`, `type`, `mine`, `status`, `level`, `freshness`, serta `limit` (bawaan 50, maksimum 200) dan `offset` | F-L22 | R2 |
| `GET /followups` · `GET /followups/{id}` | **[K] (pemilik repo 29/12/2026, Phase 26)** Tindak lanjut temuan (BR-57), yang terakhir terlihat lebih dulu; filter `source`, `dataset_id`, `scan_id`, `kind`, `status`, `assignee` (`me`, `none`, atau ID), serta `limit` (bawaan 50, maksimum 500) dan `offset`, dengan `total`. Rincian memuat riwayat dan catatan | F-L26, F-L27 | R2 |
| `PATCH /followups/{id}` · `GET /followups/assignees` | **[K] (pemilik repo 29/12/2026, Phase 26)** Editor ke atas: mengubah status, penanggung jawab, atau menambah catatan dengan `version` yang terakhir dibaca (`409 followup_changed`, `422 assignee_invalid`); dan daftar akun yang bisa ditugasi | F-L26 | R2 |
| `POST /findings/import` · `POST /sources` | Impor temuan Soda/GX; mendaftarkan koneksi | F-L10 | R3 |
| `POST /scans/{id}/feedback` | Melaporkan hasil aktual | F-L14 | R4 |
| `GET /trust/{table_ref}` | Trust signal per tabel | F-L13 | R4 |

**Izin [K] (Phase 23, BR-74).** Peran minimum setiap endpoint dinyatakan di satu tempat, `server/ceteris_server/access.py`; pelanggaran memberi `403 forbidden`. Endpoint yang tidak terdaftar di sana ditolak untuk semua peran.

### 6.5 Quality profile v1

Skema profil yang dihitung `ceteris.dqprofile` dari data kotor saja (BR-20), dipakai identik oleh jalur riset dan scan (AC-1). Urutan fitur di kode (`dqprofile.FEATURES`) adalah urutan resmi. Menambah, menghapus, atau mengubah definisi fitur berarti `profile_schema_version` baru (BR-23). Status: **[K]** diimplementasikan di Phase 2; dibekukan di G1.

| Fitur | Grup | Sifat | Definisi | Tanpa temuan |
| --- | --- | --- | --- | --- |
| `n_rows` | Konteks | Terobservasi | Jumlah baris setelah kontrak input | — |
| `n_features` | Konteks | Terobservasi | Jumlah kolom fitur setelah kontrak input | — |
| `frac_numeric` | Konteks | Terobservasi | Proporsi kolom fitur numerik | — |
| `n_classes` | Konteks | Terobservasi | Jumlah kelas target | — |
| `class_imbalance` | Konteks | Terobservasi | Jumlah baris kelas terkecil dibagi kelas terbesar | — |
| `cat_cardinality_ratio_mean` | Konteks | Terobservasi | Rata-rata (nilai unik ÷ baris) atas kolom kategorikal; 0 bila tidak ada | — |
| `probe_auc` | Probe | Terobservasi | AUC out-of-fold learner acuan (5 lipatan berstrata) pada data apa adanya | — |
| `importance_top1_share` | Probe | Terobservasi | Bagian importance gain terbesar satu fitur | — |
| `missing_rate` | Missing | Terobservasi | Proporsi sel fitur yang kosong | 0 |
| `missing_col_max`, `missing_col_mean`, `missing_col_std` | Missing | Terobservasi | Maksimum, rata-rata, simpangan baku laju missing per kolom | 0 |
| `missing_rate_weighted` | Missing | Terobservasi | Σ importance × laju missing per kolom | 0 |
| `missing_target_assoc` | Missing | Terobservasi | Maksimum \|P(missing \| kelas) − P(missing)\| atas kolom dan kelas | 0 |
| `missing_feature_assoc` | Missing | Terobservasi | Maksimum \|Spearman\| antara indikator missing dan fitur numerik lain (≤ 50 kolom ber-missing) | 0 |
| `label_noise_rate` | Label noise | Diestimasi | Jumlah isu label menurut confident learning (cleanlab, ADR 0009 K2) dibagi jumlah baris | 0 |
| `dup_conflict_rate` | Label noise | Terobservasi | Proporsi baris dalam kelompok fitur identik yang labelnya lebih dari satu | 0 |
| `outlier_cell_frac_iqr` | Outlier | Diestimasi | Proporsi sel numerik di luar [Q1 − 1,5·IQR; Q3 + 1,5·IQR] | 0 |
| `outlier_row_frac_iforest` | Outlier | Diestimasi | Proporsi baris yang dinilai anomali oleh Isolation Forest (`contamination="auto"`) | 0 |
| `outlier_rate_weighted` | Outlier | Diestimasi | Σ importance × proporsi sel outlier IQR per kolom | 0 |
| `skew_abs_mean`, `kurtosis_mean` | Outlier | Terobservasi | Rata-rata \|skewness\| dan excess kurtosis kolom numerik | — |
| `dup_row_rate` | Duplikat dan tipe | Terobservasi | Proporsi baris yang duplikat eksak dari baris sebelumnya (fitur dan target) | 0 |
| `const_col_frac` | Duplikat dan tipe | Terobservasi | Proporsi kolom fitur dengan ≤ 1 nilai unik | 0 |
| `type_inconsistency_rate` | Duplikat dan tipe | Terobservasi | Rata-rata min(p; 1 − p) atas kolom non-numerik, p = proporsi nilai yang terbaca sebagai angka | 0 |

Kolom "Tanpa temuan" adalah nilai struktural untuk potensi pemulihan (ADR 0006); "—" berarti fitur tidak dinormalkan. Model berbasis probe (importance, probe out-of-fold, confident learning, Isolation Forest, probe kebocoran BR-15) memakai sampel ≤ 100.000 baris (BR-12); statistik terobservasi lain dihitung pada seluruh baris. Selain fitur, profil mencatat jumlah baris masukan, ukuran sampel, kolom yang dikeluarkan beserta alasannya, peringatan kontrak input, dan hasil probe kebocoran. Skor OOD (BR-24) dan noise floor estimasi (BR-04) tidak termasuk fitur profil.

### 6.6 `AssessmentReport` 1.2

**[K], versi "1.2" sejak G10 (pemilik repo 10/12/2026, G10-27):** penambahan non-merusak `series[].period_step`, jarak tetap antarobservasi dalam satuan frekuensi (BR-94); diisi setiap laporan 1.2, tidak ada di laporan 1.0 dan 1.1 yang tersimpan, dan tidak dikarang untuk laporan lama. Bersamaan, `rule_version` naik ke `ts-0.2` (satuan kosong G10-26 dan jarak tetap). **[K], versi "1.1" sejak G10 (pemilik repo 10/12/2026):** penambahan non-merusak `parameters.shift_threshold` (pengali BR-92); laporan 1.0 yang tersimpan tetap tervalidasi dan tersaji tanpa field itu, karena nilainya tidak pernah dicatat (BR-97). Versi "1.0" dibekukan saat G9 disetujui 09/12/2026 ([ADR 0034](decisions/0034-discovery-ekosistem-phase-17.md) D-1; [g9-paket.md](design/reviews/g9-paket.md) G9-27–G9-29, G9-38). Perubahan field berikutnya menaikkan `schema_version` (AC-10). Kontrak hasil modul penilaian deret waktu, **terpisah** dari `ScanReport` agar kontrak modul dampak tidak berubah (AC-10). Satu laporan untuk satu unggahan ekspor satu dataset Terusan ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md) K3.2); unggahan boleh terdiri dari beberapa berkas halaman, dan seri di dalamnya dinilai satu per satu.

```json
{
  "schema_version": "1.2",
  "assessment_id": "asm_01H...",
  "source": {"system": "terusan", "ingest": "manual_upload", "dataset_id": "swzg1g8k",
             "files": [{"sha256": "...", "rows": 50}], "duplicates_dropped": 0,
             "coverage_confirmed": true, "data_as_of": "2026-12-07",
             "uploaded_at": "2026-12-09T03:00:00Z"},
  "rule_version": "ts-0.2",
  "parameters": {"min_obs": 8, "spike_window": 4, "z_threshold": 3.5,
                 "min_segment": 4, "shift_threshold": 3.0, "min_regions": 5,
                 "recent_periods": 8},
  "experimental": true,
  "series": [
    {"series_key": {"indicator_id": "...", "geo_id": "IDN", "commodity_id": null, "unit": "..."},
     "frequency": "quarterly", "frequency_source": "period", "period_step": 1, "n_obs": 10,
     "n_missing": 0,
     "freshness": {"value": "segar", "lag_periods": 0, "source": "ceteris"},
     "findings": [{"kind": "spike", "period": "2025-Q3", "score": 9.44}],
     "trust": {"level": "perlu_ditinjau",
               "reasons": [{"code": "spike", "source": "ceteris", "period": "2025-Q3"}]},
     "source_signals": [{"code": "...", "detail": "..."}]}
  ]
}
```

Angka di atas adalah ilustrasi (Contoh 6 `business-rules.md`). Ketentuan:

- **`findings[].kind`:** `spike` (BR-91), `level_shift` (BR-92, dengan `shift` = selisih median), `cross_region_outlier` (BR-93, dengan `region`).
- **`freshness.value`:** `segar`, `terlambat`, `tidak_dinilai`; `source` = `terusan` bila nilai Terusan yang dipakai (BR-94).
- **`trust.level`:** `perlu_ditinjau`, `tanpa_temuan`, `tidak_dinilai`; `reasons` wajib untuk `perlu_ditinjau` dan `tidak_dinilai`, dan kosong untuk `tanpa_temuan` (BR-95, BR-96).
- **`source_signals`:** sinyal kualitas dari sumber (untuk Terusan: Data Quality) apa adanya dari ekspor yang ikut diunggah (opsional), tidak dihitung ulang (AGENTS.md butir 13). Kosong bila berkas itu tidak diunggah. Nama field netral sumber (ADR 0035 K5, G9-38). **[K] (G10-26):** satu sinyal dibaca langsung dari berkas observasi, yaitu `unit_missing` bila `unit` seri kosong; BR-93 tidak dinilai untuk seri itu.
- **`source`:** `ingest` = `manual_upload`; `dataset_id` dan `data_as_of` diisi pengunggah karena tidak ada di berkas ekspor; `files[].sha256` menautkan hasil ke setiap berkas yang dinilai; `duplicates_dropped` = observasi dengan `observation_id` sama di beberapa berkas; `coverage_confirmed` = pernyataan pengunggah bahwa unggahan memuat observasi terbaru setiap seri (ADR 0035 K3.7, K3.8).
- **`series_key`:** kolom berkas ekspor apa adanya (BR-90). `frequency_source` = `period` bila diturunkan dari bentuk periode, `uploader` bila diisi pengunggah (BR-94). `n_missing` = observasi berstatus `missing` dari Terusan, ditampilkan sebagai sinyal dan tidak dihitung ulang.
- **`experimental`:** `true` sampai klaim KT-01–KT-04 dibuka (register klaim bagian 1A).
- **Tidak ada nilai seri lengkap** di laporan atau di penyimpanan (BR-97, AC-6). Nilai titik yang ditandai juga tidak disimpan (`business-rules.md` bagian 11 butir 15, ditutup G9-26).
- **Field tak dikenal:** ditolak. Snapshot skema disimpan di `tests/contracts/assessment_report_<versi>.schema.json`, seperti `ScanReport`.
- **API:** **[K] (pemilik repo 10/12/2026)** unggah, baca, dan daftar per dataset sumber ada di tabel 6.4 (Phase 18, penambahan non-merusak, AC-10). Laporan ini disajikan lewat `GET /v1/assessments/{id}/report` sejak Phase 19. **[K] (Phase 19, 10/12/2026), dalam versi 1.0:** `findings[].score` boleh `null` untuk `level_shift` pada seri bertangga datar (BR-92); `freshness.lag_periods` `null` bila `tidak_dinilai`; `trust.reasons[].period` berisi periode yang diharapkan untuk `stale` dan `null` untuk kode penilaian yang tidak berjalan (BR-96); `region` pada `cross_region_outlier` adalah `geo_id` seri itu sendiri. Model Pydantic ada di `ceteris.timeseries`. CLI `ceteris deret-waktu periksa` memeriksa berkas secara lokal sebelum diunggah, dengan ringkasan seri yang sama dengan worker.

## 7. Architectural constraints

Batasan ini mengikat setiap perubahan kode. Melanggarnya memerlukan perubahan dokumen ini lebih dulu.

| ID | Batasan | Alasan | Verifikasi |
| --- | --- | --- | --- |
| AC-1 | Hanya ada satu implementasi profil, `ceteris.dqprofile`, dipakai riset dan scan. | Fitur saat melatih harus sama dengan fitur saat scan (BR-16) | Uji konsistensi jalur |
| AC-2 | `dqprofile` hanya menerima satu dataset (data kotor) dan nama kolom target. | Mencegah kebocoran versi bersih atau level korupsi (BR-20) | Uji isolasi profil |
| AC-3 | Jalur scan (`scan`, `dqprofile`, `uncertainty`, `recovery`, pemuat artefak `artifact`) tidak mengimpor `corpus`, `corrupt`, `evaluate`, `experiment`, atau kode pelatihan `metamodel`. | Produk bergantung pada artefak, bukan kode eksperimen | Uji impor di CI |
| AC-4 | Jalur scan tidak melatih meta-model dan tidak menulis ke model registry. | Hasil scan harus bisa diaudit ke satu versi artefak (BR-21) | Registry hanya-baca bagi worker |
| AC-5 | `ScanReport` identik di CLI, Python API, dan REST API; worker membungkus fungsi yang sama. | Satu kontrak keluaran | Uji konsistensi jalur SDK vs API |
| AC-6 | Semua perhitungan atas data pengguna terjadi di worker. API, antrian, dan metadata store tidak menyimpan data mentah. **Pengecualian [K] (pemilik repo, G10 10/12/2026):** pratinjau unggahan deret waktu (`POST /v1/assessments/preview`) membaca berkas di proses API, paling besar `CETERIS_PREVIEW_MAX_BYTES` (20 MB bawaan), di folder sementara yang dihapus sebelum respons; tidak ada yang disimpan dan respons tanpa nilai observasi | Batas privasi yang jelas (BR-71) | Tinjauan skema; uji integrasi; `tests/test_server_phase20.py` (pratinjau tanpa penyimpanan, batas pratinjau) |
| AC-7 | Akses ke sumber data bersifat read-only. | Source-faithful advisory (BR-70) | Kredensial read-only; tidak ada jalur tulis |
| AC-8 | Skor OOD dihitung dari profil tetapi bukan fitur meta-model. | OOD menilai estimasi, bukan bagian darinya (BR-24) | Daftar fitur meta-model |
| AC-9 | Versi profil dan versi artefak harus cocok; ketidakcocokan menghasilkan galat. | Mencegah estimasi dari skema yang salah (BR-23) | Uji unit |
| AC-10 | Kontrak (`ScanReport`, API) berversi; perubahan yang merusak hanya di versi mayor. | Laporan lama tetap terbaca (BR-60) | Contract test |
| AC-11 | Store offline (Parquet/DuckDB) dan store online (Postgres) terpisah; skema `corruption_run` tidak dipecah. | Data riset tetap bisa dipakai retrain | Tinjauan skema |
| AC-12 | Scan deterministik: sampel dan probe memakai seed tetap. | Dua scan pada data yang sama memberi hasil yang sama (BR-12) | Uji determinisme |
| AC-13 | **[K] (ADR 0034 D-2, G9).** `ceteris.timeseries` tidak mengimpor modul dampak (`dqprofile`, `metamodel`, `artifact`, `uncertainty`, `recovery`, `scan`) atau kode eksperimen, dan modul dampak tidak mengimpor `ceteris.timeseries` atau `ceteris.terusan`. | Bukti dan klaim modul terpisah (ADR 0024 K4) | Uji impor di CI, seperti AC-3 |

## 8. Kebutuhan non-fungsional

Target adalah usulan awal dan disesuaikan setelah uji beban R1.

| ID | Kategori | Kebutuhan | Target awal | Verifikasi |
| --- | --- | --- | --- | --- |
| NFR-1 | Performa | Waktu scan | Median ≤ 5 menit untuk 100.000 baris × 100 kolom | Uji beban di CI rilis |
| NFR-2 | Performa | Latensi API sinkron (bukan scan) | p95 ≤ 300 ms | Uji beban |
| NFR-3 | Skalabilitas | Scan paralel | Self-host R1 (satu VM, ADR 0029 KP-1): throughput bertambah dengan jumlah worker sampai batas inti CPU VM; hosted (R2+): linear sampai 20 worker | Uji beban |
| NFR-4 | Ketersediaan | API dan gate | 99,5% per bulan (hosted); perilaku gate saat layanan mati bisa dikonfigurasi | Monitoring |
| NFR-5 | Keamanan | Data saat transit dan tersimpan | TLS 1.2+; enkripsi at-rest object store dan Postgres; kredensial di secret manager | Audit konfigurasi |
| NFR-6 | Keamanan | Rantai pasok | SAST, pemindaian dependensi dan lisensi di setiap PR | Gate CI |
| NFR-7 | Privasi | Data mentah | Default lokal/self-host; hosted: retensi ≤ 24 jam | Uji retensi otomatis |
| NFR-8 | Akurasi | Estimasi learned | Tidak lebih buruk dari laporan akurasi artefak sebelumnya | Uji regresi model |
| NFR-9 | Observabilitas | Jejak scan | Setiap scan punya trace dan log berkorelasi `scan_id` | Inspeksi |
| NFR-10 | Kompatibilitas | Kontrak | `ScanReport` dan API berversi | Contract test |
| NFR-11 | Maintainability | Kode | Cakupan uji unit ≥ 80% untuk paket inti `ceteris` | Laporan cakupan |

Untuk R0 berlaku tambahan **reprodusibilitas**: seed turunan ([BR-84](business-rules.md#9-aturan-eksperimen)), LightGBM deterministik, `uv.lock`, image digest dan commit dicatat di setiap baris `run_log`, notebook hanya dijalankan lewat papermill.

## 9. Integrasi

| Integrasi | Arah | Protokol | Batasan | Rilis |
| --- | --- | --- | --- | --- |
| OpenML | Keluar | Unduhan dataset OpenML-CC18 | Hash dan lisensi dicatat; unduhan ulang idempoten | R0 |
| Sistem CI | Masuk | `POST /v1/gate/check`, token layanan | Asinkron + polling | R2 |
| Slack / email | Keluar | Webhook, SMTP | Hanya keputusan dan tautan; tanpa data mentah | R3+ **[K]** (pemilik repo 29/12/2026); R2 hanya webhook gate |
| Identity provider | Masuk | OIDC | — | R2 |
| Warehouse/lake | Keluar | Driver resmi per vendor; S3 API | Read-only (AC-7); kredensial terenkripsi | R3 |
| Terusan | — | **Tidak ada hubungan API sejak 09/12/2026** ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md) K1): dataset masuk sebagai berkas ekspor yang diunggah pengguna lewat Web UI, API, atau CLI Ceteris. Jalur API `/v1` dengan akun layanan (ADR 0023 K2) ditunda ke ADR baru | Tidak ada token Terusan di Ceteris; berkas unggahan diperlakukan seperti snapshot scan dan dihapus setelah dinilai (AC-6); tidak ada jalur tulis ke Terusan (AC-7) | Belum ditetapkan (ADR 0025 A-07) |
| Soda / Great Expectations | Masuk | Unggah JSON hasil check | Dipetakan ke `finding` dengan `source` = `soda` atau `gx` | R3 |

## 10. Deployment, stack, dan struktur repository

| Lingkungan | Bentuk | Catatan | Mulai |
| --- | --- | --- | --- |
| Lokal | Paket `ceteris` (`pip` atau image Docker) | Satu-satunya bentuk di R0 | R0 |
| Self-host kecil | Docker Compose di satu VM | Tim kecil dan uji coba | R1 |
| Self-host produksi | Helm chart di Kubernetes | Ditunda; R1 hanya Docker Compose ([ADR 0020](decisions/0020-phase-8-histori-login-self-host.md) K1) | Setelah R1 |
| Hosted | Cluster yang dikelola tim produk | Demo dan pengguna individu; retensi ≤ 24 jam. Tidak dibangun di R1 ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K2) | Ditinjau setelah R1 |

| Lapisan | Pilihan |
| --- | --- |
| Bahasa | Python 3.11 |
| Data | pandas, PyArrow |
| Model | LightGBM, scikit-learn, cleanlab |
| Statistik | SciPy; statsmodels hanya untuk riset (extra `research`, tidak ikut image produksi) |
| Penyimpanan R0 | Parquet + DuckDB |
| CLI dan skema | Typer, Pydantic v2 |
| Notebook | Tidak ada notebook di repo; riset lewat `python -m ceteris.*` dan run store (ADR 0029 KP-6) |
| Lingkungan | uv (lock file), Docker |
| Uji | pytest, hypothesis; mulai R1: schemathesis, Playwright, Locust, Semgrep, pip-audit, Trivy |
| Server (R1+) | FastAPI, Redis Queue, Postgres, object store S3-compatible (SeaweedFS di self-host, ADR 0019), Next.js + shadcn/ui (kerangka) + ECharts (grafik; [ADR 0003](decisions/0003-web-ui-shadcn.md)); di `web/`: pnpm, klien API `openapi-typescript` + `openapi-fetch` dari snapshot OpenAPI `/v1`, sesi cookie `httpOnly` lewat BFF Next.js ([ADR 0028](decisions/0028-penambahan-v1-dan-sesi-web-r1.md)) **[K]** 06/12/2026; tabel `@tanstack/react-table` (MIT) dan uji aksesibilitas `@axe-core/playwright` (MPL-2.0, hanya dev) **[K]** 06/12/2026 |

**[F]** cleanlab berlisensi Apache-2.0 sejak versi 2.8.0 (08/01/2026); versi sampai 2.7.1 berlisensi AGPL-3.0 (dicek 12/11/2026 di PyPI dan GitHub). Bila dipakai di produk, hanya versi ≥ 2.8.0 yang bebas kewajiban AGPL. **[K]** F-S05 memakai cleanlab `>=2.8.0,<3` ([ADR 0009](decisions/0009-paket-keputusan-g1.md)).

Struktur repository (**[F]** per 07/12/2026):

```text
ceteris/            paket Python: corpus, corrupt, train, dqprofile, store,
                    metamodel, artifact, uncertainty, evaluate, recovery,
                    scan, seeding, experiment, validation, hashing,
                    terusan (Phase 18), timeseries (Phase 19), cli (titik masuk `ceteris`)
configs/            experiment.yaml, learner.yaml, corruption.yaml, e0.yaml, e1.yaml,
                    registry/ (laporan akurasi artefak)
tests/              unit, properti, determinisme, kontrak, konsistensi jalur, server;
                    load/ (Locust)
server/             ceteris_server: api, services, worker, registry, auth, ratelimit,
                    metrics, kpi, manage, migrations/ (ADR 0016 K1, ADR 0018, ADR 0029)
web/                Web UI Next.js (build standalone)
docker/             Dockerfile server, Caddyfile, object store, backup (restic)
compose.yaml        stack self-host produksi; compose.test.yaml untuk uji integrasi
docs/               product.md, architecture.md, business-rules.md, self-host.md,
                    release.md, runbook.md, security.md, backup-restore.md,
                    domain/glossary.md, diagrams/, decisions/
AGENTS.md, CLAUDE.md, CHANGELOG.md
```

## 11. Hal terbuka

| # | Hal terbuka **[T]** | Bagian terdampak | Diputuskan paling lambat |
| --- | --- | --- | --- |
| 1 | **Ditutup [K]**: satu repository; `server/` dan `web/` di repository ini ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K1) | 10 | — |
| 2 | **Ditutup [K]**: estimator label noise memakai cleanlab `>=2.8.0,<3` ([ADR 0009](decisions/0009-paket-keputusan-g1.md)) | 4, 10 | — |
| 3 | **Ditutup [K]**: tidak ada hosted di R1; lokal dan self-host saja ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K2) | 10 | — |
| 4 | **Ditutup [K] (pemilik repo 11/12/2026):** `fail_mode` diatur di klien CI, bawaan warn ([BR-55](business-rules.md#6-gate)) | 5.2, NFR-4 | — |
| 5 | **Ditutup [K]**: batas tetap BR-10, data di luar rentang korpus diterima dengan peringatan `outside_corpus_range`, unggahan web ≤ 500 MB per berkas ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K5) | 5.1, NFR-1 | — |
| 6 | **Ditutup [K]**: alias draf awal tidak dipertahankan ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K6) | 6.4 | — |
| 7 | **Ditutup [K]**: mesin lokal 4 inti dengan runner yang bisa dilanjutkan; proyeksi pilot ≈ 68 jam CPU. Pindah ke VM awan bila waktu nyata lebih dari 2× proyeksi ([ADR 0011](decisions/0011-phase-3-dan-gate-g2.md) G2-6) | 5.1 | — |
| 8 | Bentuk `source_signals` dari berkas sinyal kualitas sumber, dan penyimpanan penilaian per seri lintas unggahan satu dataset (dasar disetujui di G9: [ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md) K3.4, K4) | 4, 6.6 | Dirancang di Phase 18 |
| 9 | **Ditutup [K] (ADR 0035):** penilaian Terusan dipicu oleh unggahan; penjadwalan ditunda bersama adapter API | 3 (antrian), 6.6 | — |
