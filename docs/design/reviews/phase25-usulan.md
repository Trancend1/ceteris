# Usulan Phase 25: drift antar-versi dan deteksi PII

- **Status:** **[K]** disetujui pemilik repo 29/12/2026 (keempat butir bagian 10).
- **Fitur:** F-L24 drift antar-versi dan F-L25 deteksi kolom sensitif (PII).
- **Dasar:** `docs/execution-plan.md` Phase 25; ADR 0034 B-09 dan B-10.
- **Tidak termasuk:** penjadwalan (F-L23), yang sudah ditunda oleh ADR 0035 K3.6. Berkas unggahan tidak bisa dibaca ulang tanpa menyimpan data mentah lebih lama.

## 1. Keputusan pemilik repo (29/12/2026)

| # | Hal | Keputusan |
| --- | --- | --- |
| P25-1 | Dasar drift | Agregat profil kolom yang sudah tersimpan; tidak ada data baru yang disimpan |
| P25-2 | Hasil drift | Tanda "berubah" menurut ambang tetap, bersama angka sebelum dan sesudah; tanpa kata membaik atau memburuk |
| P25-3 | Jenis PII | Pola isi untuk NIK, NPWP, email, dan nomor telepon; dugaan dari nama kolom untuk nama orang, alamat, dan tanggal lahir |
| P25-4 | Kolom PII | Ditandai, dan angka sebarannya tidak disimpan. Scan tetap berjalan; ΔAUC dan status tidak berubah |

**Keputusan P1 yang dilayani (usulan, diminta ADR 0034):** drift membantu tim ML memutuskan apakah model perlu diperiksa sebelum memakai versi data baru. PII membantu memutuskan kolom mana yang dikeluarkan sebelum data dipakai atau dibagikan.

## 2. Keadaan sekarang **[F]**

- Profil kolom `c1` tersimpan per scan di `scan_column_profile` sebagai JSON, dan jumlah baris tersimpan di profil scan.
- Layar 04 membandingkan ΔAUC dua scan selesai terbaru (F-L03), tetapi tidak menunjukkan kolom mana yang berubah.
- Tidak ada deteksi PII. Kolom ID dikeluarkan bila rasio nilai uniknya ≥ 0,95 (BR-13). Di bawah itu, kolom seperti NIK masih mendapat kuartil.
- Saat CSV dibaca, NIK menjadi angka dan nol di depan nomor telepon hilang.

## 3. Drift antar-versi (F-L24)

### 3.1 Pasangan yang dibandingkan

- Bawaan: scan yang dibuka terhadap scan selesai tepat sebelumnya dari dataset yang sama. Pengguna bisa memilih scan pembanding lain dari dataset itu.
- Hasil dihitung saat diminta dan tidak disimpan, sama dengan perbandingan F-L03. Hasil membawa versi aturannya, `drift_version = "d1"`.
- Kolom dicocokkan menurut nama persis. Kolom yang berganti nama tampil sebagai satu kolom hilang dan satu kolom baru.

### 3.2 Perubahan yang ditandai

`a` adalah scan pembanding dan `b` adalah scan yang dibuka.

| Kode | Berlaku untuk | Ditandai bila |
| --- | --- | --- |
| `column_added`, `column_removed` | Semua | Kolom hanya ada di salah satu scan |
| `kind_changed`, `role_changed` | Semua | Jenis atau peran kolom berbeda |
| `missing_changed` | Semua | Selisih persen kosong ≥ 5 poin **dan** lebih dari 3 × galat baku selisihnya |
| `median_shifted` | Numerik dengan angka sebaran di kedua scan | \|median_b − median_a\| / IQR_a ≥ 0,5 |
| `spread_changed` | Sama | IQR_b / IQR_a ≥ 1,5 atau ≤ 1 / 1,5 |
| `unique_changed` | Kategori dengan ≤ 20 nilai unik di kedua scan | Jumlah nilai unik berbeda |

- Galat baku selisih = √(p_a(1 − p_a)/n_a + p_b(1 − p_b)/n_b), dengan p proporsi kosong dan n jumlah baris.
- Tanda selain perubahan struktur (dua baris pertama) hanya diberikan bila kedua scan punya **≥ 1.000 nilai terisi** di kolom itu. Untuk `missing_changed` syaratnya ≥ 1.000 baris. Di bawah itu angkanya tetap tampil dengan keterangan "data terlalu sedikit untuk ditandai".
- Bila angka sebaran disembunyikan di salah satu scan, atau IQR_a = 0, sebarannya "tidak bisa dibandingkan" dan alasannya disebut. Ini tidak ditampilkan sebagai "tidak berubah".
- Tidak ada skor drift gabungan, dan drift tidak memengaruhi status scan atau keputusan gate.

### 3.3 Dasar ambang

Simulasi 1.000 pasangan sampel acak dari sebaran yang **sama** (persen kosong: 20.000 pasangan). Angka adalah persentase pasangan yang keliru ditandai:

| Baris per scan | Median, normal / lognormal / dua puncak | IQR, normal / lognormal / dua puncak | Selisih kosong ≥ 5 poin saja, pada 5% / 20% / 50% kosong |
| --- | --- | --- | --- |
| 100 | 0,0 / 0,3 / 20,1 | 1,5 / 10,7 / 0,0 | 14,2 / 42,5 / 52,5 |
| 500 | 0,0 / 0,0 / 2,5 | 0,0 / 0,0 / 0,0 | 0,0 / 5,2 / 12,1 |
| 1.000 | 0,0 / 0,0 / 0,3 | 0,0 / 0,0 / 0,0 | 0,0 / 0,6 / 2,8 |
| 2.000 | 0,0 / 0,0 / 0,0 | 0,0 / 0,0 / 0,0 | 0,0 / 0,0 / 0,1 |

Karena itu syarat 1.000 baris dan 3 × galat baku ditambahkan. Simulasi ini hanya mengukur tanda palsu pada tiga bentuk sebaran. Besar perubahan yang **penting** bagi pengguna belum diuji, jadi ambangnya tetap usulan awal.

### 3.4 Batas

- Pergeseran proporsi antarkategori, misalnya dari 50:50 menjadi 90:10, **tidak terlihat** selama jumlah kategorinya sama.
- Perubahan bentuk sebaran dengan median dan IQR yang sama juga tidak terlihat.
- Tanda drift tidak menyatakan sebab perubahan ΔAUC. Teks layar menyebutkan ini.

## 4. Deteksi PII (F-L25)

### 4.1 Aturan

| Jenis | Cara | Tanda |
| --- | --- | --- |
| `nik` | Isi: 16 digit, dua digit awal ≥ 11, tanggal lahir sah (hari 1–31 atau 41–71, bulan 1–12), empat digit akhir bukan 0000 | Terdeteksi |
| `npwp` | Isi: format `99.999.999.9-999.999` | Terdeteksi |
| `email` | Isi: bentuk alamat email | Terdeteksi |
| `phone` | Isi: nomor seluler Indonesia berawalan `08`, `62 8`, atau `+62 8`, dengan spasi atau tanda hubung diabaikan | Terdeteksi |
| `person_name`, `address`, `birth_date` | Nama kolom dari daftar tetap, misalnya `nama_lengkap`, `alamat`, `tgl_lahir` | Dugaan |
| `nik`, `npwp`, `email`, `phone` | Nama kolom cocok, tetapi isinya tidak | Dugaan |

- Pola isi berlaku bila **≥ 20% nilai terisi dan minimal 5 nilai** cocok. Pada 200.000 deret 16 digit acak, 6,6% lolos pola NIK, jadi satu kecocokan tidak cukup.
- Diperiksa pada paling banyak 10.000 nilai terisi per kolom, dipilih dengan seed tetap (BR-84). Semua kolom berkas diperiksa, termasuk target dan kolom yang dikeluarkan BR-13 dan BR-14.
- Nama kolom dicocokkan utuh setelah disamakan hurufnya, jadi `nama_produk` dan `ip_address` tidak ditandai. Daftarnya ditulis di aturan dan diuji.
- Satu kolom bisa punya lebih dari satu jenis.

### 4.2 Akibat pada profil kolom

- Profil kolom naik ke versi `c2` dengan field baru `pii: [{kind, basis}]`; `basis` bernilai `content` atau `name`. Persentase kecocokan dan contoh nilai tidak disimpan.
- Kolom bertanda, terdeteksi maupun dugaan, tidak mendapat angka sebaran (`stats_hidden = "pii"`). Persen kosong, jumlah nilai unik, dan persen pencilan tetap ada.
- Profil v1, meta-model, ΔAUC, status, dan `ScanReport` 1.0 tidak berubah.
- Scan lama tetap `c1` dan tidak dihitung ulang (BR-61). Layarnya menyebut "PII belum diperiksa di scan ini", bukan "tidak ada PII". Kuartil kolom sensitif yang sudah tersimpan di scan lama hilang hanya bila scan itu dihapus.
- Ekspor HTML tidak menyebut kolom bertanda di bagian "Kolom yang perlu dilihat" (BR-73). Nama kolom itu masih bisa muncul lewat `input_warnings` di `ScanReport`, yang kontraknya tidak diubah.

### 4.3 Batas

- Deteksi adalah bantuan, bukan jaminan. Layar menulis "Tidak ada pola PII yang dikenali", bukan "Tidak ada PII".
- Tidak dikenali: PII di dalam teks bebas panjang, nomor telepon yang kehilangan nol di depan bila nama kolomnya tidak cocok, nomor telepon negara lain, dan nomor kartu atau rekening.
- Data sumber tidak disamarkan atau diubah (BR-70).

## 5. Tempat kode

- `ceteris/pii.py`: deteksi, dipanggil `column_profile`. Hanya menerima data kotor (AC-2).
- `ceteris/drift.py`: membandingkan dua profil kolom tersimpan. Dipisah dari `dqprofile`, karena modul itu hanya boleh menerima satu dataset (BR-20).
- Kegagalan deteksi PII menggagalkan profil kolom, bukan scan. Profil tanpa pemeriksaan PII tidak disimpan, agar angka kolom sensitif tidak lolos.
- **Tanpa migrasi dan tanpa dependensi baru:** kolom JSON dan kolom versi yang ada sudah cukup.

## 6. Kontrak API (penambahan `/v1`)

| Endpoint | Peran | Isi |
| --- | --- | --- |
| `GET /v1/scans/{id}/drift` | Viewer | Parameter opsional `against`. Isi: pasangan scan, `drift_version`, dan per kolom kode perubahan, angka sebelum dan sesudah, serta alasan bila tidak bisa dibandingkan |
| `GET /v1/scans/{id}/columns` | Viewer | `version` bisa `c2`; field baru `pii` (`null` untuk `c1`, artinya belum diperiksa); nilai baru `pii` di `stats_hidden` |

Galat drift: `404 drift_no_previous` bila tidak ada pembanding, `404 column_profile_unavailable` bila salah satu scan tanpa profil, dan `422` bila `against` dari dataset lain atau belum selesai.

Nilai baru di `version` dan `stats_hidden` bisa mengejutkan klien yang memvalidasi enum secara ketat. Ini dicatat di `CHANGELOG.md`.

## 7. Layar

| Layar | Perubahan |
| --- | --- |
| 04 Dataset | Bagian "Perubahan kolom" di bawah kartu perbandingan: pilihan scan pembanding, kolom yang berubah lebih dulu, lalu "Tampilkan semua kolom" |
| 03 Laporan, tab "Kolom" | Tanda jenis PII per kolom ("NIK", "Dugaan: nama orang") dan ringkasan di atas tabel |

- **Komponen shadcn/ui**, semua sudah terpasang: `Table` (kartu di 390 px), `Badge` (kode perubahan dan jenis PII), `Select` (scan pembanding), `Alert` (ringkasan PII), `Empty`, `Skeleton`. Tidak ada grafik baru.
- `ui-design.md` direvisi sebelum kode layar ditulis.

## 8. Aturan dan user story yang diusulkan

- **BR-68 Drift antar-versi:** bagian 3.1–3.2, dengan Contoh 9 sebagai *fixture*.
- **BR-77 Deteksi PII:** bagian 4.1–4.2, dengan Contoh 10 sebagai *fixture* yang memakai nilai buatan.
- **BR-18** direvisi: versi `c2` dan alasan tersembunyi `pii`.
- **US2.4** Sebagai anggota tim ML, saya ingin tahu kolom mana yang berubah sejak versi sebelumnya, agar bisa memutuskan apakah model perlu diperiksa.
- **US1.7** Sebagai anggota tim ML, saya ingin tahu kolom mana yang mungkin berisi data pribadi, agar bisa mengeluarkannya sebelum data dibagikan.

**Contoh 9 (ilustrasi).** Kedua scan punya 2.000 baris. Kolom `pendapatan`: persen kosong 10% menjadi 16%; Q1, median, Q3 = 4, 6, 8 menjadi 5, 9, 10.

- Kosong: selisih 6 poin; galat baku = √(0,1 × 0,9 / 2.000 + 0,16 × 0,84 / 2.000) ≈ 1,06 poin; 3 × 1,06 = 3,18 < 6, jadi ditandai.
- Median: |9 − 6| / 4 = 0,75 ≥ 0,5, jadi ditandai.
- IQR: 5 / 4 = 1,25, di antara 1 / 1,5 dan 1,5, jadi tidak ditandai.

## 9. Uji, urutan kerja, dan risiko

**Uji**

- BR-68: Contoh 9 persis; tepat di setiap ambang; kolom baru, hilang, dan berganti jenis; data kecil; angka tersembunyi; dua scan identik tidak menghasilkan tanda.
- BR-77: setiap jenis, termasuk NIK yang dibaca sebagai `float64`; nama yang mirip tetapi tidak boleh ditandai; hasil deterministik.
- **Kebocoran:** nilai PII buatan ditanam, lalu dicari di database, respons API, log, dan ekspor HTML, termasuk saat deteksi gagal.
- Profil v1 dan `ScanReport` identik sebelum dan sesudah perubahan (BR-16, AC-5).
- Waktu scan 100.000 × 100 diukur terhadap NFR-1; p95 endpoint drift terhadap NFR-2.
- Web: e2e kedua layar, viewer, dan axe di 390 px dan 1280 px.

**Urutan:** PII lebih dulu, karena mengubah versi profil yang dibaca drift; lalu drift; lalu layar. Diserahkan dalam satu PR.

**Risiko:** tanda palsu PII menyembunyikan angka kolom yang sebenarnya berguna. Dampaknya terbatas pada tampilan profil dan drift.

**Di luar Phase 25:** notifikasi drift dan PII (Phase 26), penyamaran data, drift deret waktu (BR-92 sudah mencakup pergeseran level), dan histogram kolom.

## 10. Hal yang perlu persetujuan

1. Ambang drift dan syarat 1.000 baris (bagian 3.2), serta batasnya untuk kategori (3.4).
2. Aturan PII, ambang 20% dan 5 nilai, serta penyembunyian angka untuk kolom yang baru dugaan (bagian 4).
3. Penambahan `/v1` (bagian 6), BR-68, BR-77, dan revisi BR-18 (bagian 8).
4. Perubahan layar 03 dan 04 (bagian 7).

## 11. Hasil implementasi (29/12/2026)

Semua butir bagian 10 dibangun sesuai usulan. Tinjauan independen menemukan hal berikut, dan semuanya sudah diperbaiki beserta ujinya:

| Temuan | Perbaikan |
| --- | --- |
| Drift menampilkan kuartil dari profil `c1` untuk kolom yang sudah ditandai PII di scan baru | Tanda di satu scan menutup angka sebaran kedua scan |
| Jumlah baris target dihitung dua kali tanpa baris kosong, sehingga tanda hilang | n dihitung dari semua baris |
| Kolom tanggal, teks, dan kategori > 20 nilai tertulis "Tidak ditandai" | Catatan `missing_only` |
| Nomor telepon yang dibaca CSV sebagai angka terlewat (tinjauan keamanan) | Di kolom angka, pola tanpa 0 di depan ikut diterima (disetujui pemilik repo 29/12/2026) |
| Ekspor scan lama menyebut kolom yang belum diperiksa (tinjauan keamanan) | `pii` null; hanya kolom yang sudah diperiksa dan tidak bertanda yang ikut |
| Teks kosong, spasi khusus, dan format telepon lain menyembunyikan PII | Teks dibersihkan sebelum dicocokkan; daftar nama ditambah |
| "106,8 → 106,8" di samping "Median bergeser" | Angka penting ditambah sampai kedua nilai berbeda |

Pengukuran di mesin pengembangan: profil kolom 100.000 baris × 100 kolom butuh 6,4 detik dengan deteksi PII dan 4,5 detik tanpanya. Endpoint drift dengan 500 kolom: p95 104 ms di dalam proses dengan SQLite (NFR-2: 300 ms).

**Batas yang tersisa:** kolom nominal berisi bilangan 9–12 digit berawalan 81–89 bisa ikut ditandai sebagai nomor telepon; kuartil kolom sensitif di scan lama tetap tersimpan dan tampil di tab "Kolom" scan itu; Postgres belum diuji.
