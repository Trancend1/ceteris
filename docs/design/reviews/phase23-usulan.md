# Usulan Phase 23: peran dan audit log

- **Status:** **[K]** disetujui pemilik repo 25/12/2026, termasuk keempat hal di bagian 9. Hasil implementasi ada di bagian 10.
- **Fitur:** F-L09 RBAC dan audit log (BR-54, BR-74–BR-76).
- **User story:** US8.4 dan US8.5 (`docs/backlog/r2.md`).

## 1. Keputusan pemilik repo (25/12/2026)

| # | Hal | Keputusan |
| --- | --- | --- |
| P23-1 | Izin editor | Semua urusan data: mengunggah, menghapus scan siapa pun, dan mengubah kebijakan gate. Sama dengan kemampuan semua akun sebelum Phase 23 |
| P23-2 | Akun yang sudah ada | Menjadi `editor`. Admin pertama ditunjuk operator lewat CLI |
| P23-3 | Akun OIDC yang belum terdaftar | Ditolak; admin mendaftarkan akun lebih dulu. Berlaku saat OIDC dibangun |
| P23-4 | OIDC | **Ditunda.** Phase 23 hanya RBAC dan audit log |

## 2. Dasar yang sudah ada **[F]**

- Setiap permintaan `/v1` melewati `current_user` (`server/ceteris_server/api.py`), yang membaca pengguna dari token. Izin bisa diperiksa di titik yang sama.
- Tabel `audit_event` (migrasi 0008) sudah punya aktor, tindakan, target, dan nilai sebelum-sesudah, tetapi baru memuat `gate_policy.update`.
- Akun dikelola lewat CLI `python -m ceteris_server.auth`. Belum ada endpoint atau layar pengguna.
- Semua akun melihat semua dataset di instans (ADR 0028 D-4). Phase 23 tidak mengubah cakupan ini.

## 3. Peran dan izin

Satu akun punya satu peran. Peran dibaca dari akun pada setiap permintaan, jadi token API mengikuti peran pemiliknya saat itu juga; token tidak punya peran sendiri.

| Tindakan | Viewer | Editor | Admin |
| --- | --- | --- | --- |
| Membaca dataset, scan, laporan, histori, prioritas, penilaian deret waktu, kebijakan dan keputusan gate | ✓ | ✓ | ✓ |
| Menjalankan simulasi what-if (tidak disimpan, BR-47) | ✓ | ✓ | ✓ |
| Memberi umpan balik satu klik pada laporan | ✓ | ✓ | ✓ |
| Mengelola token API milik sendiri | ✓ | ✓ | ✓ |
| Membuat dataset; mengunggah scan dan penilaian, termasuk pratinjau; `POST /v1/gate/check` | — | ✓ | ✓ |
| Menghapus scan | — | ✓ | ✓ |
| Mengubah kebijakan gate | — | ✓ | ✓ |
| Melihat pengguna, mengubah peran, menonaktifkan dan mengaktifkan akun | — | — | ✓ |
| Membaca audit log | — | — | ✓ |

- Penolakan memakai `403` dengan kode `forbidden`. `401` tetap berarti token tidak sah.
- **Admin terakhir:** menurunkan peran atau menonaktifkan satu-satunya admin aktif ditolak dengan `409 last_admin`, di API dan CLI. Instans yang belum punya admin tetap berjalan; fitur admin menunggu `set-role`.
- Pipeline CI memakai token milik akun editor.

## 4. Kontrak API (penambahan `/v1`)

| Endpoint | Peran | Isi |
| --- | --- | --- |
| `GET /v1/me` | Semua | Ditambah field `role` |
| `GET /v1/users` | Admin | Daftar akun: `id`, `email`, `role`, `created_at`, `disabled_at`. Tanpa hash kata sandi atau token |
| `PATCH /v1/users/{user_id}` | Admin | `{"role"?, "disabled"?}`. Menonaktifkan akun mencabut semua tokennya, sama dengan CLI. Galat: 404, `409 last_admin`, 422 |
| `GET /v1/audit-events` | Admin | Terbaru lebih dulu; filter `action`, `actor_user_id`, `target`; `limit` (bawaan 50, maksimum 200) dan `offset` |

Contoh isi satu peristiwa audit (ilustrasi):

```json
{
  "id": "aud_...", "at": "2026-12-25T05:00:00Z", "via": "api",
  "actor": {"user_id": "usr_...", "email": "admin@contoh.id", "token_id": "tok_..."},
  "action": "user.update", "target": "user:usr_...",
  "before": {"role": "viewer", "disabled": false},
  "after": {"role": "editor", "disabled": false}
}
```

**Akun dibuat dan kata sandi diatur ulang tetap lewat CLI.** Membuatnya di web butuh alur kata sandi awal dan ganti kata sandi sendiri, yang belum ada. CLI ditambah `set-role --email … --role …` dan `create-user --role …` (bawaan `editor`, agar perintah lama berperilaku sama); `list-users` menampilkan peran.

## 5. Audit log

- **Tindakan yang dicatat:** `dataset.create`, `scan.create`, `scan.delete`, `assessment.create`, `gate_policy.update`, `token.create`, `token.revoke`, `user.create`, `user.update`, `user.password_reset`, dan `auth.login` (berhasil).
- **Tidak dicatat:** pembacaan data, simulasi, dan login gagal. Email pada login gagal bisa berisi kata sandi yang salah ketik; percobaan gagal tetap dibatasi laju login (KP-3).
- **Isi:** ID, peran, nama token, dan nilai kebijakan. Tidak pernah memuat data mentah, nama berkas, teks token, kata sandi, atau rahasia webhook (AC-6, NFR-5).
- **Atomik:** baris audit ditulis di transaksi yang sama dengan tindakannya. Bila audit gagal ditulis, tindakannya batal.
- **Asal:** kolom baru `via` bernilai `api` atau `cli`. Tindakan CLI tidak punya aktor pengguna.
- **Tidak bisa diubah lewat Ceteris:** tidak ada endpoint atau perintah untuk mengubah atau menghapus peristiwa. Orang yang bisa menulis langsung ke basis data tetap bisa mengubahnya; ini dicatat di `security.md`.
- **Retensi:** disimpan tanpa batas waktu. Kebijakan retensi diputuskan di Phase 29 **[T]**.

**Migrasi `0009`:** kolom `app_user.role` (`NOT NULL`, bawaan `editor`), `audit_event.via` (baris lama diisi `api`), dan `gate_run.webhook_status`.

**Sisa Phase 22 (I-5):** `webhook_status` bernilai `sent`, `failed`, atau `blocked`, dan metrik `ceteris_gate_webhooks{status}` menghitung pengiriman 24 jam terakhir.

## 6. Layar

UI menyembunyikan aksi yang tidak diizinkan, tetapi izin selalu ditegakkan server.

### 6.1 Layar baru `10-pengguna` (`/pengguna`, admin)

- `Table`: email, peran, status, tanggal dibuat, aksi. Di 390 px menjadi kartu, seperti tabel lain.
- Peran diubah lewat `Select` di baris, lalu dikonfirmasi `AlertDialog`. "Nonaktifkan" memakai `AlertDialog` yang menyebut bahwa semua token akun itu dicabut.
- Galat `last_admin` tampil sebagai `Alert`: "Instans harus punya minimal satu admin aktif."
- Keterangan bahwa akun baru dibuat operator lewat CLI.

### 6.2 Layar baru `11-audit` (`/audit`, admin)

- `Table`: waktu, aktor, tindakan, target, dan tombol rincian yang membuka `Sheet` berisi nilai sebelum dan sesudah.
- Filter tindakan memakai `Select`; penyaringan dan `Pagination` dikerjakan server.

### 6.3 Perubahan layar yang ada

- **Sidebar:** grup "Administrasi" ("Pengguna", "Audit") hanya untuk admin. "Scan baru" dan "Unggah data seri" tidak tampil untuk viewer.
- **Halaman awal:** viewer diarahkan dari `/` ke layar 07 katalog dataset. Editor dan admin tetap di 01 Unggah. Ini menutup A4.3 di ADR 0034.
- **Tombol "Hapus scan"** tidak tampil untuk viewer.
- Halaman yang dibuka langsung tanpa izin menampilkan `Empty` "Anda tidak punya akses ke halaman ini."

### 6.4 Komponen shadcn/ui

Semua sudah terpasang: `Table`, `Select`, `AlertDialog`, `Alert`, `Badge`, `Button`, `Sheet`, `Pagination`, `Empty`, `Skeleton`, `SidebarGroup`. Tidak ada komponen atau dependensi baru.

## 7. Aturan dan user story yang diusulkan

- **BR-74 Izin per peran.** Setiap endpoint `/v1` punya peran minimum sesuai tabel bagian 3, ditegakkan server. Endpoint tanpa peran yang dinyatakan menggagalkan uji.
- **BR-75 Audit tindakan.** Tindakan di bagian 5 menulis tepat satu peristiwa di transaksi yang sama, tanpa data mentah atau rahasia. Perubahan tanpa beda nilai tidak dicatat.
- **BR-76 Admin terakhir.** Instans yang sudah punya admin aktif tidak bisa kehilangan admin aktif terakhirnya lewat API atau CLI.
- **US8.4** Sebagai admin, saya ingin mengatur peran dan menonaktifkan akun, agar akses mengikuti tanggung jawab orangnya.
- **US8.5** Sebagai admin, saya ingin melihat siapa melakukan apa dan kapan, agar perubahan penting bisa ditelusuri.

## 8. Uji, urutan kerja, dan batas

**Uji**

- BR-74: setiap endpoint di OpenAPI × tiga peran, dibangkitkan dari skema sehingga endpoint baru tidak bisa lolos tanpa peran.
- BR-75: satu peristiwa per tindakan; tindakan batal bila audit gagal; token, kata sandi, dan rahasia webhook tidak muncul di `before`, `after`, atau log.
- BR-76: penurunan peran dan penonaktifan lewat API dan CLI, termasuk dua permintaan bersamaan.
- Penurunan peran langsung berlaku untuk token API yang sudah terbit.
- Migrasi 0009 maju dan mundur; akun lama menjadi `editor`; CLI akun lama tetap berjalan.
- Web: e2e dan axe untuk layar 10 dan 11 di 390 px dan 1280 px, serta navigasi viewer.

**Urutan:** (1) server, CLI, dan migrasi; (2) layar. Masing-masing satu PR.

**Di luar Phase 23**

- **OIDC (P23-4).** F-L05 bagian R2 dan F-L09 dipisah: G11 menilai RBAC dan audit log saja. Usulan: OIDC diputuskan lagi sebelum Phase 27, atau lebih awal bila ada tim yang membutuhkannya.
- Daftar sesi web aktif (ADR 0032 D-8): diusulkan pindah ke Phase 24. Audit `auth.login` sudah memberi jejaknya.
- Cakupan akses per dataset atau tim, dan multi-tenant (R3).
- Membuat akun, mengatur ulang, dan mengganti kata sandi di web.

## 9. Hal yang perlu persetujuan

1. Tabel izin (bagian 3) dan kontrak `/v1` (bagian 4), termasuk `403 forbidden` dan `409 last_admin`.
2. Daftar tindakan dan isi audit log (bagian 5), serta BR-74–BR-76.
3. Layar 10, layar 11, dan perubahan navigasi (bagian 6).
4. OIDC dikeluarkan dari kriteria G11, dan sesi web aktif dipindah ke Phase 24 (bagian 8).

## 10. Hasil implementasi (25/12/2026)

Bagian 3 sampai 6 dibangun sesuai usulan. Hal yang tidak tertulis di usulan:

- Perlindungan admin terakhir (BR-76) memakai kunci baris dan `UPDATE` bersyarat, sehingga dua penurunan peran bersamaan menyisakan satu admin.
- Viewer juga tidak melihat "Unggah ulang" pada scan gagal. Token milik sendiri, simulasi, dan pertanyaan satu-klik tetap terbuka untuk viewer sesuai bagian 3.
- Tautan di halaman "tidak ditemukan" berubah dari "Scan baru" menjadi "Ke beranda", karena halaman itu tidak mengetahui peran akun.

**Tinjauan independen.** Tidak ada celah izin yang ditemukan. Empat temuan diperbaiki:

| Temuan | Perbaikan |
| --- | --- |
| Dua pencabutan token bersamaan menulis dua peristiwa `token.revoke` | Pencabutan bersyarat; permintaan kedua mendapat 404 |
| API tiruan e2e membolehkan admin terakhir menurunkan dirinya | API tiruan menegakkan BR-76 seperti server |
| Halaman "tidak ditemukan" menawarkan scan baru kepada viewer | Tautan "Ke beranda" |
| Galat "Aktifkan" lama tetap tampil setelah perubahan berikutnya berhasil | Galat dihapus saat perubahan baru dimulai |

**Pemeriksaan.** 518 uji Python lulus (2 uji lain tidak dipilih konfigurasi bawaan), begitu juga `ruff`, `mypy`, lint, typecheck, dan build web, serta 176 uji e2e termasuk axe di 390 px dan 1280 px. Saat dijalankan paralel, satu uji latensi p95 dan enam uji e2e gagal karena mesin penuh; semuanya lulus saat dijalankan sendiri.

**Batas yang diketahui**

- Uji dua permintaan bersamaan berjalan di SQLite. Perilaku kunci baris di Postgres belum diuji.
- Viewer bisa membaca URL webhook di kebijakan gate, dan URL itu juga tersimpan di audit (`docs/security.md`). Rahasia webhook tidak pernah tampil.
- Logout tidak dicatat di audit, sesuai daftar bagian 5.
- Menu mengikuti perubahan peran setelah halaman dimuat ulang; izin di server berlaku seketika.
