# Peta Banjir Medan (+ Pratinjau Sumut Beta)

> **Dashboard Analitik Spasial 3D/2D, Benchmark 3 Model ML H3, Simulator What-If, dan AI Analis Grounded** untuk pemetaan risiko banjir **Kota Medan** (21 kecamatan · 151 kelurahan · 2.269 sel H3 res-9), dilengkapi cakupan regional **Pratinjau Sumut (beta)**.
>
> **Disclaimer**: Seluruh skor kerawanan H3, simulasi What-If, dan analisis AI bersifat **indikatif berbasis data terbuka**, **BUKAN** peringatan dini resmi pemerintah. Untuk kondisi darurat, hubungi **112** atau pantau kanal resmi **BMKG** dan **BPBD Kota Medan** (`https://bpbd.medan.go.id/`).

---

## 1. Arsitektur Produk 3 Tab Bersih

| Tab | Rute | Fitur & Visualisasi Utama |
|---|---|---|
| **1. Peta & AI** | `/` | Peta 3D/2D MapLibre GL JS (OpenFreeMap gratis, 0 `tile.openstreetmap.org`, auto-2D fallback perangkat ringan), pencarian 151 kelurahan Medan (+ sync `adm4` cuaca), layer **Skor Kerawanan H3 (0–100)** aktif default + panel **"Kenapa Skor Ini?"** (5 faktor kontribusi + perbandingan 3 model ML per sel), **Simulator What-If 3D** (Curah Hujan `0–100 mm/jam` + Pasang Rob `+0–2,5 m` + Intervensi Drainase `0–50%` → blok biru 3D `×8` *skala vertikal dilebihkan* + delta sel/km²), **Cuaca 3 Hari BMKG**, Rute Aman Valhalla (modal Alat, manual + cache 10 mnt), dan panel **Tanya AI Analis** (`POST /api/ai-analyst` grounded 100% + 4 tombol cepat juri + guardrail off-topic). |
| **2. Analitik & ML** | `/riwayat` | Analitik riwayat **67 kejadian unik Medan** + 32 *Pratinjau Sumut (beta)* (2020–2026) dengan definisi baku **`1 kejadian = kombinasi unik (kelurahan, tanggal)`**: filter sinkron, 4 KPI, **3 Insight & 2 Rekomendasi** terbuka langsung, kartu ECharts **Perbandingan 3 Model ML & Feature Importance** (+ PNG), 4 grafik riwayat incl. **Matriks Panas 21×12**, peta koroplet interaktif, ekspor CSV, dan sub-tab **Untuk Instansi** (`/riwayat?tab=instansi`: Top-10 Medan, **Cetak / PDF**, draf resmi & kanal `112`/`.go.id`). |
| **3. Data & Metode** | `/referensi` | Arsitektur **Data → ML (scikit-learn) → AI Grounded**, transparansi metrik 3 model ML & batasan jujur (DEM 30 m, centroid kelurahan, autokorelasi spasial), katalog **18 sumber terbuka terverifikasi**, akses darurat `112`, dan kebijakan privasi **UU PDP**. |

---

## 2. Benchmark 3 Model ML Nyata (`scikit-learn`)

Dievaluasi secara ketat pada `data/h3_features.csv` (**2.269 sel H3 res-9**, 640 positif / 1.629 negatif, prevalensi `0,282`) hanya menggunakan **4 fitur fisik murni** pada CV (tanpa `kerapatan_kejadian_historis`, **nol data leakage**). Seluruh angka diekspor langsung ke [`data/calibration_metrics.json`](./data/calibration_metrics.json):

| Model (4 Fitur Fisik) | ROC-AUC 5-Fold CV | PR-AUC CV | Brier ↓ | F1 | Spatial GroupKFold | Temporal Fisik (2025–26) | Temporal Hybrid (60/40) |
|---|---:|---:|---:|---:|---:|---:|---:|
| **1. Bobot Hipotesis Fisik** (baseline) | `0,541 ± 0,026` | `0,325` | `0,324` | `0,418` | `0,539` | `0,557` | `0,730` |
| **2. Logistic Regression** (`class_weight=balanced`) | `0,609 ± 0,039` | `0,342` | `0,242` | `0,434` | `0,556` | `0,631` | **`0,759`** |
| **3. Random Forest** (`depth=8, leaf=6, balanced`) | **`0,716 ± 0,027`** | **`0,469`** | **`0,211`** | **`0,524`** | **`0,594`** | **`0,651`** | `0,742` |

- **Feature Importance (Random Forest Gini / Permutation ROC-AUC Drop)**: Kepadatan Bangunan OSM `47,6%` (`+0,142`), Kedekatan Sungai OSM `24,3%` (`+0,078`), Elevasi Relatif HAND DEM 30 m `17,4%` (`+0,037`), Kerataan Lereng DEM 30 m `10,7%` (`-0,002`).
- **Keterbatasan Jujur**:
  1. **Copernicus DEM GLO-30 (30 m)** belum menangkap saluran drainase mikro atau tanggul sempit perkotaan.
  2. **Label centroid kelurahan**: 67 kejadian historis BPBD/BNPB dicatat di level kelurahan, sehingga penurunan ROC-AUC dari `StratifiedKFold (0,716)` ke `StratifiedGroupKFold (0,594)` menunjukkan pengaruh autokorelasi spasial antar-sel bertetangga.
  3. **Probabilitas `class_weight=balanced`** menggeser probabilitas mentah mendekati `0,5` demi deteksi kelas banjir.
  4. **Cakupan ML spasial**: grid H3 res-9 khusus 151 kelurahan Kota Medan; 32 kejadian regional Sumut berlabel eksplisit **Pratinjau Sumut (beta)**.

---

## 3. Cara Menjalankan & Reproduksibilitas

### A. Aplikasi Web (Tanpa Login / Tanpa Ketergantungan Turnstile)
```bash
npm install
cp .env.example .env.local   # Opsional: tanpa env pun berjalan 100% dengan data lokal & fallback AI deterministik
npm run dev                  # Buka http://localhost:3000
```

Variabel lingkungan opsional di `.env.local` (gitignored — jangan pernah commit kunci rahasia):
- `GEMINI_API_KEY` *(server-only)* — kunci Gemini API untuk `POST /api/ai-analyst` (model default `gemini-4-hydrogen`). Bila kosong atau mencapai limit, sistem otomatis memakai mesin deterministik yang 100% grounded pada JSON data nyata.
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
python scripts/compute_scores.py --dry-run    # Benchmark 3 model ML & ekspor calibration_metrics.json + GeoJSON H3
```

---

## 4. Sumber Data (18 Sumber Terverifikasi), Atribusi & Privasi UU PDP

Katalog lengkap tersedia di [`data/sources.csv`](./data/sources.csv) dan halaman `/referensi`:
- **Peta & Tile**: `© OpenStreetMap contributors` (ODbL 1.0) melalui tile vektor **OpenFreeMap** (`tiles.openfreemap.org/planet`). Nol penggunaan `tile.openstreetmap.org`.
- **Cuaca & Hidrologi**: **BMKG** (API `adm4` cache 3 jam & RSS Nowcast Sumut ketat) dan **Open-Meteo** (CC BY 4.0 non-komersial).
- **Elevasi & Batas**: **Copernicus DEM GLO-30** (ESA/Airbus Open Data), **GADM 4.1**, **Kemendagri / `cahyadsn/wilayah`**.
- **Riwayat Kebencanaan**: **BNPB/DIBI**, **BPBD Kota Medan**, serta fakta terstruktur + `source_url` dari 8 media terverifikasi (nol salin teks artikel berita).
- **Privasi UU PDP**: Tanpa akun/login, tanpa pengumpulan data pribadi atau foto pengguna, dan tanpa penyimpanan alamat IP mentah (rate-limit `POST /api/ai-analyst` memakai hash SHA-256 sementara di memori).
