# Rencana Eksekusi Ceteris

Dokumen ini menurunkan roadmap di [product.md](product.md) bagian 5 menjadi **sprint dan phase** yang berurutan, lengkap dengan scope, deliverable, dan kriteria selesai. Ia tidak mengubah roadmap, aturan, atau arsitektur; bila bertentangan, dokumen sumber menang ([AGENTS.md](../AGENTS.md) bagian 2).

Penanda: **[F]** fakta terverifikasi · **[K]** keputusan desain · **[T]** terbuka.

**Status dokumen:**
- **Sprint A–D (Phase 0–11, G1–G7):** disetujui pemilik repo pada 10/11/2026 **[K]** dan selesai 07/12/2026 **[F]**. Isinya tidak diubah oleh revisi ini, kecuali penanda "gerbang terakhir" pada G7.
- **Sprint E (Phase 12–14):** keputusan KP-1 dan KP-3 sampai KP-8 serta penambahan kontrak `/v1` disetujui pemilik repo 07/12/2026 **[K]** ([ADR 0029](decisions/0029-paket-keputusan-pra-produksi.md)). Debt kode ditutup di PR #25; keadaan tiap debt ada di register audit [production-readiness-plan.md](production-readiness-plan.md) bagian 2.8. Register itu memuat bukti kode dan ID debt (`U-`, `D-`, `B-`, `S-`, `W-`, `Q-`, `T-`); dokumen ini hanya merujuk ID-nya.
- **Sprint F–J (Phase 15–30, G8–G14):** urutan disusun ulang 08/12/2026 atas arahan pemilik repo **[K]** ([ADR 0030](decisions/0030-fitur-dulu-produksi-di-sprint-akhir.md)): fitur dan kematangan produk lebih dulu, kesiapan produksi dan go-live di sprint terakhir. Urutan sprint dan gerbang bersifat **[K]**; kriteria rinci tiap gerbang tetap **[T]** sampai disetujui pemilik repo saat gerbang itu dicapai.
  - *Revisi 08/12/2026 ([ADR 0033](decisions/0033-sprint-pemantapan-fitur-sebelum-produksi.md)):* Sprint I baru (pemantapan fitur platform, Phase 24–26, G12) disisipkan sebelum kesiapan produksi. Kesiapan produksi menjadi Sprint J (Phase 27–30, G13–G14). Di ADR 0030 dan sebelumnya, "Sprint I", "Phase 24–27", dan "G12–G13" berarti Sprint J, Phase 27–30, dan G13–G14.

## 1. Prinsip

1. **Berurutan.** Satu phase dimulai hanya setelah kriteria selesai phase sebelumnya terpenuhi. Tidak ada tanggal atau durasi; yang ada hanya rilis, gerbang, dan kriteria keluar (AGENTS.md bagian 4). Pengecualian:
   - jalur riset epoch 1 berjalan sejajar dengan Phase 6–8 ([ADR 0015](decisions/0015-epoch-1-sejajar-sprint-c.md)) dan sesudahnya;
   - phase yang ditandai "sejajar" di peta bagian 2, karena berkas yang disentuhnya tidak beririsan.
2. **Tujuan akhir rencana adalah Ceteris sebagai platform data intelligence yang lengkap, berjalan di produksi (G14).** Isinya:
   - R1 yang lengkap secara fitur;
   - kapabilitas data intelligence platform yang lolos discovery ekosistem (ADR 0022 K4, ADR 0025 A-05);
   - fitur Control modul dampak R2 (F-L06–F-L09);
   - set fitur platform yang dimantapkan dan dibekukan sebelum produksi (Sprint I, [ADR 0033](decisions/0033-sprint-pemantapan-fitur-sebelum-produksi.md)).

   Keempatnya dioperasikan dengan rilis, cadangan, pemantauan, dan keamanan yang terbukti. F-L10–F-L15 (R3–R5) tetap di luar rencana ini, kecuali discovery memindahkan adapter Terusan dari F-L10 (ADR 0025 A-07). *Revisi 08/12/2026 (ADR 0030); sebelumnya: "tujuan akhir adalah R1 produksi (G11)".*
3. **Desain mendahului visual.** Tidak ada kode UI, instalasi Next.js, mockup visual, atau komponen sebelum dokumen desain UI disetujui (G6). Phase 9 hanya menghasilkan dokumen; Phase 10–11 hanya boleh dimulai setelah persetujuan tertulis pemilik repo. Sejak G6, layar atau perilaku UI baru dicatat lebih dulu sebagai revisi `ui-design.md`, baru kemudian dikodekan.
4. **Klaim mengikuti bukti.** Semua angka mode learned berlabel *eksperimental* sampai G3 (BR-35). Hasil negatif diterima dan dilaporkan apa adanya. Kesiapan produksi **tidak** membuka klaim baru: label eksperimental tetap tampil sesuai [register klaim](claims-register.md).
5. **Fitur dulu, produksi terakhir (ADR 0030).** Selama Sprint F–I tidak ada pekerjaan infrastruktur deploy: tidak ada Docker Compose, image, rilis, staging, atau job CI tambahan.
   - Pengembangan berjalan lokal tanpa Docker ([development.md](development.md)).
   - Infrastruktur yang sudah ada diparkir sampai Sprint J.
   - CI hanya menjalankan uji kode dan web.

   *Revisi 08/12/2026; sebelumnya: "fitur R2+ tidak dibangun sebelum R1 produksi".*
6. **Pertahankan yang berjalan.** Sprint E dan seterusnya tidak menulis ulang komponen yang lolos G1–G7. Perubahannya hanya perbaikan, penambahan non-merusak, pengerasan, dan modul baru di samping modul yang ada. Kontrak `ScanReport` 1.0 dan OpenAPI `/v1` hanya boleh bertambah (AC-10). Setiap penambahan butuh persetujuan pemilik repo (AGENTS.md bagian 8).
7. **Produksi dibuktikan, bukan dinyatakan.** Di Sprint J, setiap kriteria produksi (deploy, cadangan, alert, rollback, beban) selesai hanya bila sudah **dijalankan** di staging atau produksi dan buktinya tercatat.
8. **Fitur platform baru melewati discovery.** Kapabilitas di luar modul dampak diberi ID `F-L16` dan seterusnya hanya setelah discovery ekosistem disetujui (G9; ADR 0025 K2, A-05). Klaimnya dikelompokkan per modul dan mengikuti bukti modul itu sendiri (ADR 0024 K4, A-10).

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
Sprint E  Stabilisasi R1                                      [selesai, PR #25]
  Phase 12 Keputusan pra-produksi dan kebersihan repo
  Phase 13 Ketahanan backend          ┐ sejajar
  Phase 14 Kesiapan produksi web      ┘
─────────────────── urutan ADR 0030 (08/12/2026) mulai di sini ───────────────────
Sprint F  Pematangan R1                                       [selesai, G8 10/12/2026]
  Phase 15 Histori dan perbandingan antar-scan
  Phase 16 Kelola data dan akses di web           ──► G8   R1 lengkap
Sprint G  Platform data intelligence
  Phase 17 Discovery ekosistem (dokumen saja)     ──► G9   Discovery disetujui
  Phase 18 Impor ekspor Terusan (manual)
  Phase 19 Penilaian deret waktu      ┐ sejajar
  Phase 20 Trust signal dan tampilan  ┘           ──► G10  Platform data intelligence
Sprint H  Control modul dampak (R2)
  Phase 21 Prioritizer dan simulator what-if
  Phase 22 Gate CI dan kebijakan per dataset
  Phase 23 RBAC dan audit log                     ──► G11  Control R2
Sprint I  Pemantapan fitur platform
  Phase 24 Pemahaman data: profil, penjelasan, katalog
  Phase 25 Pemantauan berkala: jadwal, drift, PII
  Phase 26 Tindak lanjut temuan dan konsolidasi  ──► G12  Set fitur lengkap
Sprint J  Kesiapan produksi dan go-live         (Sprint I sebelum ADR 0033)
  Phase 27 Paket deploy dan CI lengkap
  Phase 28 Rilis, staging, dan deploy
  Phase 29 Operasi, keamanan, dan beban           ──► G13  Production readiness review
  Phase 30 Go-live dan uji pengguna               ──► G14  Platform produksi
```

Gerbang G1–G4 didefinisikan di [product.md](product.md) bagian 5.1, dan G5–G14 di bagian 5.3. Baris gerbang di atas hanya mengaitkan gerbang dengan phase; definisinya tidak diulang. Nomor G8–G11 sebelum 08/12/2026 berarti gerbang produksi R1; artinya diganti ADR 0030. G12–G13 di ADR 0030 menjadi G13–G14 sejak ADR 0033.

**Alasan urutan Sprint F–J** (ADR 0030 K1):
- **F lebih dulu:** R1 sudah dipakai sebagai fondasi semua modul berikutnya. Celah yang diketahui (perbandingan antar-scan, layar kelola token, hapus scan, uji pembaca layar) ditutup sebelum lapisan baru ditambahkan.
- **G sebelum H:** pemilik repo memilih kapabilitas platform data intelligence sebelum Control modul dampak. Phase 17 hanya berisi dokumen, sehingga discovery tidak menahan perbaikan kecil di Sprint F.
- **Phase 18 sebelum 19–20:** penilaian deret waktu dan trust signal membaca data dan sinyal Terusan dari berkas ekspor yang diimpor di Phase 18. *Revisi 09/12/2026 ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md)): sebelumnya lewat adapter API.*
- **Phase 19 dan 20 sejajar:** modul penilaian baru dan lapisan agregasi beserta UI menyentuh berkas yang terpisah. Titik temunya kontrak hasil penilaian yang ditetapkan di Phase 17.
- **H setelah G:** Control memakai estimasi dampak yang sudah ada dan tidak bergantung pada Sprint G. Bila discovery tertahan, H boleh dimulai lebih dulu dengan persetujuan tertulis pemilik repo (bagian 5).
- **I setelah H (ADR 0033 K1):** usulan pemantapan fitur bergantung pada hasil Sprint G (katalog Terusan, kontrak hasil penilaian) dan Sprint H (gate, notifikasi, RBAC, audit log). Siklus hidup temuan, misalnya, butuh peran dan jejak aktivitas.
- **J terakhir:** paket deploy, rilis, dan operasi dibangun sekali untuk platform yang fiturnya sudah lengkap dan dibekukan di G12, bukan dirawat ulang setiap kali layanan bertambah.

## 3. Kriteria selesai yang berlaku di setiap phase

Selain kriteria khusus phase, setiap phase menunggu hal berikut:

- Build, `ruff check`, `ruff format --check`, dan `mypy` bersih; uji yang relevan lulus.
- Setiap aturan `BR-xx` yang diimplementasikan punya uji yang disebut di kolom Verifikasi, dengan ID aturan di nama atau docstring uji.
- Dokumen yang terdampak diperbarui; keputusan baru menjadi ADR di `docs/decisions/`.
- Tidak ada dependensi baru tanpa pemeriksaan lisensi dan persetujuan.
- Catatan serah-terima singkat (apa yang berubah, apa yang sengaja tidak, risiko, langkah berikutnya) dan tinjauan oleh peran yang berbeda dari pembuatnya (`WORKFLOW.md` bagian 8 dan 11).

Tambahan untuk Phase 12 dan seterusnya:

- Butir debt yang ditutup ditandai di register audit, dengan tanggal dan commit atau PR.
- CI ramping (`test`, `security`, `web`; ADR 0030 K3) tetap hijau. Playwright berjalan terhadap build produksi. Job integrasi Compose dan e2e full-stack kembali di Phase 27, dan sejak itu tidak boleh dimatikan.
- Uji AC-1–AC-12 dan uji wajib AGENTS.md bagian 6 tetap lulus. Fitur baru tidak boleh mengubah hasil scan modul dampak.
- Fitur baru punya baris di feature index `product.md` sebelum kodenya ditulis (AGENTS.md bagian 7). Layar baru dicatat lebih dulu sebagai revisi `ui-design.md` (prinsip 3). Penambahan `/v1` disetujui pemilik repo (AGENTS.md bagian 8).
- Env baru, layanan baru, atau langkah migrasi dicatat di `CHANGELOG.md` bagian "Belum dirilis" dan di [development.md](development.md) pada PR yang sama. `self-host.md` diselaraskan di Phase 27.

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

## Sprint E — Stabilisasi R1 **[selesai]**

**Tujuan sprint:** semua debt yang diketahui pada kode R1 ditutup. Repo dan dokumen mencerminkan keadaan sebenarnya, dan keputusan produksi diambil di awal.

**[F] Status 08/12/2026:** Phase 12–14 dikerjakan di PR #25. Penutupan tiap ID debt dan buktinya ada di register audit bagian 2.8. Kriteria yang membutuhkan Docker dipindah ke Phase 27 (ADR 0030 K2, K3):
- job integrasi Compose;
- header 65 karakter terhadap Postgres;
- `docker compose up` tanpa dua migrasi;
- pengukuran memori unggah 500 MB.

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
| Status | **[F]** Selesai, kecuali job CI `integration`, yang ditulis lalu dikeluarkan dari CI sampai Phase 27 (ADR 0030 K3) |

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
| Status | **[F]** Selesai dengan uji regresi di `tests/test_server_sprint_e.py`. Kriteria yang butuh Postgres atau Compose pindah ke Phase 27 |

### Phase 14 — Kesiapan produksi web (UI/UX)

| | |
| --- | --- |
| Tujuan | Web UI berperilaku benar di build produksi: galat, sesi habis, jaringan putus, dan halaman tidak ditemukan punya keadaan yang dirancang; design system konsisten; uji berjalan terhadap build produksi |
| Scope | W-01–W-09, S-05, U-2, U-5 (persiapan), Q-06, W-04 |
| Deliverable — UI/UX | Revisi `ui-design.md` lebih dulu (prinsip 3) untuk keadaan global: `error.tsx`, `global-error.tsx`, `not-found.tsx`, dan `loading.tsx` dengan komponen shadcn yang sudah terpasang (`Empty`, `Alert`, `Skeleton`). Teks katalog untuk `unreadable` (U-4 dari Phase 13). Polling pertama segera untuk scan yang sudah `done` (W-07). Mode tema "Sistem" mengikuti perubahan OS (W-06). Font monospace yang benar-benar dimuat (W-05) |
| Deliverable — design system | `web/README.md` menjadi sumber tunggal inventaris komponen dan token. Duplikasi digabung: alias `ScanReport`, penanganan 401 per loader, pemetaan 422, amplop galat, pita eksperimental (W-08). Elemen buatan sendiri yang punya padanan shadcn (`Label`, `Card`) diganti, sesuai AGENTS.md butir 12. Paket `cn` diganti utilitas lokal `clsx` + `tailwind-merge` (S-05, KP-7) |
| Deliverable — keamanan web | Validasi env saat start: `CETERIS_API_URL` wajib di produksi (W-02). `poweredByHeader: false`. CSP dengan hash untuk skrip tema inline. Pengalihan login benar di belakang reverse proxy, diuji (U-2). Log galat BFF tanpa token (W-03). Rute `/uji/grafik` tidak ikut build produksi |
| Deliverable — uji | `next.config` `output: "standalone"`. Playwright menjalankan `next build && next start`, bukan `next dev` (W-04, Q-06). Uji statik diperketat: impor `echarts` langsung di luar `<CeterisChart>` dan ekspor, serta perbandingan terhadap `threshold`/`ood_score` (W-09) |
| Kriteria selesai | Suite Playwright lulus terhadap build produksi di CI **dan** di Windows tanpa timeout. axe WCAG 2.1 A/AA tetap bersih di layar 00–05 termasuk keadaan global baru. 390 px dan navigasi papan ketik tetap lulus. `pnpm build` menghasilkan *standalone*. Header CSP tidak memicu galat konsol |
| Di luar scope | Layar kelola token (ADR 0026 K5 tetap); layar perbandingan antar-scan (ui-design K-3); tombol hapus scan di UI, kecuali `ui-design.md` direvisi dan disetujui |
| Bergantung | Phase 12 (KP-7); snapshot OpenAPI Phase 13 untuk `unreadable` dan field baru |
| Status | **[F]** Selesai: Playwright 98/98 terhadap build *standalone* di Windows. Rute `/uji/*` masih ikut build produksi dan ditutup saat runtime (register 2.8) |

Sprint E tidak lagi ditutup oleh gerbang sendiri; G8 lama ("R1 stabil") dihapus ADR 0030. Sprint E selesai ketika PR #25 digabung dengan CI ramping hijau.

---

## Sprint F — Pematangan R1 **[K]**

**Tujuan sprint:** semua user story R1 terpenuhi lewat web, bukan hanya lewat API, dan UI R1 lulus uji aksesibilitas manual. Tidak ada pekerjaan infrastruktur deploy (prinsip 5).

### Phase 15 — Histori dan perbandingan antar-scan

| | |
| --- | --- |
| Tujuan | Pengguna melihat perubahan kondisi dataset dari scan ke scan, bukan hanya daftar scan (US2.1, F-L03) |
| Scope | US2.1 penuh; ui-design K-3 direvisi; BR-61, BR-62 |
| Deliverable — desain | Revisi `ui-design.md` lebih dulu (prinsip 3): K-3 diubah dari "daftar scan sederhana" menjadi daftar plus perbandingan dua scan dan tren ΔAUC per dataset. Field `comparison` dari API ditampilkan. Scan dengan versi model berbeda tidak dibandingkan secara visual (BR-61, BR-62). Komponen shadcn dan grafik `<CeterisChart>` disebut per layar |
| Deliverable — kode | Layar perbandingan dan tren di web. Endpoint baru hanya bila kontrak `GET /v1/datasets/{id}/scans` tidak cukup, dan setiap penambahan `/v1` disetujui pemilik repo lebih dulu (AGENTS.md bagian 8) |
| Kriteria selesai | Uji e2e untuk perbandingan, tren, dan beda versi model; axe bersih; UI tidak menghitung status atau delta sendiri (uji statik W-09). AC-1–AC-12 lulus |
| Di luar scope | Perbandingan lintas dataset; notifikasi perubahan (F-L06) |
| Bergantung | Sprint E |
| Status | **Kode selesai 08/12/2026, menunggu tinjauan pemilik repo.** Desain direvisi dan D-5–D-7 diputuskan ([ADR 0031](decisions/0031-histori-dan-perbandingan-di-web.md), `ui-design.md` K-16–K-18). `status_reasons` di API histori; layar 04 dengan kartu perbandingan, G3, dan kolom angka; e2e `web/e2e/history.spec.ts`, axe 04 histori, uji statik selisih. *Carry-forward:* wireframe histori belum digambar ulang (`ui-design.md` bagian 10) |

### Phase 16 — Kelola data dan akses di web

| | |
| --- | --- |
| Tujuan | Pekerjaan sehari-hari pengguna R1 tidak membutuhkan `curl` atau CLI |
| Scope | US8.1 butir 2 (ADR 0026 K5 direvisi); hapus scan di UI (U-1, ADR 0029); dataset tanpa scan dapat dibuka; U-5 |
| Deliverable — desain | Revisi `ui-design.md` dan ADR 0026 K5: layar kelola token API (buat, lihat sekali, cabut) dan aksi hapus scan dengan konfirmasi |
| Deliverable — kode | Layar token memakai `POST`/`GET`/`DELETE /v1/tokens` yang sudah ada. Aksi hapus memakai `DELETE /v1/scans/{id}`. Teks katalog untuk setiap galat baru |
| Deliverable — aksesibilitas | Uji pembaca layar manual (NVDA) pada semua layar R1, termasuk layar baru Phase 15–16 (U-5). Temuan P1 ditutup |
| Kriteria selesai | Uji e2e untuk buat dan cabut token serta hapus scan; token hanya tampil sekali; axe bersih; catatan uji pembaca layar tersimpan di `docs/design/reviews/` |
| Di luar scope | Peran dan izin per pengguna (Phase 23); kelola akun lewat web, karena CLI akun tetap jalurnya sampai RBAC |
| Bergantung | Phase 15 (berbagi revisi `ui-design.md`) |
| Status | **Kode selesai 08/12/2026; uji pembaca layar (U-5) selesai 09/12/2026.** Desain direvisi dan D-8–D-10 diputuskan ([ADR 0032](decisions/0032-kelola-token-dan-hapus-scan-di-web.md), `ui-design.md` K-19–K-21). Layar 06 token API, aksi hapus scan di layar 02/03, dataset tanpa scan tetap terbuka; e2e `web/e2e/tokens.spec.ts` dan `delete-scan.spec.ts`, axe 06 dan dialog hapus, uji statik penyimpanan token. U-5 dijalankan 09/12/2026 dengan NVDA 2026.3.2 pada semua skenario di [reviews/g8-uji-pembaca-layar.md](design/reviews/g8-uji-pembaca-layar.md): tidak ada temuan P1; enam temuan P2 (galat isian berbahasa Inggris, fokus jatuh ke `body` setelah dialog dan `Sheet` ditutup, status cabut token dan hapus scan tidak diumumkan, peringatan input dibacakan ulang) ditutup dan diuji ulang; temuan P3 #7–#14 menjadi *carry-forward*. Pemilik repo menyatakan bukti itu cukup 09/12/2026 (PR #32). *Carry-forward:* wireframe layar 06 belum digambar |

**Gerbang G8 — R1 lengkap [K], lulus 10/12/2026.** US1.1–US2.2 dan US8.1 terpenuhi lewat web atau API sesuai backlog, tanpa butir yang ditunda. Uji pembaca layar selesai ([g8-uji-pembaca-layar.md](design/reviews/g8-uji-pembaca-layar.md)). CI ramping hijau (PR #32). Pemilik repo menyetujui 10/12/2026. *Carry-forward* yang tidak menahan gerbang: wireframe layar 06 dan temuan P3 #7–#14 uji pembaca layar.

---

## Sprint G — Platform data intelligence **[K]**

**Tujuan sprint:** Ceteris menilai data selain lewat estimasi ΔAUC, sesuai definisi kerja *data intelligence* (ADR 0022 K4). Isi Phase 18–20 ditetapkan oleh discovery di Phase 17. Daftar di bawah adalah calon dari ADR 0025 A-05, belum fitur berID.

### Phase 17 — Discovery ekosistem (dokumen saja)

| | |
| --- | --- |
| Tujuan | Persona, keputusan, dan ukuran keberhasilan platform di luar modul dampak ditetapkan, sehingga fitur bisa diberi ID |
| Scope | ADR 0025 tahap 2 (P-01, P-03, sisa P-08) dan tahap 3 (A-01, A-05, A-07, A-10). Calon tambahan A-05 dari daftar pemilik repo 08/12/2026 untuk Sprint I ([ADR 0033](decisions/0033-sprint-pemantapan-fitur-sebelum-produksi.md) K2): profil dataset yang terlihat, penjelasan hasil, katalog dengan pencarian dan filter, penjadwalan scan berkala, drift antar-versi, deteksi PII, siklus hidup temuan, notifikasi dan webhook di luar F-L06, serta aturan data buatan pengguna (dinilai saja, ADR 0033 K3) |
| Deliverable — produk | `product.md` 1–2: visi dan persona ekosistem yang terverifikasi (A-01). Feature index: calon A-05 yang lolos aturan scope platform diberi ID `F-L16` dan seterusnya, dengan lapisan, kebutuhan, komponen, dan aturan. Roadmap memuat jalur ekosistem; posisi F-L10 ditinjau untuk Terusan (A-07). Kriteria keberhasilan ekosistem (P-03) |
| Deliverable — aturan dan arsitektur | Aturan `BR-xx` baru untuk penilaian deret waktu dan trust signal, masing-masing dengan kolom Verifikasi. `architecture.md`: komponen impor ekspor Terusan, modul penilaian baru, dan kontrak hasil penilaian berversi (AC-10). `claims-register.md` dikelompokkan per modul (A-10) |
| Deliverable — desain | Revisi `ui-design.md` untuk layar platform (katalog dataset Terusan, hasil penilaian, trust signal) |
| Kriteria selesai | Semua butir di atas disetujui tertulis pemilik repo. Tidak ada kode |
| Di luar scope | Implementasi; rule engine atau validasi saat ingest (ADR 0023 W-1); kualitas struktural yang sudah dinilai Terusan (AGENTS.md butir 13) |
| Bergantung | Sprint E. Boleh berjalan sejajar dengan Sprint F karena hanya menyentuh dokumen |
| Status | **Selesai 09/12/2026; G9 disetujui 09/12/2026.** Dimulai sejajar dengan G8. Draf kerja [ADR 0034](decisions/0034-discovery-ekosistem-phase-17.md): pertanyaan tahap 2 untuk pemilik repo (P-01, P-03, sisa P-08), penyaringan calon fitur terhadap aturan scope, usulan ID `F-L16`–`F-L27`, dan daftar keputusan arsitektur. Bagian A dijawab pemilik repo 09/12/2026: tiga persona ekosistem (hipotesis, belum diverifikasi), keputusan "cari seri pengganti atau sesuaikan metode", tiga ukuran keberhasilan dengan target setelah uji coba. Sisa P-08 diperiksa di portal Terusan 09/12/2026: API belum terbit, katalog deret waktu agregat, ekspor Data Explorer 50 baris per halaman. Sejak 09/12/2026 Ceteris dan Terusan tidak terhubung lewat API; dataset dipindahkan manual lewat ekspor per seri ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md) K1, K4). Draf D-1–D-6 ditulis 09/12/2026 di `product.md`, `architecture.md` 6.6, `business-rules.md` 9A (BR-90–BR-97), `claims-register.md` 1A, glosarium, dan `ui-design.md` 4.9–4.12 dengan wireframe layar 07–09 (ADR 0034 D.1). **Paket tinjauan G9:** [g9-paket.md](design/reviews/g9-paket.md). Ke-38 butir disetujui pemilik repo 09/12/2026 sesuai usulan; isi D-1–D-6 menjadi **[K]** di dokumen tujuannya |

**Gerbang G9 — Discovery disetujui [K], lulus 09/12/2026** ([g9-paket.md](design/reviews/g9-paket.md)). Persona ekosistem, ID fitur, aturan, kontrak hasil penilaian, dan desain layar platform disetujui pemilik repo. Isi Phase 18–20 dan Phase 24–26 di bawah disesuaikan dengan hasilnya.

### Phase 18 — Impor ekspor Terusan (manual)

*Revisi 09/12/2026 ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md)):* Ceteris dan Terusan tidak terhubung lewat API dulu; dataset dipindahkan manual. Isi sebelumnya (adapter `/v1` dengan akun layanan) ditunda ke ADR baru setelah API Terusan terbit.

| | |
| --- | --- |
| Tujuan | Pengguna memindahkan dataset Terusan ke Ceteris lewat berkas ekspor, tanpa hubungan jaringan antara keduanya |
| Scope | F-L16 (impor ekspor Terusan; di UI "Unggah data seri", ADR 0035 K5); ADR 0023 K1, W-2; ADR 0035 K1, K3 |
| Deliverable | Pembaca CSV ekspor Data Explorer untuk satu dataset: beberapa berkas halaman per unggahan, digabung dan dideduplikasi per `observation_id`, dipecah menjadi seri (BR-90); kolom wajib divalidasi (ADR 0035 K3.2), berkas tak dikenal ditolak tanpa penilaian parsial. Frekuensi diturunkan dari `period`; ID dataset, tanggal data, jeda rilis, dan pernyataan cakupan diisi pengunggah (ADR 0035 K3.3, K3.8). Ekspor Data Quality opsional dibaca sebagai sinyal, tidak dihitung ulang (AGENTS.md butir 13). Unggah lewat API dan CLI; berkas diperlakukan seperti snapshot scan dan dihapus setelah dinilai (AC-6). Asal data dicatat: `manual_upload`, hash berkas, ID dataset Terusan, tanggal data |
| Kriteria selesai | Unggahan ekspor Terusan nyata (beberapa halaman) terbaca end-to-end di lingkungan lokal; uji tanpa jaringan dengan berkas contoh sebagai *fixture*; uji bahwa berkas dengan kolom wajib hilang, atau `observation_id` sama dengan nilai berbeda, ditolak dengan pesan jelas |
| Di luar scope | Klien API Terusan, token Terusan, Parquet atau DuckDB langsung ke lake (ADR 0035 K2); jalur balik ke Terusan; penjadwalan (ditunda) |
| Bergantung | G9 (lulus 09/12/2026). Contoh berkas diperiksa dan jalur ekspor per seri diputuskan 09/12/2026 (ADR 0035 K4) |
| Status | **Kode selesai 10/12/2026; ekspor nyata terbaca tanpa penyesuaian (G10-01).** Pembaca `ceteris.terusan`: gabungan halaman dan deduplikasi per `observation_id`, penolakan utuh dengan alasan per baris (kolom wajib hilang, observasi ganda dengan isi berbeda, periode ganda dalam satu seri, nilai atau batas periode tidak sah), pemecahan seri (BR-90), frekuensi dari bentuk `period` dan isian pengunggah (BR-94, K3.3), hash setiap berkas (K3.7). API `POST /v1/assessments`, `GET /v1/assessments/{id}`, `GET /v1/source-datasets/{dataset_id}/assessments` dan tabel `assessment` (migrasi 0005) disetujui pemilik repo 10/12/2026; worker membaca unggahan lalu menghapus berkasnya (K3.5), housekeeping menutup unggahan macet dan berkas yang tertinggal. CLI `ceteris deret-waktu periksa`. Uji `tests/test_terusan.py` dan `tests/test_server_phase18.py` dengan *fixture* **sintetis**; uji impor AC-13. *Carry-forward:* uji dengan ekspor nyata beberapa halaman (kriteria selesai), ekspor Data Quality (K3.4; kolomnya belum diketahui), layar 09 di Web UI (Phase 20) |

### Phase 19 — Penilaian deret waktu

| | |
| --- | --- |
| Tujuan | Kejanggalan pada seri Terusan ditemukan, diberi tingkat kepentingan, dan disertai keyakinan yang jujur |
| Scope | Calon A-05: anomali nilai (lonjakan, pergeseran level, pencilan antarwilayah) dan kesegaran terhadap frekuensi seri, dengan ID dari G9 |
| Deliverable | Modul penilaian baru di samping modul dampak, tanpa menyentuh `dqprofile` atau jalur scan (AC-1–AC-4). Aturan BR dari Phase 17 dengan contoh perhitungan sebagai *fixture*. Hasil berbentuk kontrak berversi. Jalur validasi sendiri, dan klaim berlabel eksperimental sampai buktinya ada (BR-64) |
| Kriteria selesai | Uji BR baru lulus persis; uji determinisme; uji impor bahwa modul baru tidak mengimpor kode eksperimen modul dampak |
| Di luar scope | Celah periode, revisi, dan kualitas struktural (milik Terusan); data teks |
| Bergantung | Phase 18 |
| Status | **Kode selesai 10/12/2026.** `ceteris.timeseries`: lonjakan (BR-91), pergeseran level satu titik (BR-92), pencilan antarwilayah (BR-93), kesegaran (BR-94), dan tingkat trust signal dengan alasan (BR-95, BR-96, tafsir pemilik repo 10/12/2026), dengan parameter usulan G9 apa adanya. Kontrak `AssessmentReport` 1.0 dengan snapshot `tests/contracts/assessment_report_1.0.schema.json`. Worker Phase 18 menyusun laporan; `GET /v1/assessments/{id}/report` (penambahan non-merusak, AC-10). Uji: Contoh 6 dan 7 lulus persis, uji properti BR-91, determinisme BR-97, uji impor AC-13 (`tests/test_timeseries.py`, `tests/test_server_phase19.py`). *Carry-forward:* peninjauan parameter usulan dengan data uji coba (bagian 11 butir 14, G10); nilai kesegaran dari sumber bila ekspor Data Quality tersedia (BR-94, K3.4); uji dengan ekspor nyata (Phase 18) |

### Phase 20 — Trust signal dan tampilan platform

| | |
| --- | --- |
| Tujuan | Pengguna melihat satu penilaian yang bisa ditindaklanjuti per dataset atau seri, dengan alasan dan tingkat keyakinannya |
| Scope | Calon A-05 "trust signal per dataset atau seri", dengan ID dari G9; layar platform dari revisi `ui-design.md` Phase 17 |
| Deliverable | Agregasi trust signal dari modul dampak, modul deret waktu, dan sinyal Terusan, mengikuti aturan BR Phase 17. UI hanya menampilkan hasil dan tidak menghitung status sendiri (AGENTS.md butir 12). Insight bertumpu pada penilaian Ceteris sendiri (ADR 0023 K5) |
| Kriteria selesai | Alur unggah ekspor → katalog → penilaian → trust signal lulus e2e terhadap API tiruan dan lokal; axe bersih; register klaim per modul diperbarui |
| Di luar scope | Health score dan data contract F-L13 (R4), kecuali G9 menggabungkannya |
| Bergantung | Phase 18; berjalan sejajar dengan Phase 19 setelah kontrak hasil penilaian ditetapkan |
| Status | **Kode selesai 10/12/2026; uji lokal dengan ekspor nyata lulus untuk satu seri (G10-01).** API `POST /v1/assessments/preview`, `GET /v1/source-datasets`, `GET /v1/source-datasets/{dataset_id}` (disetujui pemilik repo 10/12/2026), isian opsional nama dataset dan jeda rilis opsional (migrasi 0006), templat `CETERIS_SOURCE_DATASET_URL`. Web UI: layar 07 katalog, 08 penilaian, 09 unggah, dan grup sidebar "Scan" dan "Deret waktu"; Token API pindah ke menu akun. Uji: `tests/test_server_phase20.py`, e2e `web/e2e/timeseries.spec.ts` (unggah → penilaian → katalog) terhadap API tiruan, axe layar 07–09 terang dan gelap. Register klaim 1A diperbarui. *Carry-forward:* uji alur yang sama secara lokal dengan ekspor nyata (kriteria selesai, bersama Phase 18); berkas sinyal kualitas dari sumber (K3.4); `Select` frekuensi per baris (sekarang satu pilihan per unggahan, `ui-design.md` 4.12); agregasi trust signal lintas modul dampak dan modul deret waktu belum dibuat |

**Gerbang G10 — Platform data intelligence [T].** Fitur yang lolos G9 berjalan end-to-end di lingkungan lokal: ekspor Terusan diunggah, dinilai, lalu ditampilkan (ADR 0035). Klaim tiap modul sesuai register. Tinjauan Critic selesai. Pemilik repo menyetujui.

**Status G10 (10/12/2026): paket disusun, belum diputuskan.** Audit dan perbaikan di cabang `feat/g10-gate`, keputusan pemilik repo K-a–K-d, serta butir terbuka ada di [g10-paket.md](design/reviews/g10-paket.md). Uji end-to-end dengan ekspor nyata lulus untuk satu seri bulanan dan 34 seri provinsi (G10-01, [bukti](design/reviews/g10/README.md)), dengan temuan baru tentang `unit` kosong, frekuensi lima tahunan, dan BR-93 (G10-26 s.d. G10-28). Verifikasi persona menunggu sesi uji coba ([g10-uji-coba.md](design/reviews/g10-uji-coba.md)). Butir terbuka lain diputuskan pemilik repo 11/12/2026; yang menunggu uji coba: G10-10, G10-19, G10-25, G10-28.

---

## Sprint H — Control modul dampak (R2) **[K]**

**Tujuan sprint:** estimasi dampak menjadi keputusan: prioritas perbaikan, simulasi, dan gate di pipeline. Fitur R2 di `product.md` 4.2 (F-L06–F-L09). Karena H3 gagal di E1, gate belum boleh memberi **block** sampai klaim interval dibuka (`product.md` 5.2, BR-51).

### Phase 21 — Prioritizer dan simulator what-if

| | |
| --- | --- |
| Tujuan | Pengguna tahu temuan mana yang paling layak diperbaiki dan apa dampak perbaikannya |
| Scope | F-L08 (BR-41–BR-43, BR-46), F-L07 (BR-44); tabel effort diputuskan 11/12/2026 (BR-46, hal terbuka BR #9 ditutup) |
| Deliverable | Tabel effort diputuskan lebih dulu di `business-rules.md`. Prioritizer memakai `ceteris.recovery`, dan simulator memakai Impact Engine yang sama dengan jalur scan (AC-1, AC-5). Penambahan `/v1` (disetujui lebih dulu) dan layar dari revisi `ui-design.md` |
| Kriteria selesai | Contoh BR-41–BR-44 lulus persis; konsistensi jalur dengan scan (BR-16); UI tidak menghitung peringkat sendiri |
| Bergantung | G10, atau G8 dengan persetujuan tertulis pemilik repo bila discovery tertahan (bagian 5) |
| Status | **Dimulai 11/12/2026 sebelum G10 lulus, dengan persetujuan tertulis pemilik repo (11/12/2026).** G10 tetap terbuka untuk verifikasi persona (G10-10); hasilnya tidak mengubah lingkup Phase 21. **Kode selesai 11/12/2026:** BR-46, BR-47, `GET /v1/scans/{id}/priorities`, `POST /v1/scans/{id}/simulate`, dan revisi layar 03 ([usulan](design/reviews/phase21-usulan.md)) |

### Phase 22 — Gate CI dan kebijakan per dataset

| | |
| --- | --- |
| Tujuan | Scan menjadi keputusan di pipeline, dengan kebijakan per dataset dan notifikasi |
| Scope | F-L06 (BR-50–BR-56); hal terbuka `fail_mode` dan keputusan gate untuk scan ditolak (BR #8) ditutup 11/12/2026 sebagai BR-55 dan BR-56 ([usulan](design/reviews/phase22-usulan.md)) |
| Deliverable | Keputusan `fail_mode` dan BR #8 ditulis di `business-rules.md` lebih dulu (AGENTS.md bagian 8). Endpoint gate dan kebijakan, klien CI (CLI atau action), dan notifikasi. Gate hanya memberi `warn` selama klaim interval belum dibuka (BR-51) |
| Kriteria selesai | Uji tabel keputusan gate sesuai BR-50–BR-54; uji `fail_mode`; contoh pipeline lokal memakai gate end-to-end |
| Bergantung | Phase 21 |
| Status | **Kode selesai 11/12/2026:** BR-55, BR-56, migrasi 0008, `/v1/gate/*`, `/v1/datasets/{id}/gate-policy`, CLI `ceteris gate periksa`, webhook, dan contoh `examples/ci/` ([usulan](design/reviews/phase22-usulan.md) bagian 11). Contoh pipeline lokal diuji end-to-end di `tests/test_gate_cli.py` |

### Phase 23 — RBAC dan audit log

| | |
| --- | --- |
| Tujuan | Akses dibagi per peran dan setiap tindakan penting tercatat |
| Scope | F-L09 (BR-54, BR-74–BR-76): peran admin/editor/viewer dan audit log. OIDC (F-L05 bagian R2) **ditunda** oleh pemilik repo 25/12/2026 dan diputuskan lagi sebelum Phase 27 |
| Deliverable | Model peran dan izin, dan audit log tindakan (scan, hapus, kebijakan gate, token, akun, login). Layar 10 Pengguna dan 11 Audit setelah revisi `ui-design.md` |
| Kriteria selesai | Uji izin per endpoint; audit log tanpa data mentah atau token (AC-6, NFR-5); akun lokal dan CLI akun tetap berjalan |
| Di luar scope | OIDC; multi-tenant (R3); cakupan akses per dataset; membuat akun lewat web. Daftar sesi web aktif (ADR 0032 D-8) pindah ke Phase 24 |
| Bergantung | Phase 22 |
| Status | **Kode selesai 25/12/2026:** BR-74–BR-76, migrasi 0009, `/v1/users`, `/v1/audit-events`, CLI `set-role`, metrik `ceteris_gate_webhooks`, serta layar 10 dan 11 ([usulan](design/reviews/phase23-usulan.md) bagian 10) |

**Gerbang G11 — Control R2 [T].** F-L06–F-L09 berjalan di lingkungan lokal dengan uji BR lulus. OIDC tidak dinilai di gerbang ini (pemilik repo 25/12/2026). Tinjauan Critic selesai. Pemilik repo menyetujui. Kriteria keluar R2 (gate dipakai di ≥ 2 pipeline nyata) diukur di Phase 30.

---

## Sprint I — Pemantapan fitur platform **[K]**

**Tujuan sprint:** set fitur dan fungsionalitas platform dimantapkan sebelum kesiapan produksi ([ADR 0033](decisions/0033-sprint-pemantapan-fitur-sebelum-produksi.md)): pengguna memahami datanya, kondisi data dipantau tanpa scan manual, dan temuan ditindaklanjuti sampai selesai. Isi Phase 24–26 adalah calon dari daftar pemilik repo 08/12/2026. Hanya calon yang lolos discovery dan diberi ID di G9 yang dibangun (ADR 0025 K2, prinsip 8); sisanya dicatat sebagai R3+ di `product.md`.

### Phase 24 — Pemahaman data: profil, penjelasan, katalog

| | |
| --- | --- |
| Tujuan | Pengguna tahu kondisi setiap kolom datasetnya, mengerti mengapa hasilnya seperti itu, dan menemukan dataset dengan cepat |
| Scope | Calon ADR 0033: profil dataset yang terlihat, penjelasan hasil, katalog dataset dengan pencarian dan filter; ID dari G9. Ditambah daftar sesi web aktif (ADR 0032 D-8, pindah dari Phase 23) |
| Deliverable | Statistik per kolom dari satu implementasi profil (AC-1, AGENTS.md butir 2); untuk data Terusan, kualitas struktural dibaca sebagai sinyal dan tidak dihitung ulang (AGENTS.md butir 13). Penjelasan hasil disusun dari field laporan dan hasil penilaian, bukan dihitung di UI; field baru di `ScanReport` hanya bertambah dengan `schema_version` naik (BR-60) dan disetujui pemilik repo. Katalog menyatukan daftar dataset unggahan (F-L03) dan katalog Terusan (Phase 20), dengan pemilik, sumber, dan kondisi terakhir. Revisi `ui-design.md` lebih dulu |
| Kriteria selesai | Uji BR baru lulus persis; e2e katalog → dataset → profil → penjelasan; axe bersih; penjelasan memuat kalimat kondisi (BR-06) dan label eksperimental (BR-35); UI tidak menghitung status sendiri (uji statik) |
| Di luar scope | Penjelasan kausal atau atribusi per baris; analisis tematik (Portal Terusan, ADR 0023 K5) |
| Status | **Kode selesai 25/12/2026:** BR-18, BR-66, BR-67, migrasi 0010, `/v1/scans/{id}/columns`, `/v1/scans/{id}/explanation`, `/v1/catalog`, serta perubahan layar 03, 06, dan 07 ([usulan](design/reviews/phase24-usulan.md) bagian 11). `ScanReport` tetap 1.0 |
| Bergantung | G11; G9 untuk ID fitur |

### Phase 25 — Pemantauan berkala: jadwal, drift, PII

| | |
| --- | --- |
| Tujuan | Kondisi data terpantau tanpa scan manual, perubahan sebaran terlihat, dan kolom sensitif ditandai |
| Scope | Calon ADR 0033: drift antar-versi dan deteksi data sensitif (PII); ID dari G9. **Penjadwalan scan berkala (F-L23 usulan) ditunda** bersama adapter API Terusan, karena jalur manual tidak punya sumber yang bisa dibaca ulang ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md) K3.6) |
| Deliverable | *(Ditunda, ADR 0035 K3.6:* penjadwal di dalam worker yang ada, tanpa layanan atau infrastruktur baru (prinsip 5); jadwal per dataset dengan seed dan hasil deterministik (BR-84, AC-12).*)* Drift antar-versi membandingkan sebaran kolom antar-scan dataset yang sama, terpisah dari anomali deret waktu Phase 19. Deteksi PII menandai kolom (misalnya NIK, nama, alamat) tanpa menampilkan, menyimpan, atau mencatat nilai contohnya, dan tidak mengirim data keluar lingkungan pengguna. Aturan BR untuk drift dan PII dengan contoh perhitungan sebagai *fixture* |
| Kriteria selesai | Uji BR baru lulus persis; uji bahwa nilai PII tidak muncul di log, respons, atau ekspor; hasil scan modul dampak tidak berubah (AC-5, BR-16) |
| Di luar scope | Masking atau penghapusan PII di data sumber (BR-70, AC-7); penjadwal eksternal (cron OS, layanan terkelola) |
| Status | **Kode selesai 29/12/2026:** BR-68, BR-77, profil kolom `c2`, `/v1/scans/{id}/drift`, serta perubahan layar 03 dan 04 ([usulan](design/reviews/phase25-usulan.md) bagian 11). Tanpa migrasi; `ScanReport` tetap 1.0 |
| Bergantung | Phase 24 (katalog dan profil yang menampilkan hasilnya) |

### Phase 26 — Tindak lanjut temuan dan konsolidasi

| | |
| --- | --- |
| Tujuan | Setiap temuan punya status dan penanggung jawab sampai selesai, kabar sampai ke kanal tim, dan set fitur diperiksa sebagai satu alur kerja |
| Scope | Calon ADR 0033: siklus hidup temuan (status, penanggung jawab, catatan), notifikasi dan webhook di luar F-L06 (email, Slack, sistem tiket), aturan data buatan pengguna hanya bila G9 memisahkannya dari F-L13 dan ADR 0023 W-1 (ADR 0033 K3); konsolidasi set fitur |
| Deliverable | Siklus hidup temuan mengikuti peran dan audit log Phase 23. Notifikasi memakai kanal Phase 22, dengan event baru (scan terjadwal selesai, drift, PII, temuan ditugaskan). Konsolidasi: setiap fitur Sprint F–I punya ID, BR dengan uji, layar di `ui-design.md`, dan baris di register klaim; alur katalog → dataset → scan → temuan → tindak lanjut ditinjau Product / Workflow Architect; daftar celah ditutup atau dicatat sebagai R3+ |
| Penyimpangan **[K]** (pemilik repo 29/12/2026) | Pemberitahuan hanya di dalam aplikasi. Kanal keluar selain webhook gate (Slack, email, sistem tiket) dan event drift, PII, atau temuan ditugaskan dicatat sebagai R3+. Layar kebijakan gate ikut dibangun |
| Status | **PR 1 (F-L26, F-L27) kode selesai 29/12/2026:** BR-57, BR-58, migrasi 0011, `/v1/followups`, layar 12, serta perubahan layar 03 dan 08 ([usulan](design/reviews/phase26-usulan.md) bagian 12). **Layar 13 kebijakan gate (F-L06) kode selesai 31/12/2026** (bagian 13). Belum: konsolidasi dan G12 |
| Kriteria selesai | Uji BR dan uji izin lulus; e2e alur tindak lanjut; webhook tanpa data mentah atau token (AC-6, NFR-5); daftar set fitur beku tercatat |
| Di luar scope | Data multi-tabel atau relasional (ADR 0033 K4); F-L10–F-L15 |
| Bergantung | Phase 25; Phase 22–23 |

**Gerbang G12 — Set fitur lengkap [T].** Fitur Sprint I yang lolos G9 berjalan end-to-end di lingkungan lokal dengan uji BR lulus. Register klaim per modul diperbarui. Tinjauan alur kerja dan tinjauan Critic selesai. Set fitur dibekukan: setelah G12, Sprint J hanya berisi kesiapan produksi, perbaikan bug, dan temuan uji pengguna (ADR 0033 K5). Pemilik repo menyetujui.

---

## Sprint J — Kesiapan produksi dan go-live **[K]**

**Tujuan sprint:** platform yang fiturnya lengkap dipasang, dioperasikan, dan diamankan di produksi. Isinya adalah Sprint F–H lama (07/12/2026) yang dipadatkan; bernama Sprint I sampai ADR 0033. Debt infrastruktur di register audit bagian 2.8 yang berstatus "ditunda ke Sprint I" diselesaikan di sini.

### Phase 27 — Paket deploy dan CI lengkap

| | |
| --- | --- |
| Tujuan | `docker compose up` dari klon bersih menyajikan semua layanan Sprint F–I lewat TLS, dengan konfigurasi aman sebagai bawaan |
| Scope | Infrastruktur yang diparkir (ADR 0030 K2): D-01, D-03, D-05–D-10, S-04, Q-02; semua env dan layanan baru di `CHANGELOG.md` "Belum dirilis" |
| Deliverable | Digest base image diperbarui sampai Trivy bersih untuk `api`, `web`, dan `backup`. `.env.example` di repo. Layanan baru dari Sprint G–I (impor ekspor Terusan, notifikasi) ditambahkan ke Compose. Job CI `image`, `integration`, dan `e2e-stack` dikembalikan. `self-host.md` diselaraskan |
| Kriteria selesai | Dari klon bersih (`cp .env.example .env`, isi rahasia, `docker compose up -d`) semua layar dan `/v1` tersaji di `https://<domain>`. Start dengan rahasia pengembangan ditolak di mode produksi (diuji). Semua image lolos Trivy. Header keamanan diverifikasi otomatis, dan `e2e-stack` hijau. Kriteria Docker dari Phase 13 terpenuhi: header 65 karakter terhadap Postgres, satu migrasi per `up`, dan memori unggah 500 MB terukur |
| Bergantung | G12 |

### Phase 28 — Rilis, staging, dan deploy

| | |
| --- | --- |
| Tujuan | Setiap rilis dapat dilacak ke commit, dipasang tanpa build di server, dan di-rollback |
| Scope | D-02, D-14, S-06; KP-2 untuk staging |
| Deliverable | `release.yml`, `deploy.yml`, dan Dependabot dipulihkan dari commit `261d9a4` lalu diperbarui. Staging di VM, secret environment, *secret scanning*, *branch protection*, dan *required reviewer* `production` |
| Kriteria selesai | Tag rc menghasilkan image dan SBOM; staging terpasang dari image itu; rollback dilatih; `e2e-stack` lulus terhadap staging |
| Bergantung | Phase 27; KP-2 |

### Phase 29 — Operasi, keamanan, dan beban

| | |
| --- | --- |
| Tujuan | Operator tahu lebih dulu bila ada masalah, data bisa dipulihkan, serangan yang diketahui tertutup, dan performa terbukti |
| Scope | D-04, D-12, U-7 (staging); DAST; NFR-1, NFR-2, NFR-3; threat model; kanal alert (KP-4) |
| Deliverable | Kanal alert dan setiap alert dipicu sekali; uji restore penuh dengan RPO dan RTO tercatat (KP-8); DAST dasar; uji beban Locust; threat model STRIDE di `security.md` |
| Kriteria selesai | Setiap alert dipicu sekali di staging dan sampai ke kanalnya. Satu scan ditelusuri dari web sampai worker lewat satu `trace_id`. Restore penuh ke VM kosong berhasil dan durasinya dicatat terhadap RTO. NFR-1 (median ≤ 5 menit) dan NFR-2 (p95 ≤ 300 ms) diukur di staging; hasil negatif dilaporkan apa adanya beserta rencananya. Temuan DAST berseveritas tinggi ditutup |
| Bergantung | Phase 28 |

**Gerbang G13 — Production readiness review [T].** Daftar periksa ditandatangani pemilik repo:
- semua P0 dan P1 di register audit tertutup atau berstatus *risk accepted* tertulis;
- alert, cadangan, restore, dan rollback sudah dijalankan dan buktinya tercatat;
- NFR-1 dan NFR-2 sudah diukur;
- runbook, panduan rilis, panduan restore, dan dokumen keamanan selaras dengan layanan Sprint F–I;
- tinjauan Critic atas Sprint J selesai.

### Phase 30 — Go-live dan uji pengguna

| | |
| --- | --- |
| Tujuan | Instans produksi berjalan dari rilis `v1.0.0`, dan kriteria keluar rilis diukur pada pengguna nyata |
| Scope | Provisioning VM produksi dengan disk terenkripsi (NFR-5); DNS dan sertifikat; rahasia di luar repo; akun admin pertama; artefak diterbitkan dari aset rilis dengan label eksperimental (BR-35); deploy `v1.0.0` lewat persetujuan manual. Masa stabil dengan triase insiden dan rilis patch. Uji 5 ML engineer (U-6); gate dipakai di ≥ 2 pipeline nyata (kriteria keluar R2); ukuran keberhasilan ekosistem dari P-03 |
| Kriteria selesai | Uji asap produksi lulus; cadangan pertama dan restore uji berhasil; KPI dilaporkan apa adanya, termasuk tingkat OOD; label eksperimental tampil sesuai register klaim |
| Bergantung | G13; KP-2. Uji pengguna menunggu epoch 1 ditutup, atau keputusan tertulis untuk memakai artefak `1.0.0` (ADR 0015 butir 3) |

**Gerbang G14 — Platform produksi [T].** Kriteria keluar R1 (`product.md` 5) dan R2 terpenuhi, dan ukuran keberhasilan ekosistem dari Phase 17 dilaporkan. Setelah G14, R3–R5 direncanakan sebagai revisi berikutnya dokumen ini.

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
| Perilaku gate saat layanan mati (`fail_mode`) dan keputusan gate untuk scan ditolak (BR #8) | Phase 22 |
| Tabel effort prioritizer (BR #9) | Phase 21 |
| Persona ekosistem dan keputusan yang diambil (P-01), ukuran keberhasilan ekosistem (P-03), sisa katalog Terusan (P-08) | Phase 17 (G9) |
| Calon fitur Sprint I yang diberi ID; event notifikasi baru; kategori PII dan perlakuan nilai contohnya (ADR 0033 K2) | Phase 17 (G9) |
| Aturan data buatan pengguna: dipisah dari F-L13 dan ADR 0023 W-1, atau tetap R4 (ADR 0033 K3) | Phase 17 (G9) |
| Kanal alert (KP-4), RPO dan RTO (KP-8) | Phase 29 |
| **KP-1** Bentuk produksi: satu instans yang dioperasikan CSIS dengan Compose di VM plus VM staging, Kubernetes/Helm, atau hosted multi-tenant. Target NFR-3 mengikutinya | **Ditutup [K] 07/12/2026** (ADR 0029); dijalankan di Sprint J (ADR 0030) |
| **KP-2** Domain, penyedia VM, lokasi data, operator; akses publik atau jaringan internal saja | Phase 28 untuk staging; paling lambat Phase 30 untuk produksi |
| **KP-3** Pembatasan laju login dan CLI siklus hidup pengguna ditarik dari F-L09 (R2); RBAC dan audit log tetap R2 | **Ditutup [K] 07/12/2026** (ADR 0029); dijalankan di Sprint J (ADR 0030) |
| **KP-4** Kedalaman observabilitas (minimum wajib vs *profile* Grafana) dan kanal alert | **Ditutup [K] 07/12/2026** (ADR 0029); dijalankan di Sprint J (ADR 0030) |
| **KP-5** Distribusi artefak model ke produksi (aset rilis plus checksum vs dibundel di image) | **Ditutup [K] 07/12/2026** (ADR 0029); dijalankan di Sprint J (ADR 0030) |
| **KP-6** `notebooks/` NB00–NB10: dibuat atau dihapus dari `architecture.md` 10 dan AGENTS.md 5 (domain riset, bersama pembimbing) | **Ditutup [K] 07/12/2026** (ADR 0029); dijalankan di Sprint J (ADR 0030) |
| **KP-7** Dependensi baru: `prometheus-client` (Apache-2.0), `clsx` + `tailwind-merge` (MIT), restic (BSD-2-Clause, alat operasi), Locust (MIT, dev) | **Ditutup [K] 07/12/2026** (ADR 0029); dijalankan di Sprint J (ADR 0030) |
| **KP-8** Retensi snapshot di instans produksi (N hari), tampilannya di layar unggah, serta target RPO dan RTO | **Ditutup [K] 07/12/2026** (ADR 0029); dijalankan di Sprint J (ADR 0030) |

Rekomendasi agent untuk KP-1–KP-8 beserta alasannya ada di [production-readiness-plan.md](production-readiness-plan.md) bagian 3.4.

## 5. Risiko urutan

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| H1 gagal | Sprint C–D berubah isi | Tinjauan H1 di akhir Phase 5; klaim diganti "indikasi risiko" |
| Pasangan data kotor-bersih untuk E4 sulit didapat | G4 tertahan, menunda Sprint C | **Selesai:** E4 dijalankan berurutan pada pasangan CleanML sekunder, dan G4 disetujui 14/11/2026 ([ADR 0014](decisions/0014-phase-5-e4-dan-holdout.md)) |
| Estimasi kebanyakan `tidak_yakin` karena OOD | Nilai modul dampak bagi pengguna rendah | Terbukti di epoch 0 (86% `tidak_yakin`; E4 seluruhnya OOD). Epoch 1 berjalan sejajar. Tingkat OOD diukur sebagai KPI di Phase 30. Klaim tetap mengikuti bukti (BR-64) |
| Epoch 1 tertunda atau tidak menghasilkan artefak yang lebih baik | Uji pengguna dan G14 tertahan, atau memakai artefak `1.0.0` | Sprint F–I dan Phase 27–29 tidak bergantung padanya; keputusan memakai `1.0.0` dicatat (ADR 0015 butir 3) |
| Discovery ekosistem (Phase 17) tertahan karena P-01 atau P-03 belum terjawab | Sprint G tertahan | Phase 17 hanya dokumen dan bisa berjalan sejajar dengan Sprint F. Bila tetap tertahan, Sprint H boleh dimulai lebih dulu dengan persetujuan tertulis pemilik repo |
| Format ekspor Terusan berubah tanpa pemberitahuan ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md)) | Impor Phase 18 menolak berkas, atau salah membaca kolom | Kolom wajib divalidasi; berkas tak dikenal ditolak tanpa penilaian parsial; contoh ekspor disimpan sebagai *fixture* uji. Risiko "OpenAPI Terusan belum terbit" ditutup: jalur API ditunda (ADR 0035 K2) |
| Infrastruktur yang diparkir tertinggal dari kode | Phase 27 lebih besar dari perkiraan | Setiap env, layanan, atau migrasi baru dicatat di `CHANGELOG.md` "Belum dirilis" (bagian 3). Phase 27 dimulai dengan memeriksa catatan itu |
| Gate CI dengan H3 yang gagal | Pengguna mengharapkan gate yang memblokir | Gate hanya `warn` sampai klaim interval dibuka (BR-51, `product.md` 5.2); disebut eksplisit di UI dan dokumen gate |
| Scope creep ke R3–R5 atau ke rule engine Terusan | Rencana melebar, produksi tertunda | Prinsip 2 dan 8; ADR 0023 W-1; F-L10–F-L15 di luar rencana kecuali dipindahkan discovery |
| Sprint I melebar karena daftar usulan panjang | Kesiapan produksi tertunda | Hanya calon yang lolos G9 dibangun; sisanya dicatat sebagai R3+. G12 membekukan set fitur (ADR 0033 K5) |
| Deteksi PII membocorkan nilai sensitif lewat log, respons, atau ekspor | Pelanggaran NFR-5 dan AC-6 | Nilai contoh tidak pernah disimpan atau ditampilkan; uji kebocoran wajib di Phase 25 |
| VM dan domain (KP-2) belum tersedia | Phase 28 dan G13 tertahan | Sprint F–I dan Phase 27 tidak membutuhkannya |
| Fitur baru mengubah hasil scan tanpa sengaja | Pelanggaran AC-5, AC-12, BR-16 | Uji determinisme, konsistensi jalur, dan contoh BR wajib tetap lulus di setiap PR (bagian 3) |

## 6. Cakupan area kerja Sprint F–J

Peta ini memastikan setiap area punya phase pemilik. Isi rinci ada di tabel phase.

| Area | F (15–16) | G (17–20) | H (21–23) | I (24–26) | J (27–30) |
| --- | --- | --- | --- | --- | --- |
| Fitur dan fungsionalitas | Perbandingan antar-scan, token, hapus scan | Impor ekspor Terusan, penilaian deret waktu, trust signal | Prioritizer, simulator, gate, RBAC, audit log | Profil, penjelasan, katalog, jadwal, drift, PII, siklus hidup temuan, notifikasi | Uji pengguna |
| Arsitektur | Penambahan `/v1` bila perlu | Modul penilaian baru, kontrak hasil penilaian, impor ekspor Terusan | Gate dan kebijakan, model peran | Hasil drift dan PII berversi, model temuan | Topologi Compose untuk semua layanan |
| UI/UX | Revisi `ui-design.md`, layar baru, pembaca layar | Layar platform | Layar prioritas, simulasi, gate, pengguna | Layar katalog, profil, temuan; tinjauan alur kerja | — |
| Kualitas | e2e, axe | Uji BR baru, uji kontrak Terusan, uji isolasi tulis | Uji BR-41–BR-54, uji izin | Uji BR baru, uji kebocoran PII, uji izin temuan | Trivy, integrasi, `e2e-stack`, DAST, beban |
| Infrastruktur dan deploy | — | — | — | — | Compose, rilis, staging, operasi, produksi |
| Dokumentasi | `ui-design.md`, backlog | `product.md`, `business-rules.md`, `architecture.md`, register klaim | `business-rules.md` (BR #8, BR #9, `fail_mode`) | `product.md`, `business-rules.md`, `ui-design.md`, register klaim | `self-host.md`, `release.md`, `runbook.md`, `security.md` |

## 7. Penugasan track (WORKFLOW.md bagian 6) **[T]**

| Phase | Pemilik | Pendukung | Peninjau (bukan pembuat) |
| --- | --- | --- | --- |
| 15–16 | Frontend Engineer | Product / Workflow Architect (revisi `ui-design.md`), Backend Engineer bila ada penambahan `/v1` | QA (a11y), Critic |
| 17 | Product / Workflow Architect | Lead Orchestrator, Documentation Writer | Critic, pemilik repo |
| 18 | Backend Engineer | Security (token dan isolasi tulis) | QA |
| 19 | Backend Engineer (modul penilaian) | Data / Storage Engineer | Critic |
| 20 | Frontend Engineer | Backend Engineer (agregasi) | QA, Critic |
| 21–22 | Backend Engineer | Frontend Engineer | QA, Critic |
| 23 | Security / Safety Engineer | Backend Engineer, Frontend Engineer | Critic |
| 24 | Frontend Engineer | Product / Workflow Architect, Backend Engineer | QA (a11y), Critic |
| 25 | Backend Engineer | Security / Safety Engineer (PII), Data / Storage Engineer | QA, Critic |
| 26 | Product / Workflow Architect (konsolidasi) | Backend Engineer, Frontend Engineer | Critic, pemilik repo |
| 27–28 | Release Captain | Performance / Reliability Engineer, Security | Lead Orchestrator |
| 29 | Performance / Reliability Engineer | Security, Data / Storage Engineer | QA |
| 30 | Release Captain | Semua | Pemilik repo |

## 8. Perubahan dokumen

- **[F] 07/12/2026 (Phase 12):** `product.md` 5.3 memuat gerbang produksi, glosarium memuat sprint dan istilah operasi, AGENTS.md bagian 1 dan 5 serta `architecture.md` bagian 1, 6.4, 8, dan 10 diperbarui.
- **[F] 08/12/2026 (ADR 0030):**
  - urutan Sprint F–I dan gerbang G8–G13 di dokumen ini, `product.md` 5.3, dan glosarium;
  - [development.md](development.md) sebagai panduan pengembangan lokal tanpa Docker;
  - CI dirampingkan;
  - catatan "berlaku mulai Sprint I" di `self-host.md`, `release.md`, `runbook.md`, dan `backup-restore.md`;
  - status penundaan di register audit bagian 2.8.

  Tanggal persetujuan tiap gerbang G8–G13 dicatat saat gerbang itu dicapai.
- **[F] 08/12/2026 ([ADR 0033](decisions/0033-sprint-pemantapan-fitur-sebelum-produksi.md)):** Sprint I baru (Phase 24–26, G12) dan penomoran ulang kesiapan produksi menjadi Sprint J (Phase 27–30, G13–G14) di dokumen ini, `product.md` 5.3, glosarium, AGENTS.md bagian 1, register audit, dan catatan "diparkir" di dokumen operasi.
