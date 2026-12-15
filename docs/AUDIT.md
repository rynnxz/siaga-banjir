# Audit Menyeluruh: Peta Banjir Medan / Siaga Banjir Sumut

> **Tanggal audit**: 12 Des 2026 · **Tenggat lomba**: 16 Des 2026 23.59 WIB (4 hari lagi)  
> **Cakupan**: `README.md`, `DATA_SOURCES.md`, `docs/PLAN.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/ref/*`, `docs/proposal/demo-script.md`, `data/*`, `supabase/*`, `public/*`, `src/*` (64 berkas).  
> **Catatan transparansi**: Metrik yang tidak dapat diukur statis dari repo ditandai **`TIDAK DIKETAHUI` (asumsi)**.

## 1. Ringkasan Eksekutif

- **Skor Keseluruhan: `68 / 100`** (Fondasi teknis & legal kuat, tetapi belum aman untuk demo juri tanpa perbaikan P0).
- **Kelebihan nyata**: Arsitektur open-data rapi (OpenFreeMap 3D/2D, 0 `tile.openstreetmap.org`), hapus EXIF + dHash di klien, 0 teks berita disalin, 35 unit test lulus, dan migrasi PostGIS/RLS sudah disiapkan.
- **Risiko kritis (P0)**: Ada celah **Stored DOM XSS** pada marker peta (`FloodMap.tsx`), **crash runtime** begitu Supabase live dipakai (`reportsStore.ts` mengembalikan snake_case tanpa `centroid`), dan deploy Vercel + SQL Supabase belum aktif (`PROGRESS.md:90-94`).
- **Friksi produk utama**: Alur lapor butuh **8–10+ ketukan** + ketik manual (target ≤4 ketukan); 1 klik anonim bisa menandai banjir aktif jadi "surut"; navigasi membengkak jadi **7 rute** di desktop vs 5 tab di mobile (`/pemerintah` hilang dari nav mobile).
- **Identitas & kredibilitas**: "Declutter" menghapus `PassportCard.tsx` & `TornBanner.tsx` (kini dead code) sehingga gaya khas `delidesigndistrict.com` berganti kapsul kaca generik ala AI; perluasan mendadak ke 33 Kab/Kota Sumut tidak sinkron dengan DB/seed Medan dan menyisakan 13 Kab/Kota kosong; `calibration_metrics.json` menunjukkan AUC hipotesis statis hanya **0,541** (perlu kejujuran metodologi).

---

## 2. Temuan Utama (8 Lensa)

| ID | Temuan | Lensa | Sev | Usaha | Rekomendasi Konkret (Siapa · Apa · File) |
|---|---|---|---|---|---|
| **A-01** | **Stored DOM XSS** pada marker: `item.title` & `photoDataUri` disisipkan mentah ke `btn.innerHTML`, sementara validator Zod mengizinkan HTML (`<`, `>`). | 6/7 | **P0** | S | **FE**: Ganti `btn.innerHTML` menjadi DOM API (`createElement` + `textContent`) & tolak URL non-`https:`/`data:image/` di `src/components/map/FloodMap.tsx:162-255`. |
| **A-02** | **Crash saat Supabase Live**: `submitFloodReport()` mengembalikan raw SQL snake_case tanpa `centroid`, padahal klien memanggil `map.easeTo({ center: created.centroid })`. DB & Vercel juga belum live; `SUPABASE_SECRET_KEY` belum dipastikan rotasi (`TIDAK DIKETAHUI`). | 7 | **P0** | S | **BE/Ops**: Map hasil `INSERT` ke shape `PublicFloodReport` (isi `centroid`, `geometry`, `thumbUrls`) di `src/lib/server/reportsStore.ts:603-639`; jalankan `supabase/migrations/ALL_IN_ONE_SQL_EDITOR.sql`, rotasi key, deploy Vercel. |
| **A-03** | **Alur lapor 8–10+ ketukan** (target ≤4): default `kind="line"`, GPS EXIF tidak auto-pin/auto-isi kelurahan, ketik nama jalan wajib, backdrop/Escape menghapus seluruh foto tanpa konfirmasi, & `Pakai Pusat Peta` tidak tampil di peta. | 5 | **P0** | M | **FE/UX**: Ubah default ke `point`, auto-set lokasi dari EXIF/GPS + reverse-lookup poligon `admin_areas.geojson` untuk auto-isi nama kelurahan, gabung langkah 3+4 ke 1 sheet, tambah konfirmasi keluar & preview GeoJSON di `src/components/report/ReportWizard.tsx` & `GeometryDrawer.tsx`. |
| **A-04** | **Vandalisme 1-klik "Surut" & celah moderasi**: 1 suara anonim langsung mengubah `active → receded` tanpa konsensus/foto (`reportsStore.ts:770,816`); foto tanpa EXIF (`null`) langsung `active`; Turnstile diam-diam off jika env kosong. | 6 | **P0** | S | **BE**: Syaratkan `receded_votes >= 2` (atau 1 suara + foto bukti) sebelum status jadi `receded`; tampilkan badge `"Belum terverifikasi"` jika `photo_geo_ok !== true` & `confirms === 0` di `src/lib/server/reportsStore.ts` & `src/components/map/ReportDetailSheet.tsx`. |
| **A-05** | **Transparansi Flood Score lemah**: `calibration_metrics.json` mencatat ROC-AUC hipotesis statis **0,541** & 3/4 koefisien regresi negatif, namun UI menonjolkan AUC temporal `0,730` tanpa menjelaskan noise DEM 30 m & label centroid kelurahan. | 6/8 | **P0** | S | **Data/FE**: Tampilkan jujur di `ScoreExplanationSheet.tsx` & `src/app/referensi/page.tsx`: `AUC fisik 0,609 (CV) · temporal 0,730`, catatan keterbatasan DEM 30 m/centroid, atau pakai `learned_static_weights` hasil kalibrasi di `scripts/compute_scores.py`. |
| **A-06** | **Fragmentasi 7 halaman & scope drift Sumut**: Desktop 7 rute, mobile 5 tab (`/pemerintah` tak ada di bottom-nav); `README`/`package.json` menyebut "Peta Banjir Medan", UI menyebut "Siaga Banjir Sumut", tapi `0001_init.sql` & `seed_flood_events.py` hanya untuk Medan (13/33 Kab/Kota 0 kejadian). | 2/6 | **P1** | M | **PM/FE**: Satukan ke **3 tab** (lihat §4) dan fokuskan identitas utama ke **"Peta Banjir Medan"** + label jujur *"Cakupan tambahan: Pratinjau Sumut"* pada layer regional, atau sinkronkan `0001_init.sql` & `seed_flood_events.py`. |
| **A-07** | **Identitas `delidesigndistrict.com` hilang -> "AI look"**: `PassportCard.tsx` & `TornBanner.tsx` (dan `ChoroplethMap.tsx`) jadi dead code; seluruh kontrol peta berubah kapsul putih `backdrop-blur-md`; `/lencana` masih mengklaim *"tersinkron dengan kartu Paspor di Peta"*. | 3 | **P1** | M | **UX/FE**: Kembalikan 1 kartu mini polaroid miring `Paspor 0/6` + 1 banner sobek tipis dinamis (hanya saat nowcast/info) di `src/components/map/FloodMap.tsx`; kurangi `backdrop-blur` (maks 2 elemen); hapus file mati `ChoroplethMap.tsx`. |
| **A-08** | **Target sentuh <44 px & sempit di 360 px**: >10 tombol di bawah 44 px (`LayerToggle` tutup `32px`, filter radio `32px`, Reset/Insight `36px`, checkbox `40px`; `KelurahanQuickJump` clear `32px`; `WeatherTimelineBar` play/tutup `36px`; `ReportWizard` Ubah `36px`; atribusi `18px`). Di 360 px gap searchbar+kapsul hanya `2px`. | 5 | **P1** | S | **FE**: Naikkan semua kontrol interaktif ke `min-h-11 min-w-11` (`44px`); ubah `KelurahanQuickJump` jadi `max-w-[calc(100vw-80px)]` & popover `LayerToggle` ke bottom-sheet di `<640px` pada `src/components/map/LayerToggle.tsx` & `KelurahanQuickJump.tsx`. |
| **A-09** | **Payload awal berat & risiko 429 Valhalla**: `/` mengunduh `h3_scores_medan.geojson` (**1,2 MB**) eager padahal layer H3 default OFF; `logo-siaga-medan.png` **236 KB** untuk ikon 36 px; `next.config.ts` membundel `h3_features.json` (1,26 MB) ke semua route; `/labs` memanggil Valhalla 2× otomatis tanpa cache. | 7 | **P1** | S | **FE/BE**: Lazy-fetch `h3_scores_medan.geojson` hanya saat toggle H3 aktif (`FloodMap.tsx:450`); kompres logo ke WebP `<15 KB`; batasi `outputFileTracingIncludes` per route di `next.config.ts`; matikan auto-fetch Valhalla saat mount + tambah cache 10 mnt di `src/app/api/safe-route/route.ts`. |
| **A-10** | **Fitur penting warga/juri hilang**: Nol berbagi ke WhatsApp (`wa.me`/Web Share), nol onboarding 10 detik, nol kontak darurat 112/BPBD siap-panggil, nol mode gelap/outdoor kontras tinggi, nol antrean lapor offline, & timeline cuaca peta hardcode `adm4=12.71.15.1001` (tak ikut lokasi dicari). | 1/5 | **P1** | M | **FE**: Tambah tombol **"Bagikan WA"** di `ReportDetailSheet.tsx`, strip onboarding 1-kali (3 ikon, 15 kata) di `FloodMap.tsx`, sinkronkan `adm4` timeline cuaca dengan `KelurahanQuickJump`, dan tampilkan nomor darurat **112** (nasional resmi) + tautan `bpbd.medan.go.id`. |
| **A-11** | **Teks berlebih & dev-speak di layar**: `/riwayat` (~480 kata), `/referensi` (~460 kata), `/pemerintah` (~330 kata), `/cuaca` (~310 kata), Wizard (~260 kata). Banyak istilah teknis (*"cache 3 jam agar ramah kuota 60 req/mnt"*, *"(/pemerintah)"*, *"Mode Template · Siap DB"*). | 3/4 | **P1** | S | **UX/FE**: Terapkan anggaran teks (§5) & ganti 10 copy (§6); pindahkan metodologi/definisi/UU PDP ke accordion/modal `"Pelajari"`. |
| **A-12** | **Atribusi Copernicus DEM & aset logo hilang**: Footer peta tidak mencantumkan `Copernicus DEM (ESA/Airbus)` saat layer H3 aktif; `data/sources.csv` merujuk 18 berkas `/logos/*.svg` yang tidak ada di `public/logos/`. | 6 | **P2** | S | **FE/Data**: Tambahkan `Copernicus DEM` dinamis di `BottomCtaBar.tsx` saat `layers.hexGrid` aktif; bersihkan kolom `logo_path` tak terpakai atau gunakan inisial/monogram di `src/app/referensi/page.tsx`. |
| **A-13** | **Offline PWA & clustering DOM**: `sw.js` tidak men-cache `/_next/static/*`, tile peta, maupun `/api/reports` (offline hanya jatuh ke halaman statis `/offline`); `markerCluster.ts` melepas semua marker jadi DOM node saat zoom ≥15,5. | 7 | **P2** | M | **FE**: Cache `/_next/static/*` & snapshot `/api/reports` + `/api/weather` di `public/sw.js`; siapkan 1 berkas fallback `medan.pmtiles` lokal (atau layer GeoJSON batas+sungai offline); migrasi >100 marker ke MapLibre `symbol` layer pasca-lomba. |

---

## 3. Lensa 1 — Fitur yang Kurang (WAJIB Demo vs Nanti)

### A. WAJIB sebelum demo lomba (deadline 16 Des 2026)
1. **Berbagi laporan ke WhatsApp / Web Share API** (`ReportDetailSheet.tsx`): Warga Medan menyebarkan info banjir lewat grup WA; 1 ketukan menyalin/membuka `wa.me/?text=...` berisi lokasi, tinggi air, waktu, dan tautan deep-link `/?lat=&lon=`.
2. **Onboarding 10 detik (first-visit dismissible)** (`FloodMap.tsx`): Strip kartu kertas 3 ikon (*Lihat 3D → Cek Skor H3 → Lapor Berfoto*), simpan di `localStorage`, otomatis hilang setelah 1 ketukan.
3. **Alur surut/selesai anti-vandal + moderasi jelas** (`reportsStore.ts`, `ReportDetailSheet.tsx`): Butuh ≥2 konfirmasi warga (atau foto kondisi surut) untuk mengubah `active → receded`; tampilkan label `"Menunggu verifikasi warga"` bila tanpa GPS EXIF.
4. **Akses cepat Darurat Resmi** (`BottomCtaBar` / sheet info): Tombol panggil **112** (Layanan Darurat Nasional resmi) + portal `bpbd.medan.go.id` (nomor lokal BPBD/Basarnas Medan: **`TIDAK DIKETAHUI`**, wajib verifikasi situs resmi sebelum ditulis).
5. **Konfirmasi keluar + simpan draf form lapor** (`ReportWizard.tsx`): Cegah kehilangan foto/geometri saat salah sentuh backdrop/Escape; simpan draf sementara di `sessionStorage`.
6. **Sinkronisasi lokasi Timeline Cuaca di Peta** (`FloodMap.tsx:462`): Saat user melompat ke kelurahan via `KelurahanQuickJump`, perbarui `adm4` pada `WeatherTimelineBar` (jangan terkunci di Kampung Aur).
7. **Empty/Error/Quota state konsisten**: Tampilkan pesan ramah saat filter status `Surut` = 0 titik di peta (saat ini peta hening tanpa info), saat GPS gagal di `GeometryDrawer`, dan saat kuota 5 laporan/jam tersisa 1.

### B. Nanti (Pasca-Lomba / Tahap 2)
1. **Antrean lapor offline (IndexedDB + Background Sync)** agar warga bisa memotret saat sinyal mati dan terkirim otomatis saat sinyal pulih.
2. **Mode Gelap + Mode Terang Luar Ruangan (Outdoor High-Contrast)**: Basemap pastel `#C4DCF0` & jalan `#F1F6FC` pudar di bawah terik matahari/hujan (saat ini `0` dukungan `dark:` di seluruh `src/`).
3. **Dwibahasa ID + EN** (`0` implementasi i18n saat ini) untuk wisata/peneliti asing.
4. **Panel moderasi admin ringan** (tinjau laporan `abuse_flags >= 2`, hapus foto melanggar privasi UU PDP, dan lifecycle auto-delete foto `expired` >30 hari demi kuota Storage 1 GB Supabase).
5. **Rute aman multi-titik bebas klik di peta** (saat ini `/labs` hanya 10 landmark preset Medan) & **Peringatan Web Push otomatis** via cron teruji.

---

## 4. Lensa 2 — Penyatuan Halaman & Information Architecture (IA) Final

**Masalah saat ini**: Desktop memuat **7 halaman terpisah** (`/`, `/cuaca`, `/riwayat`, `/labs`, `/referensi`, `/lencana`, `/pemerintah`), mobile hanya **5 tab** (`/pemerintah` hilang dari bottom-nav dan hanya bisa dibuka dari tombol tersembunyi di `/lencana`; `/labs` tersembunyi di popover Layer). Akibatnya pengguna terus keluar dari konteks spasial peta, dan demo 3 menit terpecah melompati 7 halaman.

**Usulan IA Final — Maks 3 Tab Inti (Peta sebagai kanvas utama 80% waktu pakai)**:

```text
[ NAVIGASI UTAMA: 3 TAB (Mobile bottom-nav 3 ikon ilustratif · Desktop rail ramping) ]
├── 1. PETA (/)  ← Kanvas utama fullscreen 3D/2D (semua aksi real-time di sini)
│    ├── Search 151 Kel + 1 tombol Filter/Layer (Blok 3D, Skor H3, Heatmap, Rute Aman)
│    ├── Banner sobek tipis (hanya saat Nowcast BMKG aktif → buka Sheet Cuaca)
│    ├── Kartu mini polaroid "Paspor 0/6" (kiri atas → buka Modal ePaspor/Lencana)
│    ├── Dock bawah: [Cuaca 3 Hari]  [Lapor Banjir]
│    └── Overlay tanpa pindah halaman:
│         ├─ Sheet Detail Laporan (Foto, 3D, Vote, Bagikan WA, Chip Sumber)
│         ├─ Sheet "Kenapa Skor Ini?" (5 faktor H3 + AUC + Disclaimer)
│         ├─ Sheet Cuaca & Nowcast (gabungan Timeline 3j + Prakiraan 3 hari + Push)
│         ├─ Drawer Lapor Cepat (≤4 ketukan)
│         └─ Modal Alat Bantu: Rute Aman & Simulasi Hujan (eks-/labs, khusus desktop/tap)
│
├── 2. RIWAYAT (/riwayat)  ← Analitik 2020–2026 (tetap halaman khusus karena butuh ruang layar)
│    ├── Switcher 3 sub-tab: [Peta & Koroplet] | [Grafik & Insight] | [Untuk Instansi]
│    └── "Untuk Instansi" (eks-/pemerintah): Top-10 prioritas + Draft BPBD + Cetak PDF
│
└── 3. DATA & INFO (/referensi)  ← Kredibilitas & Kepatuhan (atau Modal "Tentang & Sumber")
     ├── Daftar 18 sumber + jumlah catatan + lisensi (accordion ringkas)
     ├── Metodologi Flood Score, Definisi 1 Kejadian & UU PDP (accordion)
     └── Kontak Darurat Resmi (112 + portal .go.id)
```

**Daftar halaman yang digabung/dihapus dari navigasi tingkat atas**:
- `/cuaca` → **Bottom-sheet/side-panel "Cuaca"** langsung di dalam `/` (menghilangkan duplikasi dengan `WeatherTimelineBar.tsx`, tetap bisa punya rute `/cuaca` untuk deep-link notifikasi push).
- `/lencana` → **Modal/Drawer "Paspor Pelapor"** dibuka langsung dari kartu polaroid miring `0/6` di `/` (sepersis `ePaspor` di `delidesigndistrict.com`).
- `/pemerintah` → **Sub-tab "Untuk Instansi"** di dalam `/riwayat` (memakai dataset Top-10 & riwayat yang sama persis; langsung terjangkau di mobile!).
- `/labs` → **Mode "Rute Aman / Simulasi"** di popover alat `/` (atau sub-tab opsional, tidak memenuhi navigasi utama warga).

---

## 5. Lensa 4 — Anggaran Teks per Layar

**Prinsip**: *Ikon + Angka + Warna dulu; penjelasan di balik tap ("Pelajari" / accordion / tooltip).*

| Layar / Komponen | Kata sekarang (est.) | Target maks | Teks panjang yang dipindah & tujuan barunya |
|---|---:|---:|---|
| **Peta utama `/` (tampilan awal)** | ~35 kata | **≤20 kata** | Singkat baris atribusi bawah jadi `Indikatif · 3D ×8 · Sumber ⓘ`; teks penuh pindah ke sheet `/referensi`. |
| **Popover Layer (`LayerToggle.tsx`)** | ~120 kata | **≤45 kata** | Hapus subjudul deskripsi per toggle (`"Satukan blok bersinggungan"`, `"Ketuk sel untuk..."`); ganti ikon info `ⓘ` tooltip. |
| **Detail Laporan (`ReportDetailSheet.tsx`)** | ~95 kata | **≤40 kata** | Pindahkan *"Catatan 3D: tinggi blok biru = kedalaman × 8..."* ke chip 3 kata `Skala 3D ×8 ⓘ` (tap → tooltip). |
| **Penjelasan Skor (`ScoreExplanationSheet.tsx`)** | ~135 kata | **≤55 kata** | Pertahankan angka skor + 5 bar pendek (`HAND`, `Sungai`, `Padat`, `Datar`, `Riwayat`); pindahkan paragraf ROC-AUC & disclaimer panjang ke accordion `"Validasi & Batasan"`. |
| **Wizard Lapor (`ReportWizard`+`Photo`+`Geom`)** | ~260 kata | **≤70 kata** | Pindahkan paragraf EXIF 28 kata (`PhotoUploader.tsx:64-66`) ke chip `EXIF dihapus otomatis ⓘ`; singkat instruksi gambar jadi 1 baris `≤8 kata`. |
| **Riwayat (`/riwayat`, di luar baris data)** | ~480 kata | **≤110 kata** | Pindahkan kotak *"Definisi resmi halaman ini..."* (52 kata) ke chip `1 kejadian = 1 kelurahan/hari ⓘ`; pindahkan 3 Insight + 2 Rekomendasi ke tab/drawer `"Ringkasan Temuan"`. |
| **Cuaca (`/cuaca` → Sheet Cuaca)** | ~310 kata | **≤75 kata** | Hapus kalimat dev-speak cache/adm4/60 req/mnt (`WeatherDashboard.tsx:246-250`); singkat status nowcast aman jadi 1 baris `Sumut aman · pantau BMKG`. |
| **Referensi (`/referensi`)** | ~460 kata | **≤100 kata** (tampil awal) | Jadikan 3 blok Metodologi & 4 blok UU PDP sebagai `<details>` accordion tertutup; tabel sumber cukup 4 kolom (Nama, Jenis, Jumlah, Tautan). |
| **Paspor/Lencana (`PassportDashboard.tsx`)** | ~210 kata | **≤55 kata** | Hapus kode perangkat panjang & footer UU PDP berulang; tampilkan cap visual + syarat 1 baris (`≤6 kata`/cap). |
| **Instansi (`/pemerintah` → tab Riwayat)** | ~330 kata | **≤80 kata** | Ringkas subjudul 4 KPI (angka + label 2 kata); bungkus daftar 4 portal `.go.id` dalam drawer `"Kirim ke Portal"`. |

---

## 6. Lensa 3 — Audit "AI Look" & 10 Contoh Copy Before → After

### Tanda "AI Look" yang ditemukan di repo saat ini
1. **Kapsul kaca generik seragam**: `bg-white/95 backdrop-blur-md rounded-2xl shadow-[...]` dipakai bersamaan di `KelurahanQuickJump`, `LayerToggle`, `BottomCtaBar`, `ReportDetailSheet`, `WeatherTimelineBar` (melanggar batas aksen glassmorphism).
2. **Hilangnya elemen taktil `delidesigndistrict.com`**: `PassportCard.tsx` (polaroid miring `-rotate-2`) & `TornBanner.tsx` (kertas sobek `rotate-[2deg]`) dihapus saat "declutter", menjadikan beranda terasa seperti klon peta SaaS biasa.
3. **Tumpukan kartu putih seragam**: Di `/riwayat`, `/cuaca`, `/referensi`, `/lencana`, `/pemerintah`, setiap seksi memakai pola identik `rounded-2xl border bg-white p-4 shadow-xs` dengan ritme spasi kaku.
4. **Ikon stok `lucide-react` seragam** di seluruh drawer/modal/popover (tipis, generik), tidak nyambung dengan 5 ikon SVG ilustratif bergaya cetak di `BottomNav.tsx`.
5. **Copy dev-speak & klise birokratis**: menyebut detail backend (`adm4`, `cache 3 jam`, `60 permintaan/menit`, `Mode Template · Siap DB`, `(/pemerintah)`) langsung ke warga.

### Perbaikan visual & rasa khas Medan (konkret, tanpa menambah bloat)
- **Tekstur kertas hangat**: Tambahkan noise/grain kertas sangat tipis (SVG data-URI `<2 KB`, opacity `0.03`) pada latar `#FAF8F3` & kartu editorial agar terasa seperti peta cetak wisata/koran lokal.
- **Kembalikan asimetri terukur**: Hidupkan kembali 1 kartu polaroid miring mini (`-rotate-2`, `68px`) untuk **Paspor `0/6`** dan 1 sobekan kertas miring (`rotate-1`) khusus saat ada peringatan BMKG/status banjir — bukan kotak putih rata semua.
- **Ilustrasi sketsa lokal**: Ganti SVG ruko generik di `mockReports.ts:29` dengan sketsa garis tipis ikon Medan (Jembatan Sungai Deli, Ruko Kesawan, payung/sepatu bot banjir) dan 4 ilustrasi anatomi kaki/lutut/paha/pinggang pada pemilih tinggi air (`ReportWizard.tsx:402`).
- **Mikro-interaksi berkarakter**: Animasi cap stempel miring *"Tercap!"* saat badge terbuka; riak air melingkar singkat (≤600 ms, hormati `prefers-reduced-motion`) saat pin banjir baru jatuh ke peta.
- **Nada Medan sehari-hari yang natural & sopan**: Hangat, lugas, langsung ke inti ("Bah!", "Awak", "Ngeri kali" hanya di momen ringan seperti toast/stempel/cuaca, tetap jernih & kredibel pada disclaimer/data resmi).

### 10 Contoh Copy Before → After (dari kode aktual `src/`)

| # | File | Before (Kode Sekarang) | After (Natural Medan, Ringkas, Manusiawi) |
|---|---|---|---|
| 1 | `WeatherDashboard.tsx:246` | *"Prakiraan 3 hari per 3 jam level kelurahan (kode Kemendagri 12.71.15.1001) di-cache 3 jam di server agar ramah batas kuota 60 permintaan/menit BMKG."* | *"Prakiraan 3 hari per kelurahan dari BMKG. Cek dulu sebelum keluar rumah."* |
| 2 | `ReportWizard.tsx:201` | *"Alur Lapor Banjir Warga · Anonim · aktif 24 jam · EXIF foto dihapus otomatis"* | *"Lapor Genangan · Tanpa login, foto aman bebas lokasi pribadi"* |
| 3 | `ReportWizard.tsx:564` | *"Publikasikan Laporan Banjir"* | *"Kirim ke Peta"* |
| 4 | `LayerToggle.tsx:165` | *"Mode Template · Siap DB (17:20)"* | *"Data contoh aktif · perbarui 17.20"* |
| 5 | `PassportDashboard.tsx:111` | *"Ringkasan Instansi (/pemerintah)"* | *"Rekap untuk BPBD & Pemko"* |
| 6 | `PhotoUploader.tsx:118` | *"Belum ada foto. Unggah minimal 1 foto nyata kondisi banjir agar tombol lanjut aktif."* | *"Jepret dulu genangannya biar warga lain yakin."* |
| 7 | `FloodMap.tsx:1115` | *"Izin lokasi ditolak, menampilkan pusat Kota Medan."* | *"Lokasi belum diizinkan. Peta kami arahkan ke pusat Medan ya."* |
| 8 | `WeatherDashboard.tsx:332` | *"Tidak ada peringatan dini nowcast BMKG aktif untuk Sumatera Utara saat ini"* | *"Aman, belum ada peringatan hujan lebat BMKG untuk Medan."* |
| 9 | `ReportDetailSheet.tsx:83` | *"Terima kasih! Konfirmasimu tercatat."* | *"Mantap, makasih ya! Laporan makin akurat."* |
| 10 | `badges.ts:81-83` | *"Penjelajah Data Riwayat · Literasi pola banjir · Buka analitik /riwayat..."* | *"Tahu Medan Luar Dalam · Cek riwayat banjir atau skor H3"* |

---

## 7. Ringkasan Audit Lensa 5, 6, 7 (UX Kritis, Data/Etika, Teknis/Performa)

- **Lensa 5 (UX & Alur Kritis)**:
  - **Ketukan Lapor saat ini = 8–10 ketukan + ketik wajib**: `Lapor Banjir` (1) → pilih foto (2) → `Lanjut` (3) → gambar garis 3 ketukan / ganti ke Titik 2 ketukan (4–6) → `Lanjut Tinggi Air` (7) → pilih level (8) → `Lanjut Detail` (9) → ketik nama jalan → `Publikasikan` (10). **Target ≤4 ketukan**: `Lapor` (1) → `Ambil Foto` (`capture="environment"` + galeri, auto-pin dari EXIF/GPS & auto-isi kelurahan) (2) → tap tinggi air di sheet yang sama (3) → `Kirim` (4); tombol *"Gambar Garis/Area"* jadi opsi 1-tap tambahan.
  - **Ketukan Baca Riwayat & Cuaca**: Baca riwayat butuh 1 tap tab + scroll melewati 6 dropdown di mobile (susun jadi 2 filter utama `Tahun` + `Wilayah` & tombol `Filter lain`); lihat cuaca di peta hanya 1 tap (`BottomCtaBar`), tapi terkunci di Kampung Aur.
  - **Aksesibilitas & Lingkungan**: Kontras warna dasar lulus WCAG AA (15/15 menurut `PROGRESS.md`), namun **>10 tombol <44 px** (lihat `A-08`), **0 mode gelap**, dan di **luar ruangan terik/hujan** warna pastel `#C4DCF0` vs jalan `#F1F6FC` + chip `bg-white/75` kurang kontras (perlu tombol/toggle `Kontras Tinggi` atau perkuat opacity chip ke `bg-[#FAF8F3]`).
- **Lensa 6 (Data, Akurasi & Etika)**:
  - **Risiko salah informasi**: Selain AUC hipotesis `0,541` (`A-05`), `PHASE1_PREVIEW_MARKERS` memakai tanggal 2021–2026 namun `reportsStore.ts:97` memalsukan `createdAt = now - 18 mnt` sehingga terlihat seperti genangan baru terjadi bila label `Template Siap DB` terlewat! **Mitigasi UI minim teks**: tampilkan pita tipis `CONTOH DATA RIWAYAT` pada marker template & nonaktifkan begitu ≥1 laporan riil masuk DB.
  - **Privasi UU PDP**: Sudah kuat (no-login, strip EXIF, HMAC `device_hash`, tanpa IP mentah). Celah kecil: tambahkan 1 baris di `PhotoUploader.tsx`: *"Hindari memotret wajah & pelat kendaraan"*.
  - **Lisensi & Hak Cipta**: Berita aman (0 salin artikel). Wajib tambahkan atribusi **Copernicus DEM (ESA/Airbus)** saat layer H3 nyala, dan cantumkan status **non-komersial** (syarat Open-Meteo CC BY 4.0 & GADM 4.1).
- **Lensa 7 (Teknis & Performa)**:
  - **Kelayakan 3D di HP mid-range**: **`TIDAK DIKETAHUI` (asumsi: 20–35 FPS di Snapdragon 680 saat 3D + H3 2.269 poligon aktif bersamaan)** karena belum ada benchmark perangkat fisik. Risiko terbesar saat ini: unduhan eager `h3_scores_medan.geojson` **1,2 MB** & logo PNG **236 KB** saat buka `/`, serta `fill-extrusion` aktif default di mobile. **Mitigasi**: Lazy-fetch H3 GeoJSON, kompres logo <15 KB, dan tambah fallback auto-2D jika WebGL lambat atau `prefers-reduced-motion`.
  - **Batas Free Tier & Kuota**: Supabase Free (500 MB DB, 1 GB Storage, 5 GB egress) aman untuk lomba (estimasi <50 MB), tetapi `local-preview` in-memory **hilang pada setiap Vercel cold start**! BMKG 60 req/mnt aman **hanya jika** cache 3 jam DB aktif. Valhalla `openstreetmap.de` sangat rawan **HTTP 429** karena dipanggil 2× otomatis tiap buka `/labs`.
  - **PMTiles**: Belum dibangun (`D-01` pakai OpenFreeMap online); risiko SPOF jika OpenFreeMap lambat saat presentasi final — siapkan 1 berkas cadangan `medan.pmtiles` (~8–15 MB) atau video cadangan demo.

---

## 8. Lensa 8 — Skor Kriteria Lomba & Skenario Demo 3 Menit

*(Selaras rubrik Guidebook: Analisis 20%, Kualitas Data 15%, Produk 15%, Visualisasi 15%, Insight 15%, Relevansi 10%, Presentasi 10%.)*

| Kriteria | Skor | Alasan (1 kalimat) | 1 Cara Tercepat Menaikkan Skor (+1) |
|---|---:|---|---|
| **Inovasi** | **4/5** | Blok banjir 3D (titik/garis/area) + H3 explainable + ePaspor anonim jarang ada di dashboard banjir mahasiswa. | Kembalikan polaroid ePaspor + tambahkan tombol **"Bagikan WA"** agar terasa solusi warga Medan sungguhan. |
| **Dampak** | **4/5** | Menjawab langsung banjir berulang Medan (67 kejadian, 61% di Top-10 kelurahan) hingga draft siap kirim ke BPBD. | Tambahkan akses 1-tap darurat **112** & pangkas lapor jadi ≤4 ketukan agar warga benar-benar mau memakai saat hujan. |
| **Kelayakan Teknis** | **3/5** | Stack gratis & 35 unit test kuat, tetapi masih ada Stored XSS, crash payload Supabase live, dan DB/Vercel belum live. | Bereskan `A-01` & `A-02`, jalankan SQL Supabase + seed live, dan pastikan deploy Vercel 100% stabil. |
| **UX** | **3/5** | Peta 3D menarik, namun 7 halaman terpecah, lapor 8–10 ketukan, >10 tombol <44 px, dan gaya visual condong generik. | Satukan IA jadi 3 tab (`§4`), perbaiki tap target 44 px, dan hidupkan sentuhan kertas/sketsa `delidesigndistrict.com`. |
| **Keberlanjutan** | **4/5** | Open data 100%, GitHub Actions cron siap, patuh UU PDP, dan reproduksibel lewat skrip Python. | Dokumentasikan batas free tier + skrip auto-purge foto >30 hari & verifikasi konsistensi skema DB Medan vs Sumut. |
| **Kesiapan Demo** | **2/5** | Aplikasi belum live di Vercel/Supabase, `demo-script.md` terlalu padat melompati 7 halaman, dan AUC statis 0,541 rentan diserang juri. | Deploy live + uji 10× alur lapor real, pangkas skrip demo ke 3 alur hero (di bawah), dan siapkan jawaban jujur soal AUC. |

### Momen "WOW" 30 Detik Pertama Demo
Buka langsung di layar HP/split desktop pada **Peta 3D Medan (Kampung Aur – Sungai Deli)** dalam 1 tarikan napas: bangunan 3D biru pastel berdiri tegak, **blok biru 3D** tergenang di bantaran Sungai Deli, lalu ketik `"Aur"` → nyalakan layer **Skor H3** → ketuk 1 heksagon sehingga muncul **skor indikatif + 5 batang faktor nyata (DEM 30 m, jarak Sungai Deli, riwayat 6 tahun)** — dalam 30 detik juri melihat visual 3D unik + sains data yang transparan.

### Skenario Demo 3 Menit (Tegas, 3 Babak, Tanpa Lompat 7 Halaman)
- **0:00–0:30 | Momen WOW (Peta 3D + Explainable H3)**: Tunjukkan Peta 3D Medan, zoom koridor Sungai Deli/Kampung Aur, buka 1 sel H3 → tunjukkan 5 faktor, metrik ROC-AUC jujur (`0,609` CV / `0,730` temporal) & label *Indikatif*.
- **0:30–1:25 | Alur Warga ≤4 Ketukan + Blok Biru 3D Live**: Klik `Lapor Banjir` → pilih foto nyata (tunjukkan kompres `<500 KB` & **EXIF terhapus**) → gambar garis jalan pendek (atau auto-pin) → pilih `Lutut` → `Kirim` → blok biru 3D langsung muncul di peta → klik `Saya juga lihat` + tunjukkan tombol `Bagikan WA` & cap **Paspor `1/6`** terbuka (tanpa login).
- **1:25–2:20 | Analitik Riwayat & Kesiapan Instansi (`/riwayat`)**: Buka tab **Riwayat** → tunjukkan 4 KPI + definisi `1 kejadian = (kelurahan, tanggal)` → sorot **Matriks Panas 21×12** (puncak Nov–Des >70%) + koroplet interaktif → pindah sub-tab **Untuk Instansi** → tunjukkan Top-10 kelurahan (61% kejadian) & salin 1 klik **Draft Laporan BPBD**.
- **2:20–3:00 | Cuaca BMKG, Transparansi & Kepatuhan**: Kembali ke Peta → buka sheet **Cuaca BMKG** (play slider hujan 3 jam, lihat skor H3 bereaksi) → klik `Sumber ⓘ` → tunjukkan 18 sumber terbuka, lisensi OSM/BMKG/Open-Meteo/Copernicus, UU PDP, dan tutup dengan ajakan kolaborasi BPBD/BMKG.

---

## 9. Fitur yang Sebaiknya DIPOTONG atau DISEDERHANAKAN (Sebelum 16 Des)

1. **POTONG / BEKUKAN perluasan penuh 33 Kab/Kota Sumut**: Jadikan **Kota Medan** sebagai produk utama yang dalam & konsisten (151 kelurahan + H3 30 m + 67 kejadian + 0 mismatch DB), sementara 32 Kab/Kota lain cukup jadi opsi *"Cakupan Awal Sumut (Beta)"* agar juri tidak menyerang 13 Kab/Kota kosong & skema DB yang belum cocok.
2. **SEDERHANAKAN `/labs`**: Matikan auto-fetch Valhalla saat buka halaman (cegah 429 saat juri menilai); ubah menjadi tombol manual *"Hitung Rute Aman"* + cache 10 menit, dan pindahkan dari menu utama ke popover alat peta.
3. **GABUNGKAN `/pemerintah`, `/cuaca`, `/lencana`**: Jangan biarkan jadi 3 rute navigasi terpisah yang membingungkan; gabungkan sesuai IA 3 Tab (§4).
4. **SEDERHANAKAN Web Push VAPID**: Jangan janjikan push real-time di demo kecuali cron `send-alerts` sudah teruji live; beri label `"Beta · Notifikasi Browser"`.
5. **HAPUS DEAD CODE**: Bersihkan `src/components/history/ChoroplethMap.tsx` (dan hapus/pakai ulang `PassportCard.tsx`, `TornBanner.tsx`) serta referensi `/logos/*.svg` kosong di `data/sources.csv`.

---

## 10. Top 10 Aksi Berurutan (Urut Dampak ÷ Usaha)

1. **[P0 · S]** Tutup celah **Stored DOM XSS** di `src/components/map/FloodMap.tsx:162-255` (ganti `innerHTML` → DOM API aman).
2. **[P0 · S]** Perbaiki response shape `PublicFloodReport` pada jalur Supabase di `src/lib/server/reportsStore.ts:603-639`, rotasi `SUPABASE_SECRET_KEY`, eksekusi `ALL_IN_ONE_SQL_EDITOR.sql`, seed DB, & deploy live Vercel.
3. **[P0 · S]** Perketat vote `"Tandai surut"` (butuh ≥2 warga) & tampilkan status verifikasi jujur pada foto tanpa EXIF di `src/lib/server/reportsStore.ts` & `ReportDetailSheet.tsx`.
4. **[P0 · S]** Jujurkan tampilan kalibrasi Flood Score (`AUC 0,541` hipotesis vs `0,609` CV / `0,730` temporal + keterbatasan DEM 30 m) di `ScoreExplanationSheet.tsx` & `src/app/referensi/page.tsx`.
5. **[P1 · S]** Optimasi performa & anti-429: lazy-fetch `h3_scores_medan.geojson` (1,2 MB), kompres `logo-siaga-medan.png` (<15 KB), rapikan `next.config.ts`, dan matikan auto-fetch Valhalla + cache di `/api/safe-route`.
6. **[P1 · S]** Perbaiki seluruh tap target `<44 px` & layout `360 px` di `LayerToggle.tsx`, `KelurahanQuickJump.tsx`, `WeatherTimelineBar.tsx`, `ReportWizard.tsx`, `BottomCtaBar.tsx`.
7. **[P1 · S]** Tambahkan tombol **Bagikan ke WhatsApp**, strip **Onboarding 10 detik**, akses **Darurat 112**, dan sinkronkan `adm4` `WeatherTimelineBar` dengan lokasi dicari.
8. **[P0 · M]** Pangkas alur lapor dari **8–10 ketukan → ≤4 ketukan** (default `point`, auto-pin EXIF/GPS + auto-isi kelurahan, konfirmasi keluar, preview `Pakai Pusat Peta`) di `ReportWizard.tsx` & `GeometryDrawer.tsx`.
9. **[P1 · M]** Satukan IA dari 7 halaman → **3 Tab** (`Peta`, `Riwayat (+Instansi)`, `Data & Info`), gabungkan Cuaca & Paspor sebagai sheet/modal di `/`.
10. **[P1 · M]** Kembalikan karakter `delidesigndistrict.com` (polaroid mini `Paspor`, sobekan kertas dinamis, tekstur kertas, kurangi glassmorphism) + terapkan 10 copy natural Medan & anggaran teks (§5–§6).

---

## 11. Keputusan yang Butuh Persetujuanmu (Maks 8)

| # | Keputusan | Rekomendasi | Alasan Singkat |
|---|---|---|---|
| **K-1** | **Skop merek & wilayah untuk lomba**: Fokus **"Peta Banjir Medan"** (+ Pratinjau Sumut) atau tetap **"Siaga Banjir Sumut"** penuh? | **Fokus Peta Banjir Medan** (+ label Pratinjau Sumut) | Data H3 30 m, 151 kelurahan, dan migrasi DB 100% solid di Medan; mencegah juri mempertanyakan 13 Kab/Kota Sumut yang 0 data. |
| **K-2** | **Struktur navigasi final**: 3 tab (`Peta · Riwayat · Data`) dengan Cuaca/Paspor di sheet Peta, atau tetap 5 tab mobile + 7 desktop? | **3 Tab + Sheet di Peta** | Memusatkan pengalaman pada peta 3D, menghilangkan halaman tersembunyi di mobile, dan membuat demo 3 menit mengalir mulus. |
| **K-3** | **Estetika beranda**: Kembalikan polaroid miring `Paspor` + banner sobek dinamis ala `delidesigndistrict.com`, atau pertahankan kapsul putih saat ini? | **Kembalikan versi ramping** | Menghapus "AI look" sekaligus menghidupkan kembali pembeda visual dari referensi `docs/ref/` tanpa membuat layar penuh. |
| **K-4** | **Default bentuk laporan warga**: Mulai dari **Titik** (auto-pin GPS/EXIF, ≤4 ketukan, garis/area 1-tap opsional) atau tetap default **Garis**? | **Default Titik + opsi 1-tap Garis/Area** | Memangkas friksi warga di lapangan saat hujan hingga ≤4 ketukan sambil tetap mendukung blok 3D garis/area. |
| **K-5** | **Bobot Flood Score H3**: Tetap tampilkan bobot hipotesis (transparan AUC 0,541 vs CV 0,609) atau ganti ke bobot kalibrasi regresi? | **Transparan tampilkan keduanya** (default CV/terkalibrasi) | Memperkuat bobot nilai *Analisis Data (20%)* di Guidebook dan menghindari kritik overfitting dari juri sains data. |
| **K-6** | **Ambang status "Surut"**: Butuh ≥2 suara warga (atau 1 suara + foto bukti), atau tetap 1 klik instan? | **Minimal 2 suara warga** (atau 1 + foto) | Mencegah 1 pengguna iseng mematikan peringatan banjir aktif saat hujan deras atau saat demo juri berlangsung. |
| **K-7** | **Status `/labs` (Valhalla & Simulasi DEM)**: Simpan di popover alat Peta dengan tombol hitung manual, atau tetap halaman terpisah? | **Tombol manual di alat Peta** | Menghindari HTTP 429 dari server publik Valhalla saat juri membuka halaman bersamaan. |
| **K-8** | **Nada copy bahasa Medan**: Pakai sentuhan hangat Medan ringan (*"Mantap, makasih ya!"*, *"Aman"*) pada microcopy/toast sambil jaga data/disclaimer formal? | **Ya, hangat di microcopy, formal di data/disclaimer** | Membuat produk terasa buatan tim Medan sungguhan (bukan teks generik AI) tanpa mengurangi kredibilitas ilmiah di mata juri. |
