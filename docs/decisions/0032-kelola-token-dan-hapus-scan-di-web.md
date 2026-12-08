# ADR 0032: Kelola token API dan hapus scan di web (Phase 16)

- **Status:** Diterima **[K]** (keputusan pemilik repo D-8 sampai D-10, 08/12/2026). Implementasi di Phase 16.
- **Tanggal:** 08/12/2026
- **Rilis terdampak:** R1, Sprint F (Phase 16)
- **Rujukan:** [docs/design/ui-design.md](../design/ui-design.md) bagian 1 (K-8, K-19 sampai K-21), 4.7, 4.8, 9.2; [ADR 0026](0026-keputusan-desain-phase-9.md) K5; [ADR 0028](0028-penambahan-v1-dan-sesi-web-r1.md) D-4; [ADR 0029](0029-paket-keputusan-pra-produksi.md) U-1; [execution-plan.md](../execution-plan.md) Phase 16; [backlog/r1.md](../backlog/r1.md) US2.1 butir 4, US8.1 butir 2

## Konteks

- ADR 0026 K5 menetapkan token API dikelola lewat API saja di R1. ADR 0029 menambah `DELETE /v1/scans/{id}` tanpa tombol hapus di web.
- Phase 16 meminta pekerjaan sehari-hari pengguna R1 tidak membutuhkan `curl` atau CLI.
- Endpoint yang dibutuhkan sudah ada **[F]** (`server/ceteris_server/api.py`): `POST`/`GET /v1/tokens`, `DELETE /v1/tokens/{id}`, dan `DELETE /v1/scans/{id}`.
- `GET /v1/tokens` mengembalikan token API dan token sesi web milik pengguna. `DELETE /v1/scans/{id}` tidak memeriksa pembuat scan.

## Keputusan **[K]**

1. **D-8: layar 06 hanya menampilkan token API** (`kind = api`). Token sesi web tidak tampil; sesi berakhir lewat "Keluar" atau setelah 12 jam.
2. **D-9: aksi hapus scan hanya di halaman scan** (layar 02 dan 03), dengan `AlertDialog`. Tabel layar 04 tetap hanya membaca.
3. **D-10: semua akun di instans boleh menghapus scan**, sesuai API dan cakupan instans ADR 0028 D-4. Izin per pengguna diputuskan bersama RBAC di Phase 23.

Akibatnya ADR 0026 K5 (dan `ui-design.md` K-8) digantikan: token API dikelola lewat layar 06. Catatan ADR 0029 "tidak ada tombol hapus di web R1" digantikan butir 2. Kontrak `/v1` tidak berubah.

## Konsekuensi

- Komponen shadcn/ui `dialog` dan `alert-dialog` dipasang (ADR 0003).
- Teks token API sampai ke JavaScript klien satu kali, di respons `POST /v1/tokens`, karena pengguna harus menyalinnya. Token tidak disimpan di `localStorage`, `sessionStorage`, URL, atau log; uji statik menjaganya. Token sesi tetap di cookie `httpOnly` (ADR 0028 D-3).
- Akun mana pun di instans dapat menghapus scan akun lain. Ini konsisten dengan model satu organisasi per instans di R1, dan dicatat sebagai risiko yang diterima sampai Phase 23.

## Alternatif yang ditimbang

- **Menampilkan sesi web aktif** (D-8). Ditunda ke Phase 23 bersama audit log.
- **Aksi hapus per baris di layar 04** (D-9). Ditolak: menambah risiko salah klik dan membuat tabel histori tidak lagi hanya membaca.
- **Hanya pembuat scan yang boleh menghapus** (D-10). Ditunda: butuh perubahan API dan konsep pemilik yang belum ada di R1.
