# Produk Ceteris

Dokumen ini menjawab **apa** yang dibangun, **untuk siapa**, dan **dalam urutan apa**. Cara membangunnya ada di [architecture.md](architecture.md); aturan angka dan keputusan ada di [business-rules.md](business-rules.md); definisi istilah ada di [domain/glossary.md](domain/glossary.md).

Penanda status yang dipakai di semua dokumen: **[F]** fakta terverifikasi · **[K]** keputusan desain · **[T]** terbuka, belum diputuskan. Pernyataan tanpa penanda berstatus **[K]**. Tanggal ditulis DD/MM/YYYY.

**Status per 07/12/2026.** **[F]** R0 dan R1 sudah dibangun: paket Python, CLI, API `/v1`, worker, registry, dan Web UI. G7 disetujui 07/12/2026. Sejak 08/12/2026 fitur dan kematangan platform dikerjakan lebih dulu, dan kesiapan produksi di sprint terakhir (`execution-plan.md`, ADR 0030). Angka mode learned tetap berlabel eksperimental sampai G3 (BR-35). Angka target di dokumen ini adalah usulan awal, bukan hasil pengukuran.

## 1. Visi

> Platform *data quality intelligence* yang menilai setiap temuan kualitas data dari dampaknya pada model, metrik, dan bisnis, lalu memakai estimasi dampak itu untuk memprioritaskan, menahan, dan memberi sinyal kepercayaan.

Nama Ceteris diambil dari *ceteris paribus*: produk ini menjawab "jika semua hal lain sama, berapa kerugian yang disebabkan kekotoran data ini?".

Tiga hal membentuk produk:

1. **Inti: estimasi dampak.** Tools kualitas data menjawab "apa yang kotor". Ceteris menjawab "rugi berapa, dan seberapa yakin". Semua fitur lain memberi masukan ke estimasi itu atau memakainya.
2. **Kejujuran sebagai fitur.** Setiap estimasi membawa interval dan bisa berstatus *tidak yakin*. Ceteris lebih baik menjawab "tidak yakin" daripada memberi angka yang tidak didukung bukti ([BR-33](business-rules.md#4-status-hasil-scan), [BR-34](business-rules.md#4-status-hasil-scan)).
3. **Source-faithful advisory.** Ceteris menandai, mengukur, dan mengarantina. Ceteris tidak mengimputasi atau memperbaiki data secara diam-diam ([BR-70](business-rules.md#8-data-dan-privasi)).

**Phase 17, [K] sejak G9 09/12/2026** ([ADR 0034](decisions/0034-discovery-ekosistem-phase-17.md) D-5, ADR 0025 A-01). Visi di atas adalah visi modul dampak. Untuk platform, Ceteris adalah lapisan *data intelligence* di ekosistem data CSIS (ADR 0022 K1, K4): membaca data dari sumbernya, termasuk Terusan, tanpa mengubahnya, lalu menilai kondisinya, kejanggalannya, seberapa penting, dan seberapa yakin penilaian itu. Terusan menyimpan dan menilai kualitas struktural; Ceteris menilai nilai dan kesegaran seri di atas sinyal Terusan, dan hasilnya tinggal di Ceteris (ADR 0023 K1, K5, W-2). Estimasi dampak tetap salah satu jenis penilaian, bukan satu-satunya.

## 2. Masalah dan pengguna

### 2.1 Masalah

| # | Masalah | Akibat |
| --- | --- | --- |
| M1 | Tools kualitas data melaporkan null, duplikat, dan rule gagal, tetapi tidak melaporkan konsekuensinya. | Temuan diurutkan menurut volume, bukan dampak. |
| M2 | Tim ML melatih ulang model secara berkala tanpa tahu apakah kekotoran data latih kali ini material. | Kerugian baru terlihat setelah model di produksi. |
| M3 | Di warehouse, konsumen data adalah angka yang dikutip (YoY, MoM, agregat). Selisih yang mengubah angka itu tenggelam di antara ratusan temuan struktural. | Tidak ada yang tahu tabel mana yang sedang tidak bisa dipercaya. |

### 2.2 Target pengguna

Pengguna pertama (*wedge*) adalah **P1, ML engineer**. Persona lain dilayani setelah mode *learned* terbukti dan gate dipakai.

| Persona | Pekerjaan | Yang dipakai sekarang | Yang diberikan Ceteris | Dilayani mulai |
| --- | --- | --- | --- | --- |
| **P1** ML engineer / pemilik model | Melatih ulang dan merilis model | Latih ulang lalu bandingkan AUC; Deepchecks, Cleanlab | Estimasi ΔAUC + interval sebelum melatih, status, gate CI | R0 (uji coba), R1 |
| **P2** Data engineer | Menjaga pipeline dan promosi tabel bronze → silver | Soda, Great Expectations, dbt tests | Temuan yang sama diurutkan menurut dampak; promotion gate; saran fix | R3 |
| **P3** Head of data / analytics lead | Memastikan angka yang dikutip bisa dipercaya | Dashboard monitoring | Health score sebagai roll-up dampak; dampak ke metrik bisnis | R4 |
| **P4** Konsumen data (dashboard, model, AI assistant) | Memakai tabel | — | Trust signal per tabel | R4 |

Pada R0 ada dua peran tambahan yang bukan persona pasar: **peneliti** (menjalankan eksperimen) dan **penguji** (pembimbing, penguji sidang, pengguna uji coba yang menjalankan `ceteris scan`).

#### Persona ekosistem (Phase 17, **hipotesis [T]**)

Dari jawaban pemilik repo 09/12/2026 ([ADR 0034](decisions/0034-discovery-ekosistem-phase-17.md) bagian A). Disetujui di G9 sebagai hipotesis kerja. Belum diverifikasi dengan pengguna nyata: verifikasi dengan 2–5 pengguna menjadi kriteria G10 (ADR 0034 A4.1). Sampai itu persona ini tidak dipakai sebagai fakta.

| Persona | Pekerjaan | Yang dipakai sekarang | Keputusan dari penilaian Ceteris | Ritme |
| --- | --- | --- | --- | --- |
| **E1** Peneliti kebijakan CSIS | Memakai seri Terusan untuk analisis dan laporan kebijakan | Pemeriksaan manual | Mencari seri pengganti atau menyesuaikan metode: pindah sumber, memotong periode bermasalah, menangani *structural break* | Per proyek analisis |
| **E2** Analis Portal/dashboard | Menyusun dashboard dan analisis tematik dari seri Terusan | Pemeriksaan manual | Sama dengan E1, untuk seri yang tampil di dashboard | Per proyek analisis |
| **E3** Pengelola data Terusan | Menjaga isi data lake Terusan | Pemeriksaan manual | Meninjau seri yang ditandai janggal di Terusan sendiri; Ceteris tidak menulis balik | Per rilis data |

Masalah yang dilayani: **M4** — peneliti dan analis memakai seri agregat tanpa cara sistematis untuk tahu periode mana yang janggal atau seri mana yang tertinggal, sehingga *structural break* dan seri usang baru terlihat setelah analisis selesai (hipotesis, sama statusnya dengan persona).

## 3. Scope

### 3.1 Aturan scope

Aturan scope berlaku dua tingkat ([ADR 0024](decisions/0024-batasan-riset-sebagai-batasan-modul.md) K2, revisi 05/12/2026):

- **Platform:** sebuah fitur masuk bila ia menghasilkan atau memakai **penilaian data yang bisa ditindaklanjuti** (definisi *data intelligence* di [glosarium](domain/glossary.md)) dan mematuhi batasan tingkat platform. Untuk data Terusan, fitur tidak menghitung ulang kualitas struktural yang sudah dinilai Terusan ([ADR 0023](decisions/0023-batas-terusan-dan-ceteris.md) K1).
- **Modul dampak:** **sebuah fitur masuk hanya bila menghasilkan atau mengonsumsi estimasi dampak.** Fitur yang tidak tersambung ke dampak boleh ada sebagai fondasi, tetapi tidak diposisikan sebagai pembeda. Untuk rilis R0 berlaku aturan yang lebih ketat: fitur masuk hanya bila diperlukan untuk menjawab minimal satu pertanyaan penelitian (RQ) atau menjalankan eksperimen.

Fitur platform di luar modul dampak baru diberi ID setelah lolos discovery ([ADR 0025](decisions/0025-register-penyesuaian-dan-pertanyaan-terbuka.md) A-05).

### 3.2 Lapisan produk

| Lapisan | Peran terhadap estimasi dampak | Isi |
| --- | --- | --- |
| **Scan** | Masukan | Kontrak input, quality profile, temuan; impor temuan Soda/GX; konektor |
| **Impact Engine** | Inti | Mode *learned* (ΔAUC), *exact* (Δ metrik bisnis), *cost* (rupiah); interval; skor OOD; status |
| **Control** | Konsumen | Prioritas, simulator, gate CI, promotion gate, quarantine, saran fix |
| **Trust** | Konsumen + umpan balik | Data contract, trust signal, health score, akurasi lapangan |
| **Translate** | Konsumen | Dampak dalam rupiah untuk percakapan dengan bisnis |

**[K]** Lapisan di atas adalah lapisan modul dampak. Kapabilitas penilaian di luar dampak, misalnya anomali nilai dan kesegaran deret waktu untuk data Terusan, belum punya lapisan sendiri. Lapisannya ditetapkan bersama ID fiturnya setelah discovery (ADR 0025 A-05). Trust signal di lapisan **Trust** boleh menggabungkan hasil modul lain dan sinyal kualitas Terusan.

**[K] sejak G9** ([ADR 0034](decisions/0034-discovery-ekosistem-phase-17.md) bagian C): lapisan baru **Penilaian deret waktu** (anomali nilai dan kesegaran seri, BR-90–BR-94) di samping Impact Engine, sebagai modul kedua. Hasilnya dikonsumsi lapisan Trust (trust signal, BR-95–BR-96) dan Control (siklus hidup temuan, notifikasi).

### 3.3 Yang dibuktikan dan yang belum

Skripsi membuktikan **hanya mode *learned***: ΔAUC pada data tabular klasifikasi bisa ditaksir dari quality profile untuk dataset yang belum pernah dilihat, dengan interval terkalibrasi. Mode *exact* dan *cost* tidak bergantung pada skripsi dan divalidasi lewat jalur sendiri. Produk hanya menampilkan klaim yang buktinya sudah ada ([BR-64](business-rules.md#7-versi-histori-dan-klaim)).

### 3.4 Di luar scope

Dipisah per tingkat ([ADR 0024](decisions/0024-batasan-riset-sebagai-batasan-modul.md) K3, revisi 05/12/2026).

| Hal | Platform | Modul dampak | Alasan |
| --- | --- | --- | --- |
| Menggantikan profiling, validasi rule, atau deteksi anomali (Soda, Great Expectations, Evidently, Cleanlab) | Profiling dan deteksi anomali nilai **masuk calon scope**. Rule engine pipeline dan validasi saat ingest tetap **di luar scope** (di Terusan, [ADR 0023](decisions/0023-batas-terusan-dan-ceteris.md) W-1). Kualitas struktural Terusan tidak dihitung ulang | Di luar scope | Modul dampak membaca hasil tools itu; platform menambah penilaian yang belum ada di sumbernya |
| ΔF1, regresi, learner acuan selain LightGBM | Tidak relevan | Di luar scope | Butuh riset tersendiri setara skripsi |
| Data time series dan teks | **Masuk calon scope** dengan jalur validasi sendiri | Di luar scope | Di luar korpus yang divalidasi modul dampak |
| Auto-apply fix sebagai default | Di luar scope | Di luar scope | Bertentangan dengan source-faithful advisory (BR-70) |
| Penjelasan temuan berbasis LLM | Di luar scope sampai dievaluasi | Di luar scope | Butuh evaluasi tersendiri |
| Klaim "pertama" dalam pesan produk | Dilarang | Dilarang | Kebaruan dibatasi: data latih, dataset baru, sebelum model ada, interval per dataset |

"Calon scope" berarti boleh dirancang setelah discovery; belum ada ID fitur, dan klaimnya mengikuti bukti modul itu sendiri (BR-64, ADR 0024 K4).

## 4. Feature index

Setiap fitur dipetakan ke kebutuhan (persona, RQ, atau user story), ke komponen di [architecture.md](architecture.md#4-komponen-paket-ceteris), dan ke aturan di [business-rules.md](business-rules.md). ID `F-S` adalah fitur rilis R0; `F-L` adalah fitur R1–R5. Fitur `F-S` tetap dipakai di rilis sesudahnya tanpa perubahan perilaku.

### 4.1 R0 — bukti mode learned (Short-MVP)

| ID | Fitur | Lapisan | Kebutuhan | Komponen | Aturan |
| --- | --- | --- | --- | --- | --- |
| F-S01 | Loader korpus dan split | Riset | RQ1–RQ3 | `ceteris.corpus` | BR-80 |
| F-S02 | Corruption engine | Riset | RQ1–RQ3 | `ceteris.corrupt` | BR-80, BR-82, BR-83 |
| F-S03 | Training harness learner acuan | Riset | Semua RQ | `ceteris.train` | BR-01, BR-03 |
| F-S04 | `dqprofile` v1 + praproses kontrak input | Scan | Semua RQ; M1 | `ceteris.dqprofile` | BR-10–BR-17, BR-20 |
| F-S05 | Estimator label noise | Scan | Semua RQ | `ceteris.dqprofile` | BR-12 |
| F-S06 | Noise floor terukur dan estimasi | Impact Engine | RQ3 (H5) | `ceteris.dqprofile`, `ceteris.train` | BR-04, BR-05 |
| F-S07 | Run store dan experiment registry | Riset | Reprodusibilitas | `ceteris.store` | BR-84, BR-86 |
| F-S08 | Meta-model trainer | Impact Engine | RQ1 | `ceteris.metamodel` | BR-21, BR-23 |
| F-S09 | Baseline (a)–(d) | Riset | RQ1 | `ceteris.metamodel` | BR-85 |
| F-S10 | Kalibrator conformal dan skor OOD | Impact Engine | RQ3 | `ceteris.uncertainty` | BR-22, BR-24 |
| F-S11 | Evaluator LODO bersarang | Riset | RQ1–RQ3 | `ceteris.evaluate` | BR-81, BR-85 |
| F-S12 | Potensi pemulihan per temuan | Control | RQ2b; M1 | `ceteris.recovery` | BR-40–BR-43 |
| F-S13 | `ceteris scan` (CLI dan Python API) | Scan | RQ4; P1 | `ceteris.scan` | BR-06, BR-60 |
| F-S14 | Status hasil | Impact Engine | RQ3, RQ4; M2 | `ceteris.scan` | BR-30–BR-35 |

### 4.2 R1–R5 — produk (Long-MVP)

| ID | Fitur | Lapisan | Kebutuhan | Komponen | Aturan | Rilis |
| --- | --- | --- | --- | --- | --- | --- |
| F-L01 | REST API dan worker antrian | Platform | P1 · US1.1, US1.4 | API, antrian, worker | BR-60 | R1 |
| F-L02 | Laporan HTML dan unggah lewat web | Scan | P1 · US1.2, US1.3 | Web UI, reporter | BR-06, BR-35, BR-72 | R1 |
| F-L03 | Histori dan perbandingan antar-scan | Impact Engine | P1 · US2.1 | API, metadata store | BR-61, BR-62 | R1 |
| F-L04 | Model registry dan versi model | Impact Engine | US2.2 | Model registry | BR-23, BR-63 | R1 |
| F-L05 | Login (akun lokal, token API, dan sesi web; OIDC ditunda, dibahas lagi sebelum Phase 27) dan paket self-host | Platform | US8.1, US8.3, US8.6 | API, deployment | BR-71 | R1 |
| F-L06 | Gate CI, kebijakan per dataset, notifikasi | Control | P1 · US3.1–US3.3, US3.6; M2 | API (gate), worker, Web UI | BR-50–BR-56 | R2 |
| F-L07 | Simulator what-if | Control | P1 · US4.1 | API, Impact Engine | BR-44, BR-47 | R2 |
| F-L08 | Prioritizer (potensi pemulihan dan perkiraan effort) | Control | P2 · US4.2; M1 | `ceteris.recovery` + tabel effort | BR-41–BR-43, BR-46 | R2 |
| F-L09 | RBAC dan audit log; multi-tenant menyusul di R3 | Platform | US8.1, US8.2, US8.4, US8.5 | API, metadata store, Web UI | BR-54, BR-74–BR-76 | R2–R3 |
| F-L10 | Konektor warehouse/lake dan impor temuan Soda/GX | Scan | P2 · US5.1, US5.2 | Adapter worker | BR-70 | R3 |
| F-L11 | Promotion gate, quarantine, saran fix SQL/dbt | Control | P2 · US5.3, US5.4 | API (gate), worker | BR-53 | R3 |
| F-L12 | Mode exact (dampak ke metrik bisnis) | Impact Engine | P3 · US7.1; M3 | Exact engine | BR-64 | R4 |
| F-L13 | Trust signal, health score, data contract | Trust | P3, P4 · US6.1, US6.3, US6.4; M3 | API, metadata store | BR-64 | R4 |
| F-L14 | Umpan balik akurasi lapangan | Trust | US6.2 | API, metadata store | BR-64, BR-73 | R4 |
| F-L15 | Mode cost (rupiah) | Translate | P3 · US7.2 | Cost model | BR-64 | R5 |

### 4.3 Fitur platform (Phase 17, **[K]** sejak G9)

ID di bawah disetujui pemilik repo di G9 09/12/2026 ([ADR 0034](decisions/0034-discovery-ekosistem-phase-17.md) bagian B–C; [g9-paket.md](design/reviews/g9-paket.md) G9-05–G9-11) dan boleh dirujuk kode. Fitur Sprint I yang hanya melayani P1 dipangkas lebih dulu bila Sprint I terlalu besar (G9-08). Persona E1–E3 masih hipotesis (bagian 2.2).

| ID | Fitur | Lapisan | Kebutuhan | Komponen | Aturan | Sprint |
| --- | --- | --- | --- | --- | --- | --- |
| F-L16 | Impor ekspor Terusan: berkas ekspor satu dataset diunggah pengguna, tanpa hubungan API ([ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md)) | Scan | E1–E3 (prasyarat) | `ceteris.terusan`, API, Web UI | BR-70, BR-97, AC-6, AC-7 | G |
| F-L17 | Anomali nilai deret waktu: lonjakan, pergeseran level, pencilan antarwilayah | Penilaian deret waktu | E1, E2, E3; M4 | `ceteris.timeseries` | BR-90–BR-93, BR-97 | G |
| F-L18 | Kesegaran terhadap frekuensi seri | Penilaian deret waktu | E1–E3; M4 | `ceteris.timeseries` | BR-94 | G |
| F-L19 | Trust signal per seri, dengan alasan | Trust | E1, E2 | `ceteris.timeseries`, API | BR-95, BR-96 | G |
| F-L20 | Profil dataset yang terlihat (ringkasan per kolom berversi, dari `dqprofile`) | Scan | P1 (US1.5) | `ceteris.dqprofile`, API, Web UI | AC-1, AC-6, BR-18 | I |
| F-L21 | Penjelasan hasil deterministik (tanpa LLM) | Impact Engine, Penilaian deret waktu | P1 (US1.6), E1–E3 | API, Web UI | BR-06, BR-66, BR-96 | I |
| F-L22 | Katalog dataset berisi hasil penilaian, dengan pencarian dan filter | Platform | E1, E2 (US2.3) | API, Web UI | BR-67, BR-95 | I |
| F-L23 | Penjadwalan penilaian berkala untuk sumber yang bisa dibaca ulang. **Ditunda** bersama adapter API (ADR 0035 K3.6) | Platform | E3 | Antrian, worker | BR-97 | Ditunda |
| F-L24 | Drift antar-versi dari profil agregat tersimpan | Scan | P1 | `ceteris.drift`, API, metadata store | BR-68, AC-6 | I |
| F-L25 | Deteksi kolom sensitif (PII), tanpa menyimpan nilainya | Scan | P1 | `ceteris.pii`, worker | BR-77, BR-71, BR-73 | I |
| F-L26 | Siklus hidup temuan (status, penanggung jawab, catatan) | Control | E1–E3 (US3.4); ukuran 6.3 | API, worker, metadata store, Web UI | BR-57, BR-58, BR-75 | I |
| F-L27 | Pemberitahuan tugas di dalam aplikasi. Kanal keluar di luar webhook F-L06 (Slack, email, sistem tiket) dan event drift atau PII dicatat sebagai R3+ (pemilik repo 29/12/2026) | Control | E3 (US3.5) | API, Web UI | BR-57 | I |

F-L20, F-L24, dan F-L25 hanya bertumpu pada P1 dan menjadi yang pertama ditinjau bila Sprint I perlu dipangkas (ADR 0034 bagian B). Aturan atau kontrak data buatan pengguna tetap di F-L13 (ADR 0033 K3, usulan ADR 0034 B-13).

User story `US x.y` dan acceptance criteria-nya dipindahkan ke backlog saat rilis terkait dimulai. Backlog R1 ada di [backlog/r1.md](backlog/r1.md); isinya direkonstruksi dari dokumen repository karena draf Long-MVP tidak tersedia ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K7).

## 5. Prioritas: Now / Next / Later

Roadmap **tidak memakai tanggal**. Sebuah rilis selesai ketika kriteria keluarnya terpenuhi.

| Horizon | Rilis | Tujuan | Fitur | Kriteria keluar |
| --- | --- | --- | --- | --- |
| **Now** | R0 | Bukti ilmiah mode learned | F-S01–F-S14 | Artefak model v1 dirilis (G3); validasi eksternal dan uji konsistensi jalur lulus (G4) |
| **Next** | R1 Scan untuk tim | Tim ML memakai scan tanpa peneliti | F-L01–F-L05 | 5 ML engineer menjalankan scan pada data sendiri, setelah epoch 1 ditutup ([ADR 0015](decisions/0015-epoch-1-sejajar-sprint-c.md)); NFR-1, NFR-5, NFR-7, NFR-10 terpenuhi |
| **Next** | R2 Gate | Scan menjadi keputusan di pipeline | F-L06–F-L09 | Gate dipakai di ≥ 2 pipeline nyata; tidak ada block keliru yang tidak terjelaskan |
| **Later** | R3 Kontrol | Data engineer terlayani | F-L10, F-L11, multi-tenant | 1 design partner warehouse memakai promotion gate |
| **Later** | R4 Trust dan exact | Dampak per tabel dan per metrik bisnis | F-L12–F-L14 | Mode exact divalidasi bersama design partner; dashboard akurasi lapangan aktif |
| **Later** | R5 Translate | Dampak dalam rupiah | F-L15 | Cost model dipakai ≥ 1 tim |

**[K] sejak G9** ([ADR 0034](decisions/0034-discovery-ekosistem-phase-17.md) D-5, ADR 0025 A-07): **jalur ekosistem** berjalan di samping rilis R1–R5. Ia tidak punya nomor rilis sendiri dan mengikuti gerbang G9 (discovery), G10 (platform data intelligence: F-L16–F-L19 end-to-end; verifikasi persona sebagai kriteria tambahan, ADR 0034 A4.1), dan G12 (fitur pemantapan F-L20–F-L27 yang lolos). Sejak 09/12/2026 Ceteris dan Terusan tidak terhubung lewat API; dataset Terusan masuk lewat impor ekspor manual (F-L16, [ADR 0035](decisions/0035-terusan-terpisah-impor-manual.md)). Adapter API Terusan ditunda ke ADR baru setelah API Terusan terbit; F-L10 tetap di R3 untuk konektor warehouse dan lake generik serta impor temuan Soda/GX.

### 5.1 Urutan kerja di dalam Now

R0 berjalan lewat empat gerbang. Gerbang adalah titik di mana artefak dibekukan atau klaim dibuka.

| Gerbang | Yang dibekukan atau dibuka | Akibat bagi produk |
| --- | --- | --- |
| **G1** | Skema `dqprofile` v1 dan spesifikasi learner acuan dibekukan | Kode profil bisa dipakai jalur scan |
| **G2** | Pilot (E0) lolos; rencana analisis dibekukan; meta-model pilot tersedia | Scan berjalan dengan label *eksperimental* |
| **G3** | Meta-model v1, kalibrator, referensi OOD, laporan akurasi | Klaim angka dan interval boleh tampil; gate boleh *block* |
| **G4** | Validasi pada data kotor asli (E4) | Klaim akurasi pada data nyata boleh tampil |

### 5.2 Jika bukti tidak mendukung

Hasil negatif diterima. Jika hipotesis akurasi (H1) gagal, klaim "ΔAUC diperkirakan X ± Y" diganti menjadi "indikasi risiko" tanpa angka, dan baseline dose–response dipertimbangkan sebagai mekanisme estimasi yang lebih lambat. Urutan Next dan Later ditinjau ulang sebelum R1 dimulai.

Jika hipotesis coverage (H3) gagal, interval dan status tetap tampil dengan label eksperimental, dan gate tidak memberi **block** (BR-51). Perbaikan interval diuji di epoch 1 dengan protokol tertulis lebih dulu, dan klaim interval dibuka paling cepat setelah validasi pada dataset holdout. Ini berlaku sejak G3 karena H3 gagal di E1 ([ADR 0012](decisions/0012-phase-4-dan-gate-g3.md), [ADR 0013](decisions/0013-epoch-eksperimen-dan-pelestarian.md)).

### 5.3 Gerbang R1 hingga produksi

**[K]** G5–G7 disetujui pemilik repo pada 10/11/2026; G7 tercapai 07/12/2026 **[F]**. G9 lulus 09/12/2026 dan G8 lulus 10/12/2026 **[F]**. Urutan G8–G14 diputuskan 08/12/2026 ([ADR 0030](decisions/0030-fitur-dulu-produksi-di-sprint-akhir.md)): fitur lebih dulu, kesiapan produksi di akhir. Gerbang G12 (set fitur lengkap) disisipkan 08/12/2026 ([ADR 0033](decisions/0033-sprint-pemantapan-fitur-sebelum-produksi.md)), sehingga gerbang produksi menjadi G13–G14. Kriteria rinci tiap gerbang **[T]** sampai disetujui pemilik repo. Urutan phase dan kriteria selesai ada di [execution-plan.md](execution-plan.md).

| Gerbang | Yang dibekukan atau dibuka | Akibat bagi produk |
| --- | --- | --- |
| **G5** | Platform R1 siap: OpenAPI `/v1` dibekukan, API lolos uji kontrak, self-host berjalan dari repositori bersih | UI boleh mengonsumsi API |
| **G6** | Dokumen desain UI disetujui tertulis oleh pemilik repo | Kode UI dan implementasi visual boleh dimulai; sebelumnya dilarang |
| **G7** | Web UI R1 (F-L02) selesai dan tervalidasi | Stabilisasi dan pematangan R1 boleh dimulai |
| **G8** | R1 lengkap: semua user story R1 terpenuhi lewat web atau API, uji pembaca layar selesai | Lapisan platform boleh dibangun di atas R1 |
| **G9** | Discovery ekosistem disetujui: persona, ukuran keberhasilan, ID fitur platform `F-L16`+, aturan, dan desain layar | Fitur platform di luar modul dampak boleh diimplementasikan |
| **G10** | Platform data intelligence: fitur yang lolos G9 berjalan end-to-end (ekspor Terusan diunggah, dinilai, ditampilkan; ADR 0035) | Control modul dampak dimulai |
| **G11** | Control R2: F-L06–F-L09 berjalan dan lulus uji BR | Pemantapan fitur platform boleh dimulai |
| **G12** | Set fitur lengkap: fitur pemantapan yang lolos G9 berjalan end-to-end, tinjauan alur kerja selesai, set fitur dibekukan | Kesiapan produksi boleh dimulai; fitur baru menunggu revisi rencana setelah G14 |
| **G13** | *Production readiness review* ditandatangani pemilik repo | Go-live produksi boleh dilakukan |
| **G14** | Platform produksi: kriteria keluar R1 dan R2 terpenuhi, ukuran keberhasilan ekosistem dilaporkan | R3 dan seterusnya direncanakan sebagai revisi `execution-plan.md` |

## 6. Success metrics

### 6.1 R0 — kriteria bukti

Target di bawah adalah kriteria hipotesis skripsi; rinciannya ada di rencana analisis yang dibekukan di G2.

| Ukuran | Target | Hipotesis |
| --- | --- | --- |
| MAE estimasi ΔAUC per dataset | Lebih rendah dari baseline (a) rata-rata, (b) skor gabungan, (c) meta-fitur saja | H1a |
| Dibanding baseline (d) dose–response | Tidak lebih buruk dari margin 0,005 MAE, dengan biaya komputasi ≥ 10× lebih murah | H1b |
| Urutan dampak per jenis korupsi | Label noise paling merusak, MCAR paling ringan, pada proporsi baris terdampak yang sama | H2 |
| Urutan temuan | Kendall τ antara urutan temuan dan keuntungan AUC nyata per jenis korupsi lebih tinggi untuk urutan potensi pemulihan daripada urutan volume (Wilcoxon berpasangan antar dataset); eksploratif | H2b **[K]** |
| Coverage interval 90% | 85–95% pada ≥ 80% dataset | H3 |
| Skor OOD | Berkorelasi positif dengan galat estimasi | H4 |
| Noise floor estimasi | Selisih median dengan noise floor terukur ≤ 0,005; kappa status ≥ 0,6, dilaporkan untuk seluruh dataset dan subset dengan noise floor dekat 0,01; bias dilaporkan; fallback `T` = 0,01 bila gagal ([ADR 0006](decisions/0006-kerangka-pengujian-rq2b-dan-h5.md)) | H5 **[K]** |
| Data kotor asli | Galat ≤ 2× MAE LODO pada 3–5 pasangan kotor-bersih; jalur riset dan jalur scan konsisten | RQ4 (eksploratif) |

### 6.2 R1 dan sesudahnya — KPI produk

| KPI | Definisi | Target awal | Mulai diukur |
| --- | --- | --- | --- |
| **North star: keputusan yang berubah** | % scan yang menurut pengguna mengubah keputusan (pertanyaan satu klik di laporan) | ≥ 30% | R1 |
| Aktivasi | % pengguna baru yang menyelesaikan scan pertama pada data sendiri | ≥ 60% | R1 |
| Pemakaian berulang | % pengguna dengan ≥ 3 scan pada dataset yang sama dalam 30 hari | ≥ 40% | R1 |
| Tingkat OOD | % scan berstatus tidak yakin karena OOD | < 30% | R1 |
| Tingkat penolakan input | % scan ditolak kontrak input | < 15% | R1 |
| Waktu ke laporan | Median durasi scan 100.000 baris | ≤ 5 menit | R1 |
| Adopsi gate | Jumlah pipeline aktif yang memanggil gate | ≥ 2 di R2 | R2 |
| Ketepatan gate | % block yang dikonfirmasi pengguna sebagai benar | ≥ 80% | R2 |
| Ketersediaan | Uptime API dan gate (hosted) | ≥ 99,5% | R2 |
| Akurasi lapangan | Selisih prediksi dengan hasil aktual yang dilaporkan | Sebanding dengan MAE LODO | R4 |

Tingkat OOD adalah KPI yang paling menentukan nilai produk: bila sebagian besar scan nyata berstatus tidak yakin, estimasi yang jujur tetap tidak berguna. Karena itu ia diukur sejak R1 dan menentukan apakah korpus perlu diperluas.

### 6.3 Ukuran keberhasilan ekosistem (Phase 17, **[K]**; target **[T]** sampai setelah G10)

Dipilih pemilik repo 09/12/2026 ([ADR 0034](decisions/0034-discovery-ekosistem-phase-17.md) A.2, ADR 0025 P-03). Target ditetapkan dari data uji coba setelah G10; sampai itu ukuran hanya dilaporkan, tanpa ambang lulus.

| Ukuran | Definisi | Target | Mulai diukur |
| --- | --- | --- | --- |
| Cakupan penilaian | % dataset Terusan yang punya penilaian Ceteris terbaru | Setelah uji coba | G10 |
| Penilaian yang ditindaklanjuti | % temuan anomali atau kesegaran yang diberi tindak lanjut (dilaporkan, diterima, ditolak) oleh pengguna | Setelah uji coba | G10; otomatis setelah F-L26 |
| Ketepatan temuan | % temuan yang menurut pengguna benar, bukan alarm palsu | Setelah uji coba | G10; otomatis setelah F-L26 |

## 7. Risiko dan hal terbuka

### 7.1 Risiko utama

| Risiko | Mitigasi |
| --- | --- |
| H1 gagal; angka ΔAUC tidak bisa diklaim | Fallback di bagian 5.2 |
| Sebagian besar scan nyata berstatus tidak yakin karena OOD | Ukur sejak R1; perluas korpus ke data besar dan bertimestamp |
| Gate memblokir secara keliru sehingga tim mematikannya | Block hanya sesudah G3; default warn; alasan selalu disertakan |
| Kewajiban lisensi AGPL cleanlab: tidak berlaku untuk versi ≥ 2.8.0, yang berlisensi Apache-2.0 sejak 08/01/2026 **[F]** | Versi dikunci `>=2.8.0,<3` ([ADR 0009](decisions/0009-paket-keputusan-g1.md)) |
| Kompetitor menambah estimasi dampak | Laporan akurasi terbuka; fokus pada interval yang jujur |

### 7.2 Hal terbuka

| # | Hal terbuka **[T]** | Diputuskan paling lambat |
| --- | --- | --- |
| 1 | **Ditutup [K]**: open-core; repository berlisensi Apache-2.0 ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K3) | — |
| 2 | **Ditutup [K]**: estimator label noise memakai cleanlab `>=2.8.0,<3` ([ADR 0009](decisions/0009-paket-keputusan-g1.md)) | — |
| 3 | **Ditutup [K]**: R1 tanpa hosted ([ADR 0016](decisions/0016-paket-keputusan-pra-r1.md) K2) | — |
| 4 | Design partner warehouse untuk R3–R4 | Pencarian dimulai saat R1 |
| 5 | Tabel effort per jenis temuan: ditetapkan tim atau dipelajari dari umpan balik | Sebelum R2 |
| 6 | Laporan HTML untuk demo sidang (diambil dari F-L02 setelah G4, bukan dibangun di R0) | G4 |

Hal terbuka yang menyangkut aturan angka ada di [business-rules.md](business-rules.md#11-daftar-hal-terbuka); yang menyangkut teknis ada di [architecture.md](architecture.md#11-hal-terbuka).
