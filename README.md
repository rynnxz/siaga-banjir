# Peta Banjir Medan (+ Pratinjau Sumut Beta)

> **Dashboard Analitik Spasial 3D/2D, Benchmark 3 Model ML H3, Simulator What-If, dan AI Analis Grounded** untuk pemetaan risiko banjir **Seluruh Sumatera Utara (33 Kab/Kota · 1.690 sel H3 res-6)**, **Koridor Mebidang (Medan · Deli Serdang incl. Depan Unimed · Binjai · 3.398 sel H3 res-8)**, dan **Detail Kota Medan (151 kelurahan · 2.269 sel H3 res-9)**.
>
> **Disclaimer**: Seluruh skor kerawanan H3, simulasi What-If, dan analisis AI bersifat **indikatif berbasis data terbuka**, **BUKAN** peringatan dini resmi pemerintah. Untuk kondisi darurat, hubungi **112** atau pantau kanal resmi **BMKG** dan **BPBD Kota Medan** (`https://bpbd.medan.go.id/`).

---

## 1. Arsitektur Produk 3 Tab Bersih

| Tab | Rute | Fitur & Visualisasi Utama |
|---|---|---|
| **1. Peta & AI** | `/` | Peta 3D/2D MapLibre GL JS (OpenFreeMap gratis, 0 `tile.openstreetmap.org`, auto-2D fallback), **Switcher Wilayah bebas region-lock** (`Sumut 33 Kab/Kota` · `Mebidang +Deli Serdang/Unimed` · `Medan Res-9`) + **Filter 4 Kategori Risiko** (`Semua` · `Sungai/DAS` · `Rob Pesisir` · `Urban/Drainase`), pencarian 184+ wilayah termasuk Depan Unimed, layer **Skor Kerawanan H3 (0–100)** aktif default + panel **"Kenapa Skor Ini?"** (7 faktor fisik-hidrologi + kelembapan tanah live), **Simulator What-If 3D** lintas semua cakupan wilayah (*skala vertikal dilebihkan* + delta sel/km²), **Cuaca 3 Hari BMKG & Kelembapan Tanah Open-Meteo**, dan **Tanya AI Analis** (`GET`/`POST /api/ai-analyst` dengan **pop-up & badge pembeda otomatis** antara `API Key Gemini Belum Terpasang / Mode Lokal` vs `Gemini AI Live Aktif`). Fokus 100% pada analitik data terbuka (tanpa fitur Lapor Warga & tanpa Rute Aman). |
| **2. Analitik & ML** | `/riwayat` | Analitik riwayat **134 kejadian banjir terverifikasi lintas 30 Kab/Kota Sumut** (**67 Kota Medan** + **67 Sumut & Deli Serdang** incl. **15 Deli Serdang / 4 koridor Depan Unimed – Percut Sei Tuan**, 2020–2026): filter sinkron, 4 KPI, **3 Insight & 2 Rekomendasi**, kartu ECharts **Perbandingan 3 Model ML & Feature Importance** (+ PNG), 4 grafik riwayat incl. **Matriks Panas 21×12**, peta koroplet interaktif, ekspor CSV, dan sub-tab **Untuk Instansi** (`/riwayat?tab=instansi`: Top-10 Medan, **Cetak / PDF**, draf resmi & kanal `112`/`.go.id`). |
| **3. Data & Metode** | `/referensi` | Arsitektur **Data → ML (scikit-learn) → AI Grounded**, transparansi metrik 3 model ML & batasan jujur (DEM 30 m, centroid kelurahan, autokorelasi spasial), katalog **18 sumber terbuka terverifikasi**, akses darurat `112`, dan kebijakan privasi **UU PDP**. |

---

## 2. Benchmark 3 Model ML Nyata (`scikit-learn`)

Dievaluasi secara ketat pada `data/h3_features.csv` (**2.269 sel H3 res-9**, 640 positif / 1.629 negatif, prevalensi `0,282`) hanya menggunakan **6 fitur fisik murni** pada CV (HAND DEM 30 m, sungai OSM, cekungan & D8 TWI DEM 30 m, permukaan kedap air **ESA WorldCover 10 m**, padat OSM, lereng datar; tanpa `kerapatan_kejadian_historis`, **nol data leakage**). Seluruh angka diekspor langsung ke [`data/calibration_metrics.json`](./data/calibration_metrics.json):

| Model (6 Fitur Fisik) | ROC-AUC 5-Fold CV | PR-AUC CV | Brier ↓ | F1 | Spatial GroupKFold | Temporal Fisik (2025–26) | Temporal Hybrid (60/40) |
|---|---:|---:|---:|---:|---:|---:|---:|
| **1. Bobot Hipotesis Fisik** (baseline) | `0,573 ± 0,030` | `0,328` | `0,293` | `0,445` | `0,574` | `0,587` | `0,744` |
| **2. Logistic Regression** (`class_weight=balanced`) | `0,654 ± 0,039` | `0,380` | `0,233` | `0,483` | `0,614` | `0,655` | `0,765` |
| **3. Random Forest** (`depth=8, leaf=6, balanced`) | **`0,751 ± 0,037`** | **`0,507`** | **`0,200`** | **`0,561`** | **`0,655`** | **`0,693`** | **`0,775`** |

- **Feature Importance (Random Forest Gini / Permutation ROC-AUC Drop)**: Permukaan Kedap Air ESA WorldCover 10 m **`30,4%`** (`+0,104`), Kepadatan Bangunan OSM `26,6%` (`+0,073`), Kedekatan Sungai OSM `17,2%` (`+0,068`), Elevasi Relatif HAND DEM 30 m `11,6%` (`+0,028`), Kerataan Lereng DEM 30 m `7,5%` (`+0,005`), Cekungan & D8 TWI DEM 30 m `6,8%` (`-0,003`).
- **Keterbatasan Jujur**:
  1. **Copernicus DEM GLO-30 (30 m)** sudah diperkaya D8 TWI, kedalaman cekungan mikro, dan tutupan kedap air **ESA WorldCover 10 m**, namun belum menangkap dimensi fisik gorong-gorong/parit tertutup.
  2. **Label centroid kelurahan**: 67 kejadian historis BPBD/BNPB dicatat di level kelurahan, sehingga penurunan ROC-AUC dari `StratifiedKFold (0,751)` ke `StratifiedGroupKFold (0,655)` menunjukkan pengaruh autokorelasi spasial antar-sel bertetangga.
  3. **Probabilitas `class_weight=balanced`** menggeser probabilitas mentah mendekati `0,5` demi deteksi kelas banjir.
  4. **Cakupan multi-resolusi**: Kota Medan memakai grid H3 res-9 (`2.269 sel`), Mebidang (Medan · Deli Serdang/Unimed · Binjai) memakai H3 res-8 (`3.398 sel`, RF CV ROC-AUC **`0,921`**), dan seluruh 33 Kab/Kota Sumut memakai H3 res-6 (`1.690 sel`, RF CV ROC-AUC **`0,768`**, 17/17 tile Copernicus DEM GLO-30 + 1.690/1.690 ESA WorldCover 10 m).

---

## 3. Cara Menjalankan & Reproduksibilitas

### A. Aplikasi Web (Tanpa Login / Tanpa Ketergantungan Turnstile)
```bash
npm install
cp .env.example .env.local   # Opsional: tanpa env pun berjalan 100% dengan data lokal & fallback AI deterministik
npm run dev                  # Buka http://localhost:3000
```

Variabel lingkungan opsional di `.env.local` (gitignored — jangan pernah commit kunci rahasia):
- `GEMINI_API_KEY` *(server-only)* — kunci Gemini API untuk `GET`/`POST /api/ai-analyst` (mendukung **Google AI Studio `AIza...`** lewat Interactions API v1 maupun **Vertex AI Express Mode `AQ....`** lewat `aiplatform.googleapis.com`; default `gemini-4-hydrogen` dengan cadangan `gemini-3.5-flash-lite`). Bila kosong, UI menampilkan **pop-up & badge amber Mode Lokal**; bila terpasang, UI beralih ke **badge hijau Gemini AI Live**.
- `GEMINI_MODEL` *(opsional)* — default `gemini-4-hydrogen`.
- `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` *(opsional)* — koneksi PostGIS bila digunakan.

### B. Verifikasi Kualitas & Build Produksi
```bash
npm run typecheck            # TypeScript strict check
npm run lint                 # ESLint
npm test                     # Vitest unit & compliance suite (18 file, 64 tes)
npx next build --webpack     # Production build (sesuai CI)
```

### C. Reproduksibilitas Pipeline Data & Benchmark ML (Python)
```bash
python -m venv .venv
# Windows: .\.venv\Scripts\activate   |   Linux/Mac: source .venv/bin/activate
pip install -r scripts/requirements.txt

python scripts/build_admin_areas.py           # 21 kecamatan & 151 kelurahan Kota Medan (12.71.*)
python scripts/geocode_flood_events.py        # Geocode 67 kejadian historis Kota Medan (67/67 cocok)
python scripts/build_h3_features.py           # Ekstrak 2.269 sel H3 res-9 + Copernicus DEM GLO-30 (30 m)
python scripts/fetch_worldcover_mebidang.py   # Unduh potongan COG ESA WorldCover 10 m Mebidang
python scripts/enrich_h3_hydrology.py         # Hitung D8 TWI, cekungan DEM 30 m & kedap air ESA 10 m di 3 grid H3
python scripts/compute_scores.py --dry-run    # Benchmark 3 model ML (6 fitur) & ekspor calibration_metrics.json + GeoJSON H3
```

---

## 4. Sumber Data (18 Sumber Terverifikasi), Atribusi & Privasi UU PDP

Katalog lengkap tersedia di [`data/sources.csv`](./data/sources.csv) dan halaman `/referensi`:
- **Peta & Tile**: `© OpenStreetMap contributors` (ODbL 1.0) melalui tile vektor **OpenFreeMap** (`tiles.openfreemap.org/planet`). Nol penggunaan `tile.openstreetmap.org`.
- **Cuaca & Hidrologi**: **BMKG** (API `adm4` cache 3 jam & RSS Nowcast Sumut ketat) dan **Open-Meteo** (hujan per jam + kelembapan tanah live `soil_moisture_0_to_1cm`/`3_to_9cm`, CC BY 4.0 non-komersial).
- **Elevasi, Tutupan Lahan & Batas**: **Copernicus DEM GLO-30** (ESA/Airbus Open Data: elevasi, HAND, lereng, D8 TWI & cekungan), **ESA WorldCover 10 m v200/2021** (CC BY 4.0: fraksi beton/kedap air vs resapan hijau), **GADM 4.1**, **Kemendagri / `cahyadsn/wilayah`**.
- **Riwayat Kebencanaan**: **BNPB/DIBI**, **BPBD Kota Medan**, serta fakta terstruktur + `source_url` dari 8 media terverifikasi (nol salin teks artikel berita).
- **Privasi UU PDP**: Tanpa akun/login, tanpa pengumpulan data pribadi atau foto pengguna, dan tanpa penyimpanan alamat IP mentah (rate-limit `POST /api/ai-analyst` memakai hash SHA-256 sementara di memori).
