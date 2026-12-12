# Daftar Periksa Pengumpulan Lomba (Deadline: 16 Des 2026 23.59 WIB)

Rujukan: **Lampiran 3 Guidebook AI & Coding Dashboard Challenge · Festival & Expo Sains Data Nasional 2026**.

## 6 Berkas Wajib Pengumpulan
- [ ] **1. `RINGKASAN_NamaTim_NamaKampus.pdf`**: Buka [RINGKASAN_A4_SIAP_PDF.html](file:///c:/dashbor-banjir/docs/proposal/RINGKASAN_A4_SIAP_PDF.html) di browser (sudah tepat format A4, Times New Roman 12 pt, spasi 1,5, maks 3 halaman + tabel Lampiran 2 AI Disclosure), isi nama tim/kampus/URL Vercel, lalu klik **Cetak / Simpan PDF** (sumber markdown: [ringkasan-proyek.md](file:///c:/dashbor-banjir/docs/proposal/ringkasan-proyek.md)).
- [ ] **2. `DASHBOARD_NamaTim_NamaKampus.pdf`**: Buka [DASHBOARD_A4_SIAP_PDF.html](file:///c:/dashbor-banjir/docs/proposal/DASHBOARD_A4_SIAP_PDF.html), isi URL Vercel publik yang aktif, lalu klik **Cetak / Simpan PDF**.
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
- [x] CI GitHub Actions ([ci.yml](file:///c:/dashbor-banjir/.github/workflows/ci.yml)) & tes kepatuhan otomatis ([security-compliance.test.ts](file:///c:/dashbor-banjir/tests/unit/security-compliance.test.ts)) lulus penuh.
- [ ] Jalankan migrasi `0001_init.sql` & `0002_rpc_helpers.sql` di Supabase SQL Editor + `python scripts/seed_flood_events.py` + `python scripts/compute_scores.py --upsert-db` sebelum presentasi juri (serta rotasi `SUPABASE_SECRET_KEY` bila repo dibuka publik).
