# Rencana analisis epoch 1 (v2)

- **Status:** **Draf, belum dibekukan.** Tidak ada run, pelatihan, atau evaluasi epoch 1 yang boleh dijalankan sebelum pemilik repo membekukan rencana ini ([ADR 0015](decisions/0015-epoch-1-sejajar-sprint-c.md) butir 2.1, BR-86). Hal terbuka di bagian 10 harus ditutup sebelum pembekuan.
- **Tanggal draf:** 17/11/2026
- **Rujukan:**
  - [ADR 0013](decisions/0013-epoch-eksperimen-dan-pelestarian.md) (epoch, holdout, agenda butir 7), [ADR 0014](decisions/0014-phase-5-e4-dan-holdout.md) (holdout 15 dataset), [ADR 0015](decisions/0015-epoch-1-sejajar-sprint-c.md) (urutan di dalam epoch 1);
  - [analysis-plan.md](analysis-plan.md): rencana epoch 0 yang dibekukan, termasuk metode X1 di bagian 10;
  - [epochs/epoch-0/insights.md](epochs/epoch-0/insights.md) (I-01 sampai I-23);
  - `business-rules.md` BR-22, BR-24, BR-33, BR-40, BR-45, BR-63, BR-80, BR-81, BR-84, BR-85, BR-86.

Penanda: **[F]** fakta terverifikasi · **[K]** keputusan · **[T]** terbuka. Usulan agent yang belum disetujui ditulis sebagai **[T]** beserta rekomendasinya. Semua angka mode learned berlabel **eksperimental** (BR-35). Rencana epoch 0 di `analysis-plan.md` tidak diubah oleh dokumen ini.

## 1. Tujuan dan batas

Epoch 1 menguji apakah perbaikan yang dirancang dari hasil epoch 0 bertahan pada dataset yang belum pernah dilihat. Masalah yang disasar, menurut log insight epoch 0:

| Masalah epoch 0 **[F]** | Insight | Lengan epoch 1 |
| --- | --- | --- |
| Coverage per dataset gagal (7 dari 31 dataset dalam 85–95%) | I-05 | M1 (X1) |
| 86% prediksi `tidak_yakin` | I-08 | M1, dilaporkan di C5 |
| Skor OOD lemah dan tidak monoton | I-06, I-20 | M2 |
| 32% potensi pemulihan negatif | I-09 | M3 |
| Dampak ≈ 0 pada level korupsi saat ini untuk missing, outlier, dan duplikat eksak; kappa H5 tidak informatif | I-03, I-07, I-22 | D1 |
| Kekotoran nyata tanpa fitur profil (inkonsistensi kategorikal) | I-14, I-21 | P2, diusulkan ditunda (bagian 8) |

**Batas epoch 1 [K, ADR 0013]:**
- Epoch 1 tidak mengubah verdict epoch 0. Arsip epoch 0 hanya dibaca.
- Definisi ΔAUC (BR-01), learner acuan (`configs/learner.yaml`), ambang `T` (BR-05), aturan status (BR-30 sampai BR-34), dan skema profil v1 tidak berubah.
- Hasil pada 31 dataset korpus epoch 0 berlabel **eksploratif**. Bukti konfirmatori hanya berasal dari 15 dataset holdout (bagian 6).

## 2. Ketentuan umum

Sama dengan `analysis-plan.md` bagian 1, dengan perubahan berikut:

| Butir | Ketentuan |
| --- | --- |
| Unit analisis | Dataset (BR-85) |
| Taraf uji dan koreksi | α = 0,05; Holm di dalam satu keluarga hipotesis |
| Bootstrap | 10.000 resample atas dataset, seed `derive_seed("analysis", "epoch-1", "bootstrap")`, CI persentil 95% |
| Seed run | `derive_seed("epoch-1", <eksperimen>, dataset_id, config_id, indeks seed)` (BR-84). Nama eksperimen ada di bagian 9 |
| Ukuran sampel holdout | 15 dataset. CI akan lebar dan dilaporkan apa adanya. Hasil tidak signifikan tidak ditulis sebagai "tidak ada perbedaan" |
| Pembanding | **A0** = artefak `metamodel-1.0.0` beserta protokol epoch 0, tanpa perubahan |

## 3. Urutan kerja [K, ADR 0015 butir 2]

1. **Pembekuan** rencana ini oleh pemilik repo.
2. **Sisi model** (M1, M2, M3) pada run store E1 dengan fold LODO yang sama. Tidak ada run korupsi baru.
3. **Sisi data** (D1) dengan run baru di latar. Proyeksi biaya ditulis sebelum dijalankan (bagian 9).
4. **Pemilihan kandidat pada korpus** menurut aturan bagian 5. Hasilnya **satu** artefak kandidat `1.1.0-rc1`.
5. **Evaluasi konfirmatori pada holdout** (bagian 6): kandidat dibandingkan dengan A0.
6. **Penutupan epoch 1** menurut ADR 0013 butir 6, termasuk penyegelan holdout epoch 2.

Holdout tidak disentuh sampai langkah 5. Ini mencakup run korupsi, profil, dan eksplorasi apa pun (BR-81, ADR 0013 butir 5).

## 4. Lengan perubahan

Setiap lengan diukur terpisah terhadap A0 agar efeknya bisa diatribusikan ke perubahannya (ADR 0013 butir 7).

### M1 — Conformal ternormalisasi (X1)

- **Metode:** persis seperti `analysis-plan.md` bagian 10. Metode itu ditulis sebelum dijalankan dan tidak berubah.
- **Ukuran pada korpus:** X1-1 sampai X1-5 (bagian 10).
- **Yang diharapkan berubah:** coverage per dataset dan proporsi `tidak_yakin`. Prediksi titik tidak berubah.

### M2 — Skor OOD alternatif

- **Pembanding:** skor epoch 0, yaitu kNN (k = 5) pada profil berstandar z terhadap profil proper-train (BR-24, ADR 0012).
- **Kandidat [T]:** rekomendasi agent, paling banyak dua kandidat:
  - **M2a** kNN (k = 5) pada profil berstandar z yang dibobot *gain importance* meta-model fold itu. Alasannya: jarak pada fitur yang tidak dipakai model tidak relevan dengan galat.
  - **M2b** σ̂(x) dari model kesulitan X1 (M1 butir 2), dipakai sebagai skor ketidakpastian. Kandidat ini bukan jarak kNN, sehingga memilihnya berarti mengubah definisi BR-24 lebih dulu.
- **Ukuran pada korpus (LODO):**
  - H4: Spearman skor vs galat absolut atas semua prediksi LODO, dengan CI 95% bootstrap.
  - **Kemonotonan per desil:** Spearman antara indeks desil skor (1–10) dan MAE desil, serta apakah desil teratas punya MAE tertinggi.
- **Ambang "OOD tinggi"** untuk kandidat terpilih tetap memakai aturan epoch 0: persentil ke-95 skor LODO di korpus (ADR 0012 G3-2).

### M3 — Monotone constraint pada meta-model

- **Perubahan:** LightGBM dengan `monotone_constraints` = +1 pada fitur indikator kekotoran (`NO_FINDING` di `ceteris.dqprofile`). Artinya: lebih kotor tidak boleh memprediksi ΔAUC lebih kecil. Hiperparameter dipilih ulang dengan grid P6 epoch 0.
- **Pengecualian [T]:** rekomendasi agent, `missing_target_assoc` dan `missing_feature_assoc` **tidak** dibatasi. Missingness informatif bisa membuat ΔAUC negatif (BR-22, catatan [K]), sehingga arah dampaknya tidak pasti.
- **Yang diharapkan:** potensi pemulihan pada fitur yang dibatasi tidak bisa negatif, karena normalisasi ke `NO_FINDING` hanya menurunkan nilai fitur itu. Ini **dugaan**, dan diukur, bukan diasumsikan.
- **Ukuran pada korpus:**
  - **Non-inferiority akurasi (syarat, ADR 0013 butir 7):** batas atas CI 95% bootstrap dari median selisih MAE per dataset (M3 − A0) < δ. Nilai δ **[T]**, lihat bagian 10.
  - Proporsi potensi pemulihan ≤ 0 (epoch 0: 32%, I-09).
  - τ H2b dilaporkan: urutan potensi vs keuntungan AUC nyata pada `ablation_run` E1.

### D1 — Perluasan sisi data

Hanya butir yang terlihat oleh profil v1. Rekomendasi agent untuk cakupan **[T]**:

| Butir | Usulan | Alasan |
| --- | --- | --- |
| Level korupsi lebih kuat | Grid `1.1.0` = grid `1.0.0` ditambah level baru. Usulan: `missing_mcar` dan `missing_mar` 0,65 dan 0,80; `outlier` 0,30 dan 0,50; `duplicate_exact` 0,70 | I-03. Run grid `1.0.0` E1 dipakai ulang; hanya konfigurasi baru yang dijalankan |
| Dataset dengan noise floor terukur > 0,01 | Tambahan dataset OpenML ke korpus latih, di luar 31 dataset korpus **dan** di luar 15 dataset holdout. Usulan: minimal 8 dataset (sama dengan batas subset P5) | I-07: agar kappa H5 punya variasi `T` |
| Learner kedua | Robustness check, **eksploratif**. Usulan: regresi logistik scikit-learn (keluarga model berbeda, tanpa dependensi baru) | I-22. Tidak mengubah definisi ΔAUC (BR-01) dan tidak masuk artefak |
| Outlier kategorikal | **Tidak** di D1; dipindah ke P2 (bagian 8) | Fitur outlier profil v1 hanya dihitung dari kolom numerik, sehingga korupsi ini tidak terlihat oleh meta-model |

Penyajian: perluasan level **tidak** dibingkai sebagai perbaikan H2. Dampak MCAR yang kecil pada LightGBM adalah temuan epoch 0 yang sah (ADR 0013 butir 7).

## 5. Pemilihan kandidat pada korpus (eksploratif)

Aturan ini ditulis sebelum lengan apa pun dijalankan. Pemilihan hanya memakai korpus, karena holdout tidak boleh dipakai untuk memilih metode (BR-81).

| Lengan | Masuk kandidat bila **[T]** (rekomendasi agent) |
| --- | --- |
| M1 | Median selisih \|coverage − 0,90\| per dataset (M1 − A0, ukuran X1-3) negatif dengan batas atas CI 95% < 0 |
| M2 | Batas bawah CI H4 > 0 **dan** Spearman desil ≥ 0,8 **dan** desil teratas punya MAE tertinggi. Bila kedua kandidat lolos, yang dipilih adalah yang Spearman H4-nya lebih tinggi. Bila tidak ada yang lolos, skor epoch 0 dipertahankan |
| M3 | Non-inferiority δ terpenuhi **dan** proporsi potensi pemulihan ≤ 0 turun |
| D1 | Non-inferiority δ terhadap A0 pada himpunan bersama (run grid `1.0.0` dari 31 dataset korpus). MAE pada konfigurasi baru dilaporkan |

- Kandidat `1.1.0-rc1` menggabungkan lengan yang lolos dan dilatih pada korpus akhir. Lengan yang tidak lolos memakai cara epoch 0.
- Interaksi antar-lengan dalam kandidat tidak dipilih ulang. Satu lengan hanya diukur sendiri-sendiri terhadap A0.
- Bila tidak ada lengan yang lolos, tidak ada kandidat. Evaluasi holdout tetap dijalankan untuk A0 sebagai bukti replikasi epoch 0 (C1 dan C6).

## 6. Evaluasi konfirmatori pada holdout

**Data holdout [K, ADR 0014]:** 15 dataset di `docs/epochs/epoch-0/holdout.json`, yang disiapkan dengan protokol D₀ dan split tetap. Sebelum dipakai, hash D₀ dan test set diperiksa terhadap segel.

**Protokol [T]**, rekomendasi agent:
1. Run korupsi grid `1.0.0` (45 tunggal + 10 campuran, 5 seed) pada partisi latih tiap dataset holdout. Test set tidak diubah (BR-80).
2. Noise floor terukur 10 seed dan noise floor estimasi 5 seed (P1 epoch 0), lalu `T = max(0,01; noise floor terukur)`.
3. Bila D1 masuk kandidat: konfigurasi baru grid `1.1.0` juga dijalankan dan dilaporkan sebagai ukuran sekunder.
4. Profil dihitung lewat jalur riset. Kandidat dan A0 memprediksi run yang sama.
5. Konsistensi jalur (BR-16): untuk satu run per dataset, dengan aturan pemilihan `analysis-plan.md` bagian 11, profil dan prediksi `scan_file` dibandingkan dengan jalur riset.
6. Tidak ada `ablation_run` di holdout. H2b tetap eksploratif dan hanya diukur di korpus.

**Ukuran dan kriteria** (dihitung untuk kandidat, dengan A0 berdampingan):

| # | Ukuran per dataset holdout | Uji | Kriteria |
| --- | --- | --- | --- |
| **C1** akurasi | MAE kandidat vs baseline (a), (b), (c) yang dilatih pada korpus akhir (`analysis-plan.md` bagian 3) | Wilcoxon satu sisi, Holm atas 3 perbandingan | p Holm < 0,05 untuk ketiganya. Replikasi H1a pada data yang belum dilihat |
| **C1b** non-inferiority vs A0 | Selisih MAE (kandidat − A0) | Batas atas CI 95% bootstrap dari median | < δ (bagian 10) |
| **C2** coverage | Coverage interval 90% kandidat | Proporsi dataset dengan coverage 85–95%, CI Clopper–Pearson | ≥ 80% dataset, yaitu ≥ 12 dari 15 (kriteria H3) |
| **C3** OOD | Spearman skor OOD kandidat vs galat absolut; kemonotonan per desil | CI 95% bootstrap | Batas bawah CI > 0 dan kriteria kemonotonan bagian 5 |
| **C4** potensi pemulihan | Proporsi potensi pemulihan ≤ 0 | Deskriptif dengan CI bootstrap | Dilaporkan berdampingan dengan A0 |
| **C5** kualitas status | Proporsi `tidak_yakin`; presisi dan recall `material` | Deskriptif dengan CI bootstrap | Dilaporkan berdampingan dengan A0 (epoch 0: 86%, presisi 0,93, recall 0,47; I-08) |
| **C6** noise floor estimasi | Selisih dan bias noise floor estimasi vs terukur; kappa status | Seperti H5 | Seperti H5. Bila semua `T` = 0,01, kappa dilaporkan tidak informatif |
| **C7** konsistensi jalur | Selisih profil dan prediksi | Deskriptif | Profil identik dan selisih prediksi < 1e-9 |

Setiap lengan juga dievaluasi sendiri-sendiri di holdout untuk atribusi. Hasil ini **dilaporkan saja** dan tidak mengubah kandidat.

## 7. Akibat terhadap klaim dan artefak

- **Rilis artefak:** kandidat dirilis sebagai `metamodel-1.1.0` hanya bila:
  - tidak lebih buruk dari `metamodel-1.0.0` pada set uji regresi (BR-63, `configs/registry/metamodel-1.0.0.accuracy.json`);
  - C1b terpenuhi;
  - pemilik repo menyetujuinya.
  Bila tidak dirilis, uji pengguna R1 memakai `1.0.0` (ADR 0015 butir 3).
- **Klaim:**
  - KL-02 (interval) hanya dapat diusulkan dibuka bila C2 lolos.
  - KL-04 (status) hanya bila C2 lolos **dan** C5 tidak memburuk dibanding A0.
  - KL-05 (OOD) hanya bila C3 lolos.
  - Membuka klaim tetap keputusan pemilik repo di `claims-register.md`, bukan akibat otomatis dari rencana ini.
- **Kontrak:** M1, M2, M3, dan D1 tidak menambah atau mengubah field `ScanReport`. Bila pemilihan M2b mengubah definisi BR-24, `business-rules.md` diubah lebih dulu, dan field `ood_score` tetap ada.

## 8. Yang tidak termasuk epoch 1

| Butir | Usulan | Alasan |
| --- | --- | --- |
| **P2** — profil v2: inkonsistensi representasi kategorikal (I-21) dan outlier kategorikal | **Ditunda ke epoch 2 [T]** | Butuh skema profil v2, run ulang seluruh korpus, dan versi artefak baru dengan `profile_schema_version` berbeda (BR-23). Bila digabung dengan M1–D1, efeknya tidak bisa diatribusikan. Tanpa ground truth E4 (I-13), lengan ini juga tidak punya data nyata untuk divalidasi |
| Meta-model ΔAUC relatif | Tidak dijalankan | Tidak punya hipotesis sendiri (I-11, G3-4) |
| Simulator what-if (BR-44) | Tidak dijalankan | Di luar klaim yang dibuktikan |
| Data pengguna R1 | Tidak dipakai | Data mentah tidak disimpan (AC-6, ADR 0015) |

## 9. Eksekusi dan pelestarian

| Butir | Ketentuan |
| --- | --- |
| Nama eksperimen dan run store **[T]** | `ep1-model` (M1–M3), `ep1-data` (D1), `ep1-holdout` (bagian 6), di `runs/<nama>/` |
| Kebersihan kode | Run dari worktree terpisah dengan `git_dirty` = false di semua baris (pelajaran I-12b) |
| Proyeksi biaya | Ditulis sebelum `ep1-data` dan `ep1-holdout` dijalankan. Aturan P8 epoch 0 tetap berlaku: pindah ke VM awan bila waktu nyata > 2× proyeksi. Proyeksi epoch 0 berulang kali terlalu optimistis (I-12) |
| Grid korupsi | Grid `1.0.0` tetap di `configs/corruption.yaml`. Grid `1.1.0` di berkas baru, agar grid yang dibekukan tidak berubah |
| Angka | Dibaca dari run store dan `report.json` tiap eksperimen, bukan diketik manual |
| Penutupan | Arsip, `MANIFEST.md`, `insights.md`, dan `closure.md` di `docs/epochs/epoch-1/` (ADR 0013 butir 4). Holdout epoch 2 disegel sebelum epoch 1 ditutup |

## 10. Hal terbuka yang harus ditutup sebelum pembekuan

| # | Hal terbuka **[T]** | Rekomendasi agent | Alternatif |
| --- | --- | --- | --- |
| 1 | Margin non-inferiority δ untuk M3, D1, dan C1b | 0,0005, ±14% dari median MAE meta-model epoch 0 sebesar 0,0035 (I-01) | 0,001 (lebih longgar); 0,005 seperti H1b (terlalu longgar untuk membandingkan dua meta-model) |
| 2 | Kandidat skor OOD M2 | M2a dan M2b | Hanya M2a, agar definisi BR-24 tidak berubah |
| 3 | Kriteria kemonotonan per desil | Spearman desil ≥ 0,8 dan MAE desil teratas tertinggi | Hanya Spearman desil |
| 4 | Fitur yang dikecualikan dari monotone constraint | `missing_target_assoc`, `missing_feature_assoc` | Tanpa pengecualian |
| 5 | Cakupan D1: level baru, jumlah dataset noise floor > 0,01, learner kedua | Seperti tabel D1 | Tanpa learner kedua; atau tanpa dataset tambahan (H5 tetap tidak informatif) |
| 6 | Aturan masuk kandidat (bagian 5) | Seperti tabel bagian 5 | M1 hanya masuk bila X1-1 lolos penuh (≥ 80%) |
| 7 | Protokol run holdout dan tanpa `ablation_run` | Seperti bagian 6 | Ablation di holdout agar H2b menjadi konfirmatori (biaya lebih besar) |
| 8 | P2 (profil v2, I-21) | Ditunda ke epoch 2 | Masuk epoch 1 sebagai lengan terakhir setelah kandidat dipilih |
| 9 | Nama eksperimen dan run store | Seperti bagian 9 | — |

## 11. Riwayat revisi

| Tanggal | Perubahan |
| --- | --- |
| 17/11/2026 | Draf pertama, sebelum run epoch 1 apa pun |
