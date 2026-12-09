# Uji pembaca layar manual (U-5) untuk G8

- **Status:** **belum dijalankan.** Dokumen ini berisi protokol dan lembar hasil kosong. Agent hanya menyusun protokolnya; uji dijalankan dan diisi oleh penguji manusia dengan NVDA.
- **Disusun:** 09/12/2026
- **Gerbang:** G8, "R1 lengkap: … uji pembaca layar selesai" (`product.md` 5.3; `execution-plan.md` Phase 16, deliverable aksesibilitas)
- **Debt:** U-5 ([production-readiness-plan.md](../../production-readiness-plan.md) bagian 2)
- **Kriteria selesai:** semua skenario di bagian 3 dijalankan, setiap temuan diberi prioritas (bagian 4), dan semua temuan **P1** ditutup sebelum G8 diajukan.

## 1. Lingkungan uji

Isi saat uji dijalankan.

| Butir | Nilai |
| --- | --- |
| Tanggal uji (DD/MM/YYYY) | |
| Penguji | |
| Versi NVDA | |
| Peramban dan versi (utama: Firefox atau Chrome terbaru) | |
| Sistem operasi | |
| Commit `main` yang diuji | |
| Mode tema yang diuji | terang · gelap |
| Lebar jendela | desktop ≥ 1280 px; satu putaran di 390 px (zoom peramban 400% atau jendela sempit) |

**Menjalankan instans:** ikuti [development.md](../../development.md) langkah 1–5. Siapkan:

- satu akun uji;
- satu dataset dengan **minimal dua scan selesai** dengan versi model yang sama (layar 04, perbandingan dan G3);
- satu scan yang **ditolak kontrak input** (misalnya CSV tanpa kolom target) untuk layar 02;
- satu scan berstatus `tidak_yakin` bila artefak model memungkinkannya.

**Kebiasaan NVDA yang dipakai:** baca berurutan (panah bawah), daftar elemen (`NVDA+F7`: tautan, heading, landmark), navigasi heading (`H`), landmark (`D`), tabel (`T`, lalu `Ctrl+Alt+panah`), mode fokus dan mode jelajah (`NVDA+Spasi`). Catat apa yang **diucapkan**, bukan apa yang terlihat.

## 2. Pemeriksaan lintas layar

Dijalankan sekali, di layar mana pun setelah masuk.

| # | Pemeriksaan | Rujukan | Hasil (lulus / temuan #) |
| --- | --- | --- | --- |
| X-1 | Tautan "Lewati ke konten" adalah fokus pertama dan memindahkan fokus ke isi utama | `ui-design.md` 7 (W5-A12) | |
| X-2 | Landmark navigasi (sidebar) dan isi utama diumumkan dan bisa dilompati dengan `D` | 3.1 | |
| X-3 | Setiap halaman punya satu heading tingkat 1 yang sama dengan judul `SiteHeader` | 3.1 | |
| X-4 | Tombol ikon saja (pemicu sidebar, aksi di 390 px) diumumkan dengan nama, bukan "tombol" saja | 7 (W5-A10) | |
| X-5 | Menu pengguna (`NavUser`): email, "Tema", dan "Keluar" terbaca dan bisa dipilih dengan papan ketik | 3.1 | |
| X-6 | Galat lintas layar (API tidak tersedia, sesi habis) diumumkan tanpa memindahkan fokus secara mendadak | 3.2; 7 | |
| X-7 | Pada 390 px, sidebar menjadi `Sheet`: membuka, fokus terkunci di dalamnya, `Esc` menutup dan fokus kembali ke pemicu | 3 | |

## 3. Skenario per layar

### 00 Masuk (`/masuk`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 00-1 | Buka halaman, baca berurutan | Merek, judul kartu, label "Email" dan "Kata sandi" sebagai label bidang | |
| 00-2 | Kirim formulir kosong | Galat per bidang diumumkan dan terhubung ke bidangnya (`aria-describedby`) | |
| 00-3 | Kirim kredensial salah | Galat diumumkan lewat wilayah `aria-live`; fokus tidak hilang | |
| 00-4 | Kirim kredensial benar | Status memuat (`aria-busy`) diumumkan atau tidak mengganggu; halaman 01 terbaca dari heading | |
| 00-5 | Buka setelah sesi habis | `Alert` sesi habis diumumkan sebagai status | |

### 01 Unggah (`/`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 01-1 | Fokus ke area unggah | Area tarik-lepas punya nama dan peran yang jelas; cincin fokus terlihat | |
| 01-2 | Pilih berkas lewat papan ketik | Nama berkas lengkap terbaca | |
| 01-3 | Tombol "Mulai scan" sebelum syarat terpenuhi | Diumumkan tidak aktif beserta alasannya (`aria-disabled`) | |
| 01-4 | Pilih berkas yang ditolak (jenis atau ukuran) | Galat diumumkan; input berkas `aria-invalid` dan terhubung ke `Alert` | |
| 01-5 | Unggah berkas sah | `Progress` membacakan nilai teks ("… dari … MB") | |

### 02 Status scan (`/scan/{scan_id}` sebelum `done`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 02-1 | Tunggu tanpa menyentuh papan ketik | Perubahan status (antre → berjalan → selesai) diumumkan lewat `aria-live` tanpa diulang berlebihan | |
| 02-2 | Buka scan yang ditolak kontrak input | Status gagal dan alasannya terbaca sebagai teks, bukan hanya warna atau ikon | |
| 02-3 | Aksi "Hapus scan" | Lihat skenario H (hapus scan) | |

### 03 Laporan (`/scan/{scan_id}` saat `done`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 03-1 | Baca berurutan dari heading 1 | Pita eksperimental terbaca sebelum angka (BR-35) | |
| 03-2 | Kartu ΔAUC | Angka, interval, dan **kalimat kondisi** terbaca bersama (BR-06); status terbaca sebagai teks | |
| 03-3 | Scan `tidak_yakin` (bila ada) | Tidak ada titik estimasi yang dibacakan; alasan (misalnya OOD) terbaca | |
| 03-4 | Grafik G1 | Deskripsi `aria` berbahasa Indonesia terbaca, dan padanan teksnya ada di halaman | |
| 03-5 | `Tabs` "Temuan", "Peringatan input", "Keterangan model" | Peran tab, posisi ("1 dari 3"), dan jumlah peringatan (`sr-only`) terbaca; panah kiri/kanan berpindah tab | |
| 03-6 | Tabel temuan dengan `T` dan `Ctrl+Alt+panah` | Header kolom dibacakan saat berpindah sel; nilai `null` tidak dibacakan sebagai angka | |
| 03-7 | Pertanyaan satu klik "Apakah laporan ini mengubah keputusan" | Setelah dijawab, fokus pindah ke teks terima kasih (`role="status"`) | |
| 03-8 | Tautan ekspor HTML | Nama tautan menjelaskan bahwa ia mengunduh berkas | |
| 03-9 | 390 px: tabel temuan menjadi kartu | Kartu terbaca sebagai daftar dengan heading dan pasangan label–nilai (W5-A9) | |

### 04 Daftar scan dan histori (`/dataset`, `/dataset/{dataset_id}`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 04-1 | Pemilih dataset (`Select`) | Label, nilai terpilih, dan daftar pilihan terbaca; panah berpindah pilihan | |
| 04-2 | Kartu perbandingan dua scan | Kedua scan terbaca dengan tanggal, ΔAUC, interval, dan status masing-masing; kalimat kondisi terbaca sekali; tidak ada kata "membaik" atau "memburuk" | |
| 04-3 | Perbandingan beda versi model | Keterangan bahwa scan tidak dibandingkan (BR-61, BR-62) terbaca sebagai teks | |
| 04-4 | Grafik G3 (tren) | Deskripsi `aria` dan padanan teksnya terbaca; titik `tidak_yakin` diumumkan berbeda dari titik biasa | |
| 04-5 | Tabel scan dengan `T` | Header kolom terbaca; kolom angka dan status terbaca lengkap | |
| 04-6 | Tautan "Buka laporan" atau "Lihat scan" per baris | Nama tautan unik (memuat tanggal atau nama scan), bukan "Buka laporan" berulang tanpa konteks | |
| 04-7 | Dataset tanpa scan | `Empty` "Belum ada scan untuk dataset ini" dan tombol "Scan baru untuk dataset ini" terbaca | |
| 04-8 | Datang dari hapus scan (`?dihapus=1`) | "Scan dihapus." diumumkan sekali sebagai status | |

### 05 Ekspor HTML (berkas unduhan)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 05-1 | Buka berkas `ceteris-<scan_id>.html` di peramban | Heading, pita eksperimental, kartu ΔAUC dengan kalimat kondisi, dan tabel temuan terbaca seperti di 03 | |
| 05-2 | Grafik SVG di berkas | Deskripsi teks grafik terbaca | |

### 06 Token API (`/token`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 06-1 | Tanpa token | `Empty` "Belum ada token API" dan tombol "Buat token" terbaca | |
| 06-2 | "Buat token" | `Dialog` diumumkan dengan judulnya; fokus masuk ke bidang nama; `Esc` menutup | |
| 06-3 | Kirim nama kosong atau tidak sah | Galat per bidang diumumkan | |
| 06-4 | Token dibuat | Peringatan "sekali tampil" terbaca **sebelum** tombol "Salin"; token di `Input` bisa dibaca | |
| 06-5 | "Salin" | Konfirmasi salin diumumkan | |
| 06-6 | "Selesai" | Fokus kembali ke pemicu atau ke daftar; token baru terbaca di tabel | |
| 06-7 | "Cabut" pada baris | `AlertDialog` "Cabut token {name}?" terbaca dengan teks akibatnya; fokus awal di tombol aman | |
| 06-8 | Konfirmasi cabut | "Token {name} dicabut." diumumkan sebagai status | |

### H Hapus scan (dari layar 02 dan 03)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| H-1 | Aksi "Hapus scan" di `SiteHeader` | Nama tombol terbaca, termasuk di 390 px (tombol ikon) | |
| H-2 | `AlertDialog` terbuka | Judul "Hapus scan ini?" dan teks akibatnya terbaca; fokus awal di "Batal" | |
| H-3 | Scan `queued` atau `running` | Kalimat tambahan "Scan yang sedang berjalan dihentikan." terbaca | |
| H-4 | "Batal" | Dialog tertutup dan fokus kembali ke tombol "Hapus scan" | |
| H-5 | Konfirmasi hapus | Pindah ke layar 04 dan skenario 04-8 terjadi | |

## 4. Temuan

Prioritas: **P1** menghalangi tugas atau membuat informasi wajib (status, interval, kalimat kondisi, label eksperimental) tidak terbaca; harus ditutup sebelum G8. **P2** tugas tetap bisa selesai tetapi membingungkan; boleh menjadi *carry-forward* dengan alasan tertulis. **P3** penyempurnaan.

| # | Skenario | Yang terjadi (yang diucapkan NVDA) | Yang diharapkan | Prioritas | Keadaan (terbuka / ditutup di commit …) |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

## 5. Kesimpulan

Isi setelah uji.

- Skenario dijalankan: … dari … ; tidak dijalankan beserta alasannya: …
- Temuan P1: … (semua ditutup: ya / tidak)
- Temuan P2–P3 yang dibawa ke depan: …
- Penguji menyatakan butir "uji pembaca layar selesai" untuk G8: ya / tidak
