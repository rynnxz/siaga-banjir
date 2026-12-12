-- ALL_IN_ONE_SQL_EDITOR.sql
-- Gabungan idempoten dari 0001_init.sql + 0002_rpc_helpers.sql.
-- Cara pakai: salin seluruh isi berkas ini, tempel di Supabase Dashboard -> SQL Editor -> Run.
-- Setelah sukses, jalankan di terminal lokal:
--   .\.venv\Scripts\python.exe scripts\seed_flood_events.py
--   .\.venv\Scripts\python.exe scripts\compute_scores.py --upsert-db

-- =============================================================================
-- BAGIAN 1: SKEMA POSTGIS, INDEKS, VIEW, MATERIALIZED VIEW, RLS & STORAGE BUCKET
-- =============================================================================

create extension if not exists postgis;
create extension if not exists pgcrypto;

create table if not exists public.sources (
  id bigint generated always as identity primary key,
  slug text unique not null,
  name text not null,
  kind text not null check (kind in ('berita', 'pemerintah', 'open-data', 'warga')),
  url text,
  license text,
  logo_path text,
  status_note text,
  retrieved_at timestamptz not null default now()
);

create table if not exists public.admin_areas (
  code text primary key,
  name text not null,
  level text not null check (level in ('kecamatan', 'kelurahan')),
  parent_code text references public.admin_areas(code) on delete set null,
  geom geometry(MultiPolygon, 4326),
  centroid geometry(Point, 4326)
);

-- Fakta terstruktur riwayat banjir (tanpa menyalin teks artikel berita).
create table if not exists public.flood_events (
  id uuid primary key default gen_random_uuid(),
  external_key text unique,
  event_date date not null,
  kelurahan_code text references public.admin_areas(code) on delete set null,
  kecamatan_code text references public.admin_areas(code) on delete set null,
  location_label text,
  geom geography(Geometry, 4326),
  cause text check (
    cause is null or cause in ('luapan sungai', 'drainase', 'rob', 'bandang', 'hujan lebat', 'lainnya')
  ),
  houses_affected int check (houses_affected is null or houses_affected >= 0),
  kk_affected int check (kk_affected is null or kk_affected >= 0),
  people_affected int check (people_affected is null or people_affected >= 0),
  deaths int check (deaths is null or deaths >= 0),
  confidence smallint not null default 2 check (confidence between 1 and 3),
  source_id bigint references public.sources(id) on delete set null,
  source_url text,
  notes text,
  created_at timestamptz not null default now()
);

-- Laporan warga berfoto wajib; flood_geom menyimpan hasil buffer garis +/- 4 m atau poligon untuk ekstrusi 3D.
create table if not exists public.flood_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  kind text not null check (kind in ('point', 'line', 'polygon')),
  geom geography(Geometry, 4326) not null,
  flood_geom geometry(MultiPolygon, 4326),
  length_m numeric check (length_m is null or length_m >= 0),
  area_m2 numeric check (area_m2 is null or area_m2 >= 0),
  depth_class smallint not null check (depth_class between 1 and 4),
  depth_m numeric generated always as (
    case depth_class
      when 1 then 0.10
      when 2 then 0.45
      when 3 then 0.75
      else 1.10
    end
  ) stored,
  kelurahan_code text references public.admin_areas(code) on delete set null,
  location_label text,
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'active', 'receded', 'expired', 'rejected')),
  confirms int not null default 0 check (confirms >= 0),
  denies int not null default 0 check (denies >= 0),
  abuse_flags int not null default 0 check (abuse_flags >= 0),
  photo_geo_ok boolean,
  device_hash text
);

create table if not exists public.report_photos (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.flood_reports(id) on delete cascade,
  storage_path text not null,
  thumb_path text not null,
  phash text,
  created_at timestamptz not null default now()
);

create table if not exists public.report_votes (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.flood_reports(id) on delete cascade,
  device_hash text not null,
  vote_type text not null check (vote_type in ('confirm', 'receded', 'deny', 'abuse')),
  created_at timestamptz not null default now(),
  unique (report_id, device_hash, vote_type)
);

create table if not exists public.rainfall_obs (
  ts timestamptz not null,
  kelurahan_code text not null,
  mm numeric,
  temp_c numeric,
  weather_desc text,
  source text not null,
  payload jsonb,
  fetched_at timestamptz not null default now(),
  primary key (ts, kelurahan_code, source)
);

create table if not exists public.weather_cache (
  cache_key text primary key,
  source text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists public.cell_scores (
  h3 text primary key,
  kelurahan_code text references public.admin_areas(code) on delete set null,
  score numeric not null check (score between 0 and 100),
  static_score numeric check (static_score is null or static_score between 0 and 1),
  history_score numeric check (history_score is null or history_score between 0 and 1),
  live_score numeric default 0 check (live_score is null or live_score between 0 and 1),
  factors jsonb,
  geom geometry(Polygon, 4326),
  updated_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  kelurahan_code text references public.admin_areas(code) on delete set null,
  created_at timestamptz not null default now()
);

-- Indeks spasial, foreign key, dan partial index untuk jalur baca publik/RLS.
create index if not exists idx_admin_areas_geom on public.admin_areas using gist (geom);
create index if not exists idx_admin_areas_parent on public.admin_areas (parent_code);
create index if not exists idx_admin_areas_level_parent on public.admin_areas (level, parent_code);
create index if not exists idx_flood_events_geom on public.flood_events using gist (geom);
create index if not exists idx_flood_events_date on public.flood_events (event_date);
create index if not exists idx_flood_events_kec_date on public.flood_events (kecamatan_code, event_date);
create index if not exists idx_flood_events_kel_date on public.flood_events (kelurahan_code, event_date);
create index if not exists idx_flood_events_source on public.flood_events (source_id);
create index if not exists idx_flood_reports_geom on public.flood_reports using gist (geom);
create index if not exists idx_flood_reports_flood_geom on public.flood_reports using gist (flood_geom) where flood_geom is not null;
create index if not exists idx_flood_reports_kel on public.flood_reports (kelurahan_code);
create index if not exists idx_flood_reports_public_active on public.flood_reports (expires_at) where status in ('active', 'receded');
create index if not exists idx_flood_reports_status_exp on public.flood_reports (status, expires_at);
create index if not exists idx_report_photos_report on public.report_photos (report_id);
create index if not exists idx_report_photos_phash on public.report_photos (phash) where phash is not null;
create index if not exists idx_cell_scores_geom on public.cell_scores using gist (geom);
create index if not exists idx_cell_scores_kel on public.cell_scores (kelurahan_code);
create index if not exists idx_push_subscriptions_kel on public.push_subscriptions (kelurahan_code);

-- Satu kejadian banjir didefinisikan sebagai kombinasi unik (kelurahan, tanggal WIB).
do $$
begin
  if not exists (
    select 1 from pg_matviews where schemaname = 'public' and matviewname = 'flood_incidents'
  ) then
    create materialized view public.flood_incidents as
      select
        kelurahan_code,
        kecamatan_code,
        event_date as d,
        'history'::text as origin
      from public.flood_events
      union
      select
        r.kelurahan_code,
        a.parent_code as kecamatan_code,
        (r.created_at at time zone 'Asia/Jakarta')::date as d,
        'report'::text as origin
      from public.flood_reports r
      left join public.admin_areas a on a.code = r.kelurahan_code
      where r.status in ('active', 'receded', 'expired');
  end if;
end $$;

create unique index if not exists idx_flood_incidents_unique
  on public.flood_incidents (coalesce(kelurahan_code, ''), coalesce(kecamatan_code, ''), d, origin);
create index if not exists idx_flood_incidents_kec_d on public.flood_incidents (kecamatan_code, d);
create index if not exists idx_flood_incidents_kel_d on public.flood_incidents (kelurahan_code, d);

create or replace view public.v_incidents_month
with (security_invoker = true) as
select
  kecamatan_code,
  date_trunc('month', d)::date as bulan,
  count(distinct (coalesce(kelurahan_code, kecamatan_code, '12.71'), d))::int as kejadian
from public.flood_incidents
group by 1, 2;

create or replace view public.v_incidents_year
with (security_invoker = true) as
select
  kelurahan_code,
  kecamatan_code,
  extract(year from d)::int as tahun,
  count(distinct (coalesce(kelurahan_code, kecamatan_code, '12.71'), d))::int as kejadian
from public.flood_incidents
group by 1, 2, 3;

create or replace view public.v_source_counts as
select
  s.id,
  s.slug,
  s.name,
  s.kind,
  s.url,
  s.license,
  s.logo_path,
  s.status_note,
  s.retrieved_at,
  (
    select count(*)::int from public.flood_events fe where fe.source_id = s.id
  ) + case
    when s.slug = 'laporan-warga' then (
      select count(*)::int from public.flood_reports fr where fr.status in ('active', 'receded', 'expired')
    )
    else 0
  end as record_count
from public.sources s;

-- Row Level Security dan prinsip hak akses minimum (least privilege).
alter table public.sources enable row level security;
alter table public.admin_areas enable row level security;
alter table public.flood_events enable row level security;
alter table public.flood_reports enable row level security;
alter table public.report_photos enable row level security;
alter table public.report_votes enable row level security;
alter table public.rainfall_obs enable row level security;
alter table public.weather_cache enable row level security;
alter table public.cell_scores enable row level security;
alter table public.push_subscriptions enable row level security;

revoke insert, update, delete on
  public.sources,
  public.admin_areas,
  public.flood_events,
  public.flood_reports,
  public.report_photos,
  public.rainfall_obs,
  public.weather_cache,
  public.cell_scores
from anon, authenticated;

drop policy if exists "public_read_sources" on public.sources;
create policy "public_read_sources" on public.sources
  for select to anon, authenticated using (true);

drop policy if exists "public_read_admin_areas" on public.admin_areas;
create policy "public_read_admin_areas" on public.admin_areas
  for select to anon, authenticated using (true);

drop policy if exists "public_read_flood_events" on public.flood_events;
create policy "public_read_flood_events" on public.flood_events
  for select to anon, authenticated using (true);

drop policy if exists "public_read_rainfall_obs" on public.rainfall_obs;
create policy "public_read_rainfall_obs" on public.rainfall_obs
  for select to anon, authenticated using (true);

drop policy if exists "public_read_weather_cache" on public.weather_cache;
create policy "public_read_weather_cache" on public.weather_cache
  for select to anon, authenticated using (true);

drop policy if exists "public_read_cell_scores" on public.cell_scores;
create policy "public_read_cell_scores" on public.cell_scores
  for select to anon, authenticated using (true);

drop policy if exists "public_read_active_reports" on public.flood_reports;
create policy "public_read_active_reports" on public.flood_reports
  for select to anon, authenticated
  using (status in ('active', 'receded'));

-- Cabut kolom device_hash dari peran publik agar identitas anonim tidak pernah bocor lewat PostgREST.
revoke select on public.flood_reports from anon, authenticated;
grant select (
  id, created_at, expires_at, kind, geom, flood_geom, length_m, area_m2,
  depth_class, depth_m, kelurahan_code, location_label, note, status,
  confirms, denies, photo_geo_ok
) on public.flood_reports to anon, authenticated;

drop policy if exists "public_read_active_report_photos" on public.report_photos;
create policy "public_read_active_report_photos" on public.report_photos
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.flood_reports r
      where r.id = report_photos.report_id
        and r.status in ('active', 'receded')
    )
  );

revoke select on public.report_photos from anon, authenticated;
grant select (id, report_id, thumb_path, created_at) on public.report_photos to anon, authenticated;

revoke all on public.report_votes from anon, authenticated;
revoke all on public.push_subscriptions from anon, authenticated;

grant select on public.flood_incidents to anon, authenticated;
grant select on public.v_incidents_month to anon, authenticated;
grant select on public.v_incidents_year to anon, authenticated;
grant select on public.v_source_counts to anon, authenticated;

-- Bucket terpisah: foto asli privat (report-photos) dan thumbnail publik (report-photos-public).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'report-photos',
  'report-photos',
  false,
  524288,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 524288,
  allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'report-photos-public',
  'report-photos-public',
  true,
  204800,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 204800,
  allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

drop policy if exists "public_read_report_thumbs" on storage.objects;
create policy "public_read_report_thumbs" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'report-photos-public' and name like 'thumbs/%');

-- Aktifkan Supabase Realtime pada tabel laporan warga secara idempoten.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'flood_reports'
     ) then
    alter publication supabase_realtime add table public.flood_reports;
  end if;
end $$;

-- =============================================================================
-- BAGIAN 2: TRIGGER GEOMETRI LAPORAN, UNION GENANGAN AKTIF & AUTO-EXPIRE 24 JAM
-- =============================================================================

create or replace function public.compute_report_geometry()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_geom geometry(Geometry, 4326);
  v_point geometry(Point, 4326);
begin
  v_geom := st_makevalid(new.geom::geometry);

  if new.kind = 'line' then
    new.length_m := round(st_length(new.geom)::numeric, 1);
    new.flood_geom := st_multi(
      st_collectionextract(
        st_makevalid(st_buffer(new.geom, 4.0)::geometry),
        3
      )
    );
    new.area_m2 := round(st_area(new.flood_geom::geography)::numeric, 1);
    v_point := st_lineinterpolatepoint(st_geometryn(st_collectionextract(v_geom, 2), 1), 0.5);
  elsif new.kind = 'polygon' then
    new.flood_geom := st_multi(st_collectionextract(v_geom, 3));
    new.area_m2 := round(st_area(new.flood_geom::geography)::numeric, 1);
    new.length_m := null;
    v_point := st_pointonsurface(new.flood_geom);
  else
    new.flood_geom := null;
    new.length_m := null;
    new.area_m2 := null;
    v_point := st_centroid(v_geom);
  end if;

  if new.kelurahan_code is null and v_point is not null then
    select a.code into new.kelurahan_code
    from public.admin_areas a
    where a.level = 'kelurahan'
      and a.geom is not null
      and st_contains(a.geom, v_point)
    limit 1;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_compute_report_geometry on public.flood_reports;
create trigger trg_compute_report_geometry
  before insert or update of geom, kind on public.flood_reports
  for each row
  execute function public.compute_report_geometry();

create or replace function public.get_unioned_active_floods()
returns table (
  depth_class smallint,
  depth_m numeric,
  report_count int,
  total_area_m2 numeric,
  geojson jsonb
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with active_polys as (
    select
      r.depth_class,
      r.depth_m,
      r.flood_geom
    from public.flood_reports r
    where r.status = 'active'
      and r.expires_at > now()
      and r.flood_geom is not null
  )
  select
    depth_class,
    depth_m,
    count(*)::int as report_count,
    round(st_area(st_unaryunion(st_collect(flood_geom))::geography)::numeric, 1) as total_area_m2,
    st_asgeojson(st_unaryunion(st_collect(flood_geom)))::jsonb as geojson
  from active_polys
  group by depth_class, depth_m
  order by depth_class asc;
$$;

grant execute on function public.get_unioned_active_floods() to anon, authenticated;

create or replace function public.expire_old_reports()
returns int
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count int;
begin
  update public.flood_reports
  set status = 'expired'
  where status in ('pending', 'active')
    and expires_at <= now();

  get diagnostics v_count = row_count;
  refresh materialized view concurrently public.flood_incidents;
  return v_count;
end;
$$;

revoke execute on function public.expire_old_reports() from public, anon, authenticated;

create or replace function public.refresh_flood_incidents()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  refresh materialized view concurrently public.flood_incidents;
end;
$$;

revoke execute on function public.refresh_flood_incidents() from public, anon, authenticated;
