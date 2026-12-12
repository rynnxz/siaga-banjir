# Skrip Demo 3 Babak — Peta Banjir Medan (≤ 3 Menit)

> **Aturan navigasi demo**: Seluruh alur hanya memakai **3 tab inti** (`Peta · Riwayat · Data & Info`) dengan **maksimal 1 tap pindah tab** antar babak.
> **Persiapan sebelum merekam**: Buka URL produksi (atau build lokal `http://localhost:3000`) pada viewport **Desktop (`1440×900`)** atau **Mobile (`390×844`)**, siapkan **1 foto genangan lokal** untuk demo unggah, dan pastikan koneksi internet aktif untuk tile OpenFreeMap & cuaca BMKG.

---

## Babak 1 (0:00 – 0:55) | WOW Peta 3D Medan + Skor H3 Jujur
*Lokasi: Tab **Peta** (`/`) — **0 pindah tab***

1. **Buka Peta 3D Kota Medan**: Tunjukkan kanvas peta 3D penuh (`pitch 60°`, bangunan OSM ter-ekstrusi via OpenFreeMap tanpa `tile.openstreetmap.org`), strip onboarding 1× ringkas, dan polaroid miring **Paspor 0/6** di kiri-atas.
2. **Cari Kelurahan & Sinkron Cuaca**: Ketik `"Aur"` pada kolom **"Cari 151 kelurahan Medan..."** → peta terbang ke **Kel. Aur (Medan Maimun)** sekaligus menyinkronkan kode `adm4` pada strip & sheet **Cuaca 3 Hari BMKG**.
3. **Nyalakan Layer Skor H3 (Lazy-Fetch)**: Ketuk tombol **Layer** → aktifkan **Skor Kerawanan H3 (0–100)** (GeoJSON 1,2 MB baru dimuat saat aktif; atribusi footer otomatis menampilkan **Copernicus DEM (ESA/Airbus)**).
4. **Buka Panel "Kenapa Skor Ini?"**: Ketuk 1 sel heksagon H3 di koridor Sungai Deli → tunjukkan:
   - Rincian 5 faktor (elevasi relatif HAND, jarak sungai OSM, kepadatan bangunan, kemiringan, riwayat 5 tahun).
   - **Transparansi Validasi ROC-AUC**: hipotesis fisik **`0,541`**, validasi silang 5-fold CV **`0,609 ± 0,039`**, dan uji temporal 2025–2026 **`0,730`**.
   - **Batasan jujur**: resolusi Copernicus DEM GLO-30 (30 m, saluran drainase mikro belum tertangkap), label riwayat berbasis centroid kelurahan, dan disclaimer **"Skor indikatif berbasis open data, bukan peringatan resmi"**.
5. *(Opsional 10 detik, tetap di tab Peta)*: Buka modal **Alat** → tunjukkan tombol manual **"Hitung Rute Aman"** (Valhalla + cache 10 menit, tanpa auto-fetch) atau **Simulasi DEM 30 m**.

---

## Babak 2 (0:55 – 1:55) | Lapor ≤4 Ketukan + Blok Biru 3D + Bagikan WA
*Lokasi: Tetap di Tab **Peta** (`/`) — **0 pindah tab***

1. **Ketukan 1 — Buka Form**: Ketuk tombol amber **Lapor Banjir** di dock bawah (sheet terbuka dengan mode default **Titik**, tanpa ketik wajib).
2. **Ketukan 2 — Unggah Foto Wajib**: Ketuk **Pilih Galeri / Ambil Foto** → pilih 1 foto genangan.
   - Tunjukkan kompresi otomatis WebP `<500 KB`, **hapus metadata EXIF otomatis** (badge `No EXIF`), catatan privasi *"Hindari memotret wajah & pelat kendaraan"*, serta auto-pin EXIF/GPS & auto-isi kelurahan (atau 1-tap pilih **Garis 3D / Area 3D** untuk memamerkan ekstrusi blok 3D sepanjang jalan).
3. **Ketukan 3 — Pilih Tinggi Air (Sheet yang Sama)**: Pilih kelas kedalaman anatomis (mis. **Paha · ~75 cm**).
4. **Ketukan 4 — Kirim ke Peta**: Ketuk **Kirim ke Peta**.
5. **Hasil Langsung di Peta 3D**:
   - Laporan langsung muncul sebagai **marker foto + blok biru 3D** (tinggi = kedalaman × eksagerasi `×8`, dilengkapi chip **`Skala 3D ×8 ⓘ`** *"skala vertikal dilebihkan"*).
   - Pita **`CONTOH DATA RIWAYAT`** pada marker contoh otomatis hilang begitu laporan warga riil tersedia; progres polaroid **Paspor** bertambah anonim tanpa login.
6. **Verifikasi Komunitas & Bagikan WA**: Ketuk marker laporan → tunjukkan badge verifikasi (`Lokasi cocok` / `Belum terverifikasi`), tombol **Saya juga lihat**, aturan **Sudah surut** (butuh ≥2 suara warga atau 1 suara + foto bukti), lalu ketuk **Bagikan WA** (Web Share / `wa.me` berisi tautan langsung ke titik laporan).

---

## Babak 3 (1:55 – 2:55) | Riwayat + Untuk Instansi + Sumber & Penutup Mobile
*Navigasi: **1 tap** ke **Riwayat**, lalu **1 tap** ke **Data & Info***

1. **Pindah ke Tab Riwayat (1 tap)**: Ketuk tab **Riwayat** (`/riwayat`).
   - Tunjukkan chip definisi wajib **`1 kejadian = kombinasi unik (kelurahan, tanggal)`** dan 4 kartu KPI dari **67 kejadian terstruktur Kota Medan (2020–2026)**.
   - Sorot grafik ECharts (tren bulanan/tahunan, peringkat kecamatan, **Matriks Panas 21×12** + unduh PNG), filter cakupan dengan label jujur **Pratinjau Sumut (beta)** (32 kejadian), dan tombol **Ekspor CSV**.
2. **Sub-tab Untuk Instansi (di halaman yang sama)**: Ketuk sub-tab **Untuk Instansi** (`/riwayat?tab=instansi`).
   - Tunjukkan **Top-10 kelurahan berulang Kota Medan**, tombol **Cetak / PDF**, pembuat draf laporan resmi siap salin, serta akses darurat **112** dan tautan resmi **`bpbd.medan.go.id`**.
3. **Pindah ke Tab Data & Info (1 tap)**: Ketuk tab **Data & Info** (`/referensi`).
   - Tunjukkan katalog **18 sumber terbuka & terverifikasi** (BMKG, BNPB/DIBI, BPBD Kota Medan, OpenStreetMap/OpenFreeMap, Open-Meteo, Copernicus DEM GLO-30, media berita fakta terstruktur + tautan tanpa menyalin teks artikel).
   - Buka accordion **Pelajari** untuk menunjukkan transparansi ROC-AUC, privasi UU PDP (tanpa akun wajib, EXIF dihapus, tanpa IP mentah), dan atribusi lengkap.
4. **Penutup Mobile (10 detik)**: Perlihatkan viewport **Mobile (`360–390 px`)** — 3 tab bottom-nav rapi, seluruh target sentuh ≥44 px, dan drawer layer ramah satu tangan.

---

## Ceklis Cepat Sebelum Tampil / Rekam
- [ ] Pastikan tab **Peta** tampil mulus di 3D (atau fallback 2D bila perangkat tanpa akselerasi WebGL).
- [ ] Siapkan 1 file gambar `.jpg`/`.png` genangan ukuran kecil untuk demo Babak 2.
- [ ] Pastikan tidak ada `tile.openstreetmap.org` di tab Network DevTools.
- [ ] Siapkan kalimat penutup 10 detik: *"Peta Banjir Medan menggabungkan analisis H3 yang jujur akan batasannya, pelaporan warga ≤4 ketukan bebas data pribadi, dan ringkasan siap pakai untuk BPBD/Pemko — 100% open data & reproducible."*
