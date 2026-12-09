# ADR 0034: Discovery ekosistem (Phase 17)

- **Status:** **Diusulkan, draf kerja.** Disusun agent 09/12/2026 untuk memulai Phase 17, bersamaan dengan Sprint F yang menunggu G8. Bagian A dijawab pemilik repo 09/12/2026; sisa P-08 belum diperiksa. Draf D-1–D-6 ditulis di dokumen tujuannya 09/12/2026 (bagian D.1). **Revisi 09/12/2026 ([ADR 0035](0035-terusan-terpisah-impor-manual.md)):** Ceteris dan Terusan tidak terhubung lewat API dulu; dataset dipindahkan manual. B-01, B-08, B-12, A.3, A.4, C, dan D disesuaikan. Label grup sidebar "Ekosistem" (A1.6) menjadi "Deret waktu" agar website netral sumber (ADR 0035 K5). Belum ada isi yang berstatus **[K]**: jawaban bagian A menjadi **[K]**, dan bagian B–D (**usulan agent [T]**) berlaku, setelah disetujui tertulis di G9.
- **Tanggal:** 09/12/2026 (draf)
- **Rilis terdampak:** Sprint G (Phase 18–20) dan Sprint I (Phase 24–26). R0, epoch 1, analisis yang dibekukan, dan Sprint F tidak berubah.
- **Rujukan:** [execution-plan.md](../execution-plan.md) Phase 17 dan G9; [product.md](../product.md) 2, 3.1, 3.4, 4; [architecture.md](../architecture.md) AC-1–AC-12 dan tabel integrasi; ADR [0022](0022-identitas-platform-dan-empat-domain.md) K4; ADR [0023](0023-batas-terusan-dan-ceteris.md) K1, K2, K5, W-1, W-2; ADR [0024](0024-batasan-riset-sebagai-batasan-modul.md) K2–K4; ADR [0025](0025-register-penyesuaian-dan-pertanyaan-terbuka.md) tahap 2–3; ADR [0033](0033-sprint-pemantapan-fitur-sebelum-produksi.md) K2–K4

## Konteks

- **[F]** Phase 17 boleh berjalan sejajar dengan Sprint F karena hanya menyentuh dokumen (`execution-plan.md` Phase 17, baris "Bergantung"). Pemilik repo meminta Sprint G dilanjutkan bersamaan dengan G8 (09/12/2026).
- **[F]** Phase 17 terdiri dari tahap 2 ADR 0025 (P-01, P-03, sisa P-08) dan tahap 3 (A-01, A-05, A-07, A-10). Tahap 3 bergantung pada jawaban tahap 2.
- **[F]** Jawaban tahap 2 tidak bisa diturunkan dari repository. P-01 dan P-03 dijawab pemilik repo 09/12/2026 (bagian A); sisa P-08 butuh pemeriksaan katalog Terusan dengan login dan belum dilakukan. Persona dari jawaban itu tetap hipotesis sampai diverifikasi dengan pengguna nyata (A-01).
- **[F]** Yang sudah diputuskan dan tidak dibuka ulang di sini: P-02 (tidak menggantikan rule engine), P-04 (API `/v1` Terusan dengan token, satu penilaian satu dataset), P-05 (hasil hanya di Ceteris), P-06 (akun layanan read-only), P-07 (web R1 untuk P1), P-10 (pemilik repo memutuskan untuk kedua platform). Sejak 09/12/2026 P-04 dan P-06 ditunda: jalur API diganti impor manual ([ADR 0035](0035-terusan-terpisah-impor-manual.md)).
- **[F]** Metadata store sudah menyimpan profil agregat per scan (`scan_profile.features`, `server/ceteris_server/db.py`), bukan baris data (AC-6). Profil per kolom belum disimpan atau ditampilkan.

## Bagian A. Jawaban pemilik repo (tahap 2)

Dijawab pemilik repo 09/12/2026. Jawaban menjadi **[K]** saat ADR ini diterima di G9. Persona tetap **[T]** sampai diverifikasi dengan pengguna nyata (A-01), karena belum ada narasumber (A1.5).

### A.1 P-01: pengguna ekosistem dan keputusannya

| # | Pertanyaan | Jawaban pemilik repo 09/12/2026 |
| --- | --- | --- |
| A1.1 | Siapa pengguna Terusan yang akan membuka Ceteris? | Tiga peran: **peneliti kebijakan CSIS**, **pengelola data Terusan**, dan **analis Portal/dashboard**. Pimpinan atau editor riset tidak dipilih |
| A1.2 | Keputusan apa yang diambil dari hasil penilaian? | **Mencari seri pengganti atau menyesuaikan metode**, misalnya pindah ke sumber lain, memotong periode yang bermasalah, atau menangani *structural break* |
| A1.3 | Apa yang dipakai sekarang untuk menilai kelayakan seri? | Pemeriksaan **manual** |
| A1.4 | Seberapa sering keputusan diambil? | **Keduanya:** pengelola data per rilis data Terusan; peneliti dan analis per proyek analisis |
| A1.5 | Ada 2–5 orang untuk verifikasi persona? | **Belum ada** narasumber yang ditentukan |
| A1.6 | Bagaimana Web UI melayani P1 dan persona ekosistem? | **Satu aplikasi dengan sidebar dikelompokkan** ("Scan" dan "Ekosistem"), dan **halaman awal mengikuti peran pengguna**. Beralih ke beranda ekosistem sebagai utama hanya bila data pemakaian menunjukkan persona ekosistem dominan |

**Turunan untuk persona (usulan agent [T]):**

| Persona usulan | Pekerjaan | Keputusan dari penilaian | Ritme |
| --- | --- | --- | --- |
| **E1** Peneliti kebijakan | Memakai seri Terusan untuk analisis dan laporan kebijakan | Memilih seri pengganti, memotong periode bermasalah, menangani *structural break* di analisisnya | Per proyek |
| **E2** Analis Portal/dashboard | Menyusun dashboard dan analisis tematik dari seri Terusan | Sama dengan E1, untuk seri yang tampil di dashboard | Per proyek |
| **E3** Pengelola data Terusan | Menjaga isi data lake Terusan | Meninjau seri yang ditandai janggal di sumbernya, di Terusan sendiri. Ceteris tidak menulis balik ke Terusan (ADR 0023 W-2) | Per rilis data |

Keputusan A1.2 diambil **di luar Ceteris**: memotong periode atau pindah sumber adalah tindakan analis atas analisisnya sendiri, bukan perubahan data sumber (BR-70, AGENTS.md butir 7).

### A.2 P-03: ukuran keberhasilan ekosistem

Dijawab 09/12/2026: tiga ukuran dipakai; **target ditetapkan dari data uji coba setelah G10**. Sampai itu ukuran hanya dilaporkan, tanpa ambang lulus.

| # | Ukuran | Definisi | Target | Keputusan |
| --- | --- | --- | --- | --- |
| A2.1 | Cakupan penilaian | % dataset Terusan yang punya penilaian Ceteris terbaru | Setelah uji coba | Dipakai |
| A2.2 | Penilaian yang ditindaklanjuti | % temuan anomali atau kesegaran yang diberi tindak lanjut (dilaporkan, diterima, ditolak) oleh pengguna | Setelah uji coba | Dipakai |
| A2.3 | Ketepatan temuan | % temuan yang menurut pengguna benar (bukan alarm palsu) | Setelah uji coba | Dipakai |
| A2.4 | Keputusan yang berubah | % penilaian yang menurut pengguna mengubah keputusan | — | Tidak dipilih |
| A2.5 | Pemakaian berulang | Jumlah pengguna ekosistem aktif per bulan | — | Tidak dipilih |

### A.3 Sisa P-08: isi katalog dan API Terusan

Dijawab 09/12/2026: belum ada yang diperiksa. Diperiksa sebagian oleh agent di portal Terusan 09/12/2026, hanya membaca (ADR 0035 bagian Konteks).

| # | Pemeriksaan | Keadaan |
| --- | --- | --- |
| A3.1 | 48 dataset katalog yang belum diperiksa: semuanya deret waktu agregat, atau ada data tabular berlabel? | **[F] sebagian:** katalog berisi 98 dataset; sampel yang terlihat semuanya deret waktu agregat. Belum semua dataset dibuka |
| A3.2 | Rekaman tingkat kejadian di Bronze: ada, dan boleh dibaca akun layanan Ceteris? | Tidak relevan selama jalur manual (ADR 0035 K1) |
| A3.3 | OpenAPI Terusan sudah diterbitkan (prasyarat adapter, ADR 0023 K2)? | **[F] Belum:** menu Developers menandai "API" dan "Downloads" sebagai "Soon". Adapter API ditunda (ADR 0035 K2) |
| A3.4 | Frekuensi seri dan metadata frekuensinya tersedia? | **[F] Ya, di halaman dataset** (Cadence, Refresh, Frequency, Unit per seri). Di berkas ekspor: satuan ikut per baris; frekuensi tidak ada sebagai kolom, tetapi terbaca dari bentuk `period` (ADR 0035 K3.3) |

### A.4 Yang masih terbuka setelah jawaban

| # | Hal **[T]** | Akibatnya | Usulan agent |
| --- | --- | --- | --- |
| A4.1 | Persona belum diverifikasi (A1.5) | A-01 mensyaratkan verifikasi sebelum persona tercatat sebagai **[F]** | G9 menyetujui E1–E3 sebagai **hipotesis**; verifikasi dengan 2–5 pengguna menjadi kriteria G10, dan ukuran A2 dikumpulkan di uji coba yang sama |
| A4.2 | ~~API Terusan belum diperiksa~~ **Diganti ADR 0035:** jalur manual. Format berkas diperiksa 09/12/2026 dan kolom wajib diusulkan (ADR 0035 K3.2); ekspor per seri diputuskan pemilik repo 09/12/2026 (ADR 0035 K4) | Tidak ada lagi yang menahan Phase 18 selain G9 | — |
| A4.3 | Halaman awal mengikuti peran (A1.6) | Peran per pengguna baru ada di RBAC (Phase 23, Sprint H), sedangkan layar ekosistem dibangun di Sprint G | Sampai Phase 23, halaman awal tetap Unggah (01) dan grup "Ekosistem" tampil di sidebar untuk semua akun; pengalihan per peran dibangun bersama RBAC |
| A4.4 | "Pindah ke sumber lain" (A1.2) | Konsistensi antar-sumber milik Terusan (P-02, ADR 0023 K1) | Ceteris hanya menampilkan penilaiannya sendiri per seri, sehingga analis bisa membandingkan kondisi seri calon pengganti; Ceteris tidak menilai konsistensi antar-sumber |

## Bagian B. Penyaringan calon fitur (usulan agent **[T]**)

Setiap calon A-05 (ADR 0025) dan calon tambahan ADR 0033 K2 diuji terhadap aturan scope platform (`product.md` 3.1), batasan platform (AGENTS.md butir 7, 9, 12, 13), AC-1–AC-12, dan jawaban bagian A (revisi 09/12/2026). Kolom "Melayani" menunjuk persona dan keputusan A1.2 yang dilayani; kolom "Masih butuh" menunjuk hal terbuka sebelum calon bisa dibangun.

| # | Calon | Lolos scope? | Melayani | Catatan batasan | Bergantung pada | Sprint usulan | Masih butuh |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B-01 | **Impor ekspor Terusan** (revisi ADR 0035; sebelumnya adapter API): berkas ekspor observasi satu dataset, metadata seri, dan ekspor Data Quality opsional, diunggah pengguna | Ya, sebagai fondasi: tidak menilai sendiri, tetapi semua penilaian Terusan butuh ini | E1–E3 (prasyarat) | Tanpa jaringan ke Terusan (ADR 0035 K1); berkas diperlakukan seperti snapshot scan dan dihapus setelah dinilai (AC-6); kolom wajib divalidasi, berkas tak dikenal ditolak tanpa penilaian parsial. Adapter API ditunda ke ADR baru (ADR 0035 K2) | — | G (Phase 18) | — |
| B-02 | **Anomali nilai deret waktu** (lonjakan, pergeseran level atau *structural break*, pencilan antarwilayah) | **Ya, inti jawaban A1.2** | E1, E2: memotong periode, menangani *structural break*; E3: meninjau seri di sumbernya | Tidak menghitung celah periode, revisi, atau kualitas struktural (AGENTS.md butir 13); butuh BR baru dengan kolom Verifikasi dan contoh angka berlabel ilustrasi; klaim terpisah dari modul dampak (A-10). Temuan menunjuk periode yang janggal, bukan memotongnya | B-01 | G (Phase 19) | D-3 |
| B-03 | **Kesegaran terhadap frekuensi seri** | Ya | E1, E2: mencari seri pengganti bila seri tertinggal; E3: saat mengunggah rilis baru | Frekuensi dan jeda rilis dari berkas atau diisi pengunggah (ADR 0035 K3.3); bila Terusan sudah menilai keterlambatan rilis, dibaca sebagai sinyal, tidak dihitung ulang | B-01 | G (Phase 19) | — |
| B-04 | **Trust signal per dataset atau seri** | Ya | E1, E2: memilih antara seri calon (A4.4) | Menggabungkan hasil B-02, B-03, dan sinyal Terusan; bentuk dan bobotnya BR baru; tidak boleh terbaca sebagai klaim akurasi (BR-64). Beririsan dengan F-L13 (R4): perlu dipisah tertulis seperti ADR 0033 K3 | B-01–B-03 | G (Phase 20) | D-3; pemisahan dari F-L13 |
| B-05 | **Profil dataset yang terlihat** (statistik per kolom) | Ya | P1 (unggahan tabular); tidak disebut di A1.2 untuk E1–E3 | Satu implementasi profil (AC-1): diturunkan dari `ceteris.dqprofile`, bukan salinan. Skema profil v1 dibekukan sejak G1, jadi ringkasan per kolom harus keluaran berversi terpisah yang tidak mengubah fitur meta-model. Hanya statistik agregat, bukan nilai mentah (AC-6) | — | I (Phase 24) | Keputusan P1 yang dilayani |
| B-06 | **Penjelasan hasil** (mengapa status dan taksirannya begitu) | Ya, bila deterministik dari `status.reasons`, temuan, dan potensi pemulihan | P1; E1–E3 untuk menjelaskan temuan B-02–B-04 | Penjelasan berbasis LLM tetap di luar scope (`product.md` 3.4). UI tidak menghitung status (AGENTS.md butir 12); penjelasan dibentuk di server | — | I (Phase 24) | — |
| B-07 | **Katalog dataset dengan pencarian dan filter** | Ya, bila katalog berisi **hasil penilaian Ceteris** (status, kesegaran, trust signal) | E1, E2: mencari seri pengganti dengan kondisi lebih baik | Tidak menggandakan katalog atau Portal Terusan (ADR 0023 K5) dan tidak menilai konsistensi antar-sumber (A4.4); perluasan `GET /v1/datasets` dengan parameter baru butuh persetujuan (AC-10). Menu di grup sidebar "Ekosistem" (A1.6) | B-01 untuk dataset Terusan | I (Phase 24) | — |
| B-08 | **Penjadwalan scan berkala** | Ya, bila sumbernya bisa dibaca ulang tanpa unggahan | E3: penilaian per rilis data (A1.4) | Unggahan CSV/Parquet bukan sumber yang bisa dibaca ulang: snapshot-nya dihapus saat scan dihapus dan oleh pemeliharaan `purge_snapshots` **[F]** (`server/ceteris_server/services.py`). Menjadwalkan ulang unggahan berarti menyimpan data mentah lebih lama (AC-6, BR-72), jadi jadwal hanya bermakna untuk sumber yang bisa dibaca ulang. **Ditunda (ADR 0035 K3.6):** jalur manual tidak punya sumber seperti itu | Adapter API (ADR baru) | **Ditunda** | Adapter API Terusan |
| B-09 | **Drift antar-versi** (perubahan sebaran kolom) | Ya | P1; tidak disebut di A1.2 untuk E1–E3 | Dibandingkan dari profil agregat yang tersimpan, bukan dari data mentah (AC-6); butuh B-05 lebih dulu. Untuk modul dampak, perbandingan antar-scan sudah ada di F-L03 dan tidak digandakan. Untuk deret waktu, pergeseran level sudah dicakup B-02 | B-05 | I (Phase 25) | Keputusan P1 yang dilayani |
| B-10 | **Deteksi data sensitif (PII)** | Ya | P1 (unggahan); tidak disebut di A1.2. Seri agregat Terusan kecil kemungkinannya memuat PII | Nilai yang terdeteksi tidak pernah disimpan atau ditampilkan, hanya kolom dan jenisnya (AC-6, BR-71); tidak ada penyamaran otomatis (BR-70). Jenis PII dan metodenya butuh BR baru | — | I (Phase 25) | Keputusan P1 yang dilayani |
| B-11 | **Siklus hidup temuan** (status, penanggung jawab, catatan) | Ya | E1–E3; **sumber data ukuran A2.2** (penilaian ditindaklanjuti) dan A2.3 (ketepatan temuan) | Status temuan milik Ceteris; tidak ada jalur balik ke Terusan (ADR 0023 W-2). Butuh peran dan jejak aktivitas | RBAC dan audit log (Phase 23) | I (Phase 26) | — |
| B-12 | **Notifikasi dan webhook di luar F-L06** | Ya | E1–E3: tahu ada temuan setelah penilaian unggahan selesai; notifikasi per rilis otomatis menunggu B-08 (ADR 0035 K3.6) | Hanya ringkasan dan tautan, tidak ada data mentah ke luar (AGENTS.md bagian 8); webhook keluar butuh tinjauan keamanan | F-L06 (Phase 22) | I (Phase 26) | — |
| B-13 | **Aturan atau kontrak data buatan pengguna** | **Dinilai saja** (ADR 0033 K3) | Tidak ada: keputusan A1.2 dilayani B-02–B-04 | Beririsan dengan F-L13 (R4) dan ADR 0023 W-1. Usulan agent: **tetap di F-L13**. Jawaban A1.2 tidak menunjukkan keputusan yang butuh aturan buatan pengguna, dan validasi saat ingest milik Terusan | — | Tidak dijadwalkan | — |

**Prioritas usulan setelah jawaban A.** B-01–B-04, B-07, B-11, dan B-12 langsung melayani keputusan A1.2 atau ukuran A2. B-05, B-09, dan B-10 tidak disebut untuk persona ekosistem dan hanya bertumpu pada P1. Bila Sprint I perlu dipangkas (risiko ADR 0033), ketiganya yang pertama ditinjau.

B-08 ditunda bersama adapter API (ADR 0035 K3.6).

Di luar penyaringan: data multi-tabel atau relasional (ADR 0033 K4), F-L10–F-L15, dan adapter API Terusan (ADR 0035 K2).

## Bagian C. Usulan penomoran ID (berlaku hanya setelah G9)

Penomoran mengikuti urutan sprint agar ID dan rencana mudah dicocokkan. Calon yang gugur di G9 tidak diberi ID, dan nomor berikutnya tidak digeser setelah disetujui.

| ID usulan | Calon | Lapisan usulan |
| --- | --- | --- |
| F-L16 | B-01 Impor ekspor Terusan (ADR 0035) | Scan |
| F-L17 | B-02 Anomali nilai deret waktu | Penilaian deret waktu (lapisan baru, `product.md` 3.2) |
| F-L18 | B-03 Kesegaran | Penilaian deret waktu |
| F-L19 | B-04 Trust signal | Trust |
| F-L20 | B-05 Profil dataset yang terlihat | Scan |
| F-L21 | B-06 Penjelasan hasil | Impact Engine dan penilaian deret waktu |
| F-L22 | B-07 Katalog | Platform |
| F-L23 | B-08 Penjadwalan (**ditunda**, ADR 0035 K3.6; nomor tetap dicadangkan) | Platform |
| F-L24 | B-09 Drift antar-versi | Scan |
| F-L25 | B-10 Deteksi PII | Scan |
| F-L26 | B-11 Siklus hidup temuan | Control |
| F-L27 | B-12 Notifikasi dan webhook | Control |

## Bagian D. Keputusan arsitektur dan aturan yang harus disiapkan sebelum G9

| # | Butir | Dokumen tujuan | Prasyarat |
| --- | --- | --- | --- |
| D-1 | Kontrak hasil penilaian berversi (`AssessmentReport` atau nama lain) untuk B-02–B-04, terpisah dari `ScanReport` 1.0 agar kontrak modul dampak tidak berubah (AC-10) | `architecture.md`; kontrak di `tests/contracts/` | Siap dirancang (A1.2 terjawab) |
| D-2 | Komponen impor ekspor Terusan dan modul penilaian deret waktu, termasuk aturan impor seperti AC-3 bila perlu | `architecture.md` 4, 10 | Siap dirancang; kolom wajib diusulkan di ADR 0035 K3.2 |
| D-3 | BR baru: definisi anomali, kesegaran, dan trust signal, masing-masing dengan kolom Verifikasi dan contoh angka berlabel ilustrasi | `business-rules.md` | Siap dirancang; metadata kesegaran dari berkas atau pengunggah (ADR 0035 K3.3) |
| D-4 | Klaim dikelompokkan per modul; klaim mode *learned* tidak berlaku untuk modul lain atau data Terusan (A-10) | `claims-register.md` | — (bisa dikerjakan sekarang) |
| D-5 | Visi dan persona ekosistem (A-01); jalur ekosistem di roadmap dan posisi F-L10 (A-07); kriteria keberhasilan (P-03) | `product.md` 1, 2, 5 | Siap ditulis; persona E1–E3 berlabel hipotesis sampai diverifikasi (A4.1) |
| D-6 | Layar platform: katalog dataset, hasil penilaian, trust signal (teks UI netral sumber, ADR 0035 K5) | `ui-design.md` (revisi): grup sidebar "Scan" dan "Ekosistem", halaman awal per peran setelah RBAC (A4.3) | D-1 |

### D.1 Keadaan draf (09/12/2026)

Semua draf ditulis di dokumen tujuannya dengan penanda **[T]** dan label "draf Phase 17", sehingga G9 menyetujui isi yang akan berlaku, bukan ringkasan. Sebelum G9 tidak ada kode yang boleh merujuknya.

| # | Tempat draf | Yang masih terbuka |
| --- | --- | --- |
| D-1 | [architecture.md](../architecture.md) 6.6 `AssessmentReport` 0.1 | Bentuk `terusan_signals` dari ekspor Data Quality; penambahan `/v1` diajukan di Phase 18–20 |
| D-2 | [architecture.md](../architecture.md) 4 (`ceteris.terusan` sebagai pembaca berkas ekspor, `ceteris.timeseries`), AC-13, bagian 11 butir 8–9 | Penggabungan penilaian per seri dari beberapa unggahan (ADR 0035 K4) |
| D-3 | [business-rules.md](../business-rules.md) 9A (BR-90–BR-97), Contoh 6–7, bagian 11 butir 13–15 | Metode pergeseran level; nilai parameter usulan; penyimpanan nilai titik |
| D-4 | [claims-register.md](../claims-register.md) kepala dan bagian 1A (KT-01–KT-04) | — |
| D-5 | [product.md](../product.md) 1, 2.2 (E1–E3, M4), 3.2, 4.3 (F-L16–F-L27), 5, 6.3; [glossary.md](../domain/glossary.md) | Verifikasi persona (A4.1) |
| D-6 | [ui-design.md](../design/ui-design.md) 3, 4.9–4.12 (layar 07, 08, dan 09 unggah ekspor) | Grafik seri di layar 08; wireframe layar 07–09 belum digambar |

## Keputusan

Belum ada. ADR ini diterima per bagian: bagian A setelah dijawab, lalu bagian B–D setelah disetujui tertulis pemilik repo di G9. Butir yang ditolak dicatat di "Alternatif yang ditolak" beserta alasannya.

## Konsekuensi

- Phase 17 berjalan tanpa menunggu G8, sesuai rencana. D-1–D-6 sudah disusun sebagai draf (bagian D.1). Sejak ADR 0035 K4 (ekspor per seri), Phase 18 hanya menunggu G9.
- Phase 18–20 dan 24–26 tetap tanpa kode sampai G9 disetujui (prinsip 8).
- Jawaban A1.2 (mencari seri pengganti, memotong periode, menangani *structural break*) dilayani langsung oleh anomali nilai, kesegaran, dan trust signal, sehingga Sprint G tidak menyusut.
- Risiko utama Sprint G: persona belum diverifikasi (A4.1) dan format ekspor Terusan bisa berubah tanpa pemberitahuan (ADR 0035 Konsekuensi). Ketergantungan pada OpenAPI Terusan hilang karena jalur manual (ADR 0035).

## Alternatif yang ditolak

- **Agent menulis persona dan ukuran keberhasilan dari dugaan.** Bertentangan dengan ADR 0025 (alternatif yang ditolak pertama) dan aturan penanda **[F]**/**[T]**.
- **Langsung mengubah `product.md` dan `architecture.md`.** Isinya bergantung pada bagian A; mengubahnya sekarang menulis dugaan sebagai keputusan.
