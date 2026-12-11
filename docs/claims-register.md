# Register klaim

Daftar klaim yang boleh ditampilkan produk, buktinya, dan gerbang setelah klaim itu boleh tampil (BR-64). Klaim yang tidak tercatat di sini tidak boleh tampil di laporan, CLI, API, atau UI. Istilah: [domain/glossary.md](domain/glossary.md).

- **Status:** disetujui di G3 per 14/11/2026 ([ADR 0012](decisions/0012-phase-4-dan-gate-g3.md)). Kolom "Status" diperbarui saat gerbang disetujui pemilik repo.
- **Penanda:** **[F]** fakta terverifikasi · **[K]** keputusan desain · **[T]** terbuka.
- **Aturan pakai:**
  - Satu baris per klaim.
  - Bukti merujuk ke laporan yang dihasilkan dari run store, bukan ke angka yang diketik.
  - Klaim yang hipotesisnya gagal tetap dicatat dengan status "ditolak" beserta penggantinya.

**Klaim dikelompokkan per modul** ([ADR 0024](decisions/0024-batasan-riset-sebagai-batasan-modul.md) K4; ADR 0025 A-10; [ADR 0034](decisions/0034-discovery-ekosistem-phase-17.md) D-4, **[K]** sejak G9 09/12/2026). Setiap bagian di bawah berlaku hanya untuk modulnya:

- Bukti satu modul tidak membuka klaim modul lain. Klaim mode *learned* (bagian 1) tidak berlaku untuk modul penilaian deret waktu, untuk trust signal, atau untuk data Terusan, termasuk bila hasilnya tampil di layar yang sama.
- Modul baru menambah bagian sendiri dengan awalan ID-nya. Sebelum buktinya ada, hasil modul itu tampil sebagai temuan dengan label eksperimental, tanpa kata "akurat", "terbukti", atau persentase ketepatan.

## 1. Klaim mode learned (R0)

| ID | Klaim yang boleh tampil | Bukti yang dibutuhkan | Gerbang | Status per 14/11/2026 |
| --- | --- | --- | --- | --- |
| KL-01 | "ΔAUC diperkirakan X" (estimasi titik), selalu dengan kalimat kondisi BR-06 | H1a lolos di laporan E1 (`runs/e1/report.json`, `h1a`) | G3 | **Boleh tampil** (H1a lolos). Label eksperimental tingkat artefak tetap menyala karena KL-02 dan KL-04 belum dibuka (BR-35) |
| KL-02 | "Interval 90% [lo; hi]", selalu bersama flag OOD (BR-65) | H3 lolos (`h3`) | G3 | **Ditolak** (H3 gagal). Interval tampil hanya dengan label eksperimental. Analisis X1 di epoch 1; dibuka paling cepat setelah X1 lolos validasi pada dataset holdout dan disetujui pemilik repo (`analysis-plan.md` bagian 10, [ADR 0013](decisions/0013-epoch-eksperimen-dan-pelestarian.md)) |
| KL-03 | "Estimasi ini setara dengan melatih ulang bertingkat, dengan biaya jauh lebih murah" | H1b lolos (`h1b`) | G3 | **Boleh tampil** (H1b lolos) |
| KL-04 | Status `material`, `tidak_material`, atau `tidak_yakin` dari interval dan `T` | H1a dan H3 lolos; G3-1 diputuskan (`T` dari noise floor estimasi atau lantai 0,01) | G3 | **Tampil dengan label eksperimental** (H3 gagal). `material` → warn, bukan block (BR-51) |
| KL-05 | "Skor OOD tinggi: estimasi kurang andal" | H4 lolos (`h4`); ambang G3-2 diputuskan | G3 | **Belum boleh tampil.** H4 lolos lemah dan tidak monoton; ambang p95 dipakai hanya untuk memaksa `tidak_yakin` (BR-33) |
| KL-06 | Urutan temuan menurut "potensi pemulihan ideal" | H2b lolos (`h2b`, eksploratif). Bila gagal, urutan memakai volume dan klaim ini ditolak (ADR 0006) | G3 | **Boleh tampil dengan label eksploratif** (H2b lolos) |
| KL-07 | Angka "potensi pemulihan ideal hingga X" per temuan, tanpa total (BR-41, BR-42) | KL-01 boleh tampil; keputusan G3-6 (potensi negatif) | G3 | **Boleh tampil dengan label "potensi pemulihan ideal"** untuk potensi > 0; potensi ≤ 0 tanpa angka (BR-45) |
| KL-08 | "ΔAUC relatif Y" (BR-02) | Keputusan G3-4; MAE dan coverage meta-model relatif di laporan E1 | G3 | **Ditolak untuk R0** (G3-4: tetap null) |
| KL-09 | Pernyataan tentang dampak per jenis korupsi (misalnya "label noise paling merusak pada proporsi baris yang sama") | H2 lolos (`h2`) | G3 | **Ditolak** (H2 gagal: dampak terendah outlier, bukan MCAR). Pengganti: tidak ada klaim urutan per jenis |
| KL-10 | Klaim akurasi pada data kotor asli | Galat ≤ 2× MAE LODO pada pasangan nyata (E4) | G4 | **Ditolak di epoch 0**: E4 tidak memenuhi kriteria galat (median 0,0186 > 0,0070), dan tidak ada pasangan ground truth ([ADR 0014](decisions/0014-phase-5-e4-dan-holdout.md), `runs/e4/e4_report.json`) |
| KL-11 | Hasil simulasi what-if ("ΔAUC simulasi") untuk profil yang digeser (BR-47), selalu berlabel "simulasi" dan eksperimental, bersama skor OOD, status, dan kalimat kondisi | Tidak ada; simulasi berada di luar klaim yang dibuktikan skripsi (BR-44). Tidak ada klaim ketepatan simulasi | — | **Tampil dengan label "simulasi" dan eksperimental** (pemilik repo 11/12/2026, Phase 21). Kalimat "naik X jika diperbaiki" tetap dilarang (BR-41) |

## 1A. Klaim modul penilaian deret waktu (**[K]** sejak G9 09/12/2026)

Modul ini menilai seri Terusan (anomali nilai, kesegaran) dan menggabungkannya menjadi trust signal. Aturannya di `business-rules.md` bagian 9A. Belum ada klaim yang boleh tampil. Sejak Phase 20 temuan, kesegaran, dan tingkat tampil di layar 07–09 Web UI, selalu di bawah pita "Eksperimental: temuan dan tingkat belum dibuka sebagai klaim", dengan alasan per seri dan kalimat metode yang dibentuk dari `parameters` laporan.

| ID | Klaim yang boleh tampil | Bukti yang dibutuhkan | Gerbang | Status per 09/12/2026 |
| --- | --- | --- | --- | --- |
| KT-01 | "Periode ini menyimpang dari pola seri" untuk satu temuan anomali, dengan metode dan parameter deteksinya | Aturan BR-91–BR-93 disetujui; uji Verifikasi lulus | G10 | **Belum boleh tampil**; temuan tampil dengan label eksperimental |
| KT-02 | Ketepatan temuan anomali ("X% temuan dinilai benar oleh pengguna") | Ukuran A2.3 ADR 0034 dari uji coba G10 dengan target yang sudah ditetapkan | Setelah G10 | **Belum boleh tampil** |
| KT-03 | "Seri ini terlambat N periode dari jadwalnya" (kesegaran) | BR-94 disetujui; frekuensi dari bentuk `period` dan jeda rilis dari pengunggah terverifikasi pada ekspor nyata (ADR 0035 K3.3) | G10 | **Belum boleh tampil** |
| KT-04 | Tingkat trust signal per seri, dengan alasan penyusunnya | BR-95–BR-96 disetujui; alasan tampil bersama tingkat | G10 | **Belum boleh tampil** |

## 2. Kalimat yang tidak pernah boleh tampil

Kalimat di bawah dilarang apa pun hasil eksperimennya. Daftar lengkap istilah yang dihindari ada di glosarium.

- "Naik X jika diperbaiki" (BR-41).
- "Akurat" atau "terbukti" sebelum G3 (BR-35, AGENTS.md butir 9).
- Jumlah potensi pemulihan antar-temuan, atau potensi sebagai persentase ΔAUC total (BR-42).
- Trust signal atau temuan deret waktu yang disebut "terpercaya", "valid", atau "benar", dan tingkat trust signal tanpa alasannya (draf BR-96).

## 3. Riwayat

| Tanggal | Perubahan |
| --- | --- |
| 13/11/2026 | Draf pertama Phase 4; semua klaim belum boleh tampil sampai G3 |
| 14/11/2026 | Status diperbarui setelah G3 disetujui (ADR 0012) |
| 09/12/2026 | Draf Phase 17: klaim dikelompokkan per modul; bagian 1A untuk modul penilaian deret waktu (ADR 0034 D-4), **[T]** sampai G9 |
| 09/12/2026 | G9 disetujui: bagian 1A dan KT-01–KT-04 menjadi **[K]**; semua klaim KT tetap tertutup sampai gerbangnya ([g9-paket.md](design/reviews/g9-paket.md) G9-30–G9-32) |
| 10/12/2026 | Phase 20: layar 07–09 menampilkan hasil modul deret waktu dengan pita eksperimental; KT-01–KT-04 tetap belum boleh tampil sampai G10 |
| 10/12/2026 | Paket G10 disusun: KT-01–KT-04 tetap tertutup. Bukti ekspor nyata (KT-03) dan data uji coba (KT-02) belum ada; usulan per klaim di [g10-paket.md](design/reviews/g10-paket.md), keputusan pada pemilik repo |
| 14/11/2026 | KL-02: X1 dipindah ke epoch 1 dengan validasi holdout (ADR 0013) |
| 14/11/2026 | KL-10 ditolak di epoch 0 setelah E4 (ADR 0014) |
