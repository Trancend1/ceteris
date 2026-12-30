# Usulan Phase 26: tindak lanjut temuan dan konsolidasi

- **Status:** **[K]** disetujui pemilik repo 29/12/2026 (kelima butir bagian 11).
- **Fitur:** F-L26 siklus hidup temuan, F-L27 notifikasi (dipersempit, lihat P26-3), dan layar kebijakan gate (F-L06).
- **Dasar:** `docs/execution-plan.md` Phase 26 dan G12; ADR 0034 A2.2, A2.3, B-11, B-12; ADR 0023 W-2.
- **Tidak termasuk:** aturan data buatan pengguna. ADR 0034 menempatkannya tetap di F-L13 (R3).

## 1. Keputusan pemilik repo (29/12/2026)

| # | Hal | Keputusan |
| --- | --- | --- |
| P26-1 | Lingkup tindak lanjut | Melekat ke dataset, bukan ke setiap scan |
| P26-2 | Status | Enam: terbuka, dikerjakan, dilaporkan ke sumber, diterima apa adanya, selesai, alarm palsu |
| P26-3 | Notifikasi | Hanya di aplikasi. Tidak ada kiriman keluar selain webhook gate yang sudah ada (US3.3) |
| P26-4 | Layar kebijakan gate | Ikut dibangun |

**Koreksi dasar P26-1.** Pertanyaannya menyebut laporan dihapus setelah 30 hari. Itu keliru: yang dihapus hanya snapshot data (ADR 0029 KP-8), sedangkan laporan tetap tersimpan. Alasan yang tetap berlaku adalah temuan yang sama muncul lagi di scan berikutnya.

**Akibat P26-3.** Rencana Phase 26 menyebut notifikasi memakai kanal Phase 22 dengan event untuk drift, PII, dan penugasan. Itu tidak dibangun. Slack, email, sistem tiket, dan event drift serta PII dicatat sebagai R3+ di daftar set fitur beku (bagian 8).

## 2. Keadaan sekarang **[F]**

- Temuan scan disimpan per scan di tabel `finding`, satu per jenis (`missing`, `duplicate_exact`, `duplicate_conflict`, `outlier`, `label_noise`). Tidak ada status atau penanggung jawab.
- Temuan deret waktu hanya ada di dalam JSON `assessment.report`.
- `GET /v1/users` khusus admin, sehingga editor belum punya cara memilih penanggung jawab.
- Kebijakan gate hanya bisa diatur lewat `PUT /v1/datasets/{id}/gate-policy`.
- KPI A2.2 dan A2.3 belum bisa dihitung.

## 3. Siklus hidup temuan (F-L26)

### 3.1 Satu tindak lanjut

| Sumber | Dikenali dari | Yang mendapat tindak lanjut |
| --- | --- | --- |
| Scan | Dataset + jenis temuan | Semua temuan di laporan |
| Deret waktu | Dataset sumber + kunci seri + jenis + periode | Temuan di 8 periode terakhir (jendela BR-95) |
| Deret waktu, terlambat | Dataset sumber + kunci seri + `stale` | Seri berstatus `terlambat` |

- Temuan deret waktu yang lebih lama tetap tampil di laporan, tetapi tidak menjadi tugas. Tanpa batas ini, unggahan pertama bisa membuka banyak tugas untuk kejadian lama.
- Dugaan kebocoran target, tanda PII, perubahan kolom, dan sinyal Terusan bukan temuan dan tidak mendapat tindak lanjut.
- Baris dibuat atau diperbarui worker di transaksi yang sama dengan penyimpanan laporan.

### 3.2 Status

| Kode | Label | Arti |
| --- | --- | --- |
| `open` | Terbuka | Belum ditangani |
| `in_progress` | Dikerjakan | Sedang ditangani |
| `reported` | Dilaporkan ke sumber | Pengelola sumber sudah diberi tahu di luar Ceteris (ADR 0023 W-2) |
| `accepted` | Diterima apa adanya | Benar, tetapi tidak akan diperbaiki |
| `resolved` | Selesai | Sudah ditangani |
| `false_alarm` | Alarm palsu | Temuan tidak benar |

- Pengguna boleh berpindah dari status mana pun ke status mana pun; riwayatnya tersimpan.
- Status tidak mengubah ΔAUC, status scan, urutan temuan, gate, atau trust signal.

### 3.3 Saat scan atau penilaian baru selesai

| Keadaan | Akibat |
| --- | --- |
| Temuan baru | Dibuat dengan status `open` |
| Temuan `resolved` muncul lagi | Kembali ke `open` dengan tanda "Muncul lagi"; penanggung jawab tetap |
| Status lain, muncul lagi | Status tetap; hanya waktu terakhir terlihat yang berubah |
| Temuan tidak ada di hasil terbaru | Status tetap, dengan keterangan "Tidak muncul di hasil terbaru". Tidak ditutup otomatis |

- Hasil yang unggahannya lebih lama dari yang terakhir diproses tidak mengubah apa pun, walau selesai belakangan.
- "Muncul lagi" berarti jenis temuannya ada di hasil baru. Itu bukan bukti bahwa baris yang sama bermasalah lagi.
- Temuan `accepted` tidak dibuka lagi walau porsinya membesar. Porsi terbaru tetap tampil di sampingnya.

### 3.4 Penanggung jawab, catatan, dan riwayat

- Penanggung jawab adalah satu akun aktif berperan editor atau admin, atau kosong. Bila akunnya dinonaktifkan atau menjadi viewer, tugasnya tetap tercatat atas nama itu dengan keterangan, dan tidak dipindahkan otomatis.
- Catatan paling panjang 500 karakter dan opsional. Setiap perubahan menambah satu baris riwayat: waktu, pelaku, status dan penanggung jawab sebelum dan sesudah, serta catatannya. Riwayat tidak bisa diubah atau dihapus lewat Ceteris.
- Catatan adalah teks bebas, jadi isian di layar mengingatkan agar tidak menempelkan data mentah atau data pribadi. Isi catatan tidak masuk audit log atau log.
- Audit log mendapat `followup.update` berisi status dan ID penanggung jawab sebelum dan sesudah (BR-75).
- Dua orang yang mengubah tugas yang sama: perubahan kedua ditolak dengan `409` dan layar memuat keadaan terbaru.

### 3.5 Data yang sudah ada

Migrasi membuat tindak lanjut `open` hanya dari scan selesai terbaru dan penilaian selesai terbaru setiap dataset.

## 4. Pemberitahuan di aplikasi (F-L27)

- Menu sidebar "Tindak lanjut" menampilkan jumlah tugas `open` dan `in_progress` milik pengguna.
- Layar tindak lanjut menandai tugas yang muncul lagi.
- Tidak ada pusat notifikasi dan tidak ada status sudah dibaca. Jumlah itu berubah bila tugasnya berubah.

## 5. Ukuran (ADR 0034 A2)

Dihitung `python -m ceteris_server.kpi`, hanya dari temuan deret waktu sesuai definisi A2, dan dilaporkan terpisah untuk temuan scan:

- **Ditindaklanjuti** = (`reported` + `accepted` + `resolved` + `false_alarm`) / semua tindak lanjut.
- **Ketepatan** = 1 − `false_alarm` / (`reported` + `accepted` + `resolved` + `false_alarm`).

Ukuran memakai status saat ini. Persentase ketepatan **tidak tampil di UI**, karena KT-02 belum dibuka di register klaim.

## 6. Kontrak API dan penyimpanan

| Endpoint | Peran | Isi |
| --- | --- | --- |
| `GET /v1/followups` | Viewer | Filter sumber, dataset, jenis, status, penanggung jawab (`me`, `none`, atau ID), dan `scan_id`; berhalaman, dengan jumlah total |
| `GET /v1/followups/{id}` | Viewer | Satu tindak lanjut beserta riwayat dan catatannya |
| `PATCH /v1/followups/{id}` | Editor | `status`, `assignee_id`, `note`, dan `version` yang terakhir dibaca |
| `GET /v1/followups/assignees` | Editor | ID dan email akun yang bisa ditugasi |

- **Migrasi `0011`:** tabel `followup` dan `followup_event`. `ScanReport` 1.0 dan `AssessmentReport` 1.2 tidak berubah. Tanpa dependensi baru.
- Semua akun, termasuk viewer, melihat penanggung jawab dan catatan. Ini mengikuti ADR 0028 D-4 dan P24-4.

## 7. Layar

| Layar | Perubahan |
| --- | --- |
| **12 Tindak lanjut** (baru, `/tindak-lanjut`) | Daftar tugas dengan filter yang tersimpan di alamat halaman. Bawaannya semua tugas `open` dan `in_progress`; pilihan "Ditugaskan ke saya". Panel samping berisi rincian, formulir perubahan, dan riwayat |
| 03 Laporan | Kolom "Tindak lanjut" di tabel temuan, membuka panel yang sama. Tidak ikut di ekspor HTML |
| 08 Penilaian dataset | Status tindak lanjut di samping temuan yang menjadi tugas |
| **13 Kebijakan gate** (baru, dari layar 04) | Ambang, perlakuan scan ditolak, URL webhook, dan keputusan yang dikirim. Rahasia webhook tampil sekali dengan tombol salin. Viewer hanya membaca. Layar menyebut bahwa `material` masih memberi warn, bukan block (BR-51) |

- **Komponen shadcn/ui:** `Table` (kartu di 390 px), `Badge` (status), `Select` (filter dan status), `Sheet` (rincian tanpa meninggalkan daftar), `Textarea` (catatan), `Input`, `RadioGroup`, `Checkbox`, `Alert`, `Empty`, `Skeleton`. Yang belum terpasang diambil lewat CLI shadcn. Tidak ada grafik baru.
- `ui-design.md` direvisi sebelum kode layar ditulis.

## 8. Konsolidasi untuk G12

1. Tabel set fitur: setiap fitur Sprint F–I dengan ID, BR dan ujinya, layar, dan baris register klaim. Celah ditutup atau dicatat sebagai R3+.
2. Tinjauan alur katalog → dataset → scan → temuan → tindak lanjut, dan tinjauan Critic, masing-masing oleh agen terpisah dari pembuatnya. Hasilnya dicatat di dokumen ini.
3. Daftar set fitur beku diajukan di G12. **G12 tetap Anda yang memutuskan**, dan G10 serta G11 juga masih menunggu keputusan Anda.

## 9. Aturan dan user story yang diusulkan

- **BR-57 Siklus hidup temuan:** bagian 3.1–3.4, dengan Contoh 11 sebagai *fixture*.
- **BR-58 Ukuran tindak lanjut:** bagian 5, dengan Contoh 12.
- **BR-75** ditambah `followup.update`.
- **US3.4** Sebagai anggota tim, saya ingin menugaskan temuan dan mencatat hasilnya, agar tim tahu temuan mana yang sudah ditangani.
- **US3.5** Sebagai anggota tim, saya ingin melihat tugas saya di satu tempat, agar tidak ada yang terlewat.
- **US3.6** Sebagai editor, saya ingin mengatur kebijakan gate dari layar, agar tidak perlu memakai API.

**Contoh 11 (ilustrasi).** Scan 1 menemukan `missing` dan `outlier`; keduanya `open`. `missing` ditandai `resolved`, `outlier` ditandai `accepted`. Scan 2 menemukan `missing`, `outlier`, dan `duplicate_exact`. Hasilnya: `missing` kembali `open` dengan tanda muncul lagi, `outlier` tetap `accepted`, dan `duplicate_exact` baru `open`.

**Contoh 12 (ilustrasi).** Dari 10 tindak lanjut deret waktu: 4 `open`, 1 `in_progress`, 1 `reported`, 1 `accepted`, 2 `resolved`, 1 `false_alarm`. Ditindaklanjuti = 5/10 = 50%. Ketepatan = 1 − 1/5 = 80%.

## 10. Uji, urutan kerja, dan risiko

**Uji**

- BR-57: Contoh 11 persis; setiap baris tabel 3.3; hasil lama yang selesai belakangan; dua worker bersamaan; scan yang dihapus.
- BR-58: Contoh 12 persis; pembagi nol.
- Izin: matriks endpoint × tiga peran; penanggung jawab viewer, nonaktif, dan tidak dikenal ditolak.
- Catatan tidak muncul di audit log, log, atau webhook gate. `ScanReport` identik sebelum dan sesudah.
- Migrasi dari data yang sudah ada; p95 daftar dengan 5.000 tindak lanjut terhadap NFR-2.
- Web: e2e dari temuan sampai selesai, viewer, konflik 409, kebijakan gate, dan axe di 390 px dan 1280 px.

**Urutan:** aturan dan penyimpanan, lalu worker, API, layar tindak lanjut, layar gate, dan konsolidasi. Diserahkan dalam dua PR: tindak lanjut (F-L26, F-L27), lalu layar gate dan konsolidasi.

**Risiko**

- Dataset deret waktu dengan banyak seri bisa membuka ratusan tugas sekaligus. Filter dan jendela 8 periode mengurangi jumlahnya, tetapi belum diuji dengan data nyata. Perubahan massal tidak termasuk usulan ini.
- Tanpa kiriman keluar, orang yang jarang membuka Ceteris tidak tahu ada tugas untuknya.

## 11. Hal yang perlu persetujuan

1. Aturan siklus hidup: temuan mana yang menjadi tugas, pembukaan kembali, dan tanpa penutupan otomatis (bagian 3).
2. Rumus kedua ukuran (bagian 5).
3. Penambahan `/v1`, migrasi `0011`, BR-57, BR-58, dan revisi BR-75 (bagian 6 dan 9).
4. Layar 12 dan 13, serta perubahan layar 03 dan 08 (bagian 7).
5. Penundaan kanal keluar ke R3+ (P26-3) dan penyerahan dalam dua PR.

## 12. Hasil implementasi PR 1 (29/12/2026)

**Dibangun [F]:** BR-57, BR-58, revisi BR-75, Contoh 11 dan 12, migrasi `0011`, `/v1/followups` (empat endpoint), layar 12, serta perubahan layar 03, 08, dan sidebar. `ScanReport` 1.0 dan `AssessmentReport` 1.2 tidak berubah. Tanpa dependensi baru dan tanpa komponen shadcn/ui baru.

**Rincian yang ditetapkan saat membangun [K]:**

- "Lebih lama" untuk deret waktu dihitung per seri menurut tanggal data lalu waktu unggah, sama dengan aturan penilaian terbaru (ADR 0035 K4). Unggahan susulan berdata lama tetap berlaku untuk seri yang belum punya data lebih baru.
- Scan yang sudah dihapus tidak dianggap hasil terbaru.
- Temuan deret waktu yang masih ada di hasil tetapi sudah keluar dari jendela terbaru tidak dibuka lagi dan tidak ditandai hilang.

**Pengukuran [F]:** p95 `GET /v1/followups` dengan 5.000 baris sekitar 40 ms (SQLite, komputer pengembangan), terhadap batas NFR-2 300 ms.

**Tinjauan agen terpisah [F].** Temuan yang diperbaiki beserta ujinya:

| Temuan | Perbaikan |
| --- | --- |
| Penilaian baru gagal bila ada unggahan Phase 18 tanpa laporan yang datanya lebih baru | Unggahan tanpa laporan dilewati |
| Galat basis data menulis isi catatan ke log | Parameter SQL disembunyikan dari pesan galat untuk seluruh server; karakter NUL di catatan ditolak `422` |
| Worker dan migrasi memperlakukan scan yang dihapus secara berbeda | Keduanya mengabaikan scan yang dihapus |
| Menutup panel atau mengetik selama penyimpanan menghilangkan galat atau isian | Panel terkunci sampai ada jawaban, paling lama 30 detik |
| Pemuatan ulang otomatis layar 08 bisa menutup panel yang terbuka | Pemuatan ulang menunggu sampai panel ditutup |

**Belum diuji atau dibatasi:**

- Penguncian di Postgres belum pernah dijalankan; uji dua worker hanya membuktikan penguncian SQLite. Menunggu Sprint J.
- Migrasi mengisi dari penilaian terbaru per dataset. Seri yang hanya ada di unggahan lebih lama baru mendapat tindak lanjut saat diunggah lagi.
- Jumlah tugas pada dataset nyata dengan banyak seri belum diukur.

## 13. Hasil implementasi layar kebijakan gate (31/12/2026)

**Dibangun [F]:** layar 13 (`/dataset/{id}/kebijakan-gate`), tautannya di layar 04, US3.6, dan `ui-design.md` 4.17. Memakai `GET` dan `PUT /v1/datasets/{id}/gate-policy` dari Phase 22 tanpa perubahan server, kontrak, atau migrasi. Komponen baru: `RadioGroup` shadcn/ui, tanpa dependensi npm baru.

**Perubahan dari bagian 10:** layar gate diserahkan lebih dulu; konsolidasi G12 (bagian 8) menyusul di PR tersendiri atas arahan pemilik repo 31/12/2026.

**Diuji [F]:** seluruh e2e web lulus terhadap build produksi dan API tiruan (239 uji, termasuk 12 uji baru), lint, dan typecheck. Teks galat 422 dicocokkan dengan pesan validasi server asli.

**Belum diuji atau dibatasi:**

- Layar belum dijalankan bersama server asli dari awal sampai akhir; uji memakai API tiruan.
- Dua orang yang menyimpan kebijakan bersamaan saling menimpa, karena kontrak Phase 22 tidak membawa nomor versi. Keduanya tercatat di audit.
- Bila jawaban server hilang saat alamat webhook pertama kali disimpan, rahasianya tidak bisa ditampilkan lagi. Pengguna mengosongkan alamat, menyimpan, lalu mengisinya lagi.
- Belum ditinjau agen terpisah; tinjauan alur dan Critic ikut konsolidasi G12.
