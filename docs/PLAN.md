# Rencana Kerja — Peta Banjir Medan

> Status: **Disetujui (Fase P selesai — siap masuk Fase 0)**. Seluruh keputusan terkunci di [DECISIONS.md](file:///c:/dashbor-banjir/docs/DECISIONS.md).
> Referensi terverifikasi: 3 screenshot UI di `docs/ref/` (2D zoom-out, 3D zoom-in, 3D miring) dan [Guidebook AI Coding Dashboard Challenge 2026_Mahasiswa.pdf](file:///c:/dashbor-banjir/docs/Guidebook%20AI%20Coding%20Dashboard%20Challenge%202026_Mahasiswa.pdf).

### Ringkasan Target Lomba (dari Guidebook)
- **Kompetisi**: *AI & Coding Dashboard Challenge — Festival & Expo Sains Data Nasional 2026* (UIN Raden Intan Lampung, **non-komersial** → Open-Meteo CC BY 4.0 aman dipakai).
- **Subtema disarankan**: **#2 Lingkungan** atau **#8 Isu Lokal**.
- **Jadwal Kritis**: Batas pengumpulan karya **16 Desember 2026 pukul 23.59 WIB** · Pengumuman 7 finalis **19 Des 2026** · Final hybrid **22 Des 2026** (70% nilai karya + 30% final; format final 5 mnt presentasi + 3 mnt demo + 5 mnt Q&A).
- **Bobot Penilaian**: Analisis data **20%**, Kualitas data **15%**, Fungsi produk **15%**, Visualisasi **15%**, Insight & rekomendasi **15%**, Relevansi masalah **10%**, Presentasi **10%**.
- **Komponen Wajib di Aplikasi**: Judul, Permasalahan, Tujuan, Dataset (sumber/periode/jumlah/variabel), ≥3 visualisasi relevan, ≥1 filter/interaksi, **≥3 insight utama**, **≥2 rekomendasi berbasis hasil**, dan Sumber jelas.
- **6 Berkas Wajib Kumpul**: `DASHBOARD_NamaTim_NamaKampus.pdf`, `RINGKASAN_NamaTim_NamaKampus.pdf` (maks 3 hal A4, Times New Roman 12pt, spasi 1,5 + **AI Assistance Disclosure**), Dataset/tautan, Video demo, Source code, dan `ORISINALITAS_NamaTim_NamaKampus.pdf`.
- **Aturan Data & AI**: Dilarang membuat data fiktif atau memanipulasi hasil; bila ada data sintetik untuk demo wajib diberi label eksplisit; penggunaan AI wajib dicatat di Lampiran 2.

---

## 1. Struktur Folder Usulan

```text
dashbor-banjir/
├── AGENTS.md
├── README.md
├── DATA_SOURCES.md
├── .env.example                    # Hanya template kunci kosong (aman di-commit)
├── .env.local                      # Kredensial asli (WAJIB gitignored)
├── docs/
│   ├── PLAN.md                     # Daftar tugas & roadmap (dokumen ini)
│   ├── DECISIONS.md                # Keputusan teknis untuk disetujui
│   ├── PROGRESS.md                 # Log progres per fase
│   ├── ref/                        # 3 screenshot referensi UI (perlu ditambahkan)
│   └── proposal/                   # Outline proposal, dek slide, skrip demo (Fase 6)
├── data/
│   ├── raw/                        # Hasil unduhan mentah (gitignored bila >5 MB)
│   ├── admin_areas.geojson         # 21 kecamatan & ±151 kelurahan Medan (12.71.*)
│   ├── sources.csv                 # Katalog sumber untuk tabel `sources`
│   ├── flood_events.csv            # Riwayat terstruktur (tanpa teks artikel)
│   └── calibration_metrics.json    # Koefisien regresi logistik & skor AUC (Fase 4)
├── config/
│   └── score_weights.yaml          # Bobot Flood Score v1 (dapat dikalibrasi)
├── scripts/                        # Python data/ML jobs (dijalankan lokal / CI)
│   ├── requirements.txt
│   ├── fetch_sources.py            # Unduh Open-Meteo, BMKG, Overpass, audit 🔶
│   ├── geocode_flood_events.py     # Cocokkan kelurahan → centroid + confidence
│   ├── seed_flood_events.py        # UPSERT idempoten ke Supabase + refresh MV
│   ├── build_h3_features.py        # Fitur H3 res-9 (DEM, sungai, bangunan, riwayat)
│   └── compute_scores.py           # Hitung Flood Score + kalibrasi regresi & AUC
├── supabase/
│   ├── migrations/
│   │   ├── 0001_init.sql           # Skema PostGIS §6, view, MV, indeks, RLS, bucket
│   │   └── 0002_rpc_helpers.sql    # RPC union genangan, agregasi riwayat, expire
│   └── functions/
│       ├── submit-report/          # Turnstile, rate-limit, validasi foto/pHash, buffer
│       ├── vote-report/            # "Saya juga lihat" / "Sudah surut" / lapor abuse
│       └── bmkg-proxy/             # Proxy prakiraan BMKG + cache 3 jam + nowcast
├── src/
│   ├── app/
│   │   ├── layout.tsx              # Font Google §2b, metadata, PWA, bottom-nav
│   │   ├── globals.css             # Token desain CSS §2b
│   │   ├── page.tsx                # Halaman utama: Peta 3D/2D fullscreen
│   │   ├── riwayat/page.tsx        # Halaman Riwayat (KPI, grafik, koroplet, CSV)
│   │   ├── cuaca/page.tsx          # Halaman Cuaca & Peringatan Dini BMKG
│   │   ├── referensi/page.tsx      # Halaman Referensi & Metodologi
│   │   ├── lencana/page.tsx        # Halaman Paspor Pelapor (0/6 lencana)
│   │   ├── pemerintah/page.tsx     # Ringkasan Top-10 & draft ekspor kanal resmi (Fase 5)
│   │   └── labs/page.tsx           # Opsional: rute hindari banjir / simulasi DEM (Fase 5)
│   ├── components/
│   │   ├── layout/                 # BottomNav, AttributionFooter, SourceChip
│   │   ├── map/                    # FloodMap, MapControls, FloodLayers, MarkerOverlay, ScoreSheet
│   │   ├── report/                 # ReportWizard (4 langkah), GeometryDrawer, PhotoUploader
│   │   ├── history/                # HistoryFilters, KpiCards, Charts (ECharts), ChoroplethMap
│   │   └── weather/                # ForecastCards, NowcastBanner
│   ├── lib/
│   │   ├── supabase/               # Client publik & server helper (tanpa service key di klien)
│   │   ├── map/                    # Style MapLibre §2b, PMTiles protocol, skala 3D
│   │   ├── photo.ts                # Kompres <500 KB, baca & hapus EXIF, dHash, jarak GPS
│   │   ├── queries/                # Query terketik untuk peta, riwayat, referensi, cuaca
│   │   └── validators/             # Skema Zod laporan & filter
│   └── types/                      # Tipe TypeScript database & GeoJSON
├── tests/
│   ├── unit/                       # Vitest unit test
│   └── e2e/                        # Playwright multi-viewport & alur E2E
└── .github/workflows/
    ├── ci.yml                      # Lint, typecheck, unit test
    └── ingest-weather-score.yml    # Cron BMKG, nowcast, Open-Meteo, expire & H3
```

---

## 2. Daftar Library Final & Alasan

| Kategori | Library | Alasan |
|---|---|---|
| Framework & UI | `next` (App Router), `react`, `typescript`, `tailwindcss` | Routing multi-halaman bersih, SSR/CSR fleksibel, styling token §2b cepat untuk mobile/tablet/desktop, deploy gratis di Vercel. |
| Ikon & Validasi | `lucide-react`, `zod` | Ikon UI ringan (ikon bottom-nav ilustratif memakai SVG kustom sesuai §2b); validasi payload ketat dan type-safe di klien & server. |
| Peta & Tile Vektor | `maplibre-gl`, OpenFreeMap vector tiles (+ `pmtiles` opsional) | WebGL 3D (`fill-extrusion` bangunan OSM + `render_height`, pitch 60°, symbol line-placement, heatmap) tanpa API key; OpenFreeMap 100% gratis tanpa kartu kredit/R2 dan bukan `tile.openstreetmap.org`. |
| Gambar Geometri | `terra-draw`, `terra-draw-maplibre-gl-adapter` | Mendukung gambar titik, garis, dan poligon secara native di MapLibre dengan interaksi sentuh mobile yang jauh lebih baik dari `mapbox-gl-draw`. |
| Kalkulasi Spasial Klien | `@turf/length`, `@turf/area`, `@turf/distance`, `@turf/bbox` | Impor modular ringan untuk pratinjau panjang/luas real-time dan cek jarak GPS foto↔pin (≤300 m) sebelum kalkulasi otoritatif di PostGIS. |
| Grafik & Ekspor | `echarts` (modular, lazy-loaded) | Satu-satunya library ringan dengan dukungan bawaan matriks panas 21×12 kecamatan×bulan, bar/line/rank, dan ekspor PNG (`getDataURL`). |
| Foto, EXIF & Anti-Spam | `exifr`, Canvas WebP + dHash kustom, `@marsidev/react-turnstile` | `exifr` cepat membaca koordinat GPS sebelum Canvas me-strip EXIF (<500 KB); dHash lokal mendeteksi foto duplikat; Turnstile menahan bot tanpa akun wajib. |
| Backend & DB | `@supabase/supabase-js`, `@supabase/ssr` | Integrasi PostGIS, Storage, RLS, dan Edge Functions (Deno) dalam satu stack free tier. |
| Python Data & ML Jobs | `geopandas`, `shapely`, `rasterio`, `h3`, `scikit-learn`, `pandas`, `psycopg`, `pdfplumber`, `pyyaml`, `requests` | Standar industri open-source untuk olah poligon wilayah, DEMNAS GeoTIFF, grid H3 res-9, kalibrasi regresi logistik (AUC), dan UPSERT Postgres. |
| Testing & Build Tile | `vitest`, `@testing-library/react`, `playwright`, `osmium-tool`, `planetiler` | Uji unit, uji visual multi-viewport (`360×740`, `390×844`, tablet, desktop), serta build `medan.pmtiles` satu kali dari Geofabrik Sumatra. |

---

## 3. Rincian Tugas per Fase (P, 0–6)

> Ukuran estimasi: **S** = ≤2 jam · **M** = 2–6 jam · **L** = 6–12 jam.

### Fase P — Planning & Prasyarat (½ hari)
- [x] **FP-01 — Menyusun PLAN, DECISIONS, dan PROGRESS**
  - **Tujuan**: Menetapkan peta jalan terukur, opsi keputusan teknis, dan templat pelacakan sebelum penulisan kode fitur.
  - **File yang disentuh**: `docs/PLAN.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`.
  - **Kriteria selesai**: Ketiga dokumen tersedia, semua fase P & 0–6 terpecah ke tugas ber-ID, maksimal 8 keputusan teknis dengan rekomendasi + alasan 1 kalimat, tanpa kode fitur ditulis.
  - **Estimasi**: S | **Dependensi**: —
- [x] **FP-02 — Persetujuan Rencana, Sanitasi Rahasia & Tambah Referensi UI**
  - **Tujuan**: Mengunci keputusan di `docs/DECISIONS.md`, mengamankan kredensial Supabase, dan memeriksa 3 screenshot referensi + guidebook lomba.
  - **File yang disentuh**: `docs/DECISIONS.md`, `.gitignore`, `.env.example`, `.env.local` (lokal/gitignored), `docs/ref/*`, `docs/Guidebook*.pdf`.
  - **Kriteria selesai**: Seluruh keputusan di `docs/DECISIONS.md` bertanda disetujui; `.env.example` hanya berisi placeholder kosong; `.env.local` ada di `.gitignore`; 3 screenshot & guidebook sudah ditinjau.
  - **Estimasi**: S | **Dependensi**: `FP-01`

### Fase 0 — Fondasi Proyek, Data & Skema PostGIS (1–2 hari)
- [x] **F0-01 — Inisialisasi Proyek Next.js, Tailwind & Tooling Dasar**
  - **Tujuan**: Membangun kerangka repositori Next.js App Router + TypeScript + Tailwind + Vitest/Playwright dan Python `scripts/requirements.txt`.
  - **File yang disentuh**: `package.json`, `tsconfig.json`, `next.config.ts`, `.gitignore`, `src/app/layout.tsx`, `scripts/requirements.txt`.
  - **Kriteria selesai**: `npm run build` dan `npm run lint` lulus tanpa galat; `.env.local` dan `data/raw/` terabaikan di `git status`.
  - **Estimasi**: S | **Dependensi**: `FP-02`
- [x] **F0-02 — Migrasi Skema PostGIS §6, View, Materialized View, RLS & Storage** *(file SQL siap & idempoten; tinggal eksekusi di Supabase SQL Editor)*
  - **Tujuan**: Menerapkan seluruh tabel inti (`sources`, `admin_areas`, `flood_events`, `flood_reports`, `report_photos`, `rainfall_obs`, `cell_scores`), indeks, `flood_incidents`, `v_incidents_month/year`, fungsi RPC, kebijakan RLS, dan bucket `report-photos`.
  - **File yang disentuh**: `supabase/migrations/0001_init.sql`, `supabase/migrations/0002_rpc_helpers.sql`.
  - **Kriteria selesai**: Migrasi idempoten berjalan bersih pada database Supabase; direct `INSERT` anonim ke `flood_reports` ditolak RLS; `SELECT` anonim hanya mengembalikan baris `status in ('active','receded')`; bucket `report-photos` terkonfigurasi (`thumbs/` publik, `originals/` privat).
  - **Estimasi**: M | **Dependensi**: `F0-01`
- [x] **F0-03 — Akuisisi Batas Kecamatan/Kelurahan Medan & Jaringan Sungai OSM**
  - **Tujuan**: Mengumpulkan poligon 21 kecamatan dan ±151 kelurahan Kota Medan berkode Kemendagri `12.71.*` serta garis sungai/drainase utama (Deli, Babura, Belawan, Percut, Sei Mati).
  - **File yang disentuh**: `scripts/fetch_sources.py`, `data/admin_areas.geojson`, `data/raw/osm_waterways_medan.json`.
  - **Kriteria selesai**: `data/admin_areas.geojson` valid GeoJSON (EPSG:4326), memuat tepat jumlah kecamatan & kelurahan terverifikasi dengan `parent_code` konsisten; file sungai OSM non-kosong dan mencakup nama sungai utama Medan.
  - **Estimasi**: M | **Dependensi**: `F0-01`
- [x] **F0-04 — Kurasi Riwayat Banjir & Audit Sumber Berstatus 🔶**
  - **Tujuan**: Memverifikasi endpoint 🔶 di `DATA_SOURCES.md` (DIBI, InaRISK, CAP BMKG, Open-Meteo), mengunduh data awal, dan menyusun `data/flood_events.csv` + `data/sources.csv` tanpa menyalin teks berita.
  - **File yang disentuh**: `data/flood_events.csv`, `data/sources.csv`, `data/raw/openmeteo_*.json`, `docs/PROGRESS.md`.
  - **Kriteria selesai**: Setiap baris `flood_events.csv` memiliki `event_date`, lokasi/kelurahan, `confidence` (1–3), dan `source_url` valid tanpa teks artikel; status hidup/mati tiap sumber 🔶 terdokumentasi jelas.
  - **Estimasi**: L | **Dependensi**: `F0-03`
- [x] **F0-05 — Geocoding Kelurahan & Seeding Idempoten ke Supabase** *(geocode 67/67 lulus & `--dry-run` lulus; jalankan live setelah SQL Editor)*
  - **Tujuan**: Mencocokkan riwayat banjir ke `admin_areas` (centroid bila tanpa titik) dan melakukan UPSERT aman berulang ke Supabase.
  - **File yang disentuh**: `scripts/geocode_flood_events.py`, `scripts/seed_flood_events.py`.
  - **Kriteria selesai**: Menjalankan `seed_flood_events.py` dua kali berturut-turut menghasilkan jumlah baris identik (nol duplikat) pada `sources`, `admin_areas`, `flood_events`, dan `flood_incidents` ter-refresh sukses.
  - **Estimasi**: M | **Dependensi**: `F0-02`, `F0-04`
- [x] **F0-06 — Konfigurasi Tile Vektor Gratis OpenFreeMap (3D OSM Buildings + 2D) & Opsi Cadangan PMTiles**
  - **Tujuan**: Menyusun MapLibre Style JSON kustom biru pastel §2b di atas OpenFreeMap (`https://tiles.openfreemap.org/planet`) yang memanfaatkan layer `building` OSM + `render_height` untuk ekstrusi 3D serta mode 2D bersih, plus dukungan env opsional `NEXT_PUBLIC_PMTILES_URL` bila ingin fallback PMTiles lokal tanpa R2.
  - **File yang disentuh**: `src/lib/map/style.ts`, `src/lib/map/pmtilesProtocol.ts`.
  - **Kriteria selesai**: Tile OpenFreeMap termuat mulus untuk bbox Kota Medan (3D `building` & 2D jalan/sungai/taman); nol permintaan jaringan ke `tile.openstreetmap.org` dan biaya hosting Rp 0.
  - **Estimasi**: S | **Dependensi**: `F0-01`

### Fase 1 — Peta 2D/3D & Kerangka UI Sesuai §2b (3–4 hari)
- [x] **F1-01 — Sistem Desain Token §2b, Tipografi & Navigasi Multi-Device**
  - **Tujuan**: Menerapkan palet warna biru pastel/forest/amber/navy, Google Fonts (Fraunces/Playfair Italic, Bebas Neue/Anton, Inter), bottom-nav pil biru tua (`Peta · Riwayat · Cuaca · Referensi · Lencana`), dan footer atribusi OSM/BMKG/Open-Meteo yang responsif di mobile, tablet, dan desktop.
  - **File yang disentuh**: `src/app/globals.css`, `src/app/layout.tsx`, `src/components/layout/BottomNav.tsx`, `src/components/layout/AttributionFooter.tsx`.
  - **Kriteria selesai**: Semua 5 tab dapat dinavigasi tanpa galat; tab aktif tersorot membulat lebih gelap; atribusi terlihat di semua viewport dan menaut ke `/referensi`.
  - **Estimasi**: M | **Dependensi**: `F0-01`
- [x] **F1-02 — Komponen Peta MapLibre 3D/2D & Layer Dasar Medan**
  - **Tujuan**: Merender peta fullscreen dengan bangunan 3D `fill-extrusion` biru pastel (tanpa outline hitam, sisi lebih gelap), sungai & taman berlabel serif italic, nama jalan mengikuti garis (`symbol-placement: line`), batas wilayah, dan koridor rute amber + waypoint.
  - **File yang disentuh**: `src/components/map/FloodMap.tsx`, `src/lib/map/style.ts`, `src/lib/map/pmtilesProtocol.ts`.
  - **Kriteria selesai**: Peta tampil fullscreen pada `pitch: 60°, bearing: -17°`, bangunan 3D terekstrusi mulus di atas 30 FPS, label jalan sejajar garis jalan, nol error WebGL di console.
  - **Estimasi**: L | **Dependensi**: `F0-06`, `F1-01`
- [x] **F1-03 — Kontrol Melayang Sesuai Screenshot `docs/ref/` (Logo, 3 Tombol Kanan-Atas, Paspor, Saku Insight, Banner Sobek)**
  - **Tujuan**: Memasang kartu logo kiri-atas, 3 tombol kotak putih kanan-atas (fit-bounds/layer, toggle **3D↔2D** `easeTo` 600 ms + `fitBounds` di 2D, dan geolocate), kartu polaroid miring ±3° Paspor Pelapor (`0/6`) + pil hijau bawahnya, saku mini biru tua shortcut **"Insight"**, dan banner kertas sobek (SVG mask) di kanan-atas.
  - **File yang disentuh**: `src/components/map/MapControls.tsx`, `src/components/map/PassportCard.tsx`, `src/components/map/TornBanner.tsx`.
  - **Kriteria selesai**: Klik tombol 3D/2D menganimasikan kamera dari pitch 60° ke 0° dalam 600 ms dan teks tombol berganti menunjukkan mode tujuan; klik Paspor membuka `/lencana`; klik saku Insight membuka ringkasan temuan; klik banner membuka `/referensi` atau `/cuaca`.
  - **Estimasi**: M | **Dependensi**: `F1-02`
- [x] **F1-04 — Marker Foto Bernomor, Strip Status, Bottom-Sheet Detail & Dua CTA Bawah**
  - **Tujuan**: Merender marker lingkaran berisi foto dengan cincin warna level air + lencana nomor hijau tua (tetap tegak di mode 3D), pembesaran ±2,5× + pil putih serif miring untuk marker aktif/terdekat, strip hijau tua tipis di atas dua CTA bawah (disclaimer indikatif/status BMKG), dua tombol CTA (hijau tua & amber "Lapor Banjir"), ikon bottom-nav ilustratif yang menonjol di atas pil biru, serta bottom-sheet/floating side-card detail saat marker diketuk.
  - **File yang disentuh**: `src/components/map/MarkerOverlay.tsx`, `src/components/map/ReportDetailSheet.tsx`, `src/components/map/BottomCtaBar.tsx`, `src/lib/mockReports.ts`.
  - **Kriteria selesai**: Ketuk marker membesarkan marker + menampilkan pil putih dan membuka detail (menggantikan CTA bawah); di desktop (≥768 px) detail tampil sebagai floating side-card tanpa menutupi tengah peta; jika ada data contoh sementara di Fase 1, diberi label eksplisit "contoh uji" dan diganti data riil di Fase 2.
  - **Estimasi**: M | **Dependensi**: `F1-03`
- [x] **F1-05 — Verifikasi Visual Multi-Viewport terhadap §2b & `docs/ref/`**
  - **Tujuan**: Menguji tata letak di mobile (`360×740`, `390×844`), tablet (`768×1024`), dan desktop (`1440×900`) untuk memastikan tidak ada tumpang tindih kontrol atau overflow horizontal.
  - **File yang disentuh**: `tests/e2e/map-layout.spec.ts`.
  - **Kriteria selesai**: Tes Playwright lulus pada keempat viewport tanpa horizontal scroll (`scrollWidth <= innerWidth`), seluruh elemen wajib §2b terlihat, dan screenshot hasil tersimpan untuk review.
  - **Estimasi**: S | **Dependensi**: `F1-04`

### Fase 2 — Laporan Warga (Foto Wajib), Blok Biru 3D & Heatmap (4–5 hari)
- [x] **F2-01 — Utilitas Foto Klien (Kompresi <500 KB, Baca & Hapus EXIF, dHash)**
  - **Tujuan**: Memastikan setiap foto laporan dibaca GPS EXIF-nya (untuk validasi ≤300 m), dikonversi ke WebP <500 KB tanpa metadata EXIF, dan menghasilkan perceptual hash (dHash) + thumbnail.
  - **File yang disentuh**: `src/lib/photo.ts`, `tests/unit/photo.test.ts`.
  - **Kriteria selesai**: Unit test membuktikan file hasil tidak mengandung byte EXIF, ukuran ≤500 KB, jarak Haversine ≤300 m menghasilkan `photo_geo_ok = true`, dan dua gambar identik menghasilkan jarak Hamming dHash ≤5.
  - **Estimasi**: M | **Dependensi**: `F1-01`
- [x] **F2-02 — Alat Gambar Lokasi Peta (Titik, Garis Jalan, Area) dengan Terra Draw**
  - **Tujuan**: Mengizinkan pelapor menggambar genangan sebagai titik, garis menyusuri jalan, atau poligon area langsung di peta 2D/3D dengan pratinjau panjang (`± N m`) dan luas (`m²`) otomatis via Turf.js.
  - **File yang disentuh**: `src/components/report/GeometryDrawer.tsx`, `src/lib/map/geometryPreview.ts`.
  - **Kriteria selesai**: Pengguna dapat menggambar, membatalkan (undo), dan mengedit titik, garis, serta poligon baik memakai sentuhan (mobile) maupun mouse (desktop), dengan angka panjang/luas tampil instan.
  - **Estimasi**: L | **Dependensi**: `F1-02`
- [x] **F2-03 — Wizard Laporan 4 Langkah (Foto Wajib → Lokasi → Tinggi Air → Kirim)**
  - **Tujuan**: Membangun alur laporan warga yang memaksa minimal 1 foto (maks 3), pemilihan lokasi, pemilihan 4 level tinggi air, catatan singkat, dan widget Cloudflare Turnstile.
  - **File yang disentuh**: `src/components/report/ReportWizard.tsx`, `src/components/report/PhotoUploader.tsx`, `src/lib/validators/report.ts`.
  - **Kriteria selesai**: Tombol **Kirim** tetap `disabled` jika jumlah foto = 0 atau geometri belum digambar; indikator 4 langkah jelas; pesan error ramah tampil saat unggahan gagal.
  - **Estimasi**: M | **Dependensi**: `F2-01`, `F2-02`
- [x] **F2-04 — Edge Functions Laporan (`submit-report`, `vote-report`) & Moderasi Status**
  - **Tujuan**: Memvalidasi Turnstile, rate-limit `device_hash` (tanpa IP mentah), menolak laporan tanpa foto atau pHash duplikat dalam jendela waktu/radius dekat, menghitung `length_m`, `area_m2`, `flood_geom` (buffer garis ±4 m) & `kelurahan_code` di PostGIS, serta mendukung tombol "Saya juga lihat", "Sudah surut", dan "Laporkan penyalahgunaan".
  - **File yang disentuh**: `supabase/functions/submit-report/index.ts`, `supabase/functions/vote-report/index.ts`, `supabase/migrations/0002_rpc_helpers.sql`.
  - **Kriteria selesai**: Request tanpa foto/Turnstile mengembalikan HTTP 400/403; laporan valid tersimpan beserta ≥1 baris `report_photos` dan `flood_geom` non-null untuk garis/area; konfirmasi warga menaikkan `confirms` dan mempromosikan `pending` → `active`; laporan surut berubah ke `receded`.
  - **Estimasi**: L | **Dependensi**: `F0-02`, `F2-03`
- [x] **F2-05 — Visual Blok Biru 3D, Union Genangan, Heatmap & Layer Hex H3**
  - **Tujuan**: Merender data laporan riil dari Supabase: titik = tetes air + chip; garis = koridor biru 3D (`fill-extrusion`, `depth_m × 8`) + label `"± N m"` di 2D; area = blok biru 3D + label luas & estimasi bangunan terdampak; union genangan bersinggungan; catatan **"skala vertikal dilebihkan"**; serta toggle layer heatmap & hex H3.
  - **File yang disentuh**: `src/components/map/FloodLayers.tsx`, `src/components/map/LayerToggle.tsx`, `src/lib/queries/reports.ts`.
  - **Kriteria selesai**: Laporan titik, garis, dan poligon tampil sesuai warna `--flood-1..4` dan tinggi ter-ekstrusi di 3D; catatan "skala vertikal dilebihkan" tampil saat mode 3D aktif; dua poligon/garis bersinggungan tergabung rapi tanpa z-fighting; heatmap menampilkan kepadatan historis + laporan aktif.
  - **Estimasi**: L | **Dependensi**: `F2-04`, `F1-04`
- [x] **F2-06 — Tes Keamanan RLS, Verifikasi EXIF & Job Auto-Expire 24 Jam**
  - **Tujuan**: Memverifikasi batas keamanan (RLS, anti-EXIF, rate-limit) dan memastikan laporan berusia >24 jam otomatis berubah menjadi `expired`.
  - **File yang disentuh**: `tests/e2e/report-flow.spec.ts`, `.github/workflows/expire-reports.yml` (atau `pg_cron`).
  - **Kriteria selesai**: Tes otomatis memverifikasi: direct insert klien gagal, file di bucket bebas EXIF, laporan uji berumur >24 jam berpindah ke `expired` setelah job dijalankan, dan tidak lagi muncul sebagai genangan aktif.
  - **Estimasi**: M | **Dependensi**: `F2-04`, `F2-05`

### Fase 3 — Halaman Riwayat, Halaman Referensi & Cuaca BMKG (3–4 hari)
- [x] **F3-01 — Query & RPC Agregasi Halaman Riwayat**
  - **Tujuan**: Menyediakan endpoint/query cepat berbasis `v_incidents_month`, `v_incidents_year`, dan `flood_events` untuk filter tahun, kecamatan, kelurahan, jenis banjir, dan sumber.
  - **File yang disentuh**: `src/lib/server/historyData.ts`, `src/app/api/history/route.ts`, `supabase/migrations/0002_rpc_helpers.sql`.
  - **Kriteria selesai**: Query mengembalikan KPI, deret 12 bulan, deret tahunan, peringkat 21 kecamatan, matriks 21×12, dan daftar linimasa dalam <500 ms dengan definisi unik `(kelurahan_code, tanggal)`.
  - **Estimasi**: M | **Dependensi**: `F0-05`
- [x] **F3-02 — Halaman Riwayat Banjir (KPI, 4 Grafik, Koroplet, Insight & Rekomendasi, Ekspor)**
  - **Tujuan**: Membangun `/riwayat` sesuai README §2b & syarat guidebook: filter lengkap, 4 kartu KPI, grafik bulanan, tahunan, peringkat kecamatan, matriks panas 21×12, peta koroplet toggle kecamatan ↔ kelurahan, panel eksplisit **≥3 Insight Utama & ≥2 Rekomendasi Berbasis Data**, linimasa + chip sumber, tombol ekspor CSV & bagikan gambar, serta catatan definisi "1 kejadian" & "kejadian tercatat".
  - **File yang disentuh**: `src/app/riwayat/page.tsx`, `src/components/history/HistoryDashboard.tsx`, `src/components/history/HistoryCharts.tsx`, `src/components/history/ChoroplethMap.tsx`, `src/lib/exportCsv.ts`.
  - **Kriteria selesai**: Perubahan filter memperbarui KPI, keempat grafik, koroplet, dan linimasa secara sinkron; minimal 3 insight & 2 rekomendasi berbasis data aktual tampil jelas; ekspor CSV mengunduh file UTF-8 valid; tombol bagikan gambar menghasilkan PNG grafik; definisi 1 kejadian tertulis jelas di halaman.
  - **Estimasi**: L | **Dependensi**: `F3-01`, `F1-01`
- [x] **F3-03 — Halaman Referensi & Komponen Chip Sumber Global**
  - **Tujuan**: Membangun `/referensi` dari tabel `sources` (logo, jenis, lisensi, tanggal pembaruan, jumlah catatan riil per sumber, tautan, serta bagian metodologi & keterbatasan) dan memasang `SourceChip` pada seluruh kartu/popup peta dan linimasa.
  - **File yang disentuh**: `src/app/referensi/page.tsx`, `src/app/api/sources/route.ts`, `src/components/layout/SourceChip.tsx`.
  - **Kriteria selesai**: Setiap sumber yang digunakan tampil dengan hitungan catatan aktual dari DB (bukan angka hardcode); setiap kartu kejadian/laporan memuat `SourceChip` dengan indikator kepercayaan (`●○○`–`●●●`) dan tautan eksternal aman (`rel="noopener noreferrer"`).
  - **Estimasi**: M | **Dependensi**: `F0-05`, `F1-01`
- [x] **F3-04 — Proxy BMKG, Halaman Cuaca & Banner Peringatan Dini Dinamis**
  - **Tujuan**: Membangun Edge Function `bmkg-proxy` (cache DB 3 jam agar aman dari batas 60 req/menit/IP), halaman `/cuaca` (prakiraan 3 hari per kelurahan + nowcast hujan lebat BMKG + hujan Open-Meteo), serta mengaitkannya ke banner kertas sobek di peta utama.
  - **File yang disentuh**: `supabase/functions/bmkg-proxy/index.ts`, `src/lib/server/weatherData.ts`, `src/app/api/weather/route.ts`, `src/app/cuaca/page.tsx`, `src/components/weather/WeatherDashboard.tsx`, `src/components/map/TornBanner.tsx`.
  - **Kriteria selesai**: Memilih kelurahan menampilkan prakiraan 3 hari per 3 jam dengan atribusi BMKG; permintaan kedua dalam 3 jam dilayani dari cache DB; jika ada nowcast aktif Sumut/Medan, banner sobek di peta berubah menjadi status siaga.
  - **Estimasi**: M | **Dependensi**: `F0-02`, `F1-03`

### Fase 4 — Flood Score v1 & Kalibrasi Ilmiah (3 hari)
- [x] **F4-01 — Pipeline Ekstraksi Fitur H3 Res-9 (DEM, Sungai, Bangunan, Riwayat)**
  - **Tujuan**: Menghitung fitur ternormalisasi 0–1 untuk seluruh sel H3 res-9 Kota Medan (`rendah_relatif` dari DEMNAS 8 m / fallback Copernicus GLO-30, `dekat_sungai`, `padat_bangunan`, `datar`, `kerapatan_kejadian_historis` decay 5 tahun).
  - **File yang disentuh**: `scripts/build_h3_features.py`, `config/score_weights.yaml`, `data/h3_features.json`, `data/h3_features.csv`, `data/sources.csv`.
  - **Kriteria selesai**: Seluruh sel H3 res-9 yang beririsan dengan batas Kota Medan memiliki semua 5 fitur bernilai dalam rentang `[0, 1]` tanpa `NaN`, dan sumber DEM yang dipakai tercatat di `sources`.
  - **Estimasi**: L | **Dependensi**: `F0-03`, `F0-05`
- [x] **F4-02 — Komputasi Flood Score, Kalibrasi Regresi Logistik & Validasi AUC**
  - **Tujuan**: Menerapkan rumus README §5 (`static`, `history`, `base`, `live`), mengkalibrasi bobot menggunakan regresi logistik (titik riwayat positif vs sampel acak kering), menghitung ROC-AUC, mengecek kesesuaian dengan InaRISK (jika tersedia), dan menyimpan hasil ke `cell_scores`.
  - **File yang disentuh**: `scripts/compute_scores.py`, `data/calibration_metrics.json`, `config/score_weights.yaml`, `public/data/h3_scores_medan.geojson`.
  - **Kriteria selesai**: Tabel `cell_scores` terisi penuh untuk Medan dengan nilai `0–100`; `data/calibration_metrics.json` menyimpan metrik ROC-AUC, jumlah sampel positif/negatif, dan bobot hasil kalibrasi tanpa klaim berlebih.
  - **Estimasi**: M | **Dependensi**: `F4-01`
- [x] **F4-03 — Layer Visual Skor & Panel "Kenapa Skor Ini?" (Explainable)**
  - **Tujuan**: Menampilkan layer hex H3 res-9 / kelurahan pada peta dan panel penjelasan transparan saat sel diketuk (rincian kontribusi faktor, nilai AUC kalibrasi, dan disclaimer indikatif).
  - **File yang disentuh**: `src/lib/server/scoresData.ts`, `src/app/api/scores/route.ts`, `src/components/map/ScoreExplanationSheet.tsx`, `src/components/map/FloodMap.tsx`, `src/components/map/LayerToggle.tsx`, `src/app/referensi/page.tsx`.
  - **Kriteria selesai**: Mengetuk sel H3 menampilkan skor 0–100, grafik batang kontribusi tiap faktor yang jumlahnya konsisten dengan skor, tautan metodologi `/referensi`, dan teks disclaimer **"Skor indikatif, bukan peringatan resmi"**.
  - **Estimasi**: M | **Dependensi**: `F4-02`, `F1-02`
- [x] **F4-04 — Otomasi Cron Cuaca, Nowcast & Skor Live (GitHub Actions)**
  - **Tujuan**: Menjadwalkan pembaruan rutin hujan Open-Meteo (tiap jam), prakiraan BMKG (tiap 6 jam), nowcast (tiap 15 menit), auto-expire laporan, dan rekap skor H3 harian.
  - **File yang disentuh**: `.github/workflows/ingest-weather-score.yml`, `scripts/ingest_weather_live.py`.
  - **Kriteria selesai**: Workflow lolos dijalankan manual (`workflow_dispatch`) menggunakan secrets GitHub Actions tanpa mencetak kredensial ke log dan memperbarui `updated_at` di `rainfall_obs` & `cell_scores`.
  - **Estimasi**: S | **Dependensi**: `F4-02`, `F3-04`

### Fase 5 — Gamifikasi, PWA, Polish & Fitur Nilai Plus (2–3 hari)
- [x] **F5-01 — Halaman Lencana & Progres Paspor Pelapor (0/6)**
  - **Tujuan**: Mengaktifkan halaman `/lencana` bergaya ePaspor dengan 6 lencana kontribusi berbasis `device_hash` (tanpa PII), disinkronkan dengan lencana oranye `N/6` pada kartu polaroid peta.
  - **File yang disentuh**: `src/app/lencana/page.tsx`, `src/components/badges/PassportDashboard.tsx`, `src/lib/badges.ts`, `src/components/map/FloodMap.tsx`.
  - **Kriteria selesai**: Mengirim laporan berfoto pertama atau memverifikasi laporan memperbarui progres lencana dari `0/6` menjadi `1/6` secara persisten tanpa meminta nama/email/nomor HP.
  - **Estimasi**: M | **Dependensi**: `F2-04`, `F1-03`
- [x] **F5-02 — PWA Dasar, Offline Fallback & Web Push Kelurahan Favorit**
  - **Tujuan**: Menjadikan web app dapat di-install (manifest + ikon + cache shell) dan menyediakan langganan notifikasi push opsional per kelurahan favorit (VAPID).
  - **File yang disentuh**: `public/manifest.json`, `public/sw.js`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `src/app/offline/page.tsx`, `src/components/pwa/PwaRegistrar.tsx`, `src/app/api/push-subscribe/route.ts`, `src/components/weather/PushSubscribeButton.tsx`, `supabase/functions/send-alerts/index.ts`.
  - **Kriteria selesai**: Audit PWA browser menyatakan aplikasi installable; saat offline halaman shell & pesan fallback tampil rapi; langganan push hanya menyimpan endpoint & `kelurahan_code` (tanpa PII).
  - **Estimasi**: M | **Dependensi**: `F3-04`
- [x] **F5-03 — Optimasi Performa Multi-Device & Ringkasan `/pemerintah`**
  - **Tujuan**: Menambahkan clustering marker (>200 titik), lazy-load ECharts, serta halaman `/pemerintah` (Top-10 titik berulang, rata-rata waktu surut, jumlah laporan per kelurahan, dan pembuat draft laporan ke kanal resmi Pemko/Pemprovsu yang telah diverifikasi).
  - **File yang disentuh**: `src/lib/map/markerCluster.ts`, `src/components/map/FloodMap.tsx`, `src/lib/server/govDashboard.ts`, `src/components/gov/GovDashboard.tsx`, `src/app/pemerintah/page.tsx`.
  - **Kriteria selesai**: Halaman peta tetap responsif dengan 300 marker simulasi (cluster aktif); halaman `/pemerintah` menampilkan agregat riil dari DB tanpa nomor kontak hardcode yang belum terverifikasi.
  - **Estimasi**: M | **Dependensi**: `F3-02`, `F2-05`
- [x] **F5-04 — *(Opsional/COULD)* `/labs`: Rute Hindari Banjir & Simulasi DEM**
  - **Tujuan**: Menyediakan fitur pembeda lomba di `/labs`: pencarian rute aman memakai Valhalla/OSRM (`exclude_polygons` dari `flood_geom` aktif) dan/atau slider simulasi curah hujan berbasis ambang elevasi DEM.
  - **File yang disentuh**: `src/app/labs/page.tsx`, `src/components/labs/LabsDashboard.tsx`, `src/app/api/safe-route/route.ts`, `src/lib/routing/safeRoute.ts`, `tests/unit/labs.test.ts`.
  - **Kriteria selesai**: Rute yang dihasilkan memutar menghindari poligon banjir aktif dan tergambar sebagai garis amber pada peta; jika layanan routing publik dibatasi rate-limit, tampil pesan fallback yang jelas.
  - **Estimasi**: L | **Dependensi**: `F2-05`, `F4-01`

### Fase 6 — Deploy Produksi, Berkas Lomba & Demo (1–2 hari)
- [x] **F6-01 — Deploy Produksi Vercel & Audit Final Kepatuhan** *(repo siap & sudah di-push ke `rynnxz/siaga-banjir`; tinggal klik Import di Vercel)*
  - **Tujuan**: Men-deploy aplikasi ke Vercel, mengecek seluruh env var, atribusi lisensi (OSM ODbL, BMKG, Open-Meteo), disclaimer indikatif, dan kepatuhan privasi (bebas EXIF/IP mentah).
  - **File yang disentuh**: `README.md` (bagian deploy & reproduksibilitas), `docs/PROGRESS.md`.
  - **Kriteria selesai**: URL produksi dapat diakses di mobile & desktop tanpa error 4xx/5xx; checklist atribusi, privasi, dan keamanan lulus 100%.
  - **Estimasi**: S | **Dependensi**: `F5-03`
- [x] **F6-02 — Berkas Resmi Lomba (Ringkasan Maks 3 Hal, AI Disclosure, Dek Final)**
  - **Tujuan**: Menyusun paket pengumpulan resmi sesuai guidebook sebelum **16 Des 2026 23.59 WIB**: draf `RINGKASAN_NamaTim_NamaKampus.pdf` (maks 3 halaman A4, Times New Roman 12pt, spasi 1,5: judul, tim, kampus, permasalahan, data, metode, visualisasi, ≥3 insight, ≥2 rekomendasi, tools, + tabel **Lampiran 2 AI Assistance Disclosure**), draf `DASHBOARD_NamaTim_NamaKampus.pdf` (tautan publik), dek presentasi final (5 mnt + 3 mnt demo), dan daftar periksa `ORISINALITAS_NamaTim_NamaKampus.pdf`.
  - **File yang disentuh**: `docs/proposal/ringkasan-proyek.md`, `docs/proposal/slide-notes.md`, `docs/proposal/submission-checklist.md`.
  - **Kriteria selesai**: Semua 6 item di Lampiran 3 Guidebook terverifikasi lengkap; setiap angka & sumber cocok persis dengan `data/calibration_metrics.json`, `data/sources.csv`, dan query DB.
  - **Estimasi**: M | **Dependensi**: `F6-01`, `F4-02`
- [x] **F6-03 — Perekaman Video Demo End-to-End** *(skrip lengkap 2 mnt 45 dtk siap direkam setelah URL Vercel aktif)*
  - **Tujuan**: Merekam demonstrasi terstruktur berdurasi 2–3 menit yang menampilkan tampilan mobile & desktop, pengiriman laporan berfoto → blok biru 3D, halaman Riwayat & Referensi, serta panel "Kenapa skor ini?".
  - **File yang disentuh**: `docs/proposal/demo-script.md`.
  - **Kriteria selesai**: Video demo selesai direkam dengan seluruh alur inti berjalan live pada deployment produksi (tanpa mockup palsu).
  - **Estimasi**: S | **Dependensi**: `F6-02`

### Revisi Pivot 2026 — Dashboard Analitik Spasial & AI Risiko Banjir (Stage A–D)
- [x] **STAGE A — Upgrade Analisis Data & Benchmark 3 Model ML Nyata (`scikit-learn`)**
  - **Tujuan**: Memperluas `scripts/compute_scores.py` untuk membandingkan 3 model pada `data/h3_features.csv` (2.269 sel H3 res-9, nol data leakage): Bobot Hipotesis Fisik, Logistic Regression (`class_weight=balanced`), dan Random Forest (5-fold StratifiedKFold + Spatial GroupKFold + uji temporal 2020–2024 → 2025–2026), lalu mengekspor metrik jujur (ROC-AUC, PR-AUC, Brier, F1, feature importance, keterbatasan DEM 30 m & centroid kelurahan) ke `data/calibration_metrics.json` dan prediksi OOF per sel ke `public/data/h3_scores_medan.geojson`.
  - **File yang disentuh**: `scripts/compute_scores.py`, `data/calibration_metrics.json`, `config/score_weights.yaml`, `public/data/h3_scores_medan.geojson`, `src/lib/server/scoresData.ts`, `tests/unit/flood-score.test.ts`.
  - **Kriteria selesai**: Pipeline Python berjalan bersih tanpa galat/warning; semua metrik terukur nyata & lulus unit test + typecheck + lint.
- [x] **STAGE B — Halaman 1 (`/`): Peta Risiko 3D Default H3 + Simulator What-If + AI Analis Grounded**
  - **Tujuan**: Menonaktifkan alur Lapor Banjir & Paspor 0/6 dari UI utama `/`, mengaktifkan layer H3 0–100 default + panel "Kenapa Skor Ini?" (kontribusi fitur + perbandingan 3 model ML), menjadikan Simulator What-If & Cuaca 3 Hari BMKG aksi utama dock bawah, serta menambahkan panel "Tanya AI Analis" (`POST /api/ai-analyst` Gemini server-side + fallback deterministik grounded 100% + 4 tombol 1-tap + rate-limit).
  - **File yang disentuh**: `src/lib/map/whatIfSimulator.ts`, `src/lib/server/aiAnalyst.ts`, `src/app/api/ai-analyst/route.ts`, `src/components/map/WhatIfSimulatorDrawer.tsx`, `src/components/map/AiAnalystPanel.tsx`, `src/components/map/ScoreExplanationSheet.tsx`, `src/components/map/FloodMap.tsx`, `src/components/map/BottomCtaBar.tsx`, `src/components/map/LayerToggle.tsx`, `src/components/map/MapControls.tsx`, `src/components/map/MapOverlayModals.tsx`, `src/components/layout/BottomNav.tsx`, `src/app/layout.tsx`, `src/app/lencana/page.tsx`, `next.config.ts`, `.env.example`, `tests/unit/stage-b-pivot.test.ts`.
  - **Kriteria selesai**: Lapor Banjir & Paspor hilang dari `/`, H3 default aktif + blok 3D What-If + AI Analis grounded + 4 tombol cepat + rate-limit + penolakan off-topic lulus `tsc` dan `vitest`.
- [x] **STAGE C — Halaman 2 (`/riwayat`) & Halaman 3 (`/referensi`)**
  - **Tujuan**: Memperbarui navigasi 3 tab bersih (`Peta & AI · Analitik & ML · Data & Metode`), menambah kartu Perbandingan 3 Model ML & Feature Importance (ECharts nyata dari `calibration_metrics.json`) di `/riwayat`, serta menampilkan arsitektur Data → ML → AI Grounded, batasan jujur, 18 sumber, dan privasi UU PDP di `/referensi`.
  - **File yang disentuh**: `src/components/history/MlBenchmarkSection.tsx`, `src/app/riwayat/page.tsx`, `src/components/history/HistoryDashboard.tsx`, `src/app/referensi/page.tsx`, `tests/unit/stage-c-pages.test.ts`.
  - **Kriteria selesai**: 2 grafik ECharts ML + tabel metrik + temuan/batasan tampil di `/riwayat`; arsitektur 3 lapis Data → ML → AI Grounded + UU PDP + 18 sumber tampil di `/referensi`; lulus `tsc` dan `vitest` 64/64.
- [x] **STAGE D — Sinkronisasi Berkas Lomba & Verifikasi Akhir**
  - **Tujuan**: Menyelaraskan seluruh berkas HTML/PDF lomba (`RINGKASAN` pas ≤3 hal A4, `DASHBOARD`, `ORISINALITAS`, `DEK_PRESENTASI_FINAL` 7 slide, `demo-script.md`, `README.md`), menjalankan `typecheck + lint + test + next build --webpack`, cek 0 `tile.openstreetmap.org`, dan validasi cetak PDF headless Edge sebelum push.
  - **File yang disentuh**: `docs/proposal/RINGKASAN_A4_SIAP_PDF.html`, `docs/proposal/ringkasan-proyek.md`, `docs/proposal/DASHBOARD_A4_SIAP_PDF.html`, `docs/proposal/ORISINALITAS_A4_SIAP_PDF.html`, `docs/proposal/DEK_PRESENTASI_FINAL.html`, `docs/proposal/demo-script.md`, `docs/proposal/submission-checklist.md`, `README.md`, `docs/PLAN.md`, `docs/PROGRESS.md`.
  - **Kriteria selesai**: Lulus `typecheck` (0 error), `lint` (0/0), `vitest` (18/18 file, 64/64 tes), `next build --webpack` (18 rute), `0` `tile.openstreetmap.org`, dan cetak PDF Edge headless terverifikasi (`RINGKASAN` 3 hal ≤3, `DASHBOARD` 1 hal, `ORISINALITAS` 1 hal, `DEK` 7 slide).

### Revisi Pasca-Audit — Perbaikan API Gemini, Unit Kelurahan 3D, Heatmap Geografis, Data Sumut & Navigasi (Fase R1–R5)
> Status: **Selesai 100% — Seluruh Fase R1–R5 terverifikasi penuh**.

- [x] **FASE R1 — Perbaikan API Gemini AI Analis (HTTP 403) & Hapus Konfirmasi Pindah Halaman**
  - **Tujuan**: Memperbaiki kegagalan `HTTP 403 (vertex-v1:gemini-4-hydrogen)` dengan mengarahkan kunci AI Studio/Gemini (termasuk awalan `AQ.*`) ke `generativelanguage.googleapis.com/v1/interactions` lebih dulu beserta retry singkat 503 & failover ke `gemini-3.5-flash-lite` / `gemini-3.1-flash-lite` (Vertex hanya fallback jika auth 401/403 atau `GEMINI_PROVIDER=vertex-express`), serta menghapus dialog konfirmasi saat pindah halaman internal di `ActionConfirmGuard.tsx` (tetap mempertahankan konfirmasi darurat `tel:112`).
  - **File yang disentuh**: `src/lib/server/aiAnalyst.ts`, `src/components/map/AiAnalystPanel.tsx`, `src/components/ui/ActionConfirmGuard.tsx`, `tests/unit/stage-b-pivot.test.ts`, `tests/unit/action-confirm-responsive.test.ts`.
  - **Kriteria selesai**: Uji live `POST /api/ai-analyst` mengembalikan `mode: "gemini"` (0 error HTTP 403), klik antar tab internal langsung berpindah tanpa pop-up, `tel:112` tetap menampilkan dialog darurat, `typecheck + lint + test` lulus 100%.
  - **Estimasi**: S | **Dependensi**: —
- [x] **FASE R2 — Perluasan Dataset Banjir Sumatera Utara (Target ≥250–350 Kejadian Terverifikasi) & Geokoding Titik Geografis**
  - **Tujuan**: Menambah kejadian banjir terverifikasi 2020–2026 lintas 33/33 Kab/Kota Sumut (pendalaman Medan, Deli Serdang/UNIMED, Binjai, dan Kab/Kota belum tercakup) dari BNPB DIBI, portal BPBD/BPS/Satu Data Sumut (bila terjangkau), serta fakta terstruktur + `source_url` terverifikasi HTTP 200 (tanpa teks artikel), sekaligus mengekstrak koordinat/geometri ruas jalan & landmark banjir spesifik (mis. Jl. Willem Iskandar depan UNIMED, Jl. Perhubungan Laut Dendang, Kampung Aur, Simpang Pos) via OSM Overpass/Nominatim.
  - **File yang disentuh**: `scripts/verify_and_expand_events.py`, `scripts/build_flood_hotspots_geo.py`, `data/flood_events.csv`, `data/sumut_flood_events.csv`, `data/flood_events_geocoded.csv`, `data/sources.csv`, `public/data/flood_hotspots_geo.geojson`.
  - **Kriteria selesai**: Jumlah kejadian unik `(kelurahan/lokasi, tanggal)` meningkat signifikan (target ≥250 kejadian, 33/33 Kab/Kota), 100% URL baru lolos cek HTTP 200, 0 duplikat `(kelurahan, tanggal)`, nol teks artikel berita, dan titik/koridor landmark geografis tersimpan valid GeoJSON.
  - **Estimasi**: L | **Dependensi**: —
- [x] **FASE R3 — Akuisisi Batas Garis Kelurahan/Desa Sumut + Upgrade Skor Kerawanan & Blok 3D What-If Per Kelurahan + Penanda Sering Banjir**
  - **Tujuan**: Membangun poligon batas kelurahan/desa Sumatera Utara (audit/tarik sumber resmi BIG/Kemendagri + sinkronisasi lengkap `gadm41_IDN_4` × `wilayah_sumut.sql`: 151 kel Medan, ~582 kel/desa Mebidang, 419 kec + desa Sumut), mengagregasi fitur hidrologi DEM 30 m, tutupan ESA 10 m, ML OOF, frekuensi banjir, serta statistik curah hujan/hari hujan lebat Open-Meteo ke setiap poligon kelurahan, lalu menjadikan **unit Kelurahan/Desa (dengan garis batas tegas, penanda "Sering Banjir", dan blok biru 3D setinggi kedalaman/curah hujan × eksagerasi)** sebagai mode utama peta & Simulator What-If (sambil mempertahankan opsi toggle ke `Grid H3`).
  - **File yang disentuh**: `scripts/build_sumut_kelurahan_boundaries.py`, `scripts/aggregate_kelurahan_risk.py`, `public/data/kelurahan_risk_medan.geojson`, `public/data/kelurahan_risk_mebidang.geojson`, `public/data/kecamatan_risk_sumut.geojson`, `src/lib/map/whatIfSimulator.ts`, `src/components/map/FloodMap.tsx`, `src/components/map/LayerToggle.tsx`, `src/components/map/WhatIfSimulatorDrawer.tsx`, `src/components/map/ScoreExplanationSheet.tsx`, `src/lib/map/surfaceFlow.ts`.
  - **Kriteria selesai**: Garis batas kelurahan tampil tajam pada Medan & Mebidang (+ kecamatan/desa Sumut), kelurahan langganan banjir bertanda border/badge "Sering Banjir", blok biru 3D Simulator What-If & skor/curah hujan berbentuk poligon kelurahan dengan tinggi proporsional + catatan "skala vertikal dilebihkan", dan klik kelurahan menampilkan rincian lengkap + metrik ML.
  - **Estimasi**: L | **Dependensi**: `FASE R2`
- [x] **FASE R4 — Perbaikan Heatmap Skala Geografis (Konsisten Zoom-Out & Zoom-In) + Overlay Koridor Patokan**
  - **Tujuan**: Mengatasi heatmap pixel-fixed yang mengecil saat zoom-in dengan arsitektur 3 lapis: (a) heatmap eksponensial basis-2 konsisten meter saat zoom-out, (b) pewarnaan zona panas terikat poligon batas kelurahan/desa yang membesar proporsional mengikuti peta, dan (c) poligon koridor jalan/landmark banjir spesifik (mis. Depan UNIMED Jl. Willem Iskandar) beserta label/pin saat zoom-in.
  - **File yang disentuh**: `src/components/map/FloodMap.tsx`, `src/components/map/LayerToggle.tsx`, `src/components/map/KelurahanQuickJump.tsx`, `src/app/api/history/route.ts`, `tests/unit/map-style.test.ts`.
  - **Kriteria selesai**: Pada zoom-out (z7–z11) dan zoom-in (z13–z16, termasuk Depan UNIMED & Kampung Aur), area heatmap tetap proporsional mengikuti batas kelurahan/koridor jalan (tidak menyusut jadi titik kecil), klik lokasi menampilkan riwayat kejadian terkait.
  - **Estimasi**: M | **Dependensi**: `FASE R2`, `FASE R3`
- [x] **FASE R5 — Sinkronisasi Pipeline ML, UI `/riwayat` & `/referensi`, Uji Otomatis & Verifikasi Browser Multi-Viewport**
  - **Tujuan**: Melatih ulang & menyinkronkan benchmark 3 model ML (`compute_scores.py`, `build_sumut_h3_scores.py`, `calibration_metrics.json`) dengan dataset banjir terbaru, menyinkronkan `/riwayat`, `/referensi`, AI Analis, dan `docs/PROGRESS.md`, lalu menjalankan verifikasi penuh (`typecheck`, `lint`, `vitest`, `next build --webpack`, dan uji live browser desktop & mobile).
  - **File yang disentuh**: `scripts/compute_scores.py`, `scripts/build_sumut_h3_scores.py`, `data/calibration_metrics.json`, `src/lib/server/aiAnalyst.ts`, `src/app/referensi/page.tsx`, `tests/unit/*.test.ts`, `docs/PROGRESS.md`, `docs/PLAN.md`.
  - **Kriteria selesai**: Seluruh tes unit, `typecheck`, `lint`, `next build --webpack` lulus 0 error; verifikasi live browser menunjukkan Gemini Live aktif, pindah halaman tanpa pop-up, blok 3D & garis batas kelurahan tajam, heatmap konsisten saat zoom-in/out, dan 0 console error.
  - **Estimasi**: M | **Dependensi**: `FASE R1`–`FASE R4`

---

## 4. 8 Risiko Teratas & Mitigasi

| # | Risiko | Dampak | Mitigasi Konkret |
|---|---|---|---|
| 1 | **Kebocoran kredensial `.env`** (sebelumnya kunci sempat ada di `.env.example`) | Tinggi (akses penuh DB/Storage jika secret key terekspos) | Sudah dipindahkan ke `.env.local` (gitignored) & `.env.example` dibersihkan pada `FP-02`; rotasi `SUPABASE_SECRET_KEY` di dashboard Supabase sebelum mempublikasikan source code untuk lomba, dan larang pemakaian secret key di `src/`. |
| 2 | **Sumber data 🔶 tidak aktif / berubah format** (DIBI, InaRISK `6443`, CAP BMKG, pendaftaran DEMNAS OTP) | Tinggi (menghambat Fase 0 & Fase 4) | Verifikasi seluruh endpoint di `F0-04`; siapkan fallback resmi: Copernicus GLO-30 bila DEMNAS tertunda, PDF Buku Data BNPB/BPBD bila ekspor DIBI berubah, Open-Meteo sebagai cadangan hujan; dokumentasikan status di `sources`. |
| 3 | **Data riwayat banjir tidak lengkap & tanpa koordinat presisi** | Sedang–Tinggi (bias heatmap & salah tafsir jumlah kejadian) | Geocode ke centroid kelurahan (`admin_areas`), beri label `confidence` 1–3, tampilkan definisi wajib *1 kejadian = unik (kelurahan, tanggal)* dan catatan "kejadian tercatat, bukan total sebenarnya". |
| 4 | **Laporan palsu, spam, foto lama/duplikat, & penyalahgunaan** | Tinggi (merusak kredibilitas peta live saat demo) | Wajib ≥1 foto + cek jarak GPS EXIF ≤300 m (`photo_geo_ok`), deteksi duplikat via dHash (`phash`), Cloudflare Turnstile + rate-limit `device_hash` di Edge Function, vote komunitas ("Saya juga lihat"/"Sudah surut"), tombol lapor penyalahgunaan, dan auto-expire 24 jam. |
| 5 | **Pelanggaran hak cipta berita, lisensi data, atau privasi (UU PDP)** | Tinggi (diskualifikasi / isu hukum) | Simpan hanya fakta terstruktur + `source_url` (jangan salin teks artikel); strip EXIF sebelum upload; tidak menyimpan IP mentah/PII; tampilkan atribusi OSM (ODbL), BMKG, Open-Meteo; pastikan status non-komersial lomba untuk CC BY 4.0 Open-Meteo. |
| 6 | **Performa peta 3D & UI lambat pada ponsel kelas bawah / layar beragam** | Sedang–Tinggi (lag saat presentasi/juri mencoba) | Gunakan `medan.pmtiles` ter-clip bbox Medan, cluster marker saat >200 titik, simplifikasi & union geometri di PostGIS, lazy-load ECharts, dan uji Playwright di 4 ukuran viewport (`360×740` hingga `1440×900`). |
| 7 | **Batas kuota free tier, rate-limit API & tenggat ketat (16 Des 2026)** | Sedang–Tinggi (fitur putus saat juri menilai atau terlambat kumpul) | Semua panggilan BMKG lewat `bmkg-proxy` (cache DB 3 jam); pakai OpenFreeMap 100% gratis (nol biaya R2/egress tile); kompres foto WebP <500 KB; prioritaskan 100% fitur MUST + Analisis Flood Score AUC + Insight/Rekomendasi dulu sebelum fitur opsional `/labs`. |
| 8 | **Overfitting Flood Score / klaim akurasi berlebihan** | Sedang–Tinggi (dikritisi juri teknis) | Kalibrasi regresi logistik dengan cross-validation, publikasikan angka ROC-AUC apa adanya beserta jumlah sampel, lakukan sanity-check terhadap InaRISK, dan selalu tampilkan panel explainable + disclaimer "indikatif, bukan peringatan resmi". |
