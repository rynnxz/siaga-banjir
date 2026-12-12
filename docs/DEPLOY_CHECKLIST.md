# Checklist Deploy Produksi & Live DB — Peta Banjir Medan

> Langkah manual ini dijalankan oleh pemilik proyek (bukan otomatis oleh agen). Jangan pernah menempel, mencetak, atau meng-commit kunci rahasia ke Git.

## 1. Verifikasi Migrasi SQL Supabase
Karena `supabase/migrations/ALL_IN_ONE_SQL_EDITOR.sql` sudah ditempel di **Supabase Dashboard → SQL Editor**, jalankan query cek singkat berikut di SQL Editor untuk memastikan semua tabel, fungsi, dan bucket aktif:

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'sources', 'admin_areas', 'flood_events',
    'flood_reports', 'report_photos', 'report_votes',
    'cell_scores', 'weather_cache', 'push_subscriptions'
  )
order by table_name;

select id, public from storage.buckets
where id in ('report-photos', 'report-photos-public');
```

Pastikan muncul **9 tabel** dan **2 bucket** (`report-photos` = `false`, `report-photos-public` = `true`).

## 2. Rotasi Kunci Rahasia Supabase (Wajib Sebelum Publikasi Repo)
1. Buka **Supabase Dashboard → Project Settings → API Keys**.
2. Rotasi **Secret Key / `service_role` key** yang lama.
3. Salin key baru ke `.env.local` (lokal, gitignored) dan ke Environment Variables Vercel (langkah 5).
4. Pastikan `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` **tidak pernah** diawali `NEXT_PUBLIC_`.

## 3. Seed Data Historis & Skor H3 ke Supabase
Dari root proyek lokal (dengan `.env.local` sudah diisi key baru):

```powershell
# 1. Pastikan virtual environment aktif & uji dry-run dulu
.\.venv\Scripts\python.exe scripts\seed_flood_events.py --dry-run

# 2. Jalankan seed tabel sources, admin_areas (172 wilayah Medan), dan flood_events (67 kejadian)
.\.venv\Scripts\python.exe scripts\seed_flood_events.py

# 3. Upsert 2.269 sel skor H3 res-9 ke public.cell_scores
.\.venv\Scripts\python.exe scripts\compute_scores.py --upsert-db
```

Verifikasi di Supabase SQL Editor:
```sql
select
  (select count(*) from public.sources) as sources_cnt,
  (select count(*) from public.admin_areas) as admin_areas_cnt,
  (select count(*) from public.flood_events) as flood_events_cnt,
  (select count(*) from public.cell_scores) as cell_scores_cnt;
```
Target: `sources_cnt >= 17`, `admin_areas_cnt = 172`, `flood_events_cnt = 67`, `cell_scores_cnt = 2269`.

## 4. Aktifkan Cloudflare Turnstile (Wajib — Fail-Closed di Produksi)
Mulai `fix(A-04)`, pengiriman laporan di lingkungan produksi **fail-closed** (`HTTP 503`) jika `TURNSTILE_SECRET_KEY` kosong.
1. Masuk ke [Cloudflare Dashboard → Turnstile](https://dash.cloudflare.com/) (gratis).
2. Buat widget baru tipe **Managed**, tambahkan hostname domain produksi Vercel (`*.vercel.app` / domain kustom) dan `localhost`.
3. Simpan **Site Key** (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`) dan **Secret Key** (`TURNSTILE_SECRET_KEY`).

## 5. Environment Variables Vercel
Di **Vercel Dashboard → Project Settings → Environment Variables** (set untuk **Production** & **Preview**):

| Nama Variabel | Sifat | Keterangan |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Publik | URL proyek Supabase (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publik | Publishable / `anon` key Supabase (untuk Realtime) |
| `SUPABASE_URL` | Server-only | Sama dengan URL proyek Supabase |
| `SUPABASE_SECRET_KEY` | Server-only | Secret / `service_role` key hasil rotasi (Langkah 2) |
| `DEVICE_HASH_SALT` | Server-only | String acak >=32 karakter untuk HMAC `device_hash` anonim |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Publik | Site Key Cloudflare Turnstile |
| `TURNSTILE_SECRET_KEY` | Server-only | Secret Key Cloudflare Turnstile (wajib di produksi) |

**Build Command Vercel**: `npx next build --webpack` (menyamai CI `.github/workflows/ci.yml`).

## 6. Smoke Test Post-Deploy
Setelah deployment Vercel berstatus **Ready**, jalankan skrip smoke test dari terminal lokal:

```powershell
node scripts/smoke_post_deploy.mjs https://<nama-app-kamu>.vercel.app
```

Cek cepat yang diverifikasi otomatis:
- Halaman `/`, `/riwayat`, `/referensi`, `/cuaca`, `/pemerintah` = `HTTP 200`, nol `tile.openstreetmap.org`.
- `/api/reports` = `HTTP 200`, `storageMode === "supabase"`, seluruh laporan memiliki `centroid` & `thumbUrls`.
- `/api/scores` = `HTTP 200`, metrik ROC-AUC hipotesis (`0.541`), CV (`0.609`), dan temporal (`0.730`) lengkap.
- `POST /api/reports` tanpa Turnstile di produksi ditolak (`403` / `503`), membuktikan anti-bot fail-closed aktif.
- `/manifest.json` & `/sw.js` = `HTTP 200`.

## 7. Uji Manual 1× Alur Live di Browser
1. Buka `https://<nama-app-kamu>.vercel.app` di HP/desktop.
2. Kirim 1 laporan uji dengan foto nyata → pastikan Turnstile lulus, marker & blok biru 3D muncul, dan kamera berpindah mulus ke titik laporan tanpa crash console.
3. Klik **"Tandai surut"** dari 1 perangkat → pastikan status masih **Aktif** (`1/2`), belum langsung Surut.
4. Klik **"Tandai surut"** dari browser/perangkat kedua (atau unggah foto bukti surut) → status berubah **Surut**.
