# W4: pemeriksaan kesesuaian wireframe

- **Tanggal:** 05/12/2026
- **Pemeriksa:** agent penyusun ([ADR 0027](../../decisions/0027-wireframe-oleh-agent.md) K6). Pemeriksaan ini mengikuti daftar periksa tertulis, sehingga belum menjadi tinjauan independen; tinjauan independen ada di W5.
- **Objek:** 38 *frame* (revisi sebelum W5; kini 40, lihat [w6-paket-g6.md](w6-paket-g6.md)) di `docs/design/exports/` dari `wireframes/build_wireframes.py`, diperiksa terhadap `ui-design.md` (revisi 04/12/2026), `tests/contracts/openapi_v1.json`, `tests/contracts/scan_report_1.0.schema.json`, dan kode server.

Penanda: **[F]** fakta terverifikasi · **[K]** keputusan · **[T]** terbuka.

## 1. Cakupan *frame*

Setiap keadaan di `ui-design.md` bagian 10 punya *frame* **[F]**:

| Layar | *Frame* | Jumlah |
| --- | --- | --- |
| 00 Masuk | awal (utama), memuat, galat kredensial, layanan tidak tersedia, sesi habis, 390 | 6 |
| 01 Unggah | kosong (utama), berkas dipilih, mengunggah, terlalu besar, format tidak didukung, galat lain, 390 | 7 |
| 02 Status scan | `running` (utama), `queued`, `failed` input_contract, `failed` lain, tidak ditemukan, jaringan putus, 390 | 7 |
| 03 Laporan | `material` dengan pertanyaan satu klik belum dijawab (utama), `tidak_material`, `tidak_yakin` + OOD, kebocoran target, tab peringatan, tab keterangan, tanpa temuan, memuat, galat, satu klik terjawab, 390 | 11 |
| 04 Daftar scan | terisi dengan dua versi model (utama), pemilih terbuka, belum ada dataset, memuat, 390 | 5 |
| 05 Ekspor HTML | desktop, 390 | 2 |

## 2. Daftar periksa README per layar

| Butir | 00 | 01 | 02 | 03 | 04 | 05 |
| --- | --- | --- | --- | --- | --- | --- |
| Setiap keadaan punya *frame* | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| ΔAUC bersama interval dan kalimat kondisi (BR-06) | n/a | n/a | n/a | ✓ | n/a (K-12) | ✓ |
| Interval bersama flag OOD (BR-65) | n/a | n/a | n/a | ✓ | n/a (K-12; semula ✗, W4-07) | ✓ |
| Pita eksperimental pada angka mode learned (BR-35) | n/a | n/a | n/a | ✓ | ✓ (K-7) | ✓ |
| `tidak_yakin` tanpa titik estimasi (BR-33, BR-34) | n/a | n/a | n/a | ✓ | ✓ | n/a |
| Tabel temuan tanpa total dan tanpa kendali urut; judul "Potensi pemulihan ideal" (BR-41–BR-43) | n/a | n/a | n/a | ✓ | n/a | ✓ |
| Tidak ada elemen yang menuntut UI menghitung status, ambang, urutan, atau flag OOD | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Varian 390 px ada dan terbaca | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Ekspor PNG dan SVG sesuai desain terakhir | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

Pemeriksaan teks otomatis atas semua SVG: tidak ada kata "akurat", "terbukti", "Lolos", "Ditahan", atau "naik … jika diperbaiki". Setiap *frame* yang memuat angka ΔAUC juga memuat pita eksperimental dan kalimat kondisi **[F]**.

## 3. Pemetaan ke kontrak `/v1`

| Elemen | Sumber | Ada di kontrak `/v1` yang dibekukan? |
| --- | --- | --- |
| Kartu ringkasan, G1, tabel temuan, tab | `ScanReport` 1.0 (`estimate.*`, `status.*`, `condition`, `findings[]`, `input_warnings`, `model.*`, `schema_version`, `scan_id`) | Ya **[F]** |
| Ringkasan dan status di layar 02 | `ScanOut` (`id`, `status`, `created_at`, `started_at`, `finished_at`, `error`) | Ya **[F]** |
| Baris daftar scan | `ScanSummary` (`created_at`, `status`, `status_value`, `model_version`) | Ya **[F]**. `delta` dan `interval_90` tidak dipakai (K-12) |
| `NavUser` | `GET /v1/me` (`MeOut.email`) | Ya **[F]** |
| Nama dataset di judul 03, 05, dan `Select` 04 | `GET /v1/datasets`, `GET /v1/datasets/{id}` | **Belum.** Kontrak hanya punya `POST /v1/datasets` **[F]**; bentuknya ditetapkan ADR 0028 dan diimplementasikan di Phase 10 |
| Pertanyaan satu klik | `POST` dan `GET /v1/scans/{id}/feedback` | **Belum.** Bentuknya ditetapkan ADR 0028; diimplementasikan di Phase 11 |

Dua ketergantungan terakhir sudah diputuskan di ADR 0026 dan dianotasi di wireframe. Keduanya bukan cacat desain, tetapi harus ada sebelum G7.

## 4. Temuan

| # | Temuan | Bukti | Tindakan | Status |
| --- | --- | --- | --- | --- |
| W4-01 | Label status eksekusi (`queued`, `running`, `done`, `failed`) belum ada di katalog teks 6.1, padahal tampil sebagai `Badge` di layar 02 dan 04 | `ui-design.md` 4.3, 4.5, 6.1 | Tambah baris katalog: Antre, Berjalan, Selesai, Gagal | **Ditutup [K]**: `ui-design.md` 6.1 |
| W4-02 | Teks kartu "Distribusi korpus" untuk keadaan tanpa `ood_high` belum ditetapkan | `ui-design.md` 4.4 hanya menjelaskan "Di luar" | Tambah teks "Di dalam", lencana "Dalam cakupan", dan kaki kartu tanpa klaim cakupan | **Ditutup [K]**: `ui-design.md` 4.4, 6.1. Teksnya kemudian diganti W5-L5 |
| W4-03 | G2 memakai satu skala x untuk semua baris, termasuk baris dengan versi model berbeda, sehingga mengundang perbandingan visual yang dilarang BR-62 | `ui-design.md` 5 (G2) bertentangan dengan 4.5 | Baris dikelompokkan per `model_version` berurutan, dengan sub-judul kelompok; skala x sama hanya di dalam kelompok | **Ditutup [K]**: `ui-design.md` 4.5, 5; wireframe 04 |
| W4-04 | `null` pada "Potensi pemulihan ideal" memakai `Tooltip`, padahal ekspor HTML tidak memakai JavaScript | `ui-design.md` 4.4 dan 4.6 | Di ekspor: "—" dengan catatan kaki "tidak ditampilkan (BR-45)" | **Ditutup [K]**: `ui-design.md` 4.6; wireframe 05 |
| W4-05 | Target sentuh tombol pada 390 px semula 36 px | `ui-design.md` 7 menuntut 44 × 44 px | Semua tombol di *frame* 390 px dibuat 44 px | **Ditutup [K]**: wireframe |
| W4-06 | `target_missing` dilempar sendiri, sedangkan `too_many_rows` dan `too_many_columns` bisa muncul bersamaan | `ceteris/dqprofile.py` (`raise InputContractError([...target_missing...])` sebelum pemeriksaan lain) **[F]** | Wireframe 02 memakai dua alasan yang memang bisa muncul bersama; dokumen tetap "satu baris per butir" | **Ditutup [F]**: tidak ada perubahan dokumen |
| W4-07 | **Layar 04 menampilkan interval tanpa flag OOD.** `ScanSummary` tidak memuat `status.reasons` atau flag OOD, sehingga BR-65 tidak bisa dipenuhi tanpa perubahan API | `openapi_v1.json` `ScanSummary` **[F]**; `ui-design.md` 4.5 | Diputuskan pemilik repo 05/12/2026 (D-1): layar 04 tanpa ΔAUC, interval, dan G2 | **Ditutup [K]**: `ui-design.md` K-12, ADR 0028 |

## 5. Rekomendasi untuk W4-07

1. **Disarankan:** tambahkan field non-merusak di `ScanSummary`, misalnya `ood_high: bool` yang diturunkan server dari `status.reasons`, bersama endpoint K-4 di Phase 10. Kolom ΔAUC di layar 04 lalu memuat lencana "OOD tinggi" seperti layar 03. Ini mengubah kontrak `/v1` sehingga perlu ADR dan uji kontrak (AGENTS.md bagian 8).
2. **Alternatif tanpa perubahan API:** layar 04 hanya menampilkan status scan dan versi model. ΔAUC, interval, dan G2 dibuang; angka dibaca di laporan. G2 tidak lagi dibutuhkan di R1.
3. **Tidak disarankan:** UI membaca `ScanReport` setiap baris untuk mendapat flag OOD. Cara ini memicu N+1 permintaan (NFR-2), dan UI tidak boleh menyimpulkan sendiri.

**Diputuskan 05/12/2026 (D-1):** pemilik repo memilih opsi 2. Wireframe 04 diperbarui; opsi 1 dicatat sebagai alternatif yang ditolak di ADR 0028.
