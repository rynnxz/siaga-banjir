# Keputusan Teknis — Peta Banjir Medan

> Dokumen ini berisi **8 keputusan teknis inti** yang telah disetujui pada Fase P (dengan revisi D-01 ke opsi 100% gratis tanpa Cloudflare R2).

---

### D-01 — Sumber Tile Vektor 3D/2D & Hosting Cadangan (100% Gratis)
- **Status**: `[x] Disetujui (revisi bebas R2)`
- **Opsi**:
  1. **OpenFreeMap (`https://tiles.openfreemap.org/planet`) + Custom MapLibre Style JSON §2b** (memuat layer `building` OSM + `render_height` untuk 3D `fill-extrusion` dan peta 2D OSM, tanpa API key/kartu kredit/R2) + cadangan opsional `medan.pmtiles` (<15 MB) di Vercel `public/tiles/` atau Supabase Storage.
  2. **Cloudflare R2** (berpotensi berbayar/memerlukan kartu kredit).
  3. **Hanya `medan.pmtiles` di Supabase Storage** (terkena kuota egress 5 GB free tier).
- **Rekomendasi**: **Opsi 1 — OpenFreeMap vector tiles (3D OSM buildings + 2D OSM custom style §2b) + cadangan opsional PMTiles gratis**.
- **Alasan**: OpenFreeMap 100% gratis selamanya tanpa kartu kredit atau API key, patuh kebijakan OSM (bukan `tile.openstreetmap.org`), langsung menyediakan footprint & tinggi bangunan OSM untuk 3D `fill-extrusion` keren sesuai screenshot `docs/ref/`, serta mempercepat pengerjaan menuju deadline 16 Des 2026.

---

### D-02 — Library Gambar Geometri Peta (Titik, Garis, Area)
- **Status**: `[x] Disetujui`
- **Opsi**:
  1. **`terra-draw` + `terra-draw-maplibre-gl-adapter`**
  2. **`@mapbox/mapbox-gl-draw` / `maplibre-gl-draw`**
- **Rekomendasi**: **Opsi 1 — `terra-draw` + `terra-draw-maplibre-gl-adapter`**.
- **Alasan**: Terra Draw mendukung MapLibre GL JS secara native dengan pengalaman sentuh (touch) mobile yang jauh lebih andal serta pemeliharaan aktif dibanding `mapbox-gl-draw` yang bergantung pada ekosistem legacy Mapbox.

---

### D-03 — Skema Konversi Kedalaman Air → Meter & Eksagerasi 3D
- **Status**: `[x] Disetujui`
- **Opsi**:
  1. **4 kelas anatomis tetap** sesuai README §6 (`1` mata kaki = `0,10 m`, `2` lutut = `0,45 m`, `3` paha = `0,75 m`, `4` pinggang+ = `1,10 m`), eksagerasi vertikal default **`×8`** (dapat diubah ke `×1` di pengaturan) + label wajib *"skala vertikal dilebihkan"*.
  2. **Input angka sentimeter bebas** dari pelapor dengan ekstrusi 1:1.
- **Rekomendasi**: **Opsi 1 — 4 kelas anatomis tetap + eksagerasi 3D default `×8`**.
- **Alasan**: Empat kelas anatomis jauh lebih cepat dan konsisten diestimasi warga di lapangan, sementara eksagerasi `×8` menjaga blok biru 3D tetap terbaca jelas di antara bangunan bertingkat.

---

### D-04 — Cara Buffer Garis Banjir & Gabungan (Union) Genangan
- **Status**: `[x] Disetujui`
- **Opsi**:
  1. **Server-side PostGIS**: hitung `length_m`, `area_m2`, `flood_geom = ST_Buffer(geom::geography, 4)::geometry` untuk garis, serta `ST_Union` genangan aktif bersinggungan via RPC/view; Turf.js di klien hanya untuk pratinjau cepat saat menggambar.
  2. **Client-side penuh** memakai Turf.js di browser lalu menyimpan hasil poligon dari klien.
- **Rekomendasi**: **Opsi 1 — PostGIS otoritatif di server + Turf.js untuk pratinjau klien**.
- **Alasan**: Kalkulasi di PostGIS menjamin presisi satuan meter (`geography`), mencegah spoofing geometri dari klien, dan meringankan komputasi browser pada perangkat mobile.

---

### D-05 — Library Grafik Halaman Riwayat
- **Status**: `[x] Disetujui`
- **Opsi**:
  1. **`echarts`** (impor modular + lazy-loaded).
  2. **`recharts`** (React SVG).
- **Rekomendasi**: **Opsi 1 — `echarts` (modular, lazy-loaded)**.
- **Alasan**: ECharts mendukung matriks panas 21×12 kecamatan×bulan dan ekspor gambar PNG bawaan (`getDataURL`) tanpa perlu membangun komponen heatmap atau utilitas tangkap layar tambahan seperti di Recharts.

---

### D-06 — Adaptasi Tata Letak Multi-Device (Mobile, Tablet, Desktop)
- **Status**: `[x] Disetujui`
- **Opsi**:
  1. **Mobile-first adaptif full-bleed**: di mobile (`<768 px`) mengikuti §2b persis (overlay melayang, bottom-sheet, bottom-nav pil biru); di tablet/desktop (`≥768 px`) peta tetap full-bleed sementara detail/wizard berpindah ke floating panel samping kanan (±380 px).
  2. **Mobile-only boxed**: membatasi lebar aplikasi di desktop ke kolom tengah `430 px`.
- **Rekomendasi**: **Opsi 1 — Mobile-first adaptif full-bleed**.
- **Alasan**: Tata letak adaptif mempertahankan fidelitas penuh terhadap referensi mobile §2b sekaligus memanfaatkan ruang layar tablet dan desktop secara ergonomis saat presentasi juri.

---

### D-07 — Identitas Pelapor, Anti-Spam & Paspor Pelapor (Tanpa Login Wajib)
- **Status**: `[x] Disetujui`
- **Opsi**:
  1. **Tanpa akun wajib**: token perangkat acak lokal yang di-hash di Edge Function (`HMAC-SHA256` dengan salt server → `device_hash`, tanpa menyimpan IP mentah) untuk rate-limit, anti-duplikat vote, dan progres Paspor Pelapor `0/6`, dilindungi Cloudflare Turnstile (opsional bila env disetel, dengan fallback rate-limit + honeypot).
  2. **Wajib login** (email/Google OAuth) sebelum mengirim laporan.
- **Rekomendasi**: **Opsi 1 — Tanpa login wajib dengan `device_hash` anonim + Turnstile**.
- **Alasan**: Menghilangkan kewajiban login mempercepat pelaporan warga saat kondisi banjir berlangsung sekaligus meminimalkan pengumpulan data pribadi sesuai prinsip UU PDP.

---

### D-08 — Pemrosesan Foto, Penghapusan EXIF & Struktur Storage
- **Status**: `[x] Disetujui`
- **Opsi**:
  1. **Proses di klien lalu validasi server**: baca GPS EXIF (`exifr`) untuk cek jarak ≤300 m, re-encode via Canvas ke WebP `<500 KB` (otomatis menghapus EXIF) + buat thumbnail & dHash, lalu Edge Function memvalidasi ulang dan menyimpan ke bucket `report-photos` (`thumbs/` publik, `originals/` privat).
  2. **Unggah foto mentah langsung** ke bucket publik lalu hapus EXIF secara asinkron di server.
- **Rekomendasi**: **Opsi 1 — Kompresi & strip EXIF di klien + validasi ulang di Edge Function (`thumbs/` publik, `originals/` privat)**.
- **Alasan**: Menghapus EXIF dan mengompres gambar di perangkat memastikan metadata pribadi tidak pernah terkirim ke jaringan, mempercepat unggahan saat sinyal lemah, dan menghemat kuota Storage Supabase.
