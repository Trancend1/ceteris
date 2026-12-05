# W5: tinjauan desain oleh peran bukan penyusun

- **Tanggal:** 05/12/2026
- **Peninjau:** tiga subagent dengan peran berbeda dari penyusun ([ADR 0027](../../decisions/0027-wireframe-oleh-agent.md) K6): Critic, Aksesibilitas, dan Kepatuhan klaim. Ketiganya hanya menerima dokumen, kontrak, kode, dan wireframe, tanpa kesimpulan W4. Mereka bekerja hanya-baca.
- **Objek:** `ui-design.md` dan 38 *frame* revisi W4. Setiap peninjau membuka sebagian *frame* (8–17), bukan seluruhnya.
- **Tindak lanjut:** oleh agent penyusun pada 05/12/2026. Setiap klaim peninjau yang menyangkut kode atau register diperiksa ulang ke sumbernya sebelum ditindaklanjuti; tanda **[F]** di bawah menunjukkan klaim yang terverifikasi.

Status: **Ditutup** berarti diperbaiki di `ui-design.md` dan wireframe. **Diputuskan** berarti diselesaikan lewat keputusan pemilik repo (bagian 4).

## 1. Kepatuhan klaim

| # | Temuan | Status |
| --- | --- | --- |
| W5-L1 | ΔAUC relatif tampil di kartu, padahal KL-08 **ditolak** di register klaim **[F]** | **Ditutup:** tidak tampil di R1 (4.4, 6); dihapus dari semua *frame* |
| W5-L2 | Urutan temuan tampil tanpa label eksploratif, padahal KL-06 mensyaratkannya **[F]** | **Ditutup:** keterangan urutan di atas tabel 03 dan 05; masuk katalog 6.1 |
| W5-L3 | Di ekspor, kalimat kondisi hanya ada di catatan kaki, jauh dari angka ΔAUC (BR-06) | **Ditutup:** kalimat kondisi langsung di baris ΔAUC, blok `break-inside: avoid` (4.6) |
| W5-L4 | Catatan kaki `null` di ekspor tidak lengkap; anotasi 390 masih menyebut `Tooltip` | **Ditutup:** catatan kaki terlihat di 03 dan 05, semua lebar |
| W5-L5 | "Di dalam" / "Dalam cakupan" menyiratkan cakupan interval berlaku (KL-02 ditolak) dan detektor OOD andal (KL-05 belum boleh tampil) **[F]** | **Ditutup:** kartu "Flag OOD" dengan "Tanpa flag OOD" / "Di bawah ambang" (6.1). Ini menggantikan teks W4-02 |
| W5-L6 | Teks `ood_high` mengandaikan klaim cakupan yang tidak ada | **Ditutup:** "Skor OOD melewati ambang p95 korpus; status dipaksa tidak yakin." Ambang p95 terverifikasi di `business-rules.md` hal terbuka 3 **[F]** |
| W5-L7 | Interval di layar 04 tanpa flag OOD (BR-65), sama dengan W4-07 | **Diputuskan D-1:** layar 04 tanpa angka (K-12) |
| — | Saran: label "Interval 90%" pada rentang `tidak_yakin`; format "hingga X" (KL-07); angka ilustrasi potensi di bawah ΔAUC | **Ditutup** |

## 2. Aksesibilitas

| # | Temuan | Status |
| --- | --- | --- |
| W5-A1 | Ukuran bawaan shadcn di bawah 44 px | **Ditutup:** aturan `min-h-11`/`size-11` di bawah 768 px (7) |
| W5-A2 | `aria-live` mencakup penghitung waktu; tidak ada aturan fokus saat `done` | **Ditutup:** wilayah live hanya label status; `role="alert"` saat `failed`; fokus ke judul laporan (4.3) |
| W5-A3 | Informasi penting hanya di `Tooltip`, yang tidak terbuka dengan sentuhan | **Ditutup:** `Popover` dengan pemicu yang bisa difokus; `null` lewat catatan kaki terlihat (4.4) |
| W5-A4 | Kartu 390 px di layar 04 tanpa tautan; sub-judul kelompok hilang | **Ditutup:** tombol tautan per kartu, heading kelompok, `aria-label` bertanggal (4.5) |
| W5-A5 | Risiko kontras `Badge` dan `Alert` destructive; garis putus-putus `outline` nyaris tak terlihat | **Ditutup** sebagai kriteria terima Phase 10 (7) |
| W5-A6 | Garis putus-putus dipakai juga untuk lencana OOD | **Ditutup:** lencana OOD bergaris utuh; garis putus-putus hanya untuk `tidak_yakin` |
| W5-A7 | `decal` tidak berlaku untuk garis `custom` series; deskripsi `aria` bawaan tidak berbahasa Indonesia; G2 tanpa padanan | **Ditutup:** `lineStyle` putus-putus, deskripsi eksplisit, G2 `aria-hidden` (5) |
| W5-A8 – W5-A12 | Formulir unggah, kartu seluler semantik, fokus setelah satu klik, ekspor statis, layar masuk | **Ditutup** sebagai kriteria terima Phase 10–11 (4.6, 7) |

## 3. Critic

| # | Temuan | Status |
| --- | --- | --- |
| W5-K1 | Lewat web, setiap scan membuat dataset baru, sehingga histori per dataset (layar 04, US2.1) tidak pernah lebih dari satu scan **[F]** (`ui-design.md` 4.2; `api.py`) | **Diputuskan D-2:** aksi "Scan baru untuk dataset ini" (K-13) |
| W5-K2 | Desain bergantung pada beberapa penambahan `/v1` yang belum dikunci: daftar dan detail dataset, umpan balik (POST dan GET), cakupan pengguna (`Dataset` tanpa pemilik) | **Diputuskan D-4:** ADR 0028, cakupan instans (K-15) |
| W5-K3 | Cara token sesi dibawa belum ditetapkan, padahal route ekspor sisi server membutuhkannya; `lanjut` tanpa batasan tujuan | **Diputuskan D-3:** cookie `httpOnly` dan BFF (K-14) |
| W5-K4 | CSV ber-pemisah `;` atau rusak berakhir sebagai `target_missing` atau `internal` yang generik **[F]** (`scan.py` `read_csv` bawaan; `worker.py` nama kelas galat) | **Ditutup:** pemetaan teks "berkas tidak dapat dibaca" (6.1); kode `unreadable` di worker sebagai *carry-forward* |
| W5-K5 | Tidak ada keadaan untuk scan yang macet | **Ditutup:** keadaan "scan lama" > 15 menit, *frame* `02-status-scan--lama` |
| W5-K6 | Baris non-`done` di layar 04 tanpa tautan; baris gagal masuk kelompok versi | **Ditutup:** semua baris menaut ke `/scan/{id}`; kelompok "Tanpa hasil" |
| W5-K7 | Dataset tanpa scan bisa menjadi "terbaru" di `/dataset` | **Diputuskan D-4:** daftar dataset menyaring dataset tanpa scan dan diurutkan menurut scan terakhir (K-15) |
| W5-K8, W5-K9 | Kalimat kondisi di ekspor; "Dalam cakupan" | **Ditutup** (sama dengan W5-L3, W5-L5) |
| W5-K10 | 415 tidak memakai pola "kode: rincian"; penolakan bertahap terkesan lengkap **[F]** | **Ditutup:** aturan khusus 415 (4.2); kalimat "pemeriksaan bisa berhenti pada pelanggaran pertama" |
| W5-K11 | 413 dan 415 baru datang setelah berkas terkirim penuh | **Ditutup:** pemeriksaan klien memblokir pengiriman (4.2) |
| W5-K12 | Aksi "Daftar scan" hilang di 390; `NavUser` menampilkan nama yang tidak ada di `MeOut`; sumber data ekspor kurang `GET /v1/scans/{id}`; zona waktu ekspor | **Ditutup** |

## 4. Keputusan pemilik repo (diambil 05/12/2026)

Rinciannya ada di `ui-design.md` bagian 9 dan ADR 0028.

| # | Keputusan | Asal | Hasil |
| --- | --- | --- | --- |
| D-1 | Flag OOD di layar 04 | W4-07, W5-L7 | Layar 04 tanpa ΔAUC, interval, dan G2 (K-12) |
| D-2 | Scan ulang untuk dataset yang sama lewat web | W5-K1 | Aksi dari 03 dan 04 ke `/?dataset={id}` (K-13) |
| D-3 | Cara token sesi dibawa (cookie atau header) | W5-K3 | Cookie `httpOnly` dan BFF Next.js (K-14) |
| D-4 | Satu ADR untuk semua penambahan `/v1` R1 dan cakupan pengguna | W5-K2, W5-K7 | ADR 0028, cakupan instans (K-15) |

## 5. Putusan

Setelah tindak lanjut, tidak ada temuan klaim atau aksesibilitas yang tersisa di luar D-1. Empat keputusan D-1 sampai D-4 **diambil pemilik repo 05/12/2026** dan dicatat di [ADR 0028](../../decisions/0028-penambahan-v1-dan-sesi-web-r1.md) serta `ui-design.md` K-12 sampai K-15. Wireframe 01, 03, dan 04 diperbarui sesuai keputusan itu.
