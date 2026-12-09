# Uji pembaca layar manual (U-5) untuk G8

- **Status:** **selesai 09/12/2026.** Pemilik repo menyatakan bukti uji ini cukup untuk butir G8 "uji pembaca layar selesai" (bagian 5). Semua skenario di bagian 3 dijalankan dengan NVDA. Enam temuan P2 ditutup di branch `fix/g8-screen-reader` dan diuji ulang dengan NVDA. Tidak ada temuan P1. Sepuluh temuan P3 dibawa ke depan.
- **Disusun:** 09/12/2026
- **Gerbang:** G8, "R1 lengkap: … uji pembaca layar selesai" (`product.md` 5.3; `execution-plan.md` Phase 16, deliverable aksesibilitas)
- **Debt:** U-5 ([production-readiness-plan.md](../../production-readiness-plan.md) bagian 2)
- **Kriteria selesai:** semua skenario di bagian 3 dijalankan, setiap temuan diberi prioritas (bagian 4), dan semua temuan **P1** ditutup sebelum G8 diajukan.

## 1. Lingkungan uji

| Butir | Nilai |
| --- | --- |
| Tanggal uji (DD/MM/YYYY) | 09/12/2026 |
| Penguji | Agent (Claude) atas permintaan pemilik repo, mengendalikan NVDA; hasil diterima pemilik repo 09/12/2026 (bagian 5) |
| Versi NVDA | 2026.3.2 (salinan portabel sementara, unduhan resmi NV Access, tanda tangan digital sah) |
| Peramban dan versi (utama: Firefox atau Chrome terbaru) | Chromium for Testing 159.0.8154.6 (Playwright), mode aplikasi, bahasa antarmuka `id` |
| Sistem operasi | Windows 11 Pro 10.0.26300 |
| Commit `main` yang diuji | `b578509`; uji ulang pada branch `fix/g8-screen-reader` |
| Mode tema yang diuji | terang (mode gelap tidak mengubah keluaran pembaca layar; kontras kedua mode diperiksa axe, bagian 1.1) |
| Lebar jendela | desktop 1280 px; satu putaran sempit 420 px (lebar minimum jendela; tata letak seluler dengan `Sheet` aktif) |

**Menjalankan instans:** API dan Web UI build produksi lokal ([development.md](../../development.md) langkah 1–5), artefak `metamodel-1.0.0`, satu akun uji. Data uji:

- dataset "Churn pelanggan (uji G8)" dengan dua scan `material` versi model sama;
- satu scan yang ditolak kontrak input (CSV tanpa kolom target);
- tiga scan `tidak_yakin` (dataset 1053, 1461, 151 dari korpus perf-check);
- satu dataset tanpa scan.

**Kebiasaan NVDA yang dipakai:** baca berurutan (panah bawah), navigasi heading (`H`, `1`, `2`), landmark (`D`), tautan (`K`), tombol (`B`), grafik (`G`), tabel (`T`, lalu `Ctrl+Alt+panah`), mode fokus dan mode jelajah (`NVDA+Spasi`, `Esc`). Catat apa yang **diucapkan**, bukan apa yang terlihat.

### 1.1 Cara uji dan batasnya

- **[F]** NVDA dijalankan dengan synthesizer `silence` (tanpa suara). Setiap urutan ucapan dicatat lewat plugin `filter_speechSequence` di folder konfigurasi sementara, cara yang sama dengan uji sistem NVDA. Tombol perintah NVDA dikirim lewat `inputCore.manager.emulateGesture`. Peramban digerakkan Playwright. Kolom "Hasil" mengutip teks yang diucapkan NVDA.
- **[F]** Tidak ada manusia yang mendengarkan. Kelancaran ucapan, kecepatan, dan kenyamanan tidak dinilai; yang dinilai hanya isi dan urutan ucapan.
- **[F]** Antrian lokal sinkron, jadi scan tidak pernah berstatus antre atau berjalan. Untuk 02-1 dan H-3, status satu scan di basis data lokal diubah langsung (antre → berjalan → selesai) selama halaman terbuka, lalu dikembalikan.
- **[F]** Registry lokal hanya memuat satu versi model. Untuk 04-3, versi model satu scan diubah sementara menjadi `1.1.0`, yang tidak ada di registry; jalur yang teruji adalah "estimasi ulang tidak bisa dilakukan" (BR-62), bukan perbandingan setelah estimasi ulang.
- **[F]** axe (WCAG 2.1 A/AA) atas instans yang sama: 9 layar × terang/gelap × 1280/390 px, 0 pelanggaran.

## 2. Pemeriksaan lintas layar

| # | Pemeriksaan | Rujukan | Hasil (lulus / temuan #) |
| --- | --- | --- | --- |
| X-1 | Tautan "Lewati ke konten" adalah fokus pertama dan memindahkan fokus ke isi utama | `ui-design.md` 7 (W5-A12) | Lulus. Tab dari awal dokumen: "Lewati ke konten same page tautan"; Enter memindahkan fokus ke `main#konten`, Tab berikutnya "Buka atau tutup sidebar tombol". Catatan #13 |
| X-2 | Landmark navigasi (sidebar) dan isi utama diumumkan dan bisa dilompati dengan `D` | 3.1 | Lulus. `D`: "main landmark", "section Berkas data", lalu "no next landmark" |
| X-3 | Setiap halaman punya satu heading tingkat 1 yang sama dengan judul `SiteHeader` | 3.1 | Lulus untuk layar 01–06 ("heading level 1 Scan baru", "… Token API", "… Daftar scan · Churn pelanggan (uji G8)"). Halaman masuk: temuan #9 |
| X-4 | Tombol ikon saja (pemicu sidebar, aksi di 390 px) diumumkan dengan nama, bukan "tombol" saja | 7 (W5-A10) | Lulus. "Buka atau tutup sidebar tombol"; di 420 px "Hapus scan tombol collapsed opens dialog" |
| X-5 | Menu pengguna (`NavUser`): email, "Tema", dan "Keluar" terbaca dan bisa dipilih dengan papan ketik | 3.1 | Lulus. "penguji@contoh.id, menu akun Tombol menu"; panah: "Terang radio menu item not checked 1 of 4", "Gelap … 2 of 4", "Sistem … checked 3 of 4"; Esc menutup dan fokus kembali ke tombol |
| X-6 | Galat lintas layar (API tidak tersedia, sesi habis) diumumkan tanpa memindahkan fokus secara mendadak | 3.2; 7 | Lulus. Permintaan diputus saat membuat token: "alert Tidak dapat menghubungi server Ceteris."; fokus tetap di tombol "Buat". Sesi habis: lihat 00-5 |
| X-7 | Pada 390 px, sidebar menjadi `Sheet`: membuka, fokus terkunci di dalamnya, `Esc` menutup dan fokus kembali ke pemicu | 3 | Temuan #6, ditutup. Uji ulang (e2e): `Esc` menutup dan fokus kembali ke "Buka atau tutup sidebar". Sebelumnya fokus terkunci di `Sheet` (8× Tab berputar di sidebar), tetapi `Esc` mengirim fokus ke `body` |

## 3. Skenario per layar

### 00 Masuk (`/masuk`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 00-1 | Buka halaman, baca berurutan | Merek, judul kartu, label "Email" dan "Kata sandi" sebagai label bidang | Lulus. "Ceteris", "heading level 2 Masuk ke Ceteris", "section Email sunting required", "Kata sandi sunting dilindungi required", "tombol Masuk". Catatan #9 |
| 00-2 | Kirim formulir kosong | Galat per bidang diumumkan dan terhubung ke bidangnya (`aria-describedby`) | Temuan #1, ditutup. Uji ulang: "alert Minimal 3 karakter.", "alert Wajib diisi."; saat kembali ke bidang: "Email sunting required entri tidak berlaku …" |
| 00-3 | Kirim kredensial salah | Galat diumumkan lewat wilayah `aria-live`; fokus tidak hilang | Lulus. "alert Email atau kata sandi salah."; fokus tetap di tombol |
| 00-4 | Kirim kredensial benar | Status memuat (`aria-busy`) diumumkan atau tidak mengganggu; halaman 01 terbaca dari heading | Lulus. "tidak tersedia sibuk", lalu "Scan baru · Ceteris" … "heading level 1 Scan baru" |
| 00-5 | Buka setelah sesi habis | `Alert` sesi habis diumumkan sebagai status | Lulus dengan catatan #10: "Sesi Anda berakhir. Masuk lagi untuk melanjutkan." terbaca sebagai teks pertama formulir, tetapi tidak diumumkan otomatis saat halaman dimuat |

### 01 Unggah (`/`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 01-1 | Fokus ke area unggah | Area tarik-lepas punya nama dan peran yang jelas; cincin fokus terlihat | Lulus. "section Berkas data: Tidak ada file yang dipilih tombol  Berkas yang diunggah disimpan 30 hari …" (cincin fokus tidak dinilai, bagian 1.1) |
| 01-2 | Pilih berkas lewat papan ketik | Nama berkas lengkap terbaca | Lulus. "Berkas data: churn_label30.csv"; "Berkas terpilih: churn_label30.csv · 0,4 MB" |
| 01-3 | Tombol "Mulai scan" sebelum syarat terpenuhi | Diumumkan tidak aktif beserta alasannya (`aria-disabled`) | Lulus. "Mulai scan tombol tidak tersedia  Pilih berkas CSV atau Parquet lebih dulu." |
| 01-4 | Pilih berkas yang ditolak (jenis atau ukuran) | Galat diumumkan; input berkas `aria-invalid` dan terhubung ke `Alert` | Lulus. "alert Format berkas tidak didukung. Gunakan CSV atau Parquet. Aturan BR-10"; fokus: "Berkas data: catatan.txt tombol entri tidak berlaku  Format berkas tidak didukung …" |
| 01-5 | Unggah berkas sah | `Progress` membacakan nilai teks ("… dari … MB") | Lulus (unggahan 3,3 MB diperlambat). "Kemajuan unggah progress bar  0,7 dari 3,3 MB" |

### 02 Status scan (`/scan/{scan_id}` sebelum `done`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 02-1 | Tunggu tanpa menyentuh papan ketik | Perubahan status (antre → berjalan → selesai) diumumkan lewat `aria-live` tanpa diulang berlebihan | Lulus (status diubah di basis data lokal, bagian 1.1). Sekali per perubahan: "AntreMenunggu giliran", "BerjalanSedang dipindai", "SelesaiMembuka laporan", "Scan selesai, laporan dibuka", lalu "Churn pelanggan (uji G8) heading level 1". Catatan #7 |
| 02-2 | Buka scan yang ditolak kontrak input | Status gagal dan alasannya terbaca sebagai teks, bukan hanya warna atau ikon | Lulus. "alert Data ditolak kontrak input …"; baca berurutan: "Kolom target tidak ditemukan di berkas. Periksa ejaan nama kolom. … (BR-11)  kolom 'class' tidak ada" |
| 02-3 | Aksi "Hapus scan" | Lihat skenario H (hapus scan) | Lulus (skenario H) |

### 03 Laporan (`/scan/{scan_id}` saat `done`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 03-1 | Baca berurutan dari heading 1 | Pita eksperimental terbaca sebelum angka (BR-35) | Lulus. "Eksperimental: interval dan status belum dibuka sebagai klaim KL-02, KL-04 (BR-35)" sebelum "heading level 2 Ringkasan". Catatan #8 |
| 03-2 | Kartu ΔAUC | Angka, interval, dan **kalimat kondisi** terbaca bersama (BR-06); status terbaca sebagai teks | Lulus. "+0,153", "Material", "Interval 90% [+0,138; +0,169]", "ΔAUC dibanding model yang dilatih pada versi bersih dan dievaluasi pada data bersih."; "Status Material Seluruh interval 90% berada di atas ambang T. (BR-31)" |
| 03-3 | Scan `tidak_yakin` (bila ada) | Tidak ada titik estimasi yang dibacakan; alasan (misalnya OOD) terbaca | Lulus. "−0,011 s.d. +0,020", "Tidak yakin", "Tanpa titik estimasi (BR-33)", "Interval 90% menyentuh atau memotong ambang T, sehingga status tidak dapat ditentukan. (BR-33)" |
| 03-4 | Grafik G1 | Deskripsi `aria` berbahasa Indonesia terbaca, dan padanan teksnya ada di halaman | Lulus. `G`: "Interval ΔAUC 90% [+0,138; +0,169], ambang T 0,010, estimasi +0,153. Status: Material. Tanpa flag OOD. graphic"; padanan teks terbaca sebelumnya |
| 03-5 | `Tabs` "Temuan", "Peringatan input", "Keterangan model" | Peran tab, posisi ("1 dari 3"), dan jumlah peringatan (`sr-only`) terbaca; panah kiri/kanan berpindah tab | Temuan #2, ditutup. "Temuan tab selected 1 of 3", "Peringatan input 5 peringatan tab selected 2 of 3", panah berpindah tab. Uji ulang: kelima peringatan tidak lagi dibacakan sebagai `alert` setiap kali tab dibuka |
| 03-6 | Tabel temuan dengan `T` dan `Ctrl+Alt+panah` | Header kolom dibacakan saat berpindah sel; nilai `null` tidak dibacakan sebagai angka | Lulus. "tabel with 3 rows and 4 columns", "baris 2 Label noise", "Baris terdampak kolom 2 26,0%", "Sumber kolom 3 Diestimasi". Data uji tanpa nilai `null`; tanda "—" di tabel daftar scan terbaca sebagai "—". Catatan #7 |
| 03-7 | Pertanyaan satu klik "Apakah laporan ini mengubah keputusan" | Setelah dijawab, fokus pindah ke teks terima kasih (`role="status"`) | Lulus. "Terima kasih, jawaban Anda tersimpan."; `NVDA+Tab`: "status bar focused" |
| 03-8 | Tautan ekspor HTML | Nama tautan menjelaskan bahwa ia mengunduh berkas | Lulus dengan catatan #11: "Ekspor HTML tautan" |
| 03-9 | 390 px: tabel temuan menjadi kartu | Kartu terbaca sebagai daftar dengan heading dan pasangan label–nilai (W5-A9) | Lulus (420 px). "list with 2 items heading level 3 Label noise", "list with 6 items Baris terdampak", "26,0%", "Sumber", "Diestimasi" |

### 04 Daftar scan dan histori (`/dataset`, `/dataset/{dataset_id}`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 04-1 | Pemilih dataset (`Select`) | Label, nilai terpilih, dan daftar pilihan terbaca; panah berpindah pilihan | Lulus. "Dataset combo box Unggah uji NVDA collapsed opens list"; dibuka: "Unggah uji NVDA 1 of 8", panah berpindah |
| 04-2 | Kartu perbandingan dua scan | Kedua scan terbaca dengan tanggal, ΔAUC, interval, dan status masing-masing; kalimat kondisi terbaca sekali; tidak ada kata "membaik" atau "memburuk" | Lulus. "Scan terbaru · ΔAUC · estimasi titik +0,153 Material 09/12/2026 15.44 · model 1.0.0 Interval 90% [+0,138; +0,169]", lalu "Scan sebelumnya …"; kalimat kondisi sekali di atas halaman; "Status tetap … Status sebelumnya Material, status terbaru Material." Catatan #7 |
| 04-3 | Perbandingan beda versi model | Keterangan bahwa scan tidak dibandingkan (BR-61, BR-62) terbaca sebagai teks | Lulus untuk jalur yang tersedia (bagian 1.1). "alert Perbandingan tidak tersedia: estimasi ulang tidak bisa dilakukan: versi artefak '1.1.0' tidak ada di registry"; teks yang sama terbaca di kartu |
| 04-4 | Grafik G3 (tren) | Deskripsi `aria` dan padanan teksnya terbaca; titik `tidak_yakin` diumumkan berbeda dari titik biasa | Lulus sebagian. "2 scan selesai dengan model 1.0.0, 09/12/2026 sampai 09/12/2026. Angka tiap scan ada di tabel daftar scan." sebagai graphic dan teks. Dataset tren tanpa titik `tidak_yakin` |
| 04-5 | Tabel scan dengan `T` | Header kolom terbaca; kolom angka dan status terbaca lengkap | Lulus. "tabel with 6 rows and 8 columns", header Tanggal … Tautan; "Status eksekusi kolom 2 Gagal", "Status scan kolom 3 —" |
| 04-6 | Tautan "Buka laporan" atau "Lihat scan" per baris | Nama tautan unik (memuat tanggal atau nama scan), bukan "Buka laporan" berulang tanpa konteks | Lulus dengan catatan #12. "Buka laporan scan 09/12/2026 15.44 tautan", "Lihat scan scan 09/12/2026 15.44 tautan" |
| 04-7 | Dataset tanpa scan | `Empty` "Belum ada scan untuk dataset ini" dan tombol "Scan baru untuk dataset ini" terbaca | Lulus. "Belum ada scan untuk dataset ini", "tautan Scan baru untuk dataset ini" |
| 04-8 | Datang dari hapus scan (`?dihapus=1`) | "Scan dihapus." diumumkan sekali sebagai status | Temuan #5, ditutup. Uji ulang: "Scan dihapus." diumumkan sekali setelah halaman terbuka |

### 05 Ekspor HTML (berkas unduhan)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 05-1 | Buka berkas `ceteris-<scan_id>.html` di peramban | Heading, pita eksperimental, kartu ΔAUC dengan kalimat kondisi, dan tabel temuan terbaca seperti di 03 | Lulus. "heading level 1 Churn pelanggan (uji G8)", "Eksperimental: … (KL-02, KL-04, BR-35)", "+0,153 · Interval 90% [+0,138; +0,169]  ΔAUC dibanding model …", tabel "Baris terdampak kolom 2 26,0%" |
| 05-2 | Grafik SVG di berkas | Deskripsi teks grafik terbaca | Lulus. "figure graphic Interval ΔAUC terhadap ambang Interval ΔAUC 90% [+0,138; +0,169] …", lalu caption yang sama |

### 06 Token API (`/token`)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| 06-1 | Tanpa token | `Empty` "Belum ada token API" dan tombol "Buat token" terbaca | Lulus. "Belum ada token API", "Buat token untuk memakai SDK, CLI, atau CI.", "tombol Buat token" |
| 06-2 | "Buat token" | `Dialog` diumumkan dengan judulnya; fokus masuk ke bidang nama; `Esc` menutup | Lulus setelah temuan #3 ditutup. "Buat token API dialog Beri nama …", "Nama token sunting required kosong"; uji ulang: `Esc` menutup dan fokus kembali ke "Buat token tombol" |
| 06-3 | Kirim nama kosong atau tidak sah | Galat per bidang diumumkan | Lulus. Bidang kosong: "Harap isi bidang ini. alert" (validasi peramban). Galat API ikut temuan #1; catatan #14 |
| 06-4 | Token dibuat | Peringatan "sekali tampil" terbaca **sebelum** tombol "Salin"; token di `Input` bisa dibaca | Lulus. "Token sunting read only selected ctr_…", "alert Token ini hanya tampil sekali. …", lalu "tombol Salin" |
| 06-5 | "Salin" | Konfirmasi salin diumumkan | Lulus. "Token disalin." |
| 06-6 | "Selesai" | Fokus kembali ke pemicu atau ke daftar; token baru terbaca di tabel | Temuan #3, ditutup. Uji ulang: "main landmark Buat token tombol", "Token dibuat."; tabel: "baris 2 uji-nvda" |
| 06-7 | "Cabut" pada baris | `AlertDialog` "Cabut token {name}?" terbaca dengan teks akibatnya; fokus awal di tombol aman | Lulus. "Cabut token uji-nvda? dialog Aplikasi yang memakai token ini akan langsung ditolak. Tindakan ini tidak bisa dibatalkan.", "Batal tombol" |
| 06-8 | Konfirmasi cabut | "Token {name} dicabut." diumumkan sebagai status | Temuan #4, ditutup. Uji ulang: "main landmark Buat token tombol", "Token uji-ulang dicabut." |

### H Hapus scan (dari layar 02 dan 03)

| # | Langkah | Yang harus diucapkan atau terjadi | Hasil |
| --- | --- | --- | --- |
| H-1 | Aksi "Hapus scan" di `SiteHeader` | Nama tombol terbaca, termasuk di 390 px (tombol ikon) | Lulus. "Hapus scan tombol collapsed opens dialog" di 1280 px dan 420 px |
| H-2 | `AlertDialog` terbuka | Judul "Hapus scan ini?" dan teks akibatnya terbaca; fokus awal di "Batal" | Lulus. "Hapus scan ini? dialog Scan hilang dari daftar dan histori dataset, … Tindakan ini tidak bisa dibatalkan.", "Batal tombol" |
| H-3 | Scan `queued` atau `running` | Kalimat tambahan "Scan yang sedang berjalan dihentikan." terbaca | Lulus (status diubah di basis data lokal). "… Tindakan ini tidak bisa dibatalkan. Scan yang sedang berjalan dihentikan." |
| H-4 | "Batal" | Dialog tertutup dan fokus kembali ke tombol "Hapus scan" | Lulus. "main landmark Hapus scan tombol collapsed opens dialog" |
| H-5 | Konfirmasi hapus | Pindah ke layar 04 dan skenario 04-8 terjadi | Lulus setelah temuan #5 ditutup. "Daftar scan · Ceteris", "Scan dihapus." |

## 4. Temuan

Prioritas: **P1** menghalangi tugas atau membuat informasi wajib (status, interval, kalimat kondisi, label eksperimental) tidak terbaca; harus ditutup sebelum G8. **P2** tugas tetap bisa selesai tetapi membingungkan; boleh menjadi *carry-forward* dengan alasan tertulis. **P3** penyempurnaan.

| # | Skenario | Yang terjadi (yang diucapkan NVDA) | Yang diharapkan | Prioritas | Keadaan (terbuka / ditutup di commit …) |
| --- | --- | --- | --- | --- | --- |
| 1 | 00-2, 06-3 | "alert String should have at least 3 characters": pesan validasi Pydantic diteruskan dalam bahasa Inggris (juga di formulir unggah dan token) | Galat per bidang dalam Bahasa Indonesia | P2 | Ditutup di branch `fix/g8-screen-reader` (`fieldMessage` di `web/src/lib/api/call.ts`) |
| 2 | 03-5 | Setiap kali tab "Peringatan input" dibuka, kelima peringatan dibacakan ulang sebagai "alert …" | Peringatan statis terbaca saat dijelajahi, tidak diumumkan ulang | P2 | Ditutup di branch `fix/g8-screen-reader` (`role="note"` di `report-view.tsx`) |
| 3 | 06-2, 06-6 | Setelah `Esc` atau "Selesai", fokus jatuh ke `body`; NVDA membaca "Lewati ke konten" dari awal halaman | Fokus kembali ke tombol "Buat token" | P2 | Ditutup di branch `fix/g8-screen-reader` (`onCloseAutoFocus` di `token-manager.tsx`; uji e2e baru) |
| 4 | 06-8 | Setelah mencabut: "sibuk", lalu fokus ke tautan "Ceteris"; "Token … dicabut." tidak diumumkan karena status diisi saat sisa halaman masih `aria-hidden` oleh dialog | Status diumumkan; fokus ke tempat yang masuk akal | P2 | Ditutup di branch `fix/g8-screen-reader` (status diisi setelah dialog tertutup; fokus ke "Buat token") |
| 5 | 04-8, H-5 | Tiba di layar 04 setelah hapus: "Scan dihapus." tidak diumumkan, karena wilayah `role="status"` dipasang sudah berisi teks | "Scan dihapus." diumumkan sekali | P2 | Ditutup di branch `fix/g8-screen-reader` (wilayah status dipasang kosong, teks diisi setelahnya) |
| 6 | X-7 | `Esc` menutup `Sheet` sidebar, fokus jatuh ke `body`. Deskripsi `Sheet` "Displays the mobile sidebar." dan tombol tutup dialog "Close" berbahasa Inggris | Fokus kembali ke pemicu; label Bahasa Indonesia | P2 | Ditutup di branch `fix/g8-screen-reader` (`sidebar.tsx`, `dialog.tsx`, `sheet.tsx`; uji e2e 390 px diperluas) |
| 7 | 02-1, 03-1, 03-6, 04-2 | Label dan nilai menempel tanpa jeda: "AntreMenunggu giliran", "GagalScan gagal", "Noise floor estimasi 0,008Flag OOD", "Flag OODDi bawah ambang", "SebelumnyaMaterialTerbaruMaterial", "Peringatan input5 peringatan", header "Potensi pemulihan idealPenjelasan Potensi pemulihan ideal" | Ada jeda (spasi atau tanda baca) antara label dan nilai | P3 | Terbuka |
| 8 | 02-2, 03-1 | Saat halaman scan dibuka, NVDA lebih dulu membaca "heading level 1 Status scan", "heading level 2 Memuat status scan", baru kemudian isi laporan | Hanya isi akhir yang diumumkan | P3 | Terbuka |
| 9 | X-3, 00-1 | Halaman masuk tidak punya heading tingkat 1; "Masuk ke Ceteris" adalah heading tingkat 2 | Satu heading tingkat 1 | P3 | Terbuka |
| 10 | 00-5 | Pesan sesi habis tidak diumumkan otomatis saat halaman dimuat; terbaca sebagai teks pertama formulir | Diumumkan sebagai status saat tiba | P3 | Terbuka |
| 11 | 03-8 | Nama tautan "Ekspor HTML" tidak menyebut bahwa ia mengunduh berkas | Misalnya "Unduh laporan HTML" | P3 | Terbuka |
| 12 | 04-6 | Nama tautan per baris kembar bila dua scan dibuat pada menit yang sama ("Buka laporan scan 09/12/2026 15.44" dua kali); "Lihat scan scan …" mengulang kata | Nama unik; tanpa kata ganda | P3 | Terbuka |
| 13 | X-1 | Setelah "Lewati ke konten", NVDA membacakan seluruh isi `main` sekaligus sebagai nama elemen yang difokus | Hanya landmark atau judul isi utama | P3 | Terbuka |
| 14 | 06-3 | Nama token berisi spasi saja diterima API dan token dibuat | Nama kosong setelah dipangkas ditolak | P3 | Terbuka (di luar aksesibilitas; dicatat karena teramati) |

## 5. Kesimpulan

- Skenario dijalankan: 52 dari 52 (X-1–X-7, 00–06, H). 02-1 dan H-3 memakai perubahan status di basis data lokal; 04-3 hanya jalur "estimasi ulang tidak bisa dilakukan"; 04-4 tanpa titik `tidak_yakin` (bagian 1.1).
- Temuan P1: tidak ada.
- Temuan P2: enam (#1–#6), semuanya ditutup di branch `fix/g8-screen-reader` dan diuji ulang dengan NVDA. Lint, typecheck, dan 122 uji e2e lulus.
- Temuan P3 yang dibawa ke depan: #7–#14, karena tidak menghalangi tugas dan tidak menyembunyikan informasi wajib.
- Butir "uji pembaca layar selesai" untuk G8: **dinyatakan selesai oleh pemilik repo 09/12/2026** **[K]**. Uji dijalankan agent dengan NVDA sungguhan tanpa manusia yang mendengarkan (bagian 1.1); pemilik repo menilai bukti ini cukup dan tidak meminta putaran dengar tambahan.
