# AGENTS.md — Panduan untuk AI agent di repository Ceteris

Ceteris adalah platform *data intelligence* di ekosistem data CSIS: ia membaca data dari sumbernya, termasuk data lake Terusan, tanpa mengubahnya, lalu menghasilkan penilaian yang bisa ditindaklanjuti tentang kondisi data, kejanggalannya, seberapa penting, dan seberapa yakin penilaian itu ([ADR 0022](docs/decisions/0022-identitas-platform-dan-empat-domain.md) K1, K4). Modul pertamanya, mesin dampak mode *learned*, menaksir **seberapa besar kekotoran data merugikan hasil** sebagai ΔAUC model, dengan interval dan status yang jujur. Skripsi menyempurnakan modul itu saja; batasan riset berlaku untuk modul itu, bukan untuk platform ([ADR 0024](docs/decisions/0024-batasan-riset-sebagai-batasan-modul.md)).

## 1. Status proyek

- Per 07/12/2026: R0 (F-S01–F-S14) dan R1 (API `/v1`, worker, registry, Web UI) sudah dibangun; G7 disetujui 07/12/2026. Sprint E (debt R1) selesai. G9 (discovery ekosistem) lulus 09/12/2026 dan G8 (R1 lengkap) lulus 10/12/2026; berikutnya Phase 18–20 menuju G10. Sejak 08/12/2026 urutannya fitur dulu: pematangan R1, platform data intelligence, Control R2, pemantapan fitur platform, lalu kesiapan produksi di sprint terakhir (`docs/execution-plan.md` Sprint F–J, [ADR 0030](docs/decisions/0030-fitur-dulu-produksi-di-sprint-akhir.md), [ADR 0033](docs/decisions/0033-sprint-pemantapan-fitur-sebelum-produksi.md)).
- Dokumen di `docs/` memuat rencana dan keadaan. Sebelum mengandaikan sebuah modul, perintah, atau endpoint ada, periksa isi repository. Jika belum ada, katakan demikian; jangan menulis seolah-olah sudah ada.
- Kerjakan fitur sesuai urutan sprint di `docs/execution-plan.md`. Jangan membangun fitur R3+ (F-L10–F-L15), mode hosted, atau fitur platform tanpa ID fitur (sebelum discovery G9, ADR 0025) kecuali diminta.
- Selama Sprint F–I jangan menambah infrastruktur deploy (Docker Compose, image, rilis, staging, job CI baru). Pengembangan berjalan lokal tanpa Docker (`docs/development.md`).

## 2. Peta dokumen

Setiap dokumen punya satu tanggung jawab. Baca yang relevan sebelum bekerja; jangan menyalin isinya ke tempat lain.

| Pertanyaan | Dokumen |
| --- | --- |
| Apa yang dibangun, untuk siapa, urutan prioritas, ID fitur | `docs/product.md` |
| Komponen, alur data, batasan arsitektur (AC), NFR, integrasi | `docs/architecture.md` |
| Rumus, ambang, status, gate, contoh perhitungan (BR) | `docs/business-rules.md` |
| Arti sebuah istilah | `docs/domain/glossary.md` |
| Diagram dan sumbernya | `docs/diagrams/` (`src/*.html` adalah sumber) |
| Alasan keputusan desain (ADR 0001–) | `docs/decisions/` |
| Urutan sprint, phase, gerbang, dan kriteria selesai | `docs/execution-plan.md` |
| Ukuran, uji, dan kriteria hipotesis H1–H5 (dibekukan di G2, BR-86) | `docs/analysis-plan.md` |
| Lengan, ukuran, dan kriteria konfirmatori epoch 1 (draf sampai dibekukan pemilik repo) | `docs/analysis-plan-epoch-1.md` |
| Klaim yang boleh tampil, buktinya, dan gerbangnya (BR-64) | `docs/claims-register.md` |
| User story dan acceptance criteria per rilis | `docs/backlog/r1.md` (R1), `docs/backlog/r2.md` (R2) |
| Menjalankan lokal untuk pengembangan (tanpa Docker) | `docs/development.md` |
| Menjalankan self-host R1 (Docker Compose, TLS, akun, token; diparkir sampai Sprint J) | `docs/self-host.md` |
| Rilis, versi, deploy, dan artefak model ke produksi | `docs/release.md`; `CHANGELOG.md` |
| Insiden dan alert operasi (gejala → diagnosis → tindakan) | `docs/runbook.md` |
| Cadangan dan restore | `docs/backup-restore.md` |
| Kontrol keamanan instans dan batasnya | `docs/security.md` |
| Debt dan gap pasca-G7 beserta buktinya | `docs/production-readiness-plan.md` |
| Batas epoch eksperimen, arsip, manifest, dan dataset holdout | ADR 0013; arsip tiap epoch di `docs/epochs/epoch-N/` |
| Desain Web UI dan wireframe (Phase 9), alur kerja Figma manual | `docs/design/` (README); ADR 0021 |
| Penyusunan skripsi (workspace lokal, repository git terpisah, diabaikan repo ini) | `.skripsi/README.md`; kode, uji, dan dokumen repo ini tidak boleh merujuk ke sana |

Urutan otoritas bila ada pertentangan: `business-rules.md` (angka dan keputusan) → `architecture.md` (struktur) → `product.md` (scope) → kode. Jika kode bertentangan dengan dokumen, laporkan; jangan diam-diam memilih salah satu.

## 3. Aturan yang tidak boleh dilanggar

Setiap butir diberi label tingkat berlakunya ([ADR 0024](docs/decisions/0024-batasan-riset-sebagai-batasan-modul.md) K1): **(platform)** untuk semua modul, **(modul dampak)** untuk mesin estimasi ΔAUC dan turunannya, **(riset)** untuk eksperimen, epoch, dan skripsi. Nomor butir tidak berubah karena dirujuk dokumen lain.

1. *(modul dampak)* **Profil hanya dari data kotor.** `ceteris.dqprofile` tidak boleh menerima versi bersih atau level korupsi (BR-20, AC-2).
2. *(modul dampak)* **Satu implementasi profil** untuk riset dan scan (AC-1). Jangan membuat salinan logika profil di tempat lain.
3. *(modul dampak)* **Jalur scan tidak mengimpor kode eksperimen** (`corpus`, `corrupt`, `evaluate`) dan tidak melatih meta-model (AC-3, AC-4).
4. *(modul dampak)* **Definisi ΔAUC dan ambang `T = max(0,01; noise floor)` tidak diubah** tanpa mengubah `business-rules.md` lebih dulu (BR-01, BR-05).
5. *(modul dampak)* **Status tidak pernah dibulatkan.** Interval yang memotong ambang, atau skor OOD tinggi, selalu `tidak_yakin` (BR-33, BR-34).
6. *(riset)* **Korupsi hanya pada partisi latih; test set tidak pernah diubah** (BR-80). Dataset uji LODO tidak dipakai untuk melatih, men-tuning, atau mengkalibrasi (BR-81).
7. *(platform)* **Tidak ada penulisan ke data sumber.** Tidak ada imputasi atau perbaikan diam-diam (BR-70, AC-7).
8. *(modul dampak; prinsip kontrak berversi berlaku untuk platform, AC-10)* **`ScanReport` adalah kontrak.** Perubahan field menaikkan `schema_version`; perubahan yang merusak hanya di versi mayor (BR-60, AC-10).
9. *(platform)* **Klaim mengikuti bukti.** Sebelum G3, semua angka mode learned berlabel eksperimental. Jangan menulis "akurat" atau "terbukti" di kode, laporan, atau dokumen (BR-35, BR-64).
10. *(modul dampak)* **Kalimat kondisi wajib** menyertai setiap ΔAUC yang ditampilkan (BR-06).
11. *(platform)* **No AI trailer pada push/PR.** Pesan commit dan deskripsi PR tidak boleh memuat trailer atau atribusi AI (`Co-Authored-By: Claude`, "Generated with Claude Code", dan sejenisnya). Identitas author dan committer adalah pemilik repo (manusia). Bila pengungkapan bantuan AI diperlukan, tulis dalam prosa biasa di deskripsi PR, bukan di metadata git.
12. *(platform)* **Web UI memakai shadcn/ui secara penuh** (ADR 0003). Setiap kali menulis atau mengubah kode UI, agent wajib menyebut komponen shadcn/ui yang akan dipakai beserta alasannya, sebelum atau bersama kodenya. Cari dan pasang komponen lewat MCP shadcn atau CLI (`npx shadcn@latest add <komponen>`); jangan membuat komponen sendiri bila ada padanannya. Semua grafik memakai ECharts lewat satu pembungkus `<CeterisChart>`; komponen `chart` bawaan shadcn/ui tidak dipakai. UI hanya menampilkan hasil dan tidak menghitung status sendiri.
13. *(platform)* **Ceteris di atas sinyal Terusan.** Kualitas struktural yang sudah dinilai Terusan (kelengkapan, pemetaan wilayah, kosakata dan satuan, deduplikasi, lineage, versi, revisi, celah periode) dibaca sebagai sinyal, tidak dihitung ulang. Ceteris hanya membaca dari Terusan dan tidak pernah menulis ke sana; hasil penilaian disimpan dan ditampilkan di Ceteris saja. Insight Ceteris selalu bertumpu pada penilaian Ceteris sendiri; analisis tematik murni tetap di Portal Terusan ([ADR 0023](docs/decisions/0023-batas-terusan-dan-ceteris.md) K1, K2, K5).

## 4. Bahasa dan penulisan

- Dokumentasi: Bahasa Indonesia baku; istilah teknis tetap bahasa Inggris (*gate*, *scan*, *meta-model*). Kode, nama identifier, dan pesan commit: bahasa Inggris.
- Satuan metrik. Tanggal DD/MM/YYYY. Desimal di dokumen memakai koma (0,01); di kode dan JSON memakai titik (0.01).
- Pakai istilah persis seperti di glosarium. Lihat daftar "istilah yang dihindari" di sana; nama lama `dqimpact` tidak dipakai lagi.
- Tandai pernyataan baru: **[F]** fakta terverifikasi, **[K]** keputusan desain, **[T]** terbuka. Jangan menulis asumsi sebagai fakta. Jangan mengarang angka hasil eksperimen; angka ilustrasi harus diberi label ilustrasi.
- Roadmap tidak memakai tanggal atau durasi. Pakai rilis (R0–R5), gerbang (G1–G7), dan kriteria keluar.

## 5. Cara bekerja pada kode

Struktur repository (rincian di `docs/architecture.md` bagian 10):

```text
ceteris/     corpus, corrupt, train, dqprofile, store, metamodel, artifact,
             uncertainty, evaluate, recovery, scan, seeding, experiment,
             validation, hashing, terusan, timeseries, pii, drift, cli
server/      ceteris_server: API, services, assessments, worker, registry, auth, migrasi
web/         Web UI Next.js
configs/     experiment.yaml, learner.yaml, corruption.yaml, e0.yaml, e1.yaml
tests/       unit, properti, determinisme, kontrak, konsistensi jalur, server
```

- Python 3.11, dikelola `uv`. Dependensi baru: periksa lisensinya dan sebutkan di PR (cleanlab dipakai untuk F-S05 dengan versi `>=2.8.0,<3`, berlisensi Apache-2.0; ADR 0009).
- Setiap fitur merujuk ID di `docs/product.md` (F-S.. atau F-L..). Kode tanpa ID fitur berarti di luar scope: tanyakan dulu.
- Setiap aturan `BR-xx` punya kolom Verifikasi. Saat mengimplementasikan aturan, tulis uji yang disebut di sana dan sebut ID aturan di nama atau docstring uji.
- Keacakan selalu memakai seed eksplisit yang diturunkan dari (`dataset_id`, `config_id`, indeks seed) (BR-84). LightGBM dijalankan deterministik.
- Hasil final riset dijalankan lewat `python -m ceteris.*` dan dicatat di run store; tidak ada notebook di repo (ADR 0029 KP-6). Notebook eksplorasi lokal dibersihkan dengan nbstripout dan tidak di-commit.
- Angka di naskah dan laporan dibaca dari run store, bukan diketik manual.
- Jangan mengubah `configs/learner.yaml` atau skema profil setelah G1; perubahan berarti versi baru.

## 6. Uji yang wajib lulus

| Uji | Menjamin |
| --- | --- |
| Properti corruption engine | `affected_row_frac` sesuai level yang diminta (BR-82) |
| Isolasi profil | `dqprofile` hanya menerima data kotor (BR-20) |
| Determinisme | Run dan scan yang sama memberi hasil identik (BR-03, AC-12) |
| Kontrak `ScanReport` | Skema tervalidasi; versi naik bila berubah (BR-60) |
| Tabel status | Contoh 2 dan contoh 5 di `business-rules.md` lulus persis |
| Konsistensi jalur | Jalur riset dan jalur scan memberi profil dan prediksi yang sama (BR-16) |
| Uji impor | Jalur scan tidak mengimpor kode eksperimen (AC-3) |

Contoh perhitungan di `docs/business-rules.md` bagian 10 dipakai sebagai *fixture* uji. Jika implementasi memberi angka berbeda, salah satunya keliru: periksa, jangan sesuaikan diam-diam.

## 7. Saat mengubah dokumen

- Ubah di satu tempat yang bertanggung jawab, lalu perbaiki rujukan. Jangan menggandakan tabel atau definisi.
- Menambah fitur: tambahkan baris di feature index `product.md` dengan komponen dan aturan terkait. Fitur harus memenuhi aturan scope `product.md` 3.1 sesuai tingkatnya: fitur platform menghasilkan atau memakai penilaian data yang bisa ditindaklanjuti; fitur modul dampak menghasilkan atau mengonsumsi estimasi dampak.
- Menambah aturan: beri ID `BR-xx` berikutnya di kelompoknya, isi kolom Verifikasi, dan tambahkan contoh bila aturan menghasilkan angka.
- Memutuskan hal **[T]**: pindahkan dari daftar hal terbuka ke aturan atau batasan terkait, dan ubah penandanya menjadi **[K]**.
- Mengubah isi diagram: ubah `docs/diagrams/src/<nama>.html`, lalu ekspor ulang PNG dan SVG dengan nama yang sama.

## 8. Kapan berhenti dan bertanya

- Permintaan memerlukan keputusan atas hal yang masih **[T]** (misalnya statistik noise floor, ambang OOD, `fail_mode` gate).
- Perubahan menyentuh definisi ΔAUC, ambang `T`, status, atau kontrak `ScanReport`.
- Diminta menampilkan klaim yang belum ada di register klaim, atau menghapus label eksperimental.
- Diminta menulis ke data sumber, menerapkan fix otomatis, atau mengirim data mentah keluar lingkungan pengguna.
- Hasil eksperimen bertentangan dengan hipotesis: laporkan apa adanya. Hasil negatif diterima; jangan mengubah analisis agar hasilnya cocok.
