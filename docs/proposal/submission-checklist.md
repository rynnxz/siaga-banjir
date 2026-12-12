# Daftar Periksa Pengumpulan Lomba (Deadline: 16 Des 2026 23.59 WIB)

Rujukan: **Lampiran 3 Guidebook AI & Coding Dashboard Challenge · Festival & Expo Sains Data Nasional 2026**.

## 6 Berkas Wajib Pengumpulan
- [ ] **1. `RINGKASAN_NamaTim_NamaKampus.pdf`**: Ekspor dari [ringkasan-proyek.md](file:///c:/dashbor-banjir/docs/proposal/ringkasan-proyek.md) (A4, Times New Roman 12 pt, spasi 1,5, maks 3 halaman, wajib memuat tabel **Lampiran 2 AI Assistance Disclosure**).
- [ ] **2. `DASHBOARD_NamaTim_NamaKampus.pdf`**: Cantumkan tautan URL publik Vercel yang aktif & dapat diakses juri tanpa login, ditambah 2–3 tangkapan layar utama.
- [ ] **3. `ORISINALITAS_NamaTim_NamaKampus.pdf`**: Surat pernyataan orisinalitas bertanda tangan anggota tim (sesuai templat guidebook).
- [ ] **4. Tautan Repositori Kode**: Pastikan repositori publik (atau beri akses juri sesuai ketentuan panitia) dan cek nol berkas `.env.local` / kunci rahasia di riwayat git.
- [ ] **5. Video Demo (2–3 menit)**: Rekam mengikuti [demo-script.md](file:///c:/dashbor-banjir/docs/proposal/demo-script.md) dari deployment live Vercel.
- [ ] **6. Dek Presentasi Final**: Susun dari [slide-notes.md](file:///c:/dashbor-banjir/docs/proposal/slide-notes.md) dengan angka yang cocok persis terhadap `data/calibration_metrics.json`.

## Daftar Periksa Kepatuhan Teknis & Etika
- [x] Atribusi **OSM (ODbL)**, **OpenFreeMap**, **BMKG**, dan **Open-Meteo** tampil di setiap halaman dan menaut ke `/referensi`.
- [x] Disclaimer **"Skor indikatif, bukan peringatan resmi"** tampil di peta, panel "Kenapa Skor Ini?", `/referensi`, dan `/pemerintah`.
- [x] Nol permintaan jaringan ke `tile.openstreetmap.org` (memakai OpenFreeMap vektor 3D/2D gratis).
- [x] Foto laporan wajib, dikompres WebP `<500 KB`, EXIF dihapus di browser, dHash dicek di server, dan tanpa login/PII.
- [x] Tidak menyimpan teks artikel berita (hanya fakta terstruktur + `source_url` kanonik).
- [x] Definisi `1 kejadian banjir = kombinasi unik (kelurahan, tanggal WIB)` konsisten di DB, `/riwayat`, dan `/pemerintah`.
- [ ] Jalankan migrasi `0001_init.sql` & `0002_rpc_helpers.sql` di Supabase SQL Editor + `python scripts/seed_flood_events.py` + `python scripts/compute_scores.py --upsert-db` sebelum presentasi juri (serta rotasi `SUPABASE_SECRET_KEY` bila repo dibuka publik).
