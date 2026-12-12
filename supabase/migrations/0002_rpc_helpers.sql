-- 0002_rpc_helpers.sql: trigger geometri laporan, union genangan aktif, dan job expire 24 jam.

-- Gunakan search_path public, extensions agar fungsi PostGIS tetap teresolusi di Supabase cloud.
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

-- Gabungkan genangan aktif yang bersinggungan per kelas kedalaman agar blok 3D bebas tumpang tindih.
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
