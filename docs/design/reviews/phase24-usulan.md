# Usulan Phase 24: profil kolom, penjelasan hasil, dan katalog

- **Status:** **[K]** disetujui pemilik repo 25/12/2026 (keempat butir bagian 10).
- **Fitur:** F-L20 profil dataset yang terlihat, F-L21 penjelasan hasil, F-L22 katalog dataset, dan daftar sesi web aktif (ADR 0032 D-8).
- **Dasar:** `docs/execution-plan.md` Phase 24; ADR 0034 B-05 sampai B-07.

## 1. Keputusan pemilik repo (25/12/2026)

| # | Hal | Keputusan |
| --- | --- | --- |
| P24-1 | Profil kolom (F-L20) | Dibangun di Phase 24. Keputusan P1 yang dilayani: kolom mana yang diperbaiki atau dikeluarkan lebih dulu |
| P24-2 | Isi profil | Hanya agregat. Tanpa nilai minimum, maksimum, atau nama kategori; kuartil tidak ditampilkan bila data terlalu sedikit |
| P24-3 | Bentuk katalog | Satu daftar gabungan untuk dataset scan dan deret waktu |
| P24-4 | Pemilik dataset | Email pengunggah terakhir tampil untuk semua akun di instans |

## 2. Keadaan sekarang **[F]**

- `ceteris.dqprofile` menghitung persen kosong dan pencilan per kolom di dalam proses, tetapi hanya menyimpan ringkasan tingkat dataset. Tabel `scan_profile` tidak memuat angka per kolom.
- `findings[].column` selalu `null` di `ScanReport` 1.0. Laporan belum bisa menunjukkan kolom mana yang bermasalah.
- Laporan scan menampilkan alasan status dari `status.reasons`, tetapi tidak menghubungkannya dengan ambang, temuan, dan peringatan input dalam satu penjelasan.
- Layar 08 sudah menampilkan alasan per seri beserta sumber, periode, dan kalimat metode (BR-96).
- Katalog (layar 07) hanya memuat deret waktu. Dataset scan dipilih lewat layar 04, tanpa pencarian.
- `GET /v1/tokens` sudah mengembalikan token sesi, dan `DELETE /v1/tokens/{id}` sudah bisa mencabutnya. Layar 06 menyaringnya keluar.

## 3. Profil kolom (F-L20)

### 3.1 Isi

Satu entri per kolom berkas, dalam urutan berkas:

| Field | Berlaku untuk | Keterangan |
| --- | --- | --- |
| `name`, `role`, `kind` | Semua | `role`: `target`, `feature`, atau `dropped`. `kind`: `numeric`, `categorical`, `datetime`, atau `text` |
| `dropped_reason` | Kolom yang dikeluarkan | `id_column_dropped` atau `text_column_dropped` (BR-13, BR-14) |
| `missing_pct`, `n_unique` | Semua | Persen kosong dan jumlah nilai unik |
| `outlier_pct` | Fitur numerik | Pagar 1,5 × IQR yang sama dengan `outlier_cell_frac_iqr` |
| `mean`, `std`, `q1`, `median`, `q3` | Fitur numerik yang memenuhi syarat 3.2 | Selain itu `null`, dengan alasan di `stats_hidden` |
| `leakage_suspected` | Fitur | Kolom yang ditunjuk probe kebocoran (BR-15) |

### 3.2 Batas agar nilai asli tidak tersimpan

- Angka sebaran hanya diisi bila kolom punya **minimal 20 nilai terisi dan lebih dari 20 nilai unik** (usulan). Angka 20 sama dengan batas nilai unik sedikit di ADR 0014.
- Kolom target, kategori, ID, teks bebas, dan tanggal tidak pernah punya angka sebaran.
- **Batas yang tersisa:** kuartil bisa sama persis dengan nilai salah satu baris. Syarat di atas mengurangi risikonya, tetapi tidak menghapusnya. Kolom identitas numerik seperti NIK dikeluarkan oleh BR-13 bila rasio nilai uniknya ≥ 0,95; di bawah itu, kolom tersebut masih mendapat angka sebaran sampai deteksi PII ada di Phase 25.
- Nama kolom ikut disimpan. Nama kolom sudah tersimpan sekarang di `input_warnings`.

### 3.3 Tempat perhitungan

- Fungsi baru `column_profile` berada di `ceteris/dqprofile.py` dan memakai `prepare_input` serta fungsi pagar pencilan yang sama. Tidak ada implementasi kedua (AC-1), dan masukannya hanya data kotor dan nama target (AC-2).
- **Skema profil v1, meta-model, dan `ScanReport` 1.0 tidak berubah.** Profil kolom punya versi sendiri, `column_profile_version = "c1"`.
- Worker menghitungnya saat scan dan menyimpannya di tabel baru `scan_column_profile` (migrasi `0010`), di transaksi yang sama dengan laporan.
- Bila profil kolom gagal dihitung, scan tetap selesai dan kegagalannya dicatat di log. Layar menampilkan bahwa profil tidak tersedia.
- Scan lama tidak dihitung ulang (BR-61). Layarnya menampilkan "Profil kolom tidak tersedia untuk scan ini; profil hanya dibuat saat scan berjalan."

## 4. Penjelasan hasil (F-L21)

Penjelasan disusun server secara deterministik, tanpa LLM, dari field laporan dan profil kolom. Server mengirim kode dan nilai dalam urutan tetap; UI hanya menerjemahkan kode lewat katalog teks (AGENTS.md butir 12).

| Urutan | Bagian | Sumber | Contoh teks (ilustrasi) |
| --- | --- | --- | --- |
| 1 | Mengapa statusnya begini | `status.reasons`, interval, ambang T | "Interval 90% (0,004 s.d. 0,031) memotong ambang 0,010, jadi status tidak bisa ditentukan." |
| 2 | Dari mana ambangnya | `status.threshold`, `noise_floor_estimated` (BR-05) | "Ambang memakai batas minimum 0,01 karena noise floor estimasi lebih rendah, yaitu 0,006." |
| 3 | Temuan dengan potensi terbesar | `findings` menurut urutan BR-43 | "Temuan urutan pertama: nilai kosong, 12,4% baris." |
| 4 | Kolom yang perlu dilihat | Profil kolom | "Persen kosong tertinggi: `pendapatan` (31,0%), `usia` (8,2%)." |
| 5 | Hal yang membatasi hasil | `input_warnings` | "Jumlah baris di luar rentang korpus pelatihan." |

- Kalimat kondisi (BR-06) dan `experimental` (BR-35) selalu ikut di respons yang sama.
- Bagian 4 hanya mengurutkan kolom menurut angka profil. Teksnya tidak boleh menyebut kolom itu sebagai **penyebab** ΔAUC, karena tidak ada atribusi per kolom.
- Bagian 3 memakai istilah "potensi pemulihan ideal" (BR-41) dan tidak menampilkan angka ≤ 0 (BR-45).
- **Deret waktu:** layar 08 sudah memenuhi F-L21 lewat BR-96, jadi tidak ada kontrak baru.

## 5. Katalog gabungan (F-L22)

- Layar 07 memuat kedua jenis dataset dalam satu daftar, terbaru lebih dulu, dengan satu pencarian nama atau ID.
- Setiap baris berisi jenis, nama, kondisi terakhir, waktu penilaian, dan pengunggah.
- **Kondisi terakhir tidak disamakan antarjenis.** Scan menampilkan status dari scan selesai terbaru; deret waktu menampilkan jumlah seri per tingkat (BR-95). Tidak ada skor gabungan.
- **Status scan bukan angka ΔAUC.** Katalog menampilkan status dan label eksperimental tanpa ΔAUC. Angkanya dibaca di laporan bersama kalimat kondisinya.
- **Filter:** jenis (semua, scan, deret waktu), pengunggah ("Milik saya"), status untuk scan, serta tingkat dan kesegaran untuk deret waktu. Memilih filter khusus satu jenis otomatis menyisakan jenis itu.
- **Pengunggah** adalah pembuat scan selesai atau penilaian terbaru. Data sebelum pencatatan pembuat tampil sebagai "Tidak tercatat". Akun yang sudah dinonaktifkan tetap ditampilkan.
- Dataset yang semua scannya dihapus tidak tampil, sama dengan `GET /v1/datasets`.

## 6. Kontrak API (penambahan `/v1`)

| Endpoint | Peran | Isi |
| --- | --- | --- |
| `GET /v1/scans/{id}/columns` | Viewer | Profil kolom beserta versinya. `404 column_profile_unavailable` untuk scan tanpa profil |
| `GET /v1/scans/{id}/explanation` | Viewer | Butir penjelasan terurut `{section, code, values}`, `condition`, dan `experimental`. Tetap tersedia tanpa bagian 4 bila profil kolom tidak ada |
| `GET /v1/catalog` | Viewer | Daftar gabungan; `q`, `type`, `mine`, `status`, `level`, `freshness`, `limit` (bawaan 50, maksimum 200), `offset` |
| `GET /v1/tokens` | Semua | Ditambah `current`: token yang sedang dipakai |

`GET /v1/datasets` dan `GET /v1/source-datasets` tidak berubah. Endpoint yang dibaca viewer ini membuat email pengunggah terlihat di luar layar admin (P24-4). Rincian lain akun tetap khusus admin.

## 7. Layar

| Layar | Perubahan |
| --- | --- |
| 03 Laporan | Kartu "Mengapa hasilnya begini" di bawah kartu ringkasan, dan tab "Kolom" berisi profil. Kartu penjelasan ikut di ekspor HTML; profil kolom tidak |
| 07 Katalog | Daftar gabungan, filter baru, serta kolom jenis dan pengunggah. Alamat dipindah ke `/katalog`; `/deret-waktu` dialihkan ke `/katalog?jenis=deret-waktu` |
| 06 Token API | Bagian "Sesi web aktif": waktu masuk, terakhir dipakai, dan kedaluwarsa, dengan tombol "Akhiri sesi". Sesi saat ini ditandai dan hanya diakhiri lewat "Keluar" |
| Sidebar | "Katalog dataset" menjadi menu di atas grup "Scan" dan "Deret waktu". Halaman awal viewer menjadi `/katalog` |

- Sesi web tidak menyimpan alamat IP atau nama perangkat, jadi pengguna membedakan sesi hanya dari waktunya. Menambah data itu tidak diusulkan.
- **Komponen shadcn/ui**, semua sudah terpasang: `Card` (penjelasan), `Tabs` dan `Table` (profil kolom; menjadi kartu di 390 px), `Badge` (jenis, status, peran kolom), `Select` dan `InputGroup` (filter), `AlertDialog` (akhiri sesi), `Alert`, `Empty`, `Pagination`, `Skeleton`. Tidak ada komponen atau dependensi baru.
- `ui-design.md` direvisi sebelum kode layar ditulis.

## 8. Aturan dan user story yang diusulkan

- **BR-18 Profil kolom.** Dihitung `ceteris.dqprofile` dari data kotor saja, dengan versi sendiri. Tidak memuat minimum, maksimum, nilai kategori, atau nilai target. Angka sebaran hanya untuk fitur numerik dengan ≥ 20 nilai terisi dan > 20 nilai unik.
- **BR-66 Penjelasan hasil.** Deterministik dari laporan dan profil yang tersimpan, selalu disertai kalimat kondisi dan label eksperimental, dan tidak menyatakan sebab per kolom atau per baris.
- **BR-67 Katalog.** Menampilkan kondisi terakhir menurut aturan jenisnya masing-masing, tanpa skor gabungan dan tanpa ΔAUC.
- **US1.5** Sebagai anggota tim ML, saya ingin melihat kondisi setiap kolom, agar tahu kolom mana yang diperbaiki atau dikeluarkan lebih dulu.
- **US1.6** Sebagai pembaca laporan, saya ingin tahu mengapa statusnya begitu, agar bisa menjelaskannya kepada tim.
- **US2.3** Sebagai analis, saya ingin mencari semua dataset di satu tempat, agar cepat menemukan data dan orang yang mengunggahnya.
- **US8.6** Sebagai pengguna, saya ingin melihat dan mengakhiri sesi web saya, agar sesi di komputer lain tidak tertinggal.

## 9. Uji, urutan kerja, dan batas

**Uji**

- BR-18: contoh perhitungan sebagai *fixture*; uji properti bahwa nilai kategori, minimum, dan maksimum yang ditanam tidak muncul di profil, respons, atau log; `missing_pct` dan `outlier_pct` konsisten dengan fitur profil v1.
- Profil v1 dan `ScanReport` identik sebelum dan sesudah perubahan pada data uji yang sama (BR-16, AC-12).
- BR-66: setiap `status.reasons` dan `input_warnings` yang dikenal punya penjelasan; urutan stabil; tidak ada kata sebab-akibat di katalog teks.
- BR-67: penggabungan, filter, halaman, scan yang dihapus, dan pengunggah kosong. Latensi p95 dibandingkan dengan target 300 ms (NFR-2).
- Migrasi `0010` maju dan mundur; matriks peran BR-74 mencakup endpoint baru secara otomatis.
- Web: e2e katalog → dataset → profil → penjelasan, viewer, dan sesi; axe di 390 px dan 1280 px.

**Urutan, tiga PR:** (1) profil kolom dan penjelasan, server lalu layar 03; (2) katalog gabungan; (3) sesi web aktif. Phase 24 bertumpu pada PR Phase 23 yang belum di-*merge*.

**Risiko**

- Katalog menghitung ringkasan deret waktu saat diminta, seperti sekarang. Bila target latensi tidak tercapai pada data uji, tabel ringkasan diusulkan terpisah.
- Profil kolom menambah waktu scan. Tambahannya diukur dan dicatat, dengan batas NFR-1 yang berlaku.

**Di luar Phase 24**

- Drift antar-versi dan deteksi PII (Phase 25); penjelasan kausal, SHAP, atau LLM.
- Profil kolom di CLI dan di `ScanReport`.
- Layar kebijakan gate (diusulkan ke Phase 26 bersama notifikasi).
- Mengakhiri sesi milik pengguna lain. Admin tetap bisa menonaktifkan akun.

## 10. Hal yang perlu persetujuan

1. Isi profil kolom, batas 20 nilai, dan risiko kuartil yang tersisa (bagian 3).
2. Penjelasan sebagai endpoint terpisah, sehingga `ScanReport` tetap 1.0 (bagian 4).
3. Penambahan `/v1` (bagian 6) serta BR-18, BR-66, dan BR-67 (bagian 8).
4. Perubahan layar, termasuk alamat `/katalog` dan halaman awal viewer (bagian 7).

## 11. Hasil implementasi (25/12/2026)

Bagian 3 sampai 8 dibangun sesuai usulan. Hal yang tidak tertulis di usulan:

- Butir `top_finding` di penjelasan membawa `observed_or_estimated`, sehingga persen baris yang diestimasi tidak tampil sebagai hasil pengamatan.
- Kolom yang Q1 atau Q3-nya sama dengan nilai terkecil atau terbesar tidak mendapat angka sebaran (`quartile_at_extreme`). Tanpa syarat ini, kolom dengan banyak nilai nol akan membuka nilai minimumnya, padahal P24-2 melarangnya.
- Grup "Deret waktu" di sidebar hilang untuk viewer, karena satu-satunya isinya adalah unggah data.

**Tinjauan independen.** Tidak ada kebocoran nilai kategori atau target, dan tidak ada celah izin yang ditemukan. Yang diperbaiki:

| Temuan | Perbaikan |
| --- | --- |
| Di SQLite, waktu token dikirim tanpa zona, sehingga sesi web yang masih aktif bisa hilang dari daftar | Waktu token dan katalog selalu membawa zona UTC |
| Kuartil bisa sama dengan nilai minimum atau maksimum | Angka sebaran disembunyikan dengan alasannya |
| Pencilan kolom tanggal dihitung di profil v1 tetapi tidak di profil kolom | Persen pencilan tanggal dihitung dengan cara yang sama (AC-1) |
| Pengunggah deret waktu adalah pengunggah terakhir, walau datanya lebih lama daripada yang ditampilkan | Pengunggah diambil dari penilaian dengan tanggal data terbaru |
| Uji filter tingkat dan kesegaran tetap lulus walau filternya rusak | Uji memeriksa hasil persis untuk setiap nilai; kasus dua scan selesai ditambahkan |
| Scan baru yang profilnya gagal dihitung menampilkan "tersedia untuk scan baru" | Teks menyebutkan bahwa profil tidak tersedia untuk scan itu |

**Pengukuran** (data buatan, satu proses di komputer pengembangan)

- Profil kolom untuk 100.000 baris × 100 kolom: 2,55 detik.
- Profil v1 pada empat dataset buatan identik sebelum dan sesudah perubahan.
- `GET /v1/catalog` dengan 1.000 scan dan 101 penilaian: p50 144 ms, p95 273 ms. Batas NFR-2 300 ms, jadi sisanya tipis.

**Pemeriksaan.** 554 uji Python lulus (2 uji lain tidak dipilih konfigurasi bawaan), begitu juga `ruff`, `mypy`, lint, typecheck, dan build web, serta 197 uji e2e termasuk axe di 390 px dan 1280 px. Empat uji e2e lama disesuaikan dengan isi layar yang baru.

**Batas yang diketahui**

- Katalog membaca semua laporan deret waktu pada setiap permintaan, jadi waktunya naik seiring jumlah penilaian. Endpoint lama `GET /v1/source-datasets?limit=50` memakai pembacaan yang sama dan mencapai p95 561 ms pada data pengukuran, di atas batas NFR-2.
- Di SQLite, waktu pada endpoint lama selain token dan katalog masih dikirim tanpa zona, sehingga tampil bergeser menurut zona browser. Postgres diperkirakan tidak terpengaruh, tetapi belum diuji.
- Penggabungan katalog belum diuji di Postgres.
