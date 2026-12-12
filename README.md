# Peta Banjir Medan

> Aplikasi web peta 3D/2D multi-device (mobile, tablet, desktop) untuk memantau kerawanan banjir, laporan warga berfoto secara anonim, cuaca BMKG, dan analitik riwayat banjir **Kota Medan** (21 kecamatan · 151 kelurahan), dilengkapi cakupan **Pratinjau Sumut (beta)**.
>
> **Disclaimer**: Seluruh skor kerawanan H3, heatmap, dan simulasi genangan bersifat **indikatif berbasis open data**, **BUKAN** peringatan dini resmi pemerintah. Untuk kondisi darurat, hubungi **112** atau pantau kanal resmi **BMKG** dan **BPBD Kota Medan** (`https://bpbd.medan.go.id/`).

---

## 1. Fitur Utama (Arsitektur 3 Tab Inti)

| Tab / Modul | Rute | Kemampuan Utama |
|---|---|---|
| **Peta** | `/` | Peta 3D/2D MapLibre GL JS (bangunan 3D OSM via OpenFreeMap, 0 `tile.openstreetmap.org`, auto-2D pada perangkat lambat/`prefers-reduced-motion`), cari 151 kelurahan Medan (auto-sync `adm4` cuaca), layer **Skor Kerawanan H3 (0–100)** (lazy-fetch 1,2 MB) + panel **"Kenapa Skor Ini?"**, sheet **Cuaca 3 Hari BMKG**, **Paspor 0/6** anonim, dan **Alat** (**Rute Aman Valhalla** manual + cache 10 menit & **Simulasi DEM 30 m**). |
| **Lapor Banjir** | Sheet di `/` | Alur cepat **≤4 ketukan** tanpa akun wajib: foto WAJIB (kompres WebP `<500 KB`, EXIF dibaca lalu dihapus, peringatan privasi wajah/pelat), default **Titik** (auto-pin EXIF/GPS & auto-isi kelurahan) + 1-tap **Garis 3D / Area 3D** (blok biru 3D dengan tinggi = kedalaman × eksagerasi `×8` *"skala vertikal dilebihkan"*), konfirmasi warga, aturan **"Sudah surut"** (≥2 suara atau 1 suara + foto bukti), badge **"Belum terverifikasi"**, dan tombol **Bagikan WA** (Web Share / `wa.me` deep-link). |
| **Riwayat (+Untuk Instansi)** | `/riwayat` | Analitik riwayat banjir dengan definisi baku **`1 kejadian = kombinasi unik (kelurahan, tanggal)`**: 4 KPI, grafik ECharts (bulanan, tahunan, peringkat kecamatan, **Matriks Panas 21×12** + unduh PNG), ekspor CSV, filter cakupan Medan vs **Pratinjau Sumut (beta)**, serta sub-tab **Untuk Instansi** (`/riwayat?tab=instansi`: Top-10 kelurahan berulang, Cetak/PDF, draf pesan resmi, akses 112 & kanal `.go.id`). |
| **Data & Info** | `/referensi` | Katalog **18 sumber data** (jenis, lisensi, jumlah catatan riil, tautan), transparansi metodologi & ROC-AUC, keterbatasan data, kebijakan privasi UU PDP, dan atribusi penuh. |

> Rute lama (`/cuaca`, `/lencana`, `/labs`, `/pemerintah`) tetap aktif sebagai server redirect deep-link ke sheet/sub-tab yang sesuai.

---

## 2. Cara Menjalankan Secara Lokal

### Prasyarat
- **Node.js 20+** & npm
- Opsional (untuk reproduksi pipeline data/ML): **Python 3.11+**
- Opsional (untuk penyimpanan laporan permanen & realtime): akun gratis **Supabase** (PostGIS + Storage)

### A. Menjalankan Aplikasi Web
```bash
npm install
cp .env.example .env.local   # Opsional: tanpa Supabase pun aplikasi berjalan dengan data lokal + contoh uji berlabel
npm run dev                  # Buka http://localhost:3000
```

### B. Variabel Lingkungan (`.env.local` — gitignored)
Salin dari [`.env.example`](./.env.example). Jangan pernah commit kunci rahasia ke git.
- `NEXT_PUBLIC_SUPABASE_URL` — URL proyek Supabase
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (atau `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) — kunci publik Supabase
- `SUPABASE_SERVICE_ROLE_KEY` (atau `SUPABASE_SECRET_KEY`) — **hanya server-side / skrip lokal**, tidak pernah dikirim ke klien
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET_KEY` — Cloudflare Turnstile (di `NODE_ENV=production`, `POST /api/reports` **fail-closed HTTP 503** bila `TURNSTILE_SECRET_KEY` kosong agar tidak terbuka tanpa proteksi bot)
- Opsional: `NEXT_PUBLIC_PMTILES_URL` (cadangan PMTiles lokal), `NEXT_PUBLIC_VAPID_PUBLIC_KEY`

### C. Verifikasi Kualitas, Build & Smoke Test
```bash
npm run typecheck            # TypeScript strict check
npm run lint                 # ESLint
npm test                     # Unit & regression tests (Vitest)
npx next build --webpack     # Production build (sesuai CI)

# Smoke test pasca-deploy (atau lokal dengan --allow-local-preview)
node scripts/smoke_post_deploy.mjs http://localhost:3000 --allow-local-preview

# Smoke test alur lapor 10x berulang
node scripts/smoke_report_10x.mjs
```

### D. Reproduksibilitas Pipeline Data & Kalibrasi Flood Score H3
```bash
python -m venv .venv
# Windows: .\.venv\Scripts\activate   |   Linux/Mac: source .venv/bin/activate
pip install -r scripts/requirements.txt

python scripts/build_admin_areas.py           # 21 kecamatan & 151 kelurahan Kota Medan (12.71.*)
python scripts/geocode_flood_events.py        # Geocode 67 kejadian historis Kota Medan (67/67 cocok)
python scripts/build_h3_features.py           # Ekstrak 2.269 sel H3 res-9 + Copernicus DEM GLO-30 (30 m)
python scripts/compute_scores.py --dry-run    # Hitung Flood Score v1 & validasi ROC-AUC
```

### E. Deploy ke Vercel & Aktivasi Supabase Live
Panduan langkah demi langkah (migrasi SQL PostGIS `supabase/migrations/ALL_IN_ONE_SQL_EDITOR.sql`, rotasi kunci, seed, env Vercel, Turnstile, dan verifikasi pasca-deploy) tersedia di [`docs/DEPLOY_CHECKLIST.md`](./docs/DEPLOY_CHECKLIST.md).

---

## 3. Sumber Data & Dataset

Seluruh katalog sumber terdokumentasi di [`data/sources.csv`](./data/sources.csv) dan [`DATA_SOURCES.md`](./DATA_SOURCES.md).

| Kelompok | Sumber Utama | Cakupan & Jumlah Data | Lisensi / Ketentuan |
|---|---|---|---|
| **Cuaca & Peringatan** | **BMKG** (API Prakiraan `adm4` & RSS Nowcast Sumut), **Open-Meteo** (Historical & GloFAS) | Prakiraan 3 hari per kelurahan Medan (cache 3 jam), Nowcast Sumut terfilter ketat, arsip hujan harian | BMKG: terbuka (wajib atribusi) · Open-Meteo: **CC BY 4.0** (non-komersial) |
| **Peta & Wilayah** | **OpenStreetMap & OpenFreeMap**, **Kemendagri / cahyadsn/wilayah**, **GADM 4.1** | Tile vektor 3D bangunan OSM & 2D; **21 kecamatan & 151 kelurahan Kota Medan (`12.71.*`)** + batas 33 Kab/Kota Sumut | OSM: **ODbL 1.0** (`© OpenStreetMap contributors`) · cahyadsn: MIT · GADM: non-komersial |
| **Elevasi & Risiko** | **Copernicus DEM GLO-30** (`N03_00_E098_00`, 30 m), **BNPB/DIBI**, **BPBD Kota Medan**, **InaRISK** | **2.269 sel H3 resolusi 9** (~0,1 km²/sel) untuk Kota Medan | Copernicus DEM License (ESA/Airbus) · Data publik pemerintah RI |
| **Riwayat Terstruktur** | Rekap BPBD/BNPB & 8 media terverifikasi (Antara, Kompas, detikSumut, CNN Indonesia, Metro TV, Tirto, Sumut Pos, Suara Sumut) | **67 kejadian Kota Medan (2020–2026)** + **32 kejadian Pratinjau Sumut (beta)** | **Hanya fakta terstruktur + `source_url`** — tidak pernah menyalin teks artikel berita |
| **Laporan Warga** | Laporan komunitas anonim (`flood_reports` + `report_photos`) | Foto wajib (WebP <500 KB, bebas EXIF), titik/garis/area, auto-expire 24 jam | Kontribusi komunitas anonim (bebas data pribadi) |

---

## 4. Metodologi, Kalibrasi & Batasan Jujur

### Definisi Kejadian Banjir
- **1 kejadian banjir** = kombinasi unik **`(kelurahan, tanggal)`**. Beberapa laporan atau berita di kelurahan dan hari yang sama digabung menjadi 1 kejadian.
- Angka pada halaman Riwayat menyatakan **kejadian tercatat**, bukan total kejadian absolut di lapangan.

### Flood Score v1 (2.269 Sel H3 Res-9 Kota Medan)
Skor 0–100 menggabungkan faktor statis (elevasi relatif HAND dari Copernicus DEM 30 m, jarak sungai/kanal OSM, kepadatan bangunan, kemiringan lahan) dengan kerapatan kejadian historis (peluruhan 5 tahun) dan sinyal live hujan/laporan radius 500 m.

Hasil validasi jujur (`data/calibration_metrics.json`):
- **ROC-AUC bobot hipotesis fisik**: **`0,541`** (`0.5414`)
- **ROC-AUC regresi logistik (5-fold CV)**: **`0,609 ± 0,039`** (`0.6091 ± 0.0393`)
- **ROC-AUC uji temporal 2025–2026**: **`0,730`** (`0.7295`)

### Batasan Data & Model yang Wajib Diketahui
1. **Resolusi elevasi 30 m**: Menggunakan Copernicus DEM GLO-30 (30 m) sebagai fallback terbuka karena akses DEMNAS 8 m memerlukan login manual; saluran drainase mikro dan tanggul sempit belum tertangkap penuh.
2. **Label historis berbasis centroid kelurahan**: Kejadian berita/rekap tanpa koordinat jalan tepat dipetakan ke centroid kelurahan, sehingga memperlebar ketidakpastian pada tingkat sel H3 ~0,1 km².
3. **Bobot tampilan tetap memakai hipotesis fisik**: Kalibrasi regresi logistik menaruh `86,4%` bobot pada `dekat_sungai` (3 dari 4 koefisien statis mentah bernilai negatif karena bias lokasi centroid), sehingga bobot hipotesis dipertahankan demi interpretabilitas dan kejujuran.
4. **Cakupan geografis**: Data mendalam (151 kelurahan, 2.269 sel H3, 67 kejadian) berfokus pada **Kota Medan**. Kabupaten/kota lain di Sumatera Utara diberi label eksplisit **Pratinjau Sumut (beta)** dan tidak mengklaim kelengkapan setara Medan.
5. **Visualisasi 3D**: Tinggi blok banjir 3D adalah `kedalaman × 8` (skala vertikal dilebihkan untuk keterbacaan visual, selalu disertai label eksplisit di UI).
6. **Data contoh**: Saat belum ada laporan warga riil di database, marker contoh berlabel pita **`CONTOH DATA RIWAYAT`** dan otomatis menghilang begitu ada ≥1 laporan warga riil.

---

## 5. Atribusi, Privasi & Etika

- **Peta & Tile**: Data peta `© OpenStreetMap contributors` (ODbL 1.0) melalui tile vektor **OpenFreeMap** (`tiles.openfreemap.org/planet`). Aplikasi **tidak pernah** menggunakan `tile.openstreetmap.org`.
- **Cuaca**: Data prakiraan & peringatan dini dari **BMKG** (`data.bmkg.go.id`); data arsip hujan & debit sungai dari **Open-Meteo** (CC BY 4.0, pemakaian non-komersial lomba).
- **Elevasi**: **Copernicus DEM GLO-30** (`© DLR e.V. 2010–2014 & © Airbus Defence and Space GmbH 2014–2018`, disediakan di bawah Copernicus by ESA/Airbus).
- **Kebencanaan**: Rujukan rekap **BNPB/DIBI** dan **BPBD Kota Medan**.
- **Privasi (UU PDP)**: Tanpa login wajib dan tanpa pengumpulan nama/telepon/email; seluruh metadata **EXIF foto dihapus di browser** sebelum diunggah; perangkat hanya diidentifikasi lewat hash anonim (`device_hash`) tanpa menyimpan alamat IP mentah.

---

## 6. Lampiran Referensi Desain UI (§2b)

Token desain utama (`src/app/globals.css`) mengikuti spesifikasi visual penuh layar mobile-first:
- **Palet**: `--water:#9CC3E8`, `--ground:#BBD6F0`, `--bldg:#A9CBEB`, `--bldg-side:#8FB7DE`, `--road:#EAF3FB`, `--route:#E39A0B`, `--park:#6FBF73`, `--river:#1F3F86`, `--forest:#0E4A2E`, `--amber:#F0A818`, `--navy:#1E3A8A`, `--paper:#F6EFE0`, skala air `--flood-1:#9BE7FF` → `--flood-4:#0B2E9E`.
- **Tipografi**: `Fraunces` italic (nama tempat/marker), `Bebas Neue` (banner info), `Inter` (UI).
- **Ciri visual**: Bangunan OSM 3D biru pastel tanpa outline hitam, kartu polaroid miring `Paspor 0/6`, banner kertas sobek kondisional saat ada nowcast/info, target sentuh `≥44 px`, dan kontrol responsif sejak lebar `360 px`.
