# Daftar Periksa Pengumpulan Lomba (Deadline: 16 Des 2026 23.59 WIB)

Rujukan: **Guidebook AI & Coding Dashboard Challenge · Festival & Expo Sains Data Nasional 2026** (UIN Raden Intan Lampung, Hal. 7–16).

## Tautan Resmi Panitia (Guidebook Hal. 7 & Hal. 12)
- **Formulir Pendaftaran Tim**: https://forms.gle/sddtCfw1H6TkBo5o6 (Rp45.000/tim)
- **Formulir Pengumpulan Karya**: https://forms.gle/JRfgFmwBh9vfLyWA8 (tutup **16 Desember 2026, 23.59 WIB**)
- **Jadwal**: Seleksi 17–18 Des · Finalis 19 Des · Tech Meeting 20 Des · Final Hybrid (5 mnt paparan + 3 mnt demo + 5 mnt Q&A) **22 Desember 2026**

## 6 Berkas Wajib Pengumpulan (Guidebook Hal. 11–12 & Lampiran 3 Hal. 16)
- [ ] **1. `DASHBOARD_NamaTim_NamaKampus.pdf`** (1 hal A4): Buka [DASHBOARD_A4_SIAP_PDF.html](file:///c:/dashbor-banjir/docs/proposal/DASHBOARD_A4_SIAP_PDF.html), isi nama tim, kampus, URL Vercel publik (tanpa login) & tautan video demo, lalu klik **Cetak / Simpan PDF**.
- [ ] **2. `RINGKASAN_NamaTim_NamaKampus.pdf`** (**pas ≤3 hal A4**, Times New Roman 12pt, spasi 1,5 + Tabel Lampiran 2 AI Disclosure 4 kolom): Buka [RINGKASAN_A4_SIAP_PDF.html](file:///c:/dashbor-banjir/docs/proposal/RINGKASAN_A4_SIAP_PDF.html), isi identitas & URL Vercel, verifikasi pratinjau cetak **≤3 halaman**, lalu klik **Cetak / Simpan PDF**.
- [ ] **3. `ORISINALITAS_NamaTim_NamaKampus.pdf`** (1 hal A4, verbatim Lampiran 1 Hal. 15): Buka [ORISINALITAS_A4_SIAP_PDF.html](file:///c:/dashbor-banjir/docs/proposal/ORISINALITAS_A4_SIAP_PDF.html), isi identitas Ketua Tim & Dosen Pembimbing, tanda tangani, lalu simpan PDF.
- [ ] **4. Dataset & Source Code**: Pastikan `https://github.com/rynnxz/siaga-banjir` dapat diakses juri setelah **rotasi `SUPABASE_SECRET_KEY`** dan `git push origin main --tags` (`v1.0-lomba`). Dataset terbuka berada di folder `data/`.
- [ ] **5. Tautan Video Demo (≤3 menit)**: Rekam 3 babak mengikuti [demo-script.md](file:///c:/dashbor-banjir/docs/proposal/demo-script.md) dari deployment live Vercel (maks 1 tap pindah tab).
- [ ] **6. Dek Presentasi Final (7 slide 16:9)**: Buka [DEK_PRESENTASI_FINAL.html](file:///c:/dashbor-banjir/docs/proposal/DEK_PRESENTASI_FINAL.html) (untuk babak final 5 mnt + 3 mnt demo; catatan di [slide-notes.md](file:///c:/dashbor-banjir/docs/proposal/slide-notes.md)).

## Kepatuhan Teknis, Produk & Etika (Terverifikasi)
- [x] **9/9 Komponen Minimal Produk (Hal. 9)** hadir langsung di **3 halaman inti** (`/` Peta & AI, `/riwayat` Analitik & ML + Untuk Instansi, `/referensi` Data & Metode): Judul, Permasalahan, Tujuan, Dataset, ≥3 Visualisasi (termasuk ECharts 3 Model ML, Matriks 21×12 & 3D What-If), Interaktivitas, 3 Insight (terbuka default), 2 Rekomendasi (terbuka default), dan 18 Sumber.
- [x] **Atribusi & Disclaimer**: OSM (ODbL), OpenFreeMap, BMKG, Open-Meteo, Copernicus DEM (ESA/Airbus), dan disclaimer *"indikatif, bukan peringatan resmi"*.
- [x] **0 `tile.openstreetmap.org`** di seluruh kode dan bundle produksi.
- [x] **Privasi UU PDP**: tanpa login/PII, tanpa penyimpanan IP mentah (rate-limit AI memakai hash SHA-256 sementara), `GEMINI_API_KEY` server-only, nol ketergantungan Turnstile.
- [x] **Kualitas terverifikasi**: `typecheck` + `lint` + **64/64 unit test** + `next build --webpack` lulus; cetak PDF headless Edge memverifikasi `RINGKASAN` **2 hal A4** (≤3), `DASHBOARD` **1 hal**, `ORISINALITAS` **1 hal**, `DEK` **7 slide**.
- [ ] **Deploy Vercel + Opsional `GEMINI_API_KEY`**: deploy dari branch `main` (berjalan 100% bahkan tanpa env key berkat fallback deterministik grounded; tambahkan `GEMINI_API_KEY` server-side bila ingin jawaban Gemini live).
