# Rencana kerja Phase 9: Desain UI

- **Status:** Rencana kerja, disusun 04/12/2026. W1 dan W2 selesai 04/12/2026. Pada 05/12/2026 pemilik repo menyerahkan W0–W6 kepada agent ([ADR 0027](../decisions/0027-wireframe-oleh-agent.md)); W0, W3, W4, dan W5 selesai pada tanggal itu; keputusan D-1 sampai D-4 diambil (ADR 0028); paket W6 disiapkan dan **G6 disetujui pemilik repo 05/12/2026**.
- **Rujukan:**
  - [execution-plan.md](../execution-plan.md) prinsip 3 dan Phase 9 (scope, deliverable, kriteria selesai);
  - [product.md](../product.md) 5.3 (definisi G6);
  - [ui-design.md](ui-design.md) (deliverable, sumber kebenaran desain);
  - [README.md](README.md) (alur kerja Figma dan daftar periksa per layar);
  - [ADR 0003](../decisions/0003-web-ui-shadcn.md), [ADR 0021 Figma](../decisions/0021-figma-manual-menggantikan-figcraft.md);
  - [backlog/r1.md](../backlog/r1.md) US1.2, US1.3, US8.1.

Dokumen ini hanya mengatur **urutan dan cara kerja** menuju G6. Isi desain tetap di `ui-design.md`. Definisi gerbang tetap di `product.md`.

Penanda: **[F]** fakta terverifikasi · **[K]** keputusan · **[T]** terbuka.

## 1. Tujuan dan batas

| | |
| --- | --- |
| Tujuan | `ui-design.md` lengkap, konsisten dengan API `/v1` yang dibekukan di G5, punya wireframe untuk setiap keadaan, lalu disetujui tertulis oleh pemilik repo (G6) |
| Di dalam scope | Dokumen desain; wireframe low-fidelity di Figma; ekspor PNG dan SVG; keputusan desain; ADR untuk keputusan baru; tinjauan Critic dan aksesibilitas atas desain |
| **Di luar scope** | Kode UI, instalasi Next.js atau shadcn, visual hi-fi (prinsip 3); perubahan OpenAPI, `ScanReport`, atau kode server (dicatat sebagai keputusan, dikerjakan di Phase 10–11); fitur R2+ (gate, label Lolos/Ditahan, tren) |
| Peran | **Pemilik repo:** memutuskan hal **[T]** dan menyetujui G6. **Agent** (ADR 0027): memelihara `ui-design.md`, memilih kit, menggambar wireframe SVG, memeriksa kesesuaian (W4), menjalankan tinjauan W5 lewat subagent berperan lain, menulis ADR dan catatan serah-terima |

## 2. Posisi saat ini **[F]**

| Bagian | Keadaan | Bukti |
| --- | --- | --- |
| Keputusan K-1 sampai K-3 (label status, format angka, histori) | Ditutup 15/11/2026 | `ui-design.md` bagian 1 |
| Alur, arsitektur informasi, pemetaan block shadcn | Ada | `ui-design.md` bagian 2–3 |
| Lima layar beserta komponen dan keadaan | Ada, dengan celah C-1 sampai C-5 | `ui-design.md` bagian 4 |
| Spesifikasi grafik G1 dan G2 (G2 kemudian dikeluarkan, K-12) | Ada | `ui-design.md` bagian 5 |
| Aturan angka, aksesibilitas, rencana uji | Ada | `ui-design.md` bagian 6–8 |
| Hal terbuka T-1 sampai T-5 | Belum diputuskan saat rencana disusun; **ditutup 04/12/2026** (bagian 4) | `ui-design.md` bagian 9 |
| Berkas Figma, kit komponen, wireframe | **Belum ada.** `exports/` dan `figma/` hanya berisi `.gitkeep` | `README.md`; ADR 0021 hal terbuka 1, 2, 4 |
| Sketsa acuan (bukan deliverable) | Lima PNG | `referensi/` |
| Endpoint ekspor HTML | Ada di kontrak, saat ini mengembalikan 501 `not_implemented` | `server/ceteris_server/api.py`, `get_report` |

## 3. Celah yang ditemukan saat menyusun rencana

Hasil pemeriksaan `ui-design.md` terhadap kode server dan kontrak pada 04/12/2026.

| # | Celah | Bukti **[F]** | Akibat bila dibiarkan | Tindakan |
| --- | --- | --- | --- | --- |
| C-1 | **Penolakan kontrak input datang secara asinkron.** `ui-design.md` 4.2 menaruh keadaan "Ditolak kontrak input" di layar 01 Unggah. Padahal API hanya menolak format (415 `format_unsupported`) dan ukuran (413) saat unggah. Alasan seperti `too_many_rows`, `too_many_columns`, `target_missing`, `class_count`, dan `class_too_small` baru muncul di worker, sehingga scan berstatus `failed` dengan `error.code = input_contract` | `worker.py`: `except InputContractError` lalu `_fail(..., "input_contract", ...)`; `dqprofile.py`; `api.py` `create_scan` | Wireframe 01 menggambar keadaan yang tidak pernah terjadi, dan layar 02 kehilangan keadaan yang paling sering terjadi | Pindahkan keadaan penolakan ke layar 02 (`failed` dengan `input_contract`), lengkap dengan tautan "Unggah ulang". Layar 01 hanya menangani 413 dan 415 |
| C-2 | **Desain ekspor HTML belum ada.** Bentuk, isi, dan mesin pembuatnya belum ditentukan | `api.py`: `format == "html"` mengembalikan 501 | Phase 11 tidak punya spesifikasi untuk US1.3 butir 1 | T-6 diputuskan (ekspor dari web UI); tambahkan bagian "Ekspor HTML" di `ui-design.md` |
| C-3 | **Katalog teks belum lengkap.** Ada kode yang belum diterjemahkan: `status.reasons` (`interval_above_threshold`, `interval_below_threshold`, `interval_crosses_threshold`, `ood_high`, `target_leakage`); `error.code` scan (`input_contract`, `artifact`, `snapshot`, `internal`); galat API (`unauthorized`, `not_found`, `not_ready`, 413, 415); `input_warnings` (misalnya `target_missing_rows_excluded`). Isi `error.details` berupa string `"kode: rincian (BR-xx)"`, bukan objek | `scan.py` `_status`; `worker.py`; `dqprofile.py` | Teks UI dikarang saat implementasi, sehingga berisiko memuat klaim di luar register | Tambahkan bagian katalog teks: kode → label Indonesia → BR, dengan cadangan "tampilkan string asli" untuk kode yang tidak dikenal |
| C-4 | **Sesi belum dirancang.** Belum ada aturan untuk 401 di tengah alur, token kedaluwarsa (`expires_at`), dan keluar (`POST /v1/auth/logout`) | `api.py` route `auth` | Pengguna kehilangan konteks saat sesi habis ketika scan berjalan | Tambahkan keadaan lintas layar: 401 → `/masuk?lanjut=<rute>` dengan pesan; setelah masuk, kembali ke rute semula |
| C-5 | **Polling belum dispesifikasi**: interval, perilaku saat tab tidak aktif, dan galat jaringan sementara | `ui-design.md` 4.3 hanya menyebut "polling" | Implementasi menebak; ada risiko beban berlebih pada API (NFR-2) | Tetapkan di 4.3, misalnya awal 2 detik, mundur sampai 10 detik, berhenti saat tab tersembunyi, dan `Alert` setelah 3 galat berturut-turut (angka ini usulan **[T]**) |
| C-6 | **Token desain belum ada.** Phase 10 butuh "tema dari token desain (terang dan gelap)", sedangkan `ui-design.md` belum punya bagian tema | `execution-plan.md` Phase 10 | Phase 10 tidak bisa mulai tanpa keputusan tambahan | T-8 diputuskan (tema bawaan shadcn); tambahkan bagian "Tema" yang singkat |
| C-7 | **Dataset dibuat sebelum berkas diunggah.** `POST /v1/datasets` terjadi lebih dulu, sehingga unggah yang gagal (413, jaringan) meninggalkan dataset tanpa scan | `api.py` `create_dataset`, `create_scan` | "Coba lagi" bisa membuat dataset ganda | Di 4.2: coba lagi memakai `dataset_id` yang sudah ada selama berkas dan target tidak berubah |
| C-8 | **Nomor ADR 0020 dipakai dua kali** (Figma dan Phase 8), sedangkan 0021 kosong | `docs/decisions/` | Rujukan "ADR 0020" bermakna ganda, termasuk di `execution-plan.md` | **Ditutup 04/12/2026:** ADR Figma dinomori ulang menjadi 0021 (bagian 4) |

## 4. Keputusan **[K]**

Semua hal terbuka diputuskan pemilik repo pada 04/12/2026. Alasan dan alternatifnya dicatat di [ADR 0026](../decisions/0026-keputusan-desain-phase-9.md); ringkasannya masuk ke `ui-design.md` bagian 1 sebagai K-4 sampai K-11.

| # | Hal | Keputusan | Sesuai rekomendasi agent | Dikerjakan di |
| --- | --- | --- | --- | --- |
| T-1 | Endpoint daftar dataset | Tambah `GET /v1/datasets` dan `GET /v1/datasets/{id}`, non-merusak | Ya | Desain: W1, W3 (layar 04). Kode: Phase 10 |
| T-2 | Pertanyaan satu klik (US1.3 butir 5) | Tambah endpoint umpan balik | Ya | Desain: W3 (layar 03). Kode: Phase 11 |
| T-3 | Ukuran sampel probe dan jumlah baris | Tidak tampil di R1 | Ya | — |
| T-4 | Pita eksperimental di layar 04 | Selalu tampil selama KL-02 dan KL-04 tertutup | Ya | W3 |
| T-5 | Layar kelola token API | Tetap lewat API | Ya | — |
| T-6 | Ekspor HTML | **Dibuat oleh web UI (Next.js)**: berkas HTML tunggal, G1 dirender ECharts di sisi server sebagai SVG inline. `?format=html` di API tetap 501; US1.3 butir 1 direvisi | Tidak (agent merekomendasikan HTML statis dari server tanpa grafik) | Desain: W1 (bagian ekspor), W3. Kode: Phase 11 |
| T-7 | Pustaka ikon | `lucide-react` | Ya | — |
| T-8 | Token desain | Tema bawaan shadcn (basis `neutral`), terang dan gelap | Ya | W1 (bagian tema) |
| T-9 | Kit Figma | Kit komunitas berlisensi jelas; nama, versi, dan lisensi dicatat di README | Ya | W0 |
| T-10 | Arsip `.fig` | Tidak disimpan | Ya | — |
| T-11 | Fidelitas sebelum G6 | Wireframe low-fi | Ya | — |
| C-8 | Nomor ADR ganda | ADR **Figma** dinomori ulang menjadi 0021. ADR Phase 8 tetap 0020 karena di-commit lebih dulu dan dirujuk kode, uji, konfigurasi, serta kontrak OpenAPI | Ya, setelah pemeriksaan rujukan | Selesai 04/12/2026 |

## 5. Paket kerja

### W0 — Persiapan menggambar

**Selesai 05/12/2026 (agent, ADR 0027).** Kit: Obra shadcn/ui Community, CC BY 4.0, dicatat di README. Berkas Figma tidak dibuat (opsional menurut ADR 0027 K5).

| Tugas | Keluaran | Selesai bila |
| --- | --- | --- |
| Putuskan T-7, T-9, dan T-11 | Catatan di README | Kit dipilih dan lisensinya dicatat |
| Buat berkas Figma dengan lima *page* (`00-masuk` sampai `04-daftar-scan`) | Tautan di README bagian "Berkas Figma" | Tautan terisi |

### W1 — Melengkapi `ui-design.md` (agent)

**Selesai 04/12/2026.** C-1 sampai C-7 tertutup di `ui-design.md` bagian 2, 3.2, 3.3, 4.2–4.6, 6.1, 8, dan 10. Angka polling dan teks katalog adalah usulan agent yang ikut disetujui di G6.

Dikerjakan sebelum atau sejajar W0, agar wireframe digambar dari dokumen yang sudah benar.

| Tugas | Bagian `ui-design.md` | Menutup |
| --- | --- | --- |
| Pindahkan penolakan kontrak input ke layar 02; layar 01 hanya menangani 413 dan 415; tambah perilaku coba lagi yang memakai `dataset_id` lama | 2, 4.2, 4.3 | C-1, C-7 |
| Tambah bagian katalog teks (kode → label → BR → cadangan) | bagian baru | C-3 |
| Tambah keadaan lintas layar: sesi habis, keluar, jaringan putus | 4 (pengantar) | C-4 |
| Spesifikasi polling | 4.3 | C-5 |
| Bagian "Ekspor HTML": route web UI, isi sama dengan layar 03, G1 sebagai SVG inline, aturan BR yang sama, perilaku `?format=html` tetap 501 (K-9) | bagian baru | C-2 |
| Bagian "Tema": tema bawaan shadcn, terang dan gelap, varian `Badge` status (K-10) | bagian baru | C-6 |
| Perbarui tabel *frame* di bagian 10 sesuai perubahan di atas | 10 | — |

Selesai bila setiap kode di katalog teks dapat ditelusuri ke kode server, setiap keadaan di bagian 4 dapat terjadi menurut API, dan tidak ada aturan yang membuat UI menghitung status.

### W2 — Keputusan (pemilik repo, dengan bahan dari agent)

**Selesai 04/12/2026.** T-1 sampai T-11 dan C-8 diputuskan; keputusan tercatat di ADR 0026 dan `ui-design.md` bagian 1 (K-4 sampai K-11).

### W3 — Wireframe

**Selesai 05/12/2026 (agent, ADR 0027):** 40 *frame* (38 sebelum W5) SVG dan PNG di `exports/`, bersumber dari `wireframes/build_wireframes.py`. Tabel di bawah adalah rencana awal.

Urutan dari risiko tertinggi. Layar 03 memuat hampir semua aturan BR, sehingga kesalahan paling mahal ada di sana.

| Urutan | Layar | *Frame* (desktop 1440 px + keadaan + 390 px) | Kira-kira |
| --- | --- | --- | --- |
| 1 | 03 Laporan | Utama `material`; `tidak_material`; `tidak_yakin` + OOD tinggi; kebocoran target; tab peringatan input; tab keterangan model; tanpa temuan; memuat; galat; pertanyaan satu klik (K-5); 390 px | 11 |
| 2 | 02 Status scan | `queued`; `running`; `failed` `input_contract` (C-1); `failed` lain; tidak ditemukan; 390 px | 6 |
| 3 | 01 Unggah | Kosong; berkas dipilih; mengunggah; 413; 415; galat lain; 390 px | 7 |
| 4 | 04 Daftar scan | Terisi (dengan model berbeda); kosong; memuat; 390 px | 4 |
| 5 | 00 Masuk | Awal; memuat; 401; layanan tidak tersedia; sesi habis (C-4); 390 px | 6 |
| — | Ekspor HTML | Satu *frame* berkas ekspor (K-9) | 1 |

Total sekitar 35 *frame*. Setelah tiap layar selesai, ekspor *frame* utama ke `exports/` (PNG dan SVG, nama `<nomor>-<nama>`).

### W4 — Pemeriksaan kesesuaian (agent, per layar)

**Selesai 05/12/2026:** [reviews/w4-kesesuaian.md](reviews/w4-kesesuaian.md). Tujuh temuan ditutup; W4-07 (flag OOD di layar 04) ditutup oleh keputusan D-1.

Untuk setiap layar yang diekspor, agent menjalankan daftar periksa di README dan memeriksa:

- setiap elemen data diberi nama field `ScanReport` atau `ScanOut` yang benar-benar ada di kontrak;
- setiap teks sesuai katalog teks (W1);
- setiap ΔAUC disertai interval dan kalimat kondisi; interval disertai flag OOD; pita eksperimental ada;
- tidak ada kendali urut, total, atau kata "akurat" dan "terbukti".

Hasilnya berupa daftar temuan per layar. Temuan diperbaiki di Figma atau di dokumen; keduanya tidak dibiarkan berbeda.

### W5 — Tinjauan (peran berbeda dari penyusun)

| Tinjauan | Fokus | Keluaran |
| --- | --- | --- |
| Critic | Friksi alur, keadaan yang hilang, scope creep, kebutuhan UI yang diam-diam menuntut perubahan API | Daftar temuan dengan alternatif |
| Aksesibilitas | Urutan fokus, padanan teks grafik, kontras status di mode terang dan gelap, target sentuh 44 px pada 390 px | Catatan per layar |
| Kepatuhan klaim | BR-06, BR-35, BR-41–BR-45, BR-64, BR-65 terhadap register klaim | Daftar periksa lulus/gagal |

### W6 — Paket G6

**Disiapkan 05/12/2026:** [reviews/w6-paket-g6.md](reviews/w6-paket-g6.md), berisi isi paket, catatan serah-terima, dan baris persetujuan. G6 disetujui 05/12/2026.

| Tugas | Keluaran |
| --- | --- |
| Status `ui-design.md` diubah menjadi "Siap ditinjau G6" | Baris status |
| Catatan serah-terima Phase 9 (format WORKFLOW.md bagian 8) | [reviews/w6-paket-g6.md](reviews/w6-paket-g6.md) bagian 2 |
| Pemilik repo menyetujui secara tertulis | Baris "G6 disetujui DD/MM/YYYY" di `execution-plan.md` Phase 9 dan `ui-design.md` |
| Tabel hal terbuka di `execution-plan.md` bagian 4 diperbarui | Baris "Ditutup [K]" |

## 6. Urutan dan ketergantungan

```text
W0 persiapan Figma ─────────────┐
                                ├─► W3 wireframe (03 → 02 → 01 → 04 → 00) ─► W4 periksa per layar ─┐
W1 lengkapi ui-design.md ──┐    │                                                                  │
                           ├─► W2 keputusan T-1–T-11 ──────────────────────────────────────────────┤
                           │                                                                       ▼
                           └──────────────────────────────────────────────► W5 tinjauan ─► W6 paket G6
```

- W1 dan W0 bisa berjalan bersamaan.
- W2 selesai, sehingga wireframe layar 03 dan 04 tidak lagi menunggu keputusan.
- Jalur riset epoch 1 tidak bergantung pada Phase 9. ADR 0022–0025 juga tidak menahan Phase 9, tetapi keputusan A-08 di ADR 0025 menentukan apakah Phase 10 dimulai setelah G6.

## 7. Kriteria keluar Phase 9 (masukan G6)

- [x] Celah C-1 sampai C-7 tertutup di `ui-design.md` (04/12/2026).
- [x] T-1 sampai T-11 dan C-8 berstatus **[K]** dan tercatat di ADR 0026 (04/12/2026).
- [x] Setiap layar punya daftar komponen shadcn/ui beserta alasan dan tabel keadaan; setiap keadaan dapat terjadi menurut API, termasuk penambahan ADR 0028 (05/12/2026).
- [x] Setiap grafik punya data masukan yang dipetakan ke field kontrak (G1; G2 dikeluarkan, K-12).
- [x] Katalog teks mencakup semua kode dari server per 04/12/2026 (`ui-design.md` 6.1).
- [x] Wireframe untuk setiap *frame* di bagian 10 ada di `exports/` (05/12/2026, ADR 0027). Daftar periksa README lulus untuk keenam layar setelah D-1.
- [x] Tinjauan Critic, aksesibilitas, dan kepatuhan klaim selesai, dan temuannya ditindaklanjuti ([reviews/w5-tinjauan.md](reviews/w5-tinjauan.md), 05/12/2026).
- [x] Tidak ada kode UI, instalasi, atau visual hi-fi di repository. Skrip wireframe adalah perkakas dokumentasi (ADR 0027).
- [x] Persetujuan tertulis pemilik repo tercatat: G6 disetujui 05/12/2026 ([reviews/w6-paket-g6.md](reviews/w6-paket-g6.md) bagian 3).

## 8. Risiko

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Wireframe digambar sebelum W1 selesai | Layar 01 dan 02 harus digambar ulang (C-1) | Gambar layar 03 lebih dulu; layar 01 dan 02 setelah W1 |
| Keputusan K-4/K-5 membuka perubahan API lebih besar | Pembekuan G5 terkikis | Hanya penambahan non-merusak; satu ADR; implementasi di Phase 10–11 dengan uji kontrak |
| Kit Figma tidak cocok dengan nama komponen shadcn | Pemetaan desain → kode kabur | T-9 diputuskan sebelum menggambar; nama *layer* diperiksa di W4 |
| Epoch 1 mengubah bentuk keluaran (misalnya skor OOD M2) | Desain laporan harus disesuaikan | Desain hanya membaca `status.reasons` dan field kontrak 1.0; perubahan kontrak menaikkan `schema_version` (BR-60) dan memicu revisi desain |
| Persona ekosistem (ADR 0022–0025) mengubah sasaran UI | Phase 10–11 ditahan | **Ditutup:** A-08 diputuskan 04/12/2026, Phase 10–11 tetap untuk P1 (ADR 0025) |

## 9. Riwayat revisi

| Tanggal | Perubahan |
| --- | --- |
| 04/12/2026 | Rencana pertama, disusun dari pemeriksaan `ui-design.md` terhadap kode server dan kontrak |
| 04/12/2026 | T-1 sampai T-11 dan C-8 diputuskan (ADR 0026); bagian 4 diganti tabel keputusan; W2 selesai |
| 04/12/2026 | W1 selesai: C-1 sampai C-7 ditutup di `ui-design.md` |
| 05/12/2026 | ADR 0027: W0–W6 dikerjakan agent. W0 (kit Obra Community), W3 (wireframe), dan W4 (laporan kesesuaian) selesai |
| 05/12/2026 | W5 selesai (Critic, aksesibilitas, kepatuhan klaim); D-1 sampai D-4 diputuskan (ADR 0028); wireframe menjadi 40 *frame*; paket W6 disiapkan |
| 05/12/2026 | G6 disetujui pemilik repo; Phase 9 selesai |
