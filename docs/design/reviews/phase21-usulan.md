# Usulan Phase 21: prioritizer dan simulator what-if

- **Status:** **[K]** disetujui pemilik repo 11/12/2026 (kontrak, layar, KL-11) dan diterapkan. Penyesuaian saat implementasi dicatat di bagian 8.
- **Fitur:** F-L08 prioritizer (BR-41–BR-43, BR-46), F-L07 simulator what-if (BR-44, BR-47).
- **User story:** US4.1 dan US4.2 di [backlog/r2.md](../../backlog/r2.md).

## 1. Keputusan pemilik repo (11/12/2026)

| # | Hal | Keputusan |
| --- | --- | --- |
| P21-1 | Bentuk effort | Tingkat ordinal `rendah`, `sedang`, `tinggi` per `issue_type`, tanpa rasio dengan potensi pemulihan (BR-46). Urutan tetap BR-43 |
| P21-2 | Sumber effort untuk UI | Endpoint baru `GET /v1/scans/{id}/priorities`. `ScanReport` tetap 1.0 |
| P21-3 | Masukan simulator | Bagian setiap temuan yang diperbaiki (0–100%), digeser linear ke nilai "tanpa temuan" (BR-47) |
| P21-4 | Penyimpanan simulasi | Tidak disimpan: dihitung sinkron saat diminta, tanpa tabel atau migrasi baru |

## 2. Dasar yang sudah ada **[F]**

- Profil agregat setiap scan selesai tersimpan di `scan_profile` (fitur, versi skema profil, flag kebocoran), tanpa data mentah (AC-6).
- `ceteris.scan.estimate_from_profile` sudah dipakai untuk estimasi ulang BR-62 (`server/ceteris_server/history.py`). Simulator memakai fungsi yang sama, sehingga konsisten dengan jalur scan (AC-1, AC-5, BR-16).
- `ceteris.recovery.FINDING_FEATURES` memetakan lima `issue_type` ke fitur profilnya, dan `NO_FINDING` memberi nilai "tanpa temuan" struktural (ADR 0006).

## 3. `GET /v1/scans/{scan_id}/priorities` (F-L08)

Temuan scan dalam urutan laporan (BR-43, atau urutan volume bila artefak memakai fallback H2b), ditambah perkiraan effort.

Query opsional `effort` (`rendah`, `sedang`, `tinggi`, boleh berulang): server menyaring, dan urutan sisanya tidak berubah. UI tidak menyaring atau mengurutkan sendiri.

```json
{
  "scan_id": "scn_...",
  "effort_table_version": "effort-1",
  "findings": [
    {"issue_type": "label_noise", "rows_affected_pct": 12.0,
     "observed_or_estimated": "estimated", "recovery_potential": 0.031, "effort": "tinggi"},
    {"issue_type": "duplicate_exact", "rows_affected_pct": 3.5,
     "observed_or_estimated": "observed", "recovery_potential": null, "effort": "rendah"}
  ]
}
```

Angka di atas adalah ilustrasi.

- `recovery_potential` diambil apa adanya dari `ScanReport`, termasuk `null` untuk potensi ≤ 0 (BR-45). Tidak ada field total (BR-42).
- **Galat:**
  - 404 bila scan tidak ada atau dihapus;
  - 409 `not_ready` bila scan belum selesai;
  - 422 untuk nilai `effort` yang tidak dikenal.

## 4. `POST /v1/scans/{scan_id}/simulate` (F-L07)

**Permintaan:**

```json
{"fixes": [{"issue_type": "missing", "fraction": 0.5},
           {"issue_type": "label_noise", "fraction": 1.0}]}
```

- 1–5 butir; `issue_type` unik dan harus ada di `findings` scan itu; `fraction` 0–1.
- Fitur profil temuan digeser: `f' = f + fraction × (NO_FINDING[f] − f)` (BR-47). Fitur lain tidak berubah.
- Estimasi memakai `estimate_from_profile` dengan versi model scan itu sendiri (`registry.load(scan.model_version)`), ambang `T` dari laporan scan, dan flag kebocoran dari profil tersimpan.
- Deterministik: permintaan yang sama memberi respons yang sama (AC-12). Tidak disimpan (P21-4).

**Respons 200:**

```json
{
  "scan_id": "scn_...",
  "label": "simulasi",
  "experimental": true,
  "model_version": "1.0.0",
  "fixes": [{"issue_type": "missing", "fraction": 0.5}, {"issue_type": "label_noise", "fraction": 1.0}],
  "estimate": {"delta": 0.018, "interval_90": [0.004, 0.032], "ood_score": 0.41},
  "status": {"value": "tidak_yakin", "threshold": 0.01, "reasons": ["interval_crosses_threshold"]},
  "baseline": {"delta": 0.042, "interval_90": [0.028, 0.056], "status_value": "material"},
  "condition": "dibanding model yang dilatih pada versi bersih dan dievaluasi pada data bersih"
}
```

Angka di atas adalah ilustrasi.

- **Field wajib:**
  - `ood_score` (BR-44);
  - `status.reasons`, termasuk `ood_high` (BR-33, BR-65);
  - `condition` (BR-06);
  - `label` `simulasi` (BR-44).
- `baseline` diambil dari laporan scan, tidak dihitung ulang.
- **Galat:**
  - 404 bila scan tidak ada;
  - 409 `not_ready` bila scan belum selesai;
  - 409 `profile_unavailable` untuk scan lama tanpa profil tersimpan;
  - 422 untuk `issue_type` yang tidak ada di scan, `fraction` di luar 0–1, atau butir ganda;
  - 503 `model_unavailable` bila artefak versi scan tidak bisa dimuat.
- **Kinerja:** satu prediksi tanpa membaca data, jadi masuk NFR-2 (p95 ≤ 300 ms). Diukur di uji server.

## 5. Layar: revisi `03-laporan`

### 5.1 Tab "Temuan" (F-L08)

- Kolom baru **"Perkiraan effort"** (`Badge` outline: "Rendah", "Sedang", "Tinggi"), dari endpoint prioritas.
- Filter effort berupa `ToggleGroup` (multi). Setiap perubahan memanggil ulang endpoint dengan `?effort=`, tanpa penyaringan di klien.
- Keterangan di atas tabel ditambah "Perkiraan effort adalah perkiraan umum per jenis temuan, bukan hasil scan."
- Bila endpoint prioritas gagal, tabel tetap tampil dari `ScanReport` tanpa kolom effort, dengan `Alert` kecil.

### 5.2 Tab baru "Simulasi" (F-L07)

- `Alert` di atas: "Simulasi: estimasi model untuk profil yang diubah, bukan hasil perbaikan data yang sebenarnya. Di luar klaim yang dibuktikan." (BR-41, BR-44).
- Satu baris per temuan di scan: label jenis temuan dan `Slider` 0–100% berlangkah 25%, dengan nilai tertulis di samping. Bawaannya 0%.
- `Button` "Jalankan simulasi", aktif bila minimal satu slider > 0%.
- **Hasil:** dua `Card` berdampingan, "Scan saat ini" (`baseline`) dan "Simulasi". Masing-masing memuat:
  - ΔAUC dan interval;
  - `Badge` status;
  - flag OOD dari `status.reasons`;
  - kalimat kondisi.

  Tanpa selisih yang dihitung UI, dan tanpa kalimat "naik X jika diperbaiki".
- **Keadaan:**
  - memuat: `Skeleton` di kartu hasil;
  - galat 503 atau 409: `Alert` dengan teks dari katalog 6.1;
  - scan berstatus `tidak_yakin`: rentang tanpa titik, sama seperti kartu ΔAUC.

### 5.3 Komponen shadcn/ui

| Komponen | Dipakai untuk | Alasan | Terpasang |
| --- | --- | --- | --- |
| `Slider` | Bagian temuan yang diperbaiki | Rentang bernilai dengan papan ketik (panah) dan sentuhan | Belum; `npx shadcn@latest add slider` |
| `ToggleGroup` | Filter effort | Pilihan ganda sejajar, setara tombol berstatus `aria-pressed` | Belum; `npx shadcn@latest add toggle-group` |
| `Tabs` | Tab "Simulasi" | Pola layar 03 yang ada | Ya |
| `Card`, `Badge`, `Alert`, `Button`, `Field`, `Skeleton`, `Table` | Hasil, label, peringatan, aksi, tata letak isian | Pola layar 03 yang ada | Ya |

Tidak ada grafik baru. Bila nanti dibutuhkan, grafik interval memakai G1 lewat `<CeterisChart>`.

## 6. Uji yang direncanakan

- **BR-46:** setiap `issue_type` di `FINDING_FEATURES` punya effort. Urutan prioritas sama dengan urutan `ScanReport` untuk filter apa pun.
- **BR-47:** `fraction` 0 memberi estimasi scan semula. `fraction` 1 untuk satu temuan memberi `delta − recovery_potential` mentah (konsistensi dengan BR-40). Pergeseran fitur linear dan hanya pada fitur temuan.
- **BR-44:** setiap respons memuat `ood_score`, `label`, dan `condition`.
- **Konsistensi jalur:** simulasi `fraction` 0 sama persis dengan `ScanReport` (BR-16, AC-5).
- **Determinisme:** dua permintaan identik memberi respons identik.
- **Server:** galat 404, 409, 422, dan 503; scan milik dataset yang dihapus; NFR-2 untuk kedua endpoint.
- **Web (e2e dan a11y):**
  - kolom effort dan filter;
  - slider dengan papan ketik;
  - hasil dua kartu;
  - galat model;
  - 390 px;
  - teks statis tanpa "naik X jika diperbaiki".

## 7. Hal yang perlu persetujuan

1. Kontrak bagian 3 dan 4, termasuk kode galat.
2. Revisi layar 03 di bagian 5, termasuk pemasangan `Slider` dan `ToggleGroup`.
3. Klaim KL-11 di register (simulasi tampil berlabel "simulasi" dan eksperimental; tidak ada klaim ketepatan).

## 8. Penyesuaian saat implementasi

| # | Penyesuaian | Alasan |
| --- | --- | --- |
| I-1 | Kode galat scan belum selesai memakai `not_ready`, bukan `scan_not_done` | Sama dengan `GET /scans/{id}/report` dan feedback yang sudah ada |
| I-2 | Field `order` di respons prioritas dihapus | Mengisinya memaksa server memuat artefak hanya untuk membaca `finding_order`; urutan `findings` sudah urutan laporan apa adanya |
| I-3 | `Slider` shadcn diberi prop `thumbLabel` | Radix menaruh `role="slider"` pada thumb, dan wrapper bawaan tidak meneruskan nama aksesibel |
| I-4 | CLI shadcn menambahkan paket npm `cn` dan mengimpor `cn` darinya; dikembalikan ke `@/lib/utils` dan paketnya dihapus | Dependensi pihak ketiga yang tidak perlu (stack terkunci) |
| I-5 | Bila permintaan prioritas gagal setelah filter diubah, tabel kembali ke temuan laporan tanpa kolom effort | Baris filter sebelumnya tidak boleh tertinggal di bawah tombol filter yang aktif |
| I-6 | Artefak per versi disimpan di memori proses API untuk simulasi | Memuat artefak setiap permintaan berisiko melewati NFR-2; isi registry tidak berubah untuk versi yang sama |
