# Daftar Periksa Pengumpulan Lomba (Deadline: 16 Des 2026 23.59 WIB)

Rujukan: **Guidebook AI & Coding Dashboard Challenge · Festival & Expo Sains Data Nasional 2026** (UIN Raden Intan Lampung).

## Tautan Resmi Panitia (Guidebook Hal. 7 & Hal. 12)
- **Formulir Pendaftaran Tim**: https://forms.gle/sddtCfw1H6TkBo5o6 (Rp45.000/tim)
- **Formulir Pengumpulan Karya**: https://forms.gle/JRfgFmwBh9vfLyWA8 (tutup **16 Desember 2026, 23.59 WIB**)
- **Pengumuman Finalis**: 19 Desember 2026 · **Technical Meeting**: 20 Desember 2026 · **Final (5 mnt paparan + 3 mnt demo + 5 mnt Q&A)**: 22 Desember 2026

## 6 Berkas Wajib Pengumpulan
- [ ] **1. `RINGKASAN_NamaTim_NamaKampus.pdf`**: Buka [RINGKASAN_A4_SIAP_PDF.html](file:///c:/dashbor-banjir/docs/proposal/RINGKASAN_A4_SIAP_PDF.html) di browser (format A4, Times New Roman 12 pt, spasi 1,5, maks 3 halaman + tabel Lampiran 2 AI Disclosure persis 4 kolom Guidebook hal. 16), isi nama tim/kampus/URL Vercel, lalu klik **Cetak / Simpan PDF** (sumber markdown: [ringkasan-proyek.md](file:///c:/dashbor-banjir/docs/proposal/ringkasan-proyek.md)).
- [ ] **2. `DASHBOARD_NamaTim_NamaKampus.pdf`**: Buka [DASHBOARD_A4_SIAP_PDF.html](file:///c:/dashbor-banjir/docs/proposal/DASHBOARD_A4_SIAP_PDF.html), isi URL Vercel publik yang aktif, lalu klik **Cetak / Simpan PDF**.
- [ ] **3. `ORISINALITAS_NamaTim_NamaKampus.pdf`**: Buka [ORISINALITAS_A4_SIAP_PDF.html](file:///c:/dashbor-banjir/docs/proposal/ORISINALITAS_A4_SIAP_PDF.html) (verbatim Lampiran 1 Guidebook hal. 15), isi identitas Ketua Tim & Dosen Pembimbing, tanda tangani, lalu simpan sebagai PDF.
- [ ] **4. Tautan Repositori Kode**: Pastikan repositori `https://github.com/rynnxz/siaga-banjir` dapat diakses juri (atau ubah ke public setelah rotasi `SUPABASE_SECRET_KEY`), bebas `.env.local` dan kunci rahasia.
- [ ] **5. Video Demo (2–3 menit)**: Rekam mengikuti alur detik-per-detik di [demo-script.md](file:///c:/dashbor-banjir/docs/proposal/demo-script.md) dari deployment live Vercel.
- [ ] **6. Dek Presentasi Final**: Buka [DEK_PRESENTASI_FINAL.html](file:///c:/dashbor-banjir/docs/proposal/DEK_PRESENTASI_FINAL.html) (8 slide 16:9 interaktif dengan panah kiri/kanan + tombol **Simpan PDF 16:9**), isi nama tim/kampus/URL di Slide 1 (catatan pembicara: [slide-notes.md](file:///c:/dashbor-banjir/docs/proposal/slide-notes.md)).

## Daftar Periksa Kepatuhan Teknis & Etika
- [x] Atribusi **OSM (ODbL)**, **OpenFreeMap**, **BMKG**, dan **Open-Meteo** tampil di setiap halaman dan menaut ke `/referensi`.
- [x] Disclaimer **"Skor indikatif, bukan peringatan resmi"** tampil di peta, panel "Kenapa Skor Ini?", `/referensi`, dan `/pemerintah`.
- [x] Nol permintaan jaringan ke `tile.openstreetmap.org` (memakai OpenFreeMap vektor 3D/2D gratis).
- [x] Foto laporan wajib, dikompres WebP `<500 KB`, EXIF dihapus di browser, dHash dicek di server, dan tanpa login/PII.
- [x] Tidak menyimpan teks artikel berita (hanya fakta terstruktur + `source_url` kanonik).
- [x] Definisi `1 kejadian banjir = kombinasi unik (kelurahan, tanggal WIB)` konsisten di DB, `/riwayat`, dan `/pemerintah`.
- [x] CI GitHub Actions ([ci.yml](file:///c:/dashbor-banjir/.github/workflows/ci.yml)) & tes kepatuhan otomatis ([security-compliance.test.ts](file:///c:/dashbor-banjir/tests/unit/security-compliance.test.ts)) lulus penuh.
- [ ] **Aktivasi Live Supabase (1× tempel)**: Tempel isi [ALL_IN_ONE_SQL_EDITOR.sql](file:///c:/dashbor-banjir/supabase/migrations/ALL_IN_ONE_SQL_EDITOR.sql) di **Supabase Dashboard -> SQL Editor -> Run**, lalu jalankan `.\.venv\Scripts\python.exe scripts\seed_flood_events.py` dan `.\.venv\Scripts\python.exe scripts\compute_scores.py --upsert-db` sebelum presentasi juri (serta rotasi `SUPABASE_SECRET_KEY` bila repo dibuka publik).
