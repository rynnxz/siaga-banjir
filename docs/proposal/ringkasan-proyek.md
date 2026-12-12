# RINGKASAN PROYEK: PETA BANJIR MEDAN

> **Format PDF Final (Guidebook Hal. 11)**: Ukuran **A4**, font **Times New Roman 12 pt**, spasi **1,5**, maksimal **3 halaman** (`RINGKASAN_NamaTim_NamaKampus.pdf`). Versi siap cetak PDF tersedia di [`RINGKASAN_A4_SIAP_PDF.html`](./RINGKASAN_A4_SIAP_PDF.html).

- **Judul Karya**: Peta Banjir Medan: Dashboard Analitik Spasial 3D/2D, Benchmark 3 Model ML H3, Simulator What-If, dan AI Analis Grounded
- **Nama Tim / Anggota**: `[Isi Nama Tim - Ketua & Anggota]`
- **Perguruan Tinggi**: `[Isi Nama Universitas / Politeknik]`
- **URL Dashboard Publik**: `[Isi URL Produksi Vercel]` · **Repo**: `https://github.com/rynnxz/siaga-banjir`

## 1. Permasalahan & Tujuan Analisis
Kota Medan (21 kecamatan, 151 kelurahan) berulang kali dilanda banjir luapan DAS Deli, Babura, Belawan, dan Sunggal serta rob pesisir Belawan–Marelan. Namun data historis, prakiraan cuaca BMKG, elevasi DEM 30 m, dan simulasi dampak drainase masih terpisah tanpa analitik spasial terbuka. **Peta Banjir Medan** (+ *Pratinjau Sumut beta*) menjawab tiga pertanyaan utama: (1) kelurahan dan bulan mana paling prioritas pra-Oktober (2020–2026)? (2) bagaimana perbandingan performa 3 model ML risiko banjir pada 2.269 sel H3 beserta batasannya? (3) berapa penurunan risiko dari skenario intervensi drainase dan rob?

## 2. Dataset & Kualitas Data (18 Sumber Terbuka Terverifikasi)
Seluruh 18 sumber terbuka teraudit di `/referensi`: (a) batas Kemendagri `12.71.*` 21 kecamatan & 151 kelurahan Medan + 33 Kab/Kota Sumut (GADM 4.1 + `cahyadsn/wilayah`, 0 unmatched); (b) **67 kejadian unik Kota Medan** + 32 kejadian *Pratinjau Sumut (beta)* (2020–2026) dari BPBD, BNPB/DIBI, serta fakta terstruktur + `source_url` 8 media (nol salin teks berita), dengan definisi baku **1 kejadian = kombinasi unik (kelurahan, tanggal WIB)**; (c) **Copernicus DEM GLO-30 (30 m)**, 280 segmen sungai & 1.857 arteri OSM pada **2.269 sel H3 res-9** (~0,1 km²); (d) API Prakiraan 3 Hari BMKG (cache 3 jam), RSS Nowcast Sumut ketat, dan Open-Meteo (CC BY 4.0). Nol pengumpulan data pribadi/login (patuh UU PDP).

## 3. Benchmark 3 Model ML (`scikit-learn`) & Batasan Jujur
Evaluasi 4 fitur fisik murni tanpa *data leakage* (*5-fold StratifiedKFold*, *StratifiedGroupKFold* per kelurahan, dan uji temporal out-of-fold 2020–2024 → 2025–2026 pada 2.269 sel H3; 640 positif / 1.629 negatif, prevalensi 0,282):
1. **Bobot Hipotesis Fisik (baseline)**: ROC-AUC CV `0,541`, PR-AUC `0,325`, Brier `0,324`, F1 `0,418`, GroupKFold `0,539`, temporal fisik `0,557` / hybrid `0,730`.
2. **Logistic Regression (`class_weight=balanced`)**: ROC-AUC CV `0,609 ± 0,039`, PR-AUC `0,342`, Brier `0,242`, F1 `0,434`, GroupKFold `0,556`, temporal fisik `0,631` / hybrid tertinggi **`0,759`**.
3. **Random Forest (`max_depth=8, min_samples_leaf=6, balanced`)**: ROC-AUC CV tertinggi **`0,716 ± 0,027`**, PR-AUC **`0,469`**, Brier **`0,211`**, F1 **`0,524`**, GroupKFold **`0,594`**, temporal fisik **`0,651`** / hybrid `0,742` (RF Gini: kepadatan bangunan `47,6%`, jarak sungai `24,3%`, HAND DEM `17,4%`, lereng `10,7%`).

Keterbatasan dicatat jujur: Copernicus DEM 30 m belum menangkap drainase mikro, label berbasis centroid kelurahan, dan penurunan SKF (`0,716`) ke GroupKFold (`0,594`) menunjukkan efek autokorelasi spasial. Skor berlabel **"indikatif, bukan peringatan resmi"**.

## 4. Produk 3 Halaman Inti & Visualisasi Utama
- **Halaman 1 — Peta & AI (`/`)**: Peta 3D/2D OpenFreeMap (0 `tile.openstreetmap.org`, auto-2D perangkat ringan), layer **Skor H3 (0–100)** aktif default + panel *"Kenapa Skor Ini?"* (5 kontribusi + perbandingan 3 model ML per sel), **Simulator What-If 3D** (Hujan 0–100 mm/jam, Rob +0–2,5 m, Intervensi Drainase 0–50% → blok biru 3D `×8` skala dilebihkan), **Cuaca 3 Hari BMKG**, dan **Tanya AI Analis** (`POST /api/ai-analyst` Gemini server-side + fallback data 100% grounded, 4 tombol 1-tap juri, guardrail off-topic, rate-limit hash).
- **Halaman 2 — Analitik & ML (`/riwayat`)**: Filter sinkron, 4 KPI, 3 Insight & 2 Rekomendasi terbuka, kartu ECharts **Perbandingan 3 Model ML & Feature Importance** (+ PNG), 4 grafik riwayat incl. **Matriks Panas 21×12**, koroplet, ekspor CSV, dan sub-tab **Untuk Instansi** (Top-10 Medan, Cetak/PDF, draf resmi & kanal 112/`.go.id`).
- **Halaman 3 — Data & Metode (`/referensi`)**: Alur arsitektur **Data → ML → AI Grounded**, batasan model jujur, katalog 18 sumber, darurat 112, dan privasi UU PDP. Teruji **64/64 unit test PASS**.

## 5. Insight Utama (3) & Rekomendasi Berbasis Bukti (2)
1. **Insight 1 — Puncak Musiman Tajam**: **79% (53/67)** kejadian Medan terjadi Oktober–Desember dengan puncak **November (37 kejadian)**.
2. **Insight 2 — Konsentrasi Spasial Tinggi**: **61% kejadian** terpusat di Top-10 kelurahan (Aur 8, Gedung Johor 7, Sei Mati 4, Belawan I 4, Beringin 4).
3. **Insight 3 — Dua Rezim Banjir Non-Linear**: Maimun–Johor–Sunggal didominasi luapan DAS padat sedangkan Belawan–Marelan–Labuhan dipicu rob pesisir (<5 m), menjelaskan keunggulan Random Forest (+0,107 AUC vs linear).
4. **Rekomendasi 1 (Pra-Oktober Terpisah Mekanisme)**: Prioritaskan pengerukan drainase & pompa DAS di Maimun–Johor–Sunggal serta tanggul & pintu klep rob di Belawan–Marelan–Labuhan sebelum Oktober.
5. **Rekomendasi 2 (Briefing BPBD Berbasis Skenario)**: Gunakan **Simulator What-If H3**, **AI Analis Grounded**, dan cetak PDF sub-tab `Untuk Instansi` untuk kesiapsiagaan cepat menuju kanal resmi **112** & `bpbd.medan.go.id`.

## 6. Tools & Lampiran 2: AI Assistance Disclosure
**Tools**: Next.js 16 (TS), Tailwind v4, MapLibre GL v6 + OpenFreeMap, ECharts v6, Valhalla, Gemini API (`gemini-4-hydrogen` server-side), Python (`h3`, `rasterio`, `scikit-learn`), Vitest, Vercel.

| No. | Tools AI | Tujuan penggunaan | Bagian karya yang terkait |
|---|---|---|---|
| 1 | Antigravity AI Coding Assistant | Membantu arsitektur 3 halaman web, Simulator What-If 3D, integrasi ECharts, optimasi performa, dan pengujian otomatis (seluruh data & hasil diverifikasi tim). | Halaman `/`, `/riwayat`, `/referensi`, `whatIfSimulator.ts`, 64 unit test |
| 2 | Antigravity AI Coding Assistant | Membantu skrip Python ekstraksi Copernicus DEM 30 m, grid H3 res-9, dan benchmark 3 model ML `scikit-learn` tanpa data leakage (nol data fiktif). | `build_h3_features.py`, `compute_scores.py`, `calibration_metrics.json` |
| 3 | Gemini API (`gemini-4-hydrogen`) & Image Gen | Mesin opsional server-side panel *Tanya AI Analis* terkunci 100% pada JSON data terbuka (+ fallback deterministik) serta draf logo maskot WebP 3,6 KB. | `POST /api/ai-analyst`, `AiAnalystPanel`, `logo-siaga-medan.webp` |
