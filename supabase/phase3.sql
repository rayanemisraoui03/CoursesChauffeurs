-- =====================================================================
-- Courses Chauffeurs : phase 3 (cartes, zones, voitures en direct)
-- À coller une seule fois dans Supabase > SQL Editor > Run
-- (après schema.sql et phase2.sql). Peut être relancé sans danger.
-- =====================================================================

-- ---------- Zones ----------
-- owner vide = carte Loyal (commune, gérée par le gestionnaire)
-- owner = un chauffeur = sa carte personnelle
-- geom = géométrie GeoJSON (Polygon, MultiPolygon, LineString ou Point)
create table if not exists public.zones (
  id         bigint generated always as identity primary key,
  owner      uuid references public.profiles (id) on delete cascade,
  name       text not null check (length(name) between 1 and 80),
  color      text not null default '#3d8fd6' check (color ~ '^#[0-9a-fA-F]{6}$'),
  geom       jsonb not null,
  sort       integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists zones_owner on public.zones (owner);

alter table public.zones enable row level security;

drop policy if exists "zone: lire" on public.zones;
create policy "zone: lire" on public.zones for select to authenticated
  using (owner is null or owner = auth.uid() or public.is_manager());

drop policy if exists "zone: ajouter" on public.zones;
create policy "zone: ajouter" on public.zones for insert to authenticated
  with check ((owner = auth.uid() and public.is_active_user()) or (owner is null and public.is_manager()));

drop policy if exists "zone: modifier" on public.zones;
create policy "zone: modifier" on public.zones for update to authenticated
  using (owner = auth.uid() or (owner is null and public.is_manager()))
  with check (owner = auth.uid() or (owner is null and public.is_manager()));

drop policy if exists "zone: supprimer" on public.zones;
create policy "zone: supprimer" on public.zones for delete to authenticated
  using (owner = auth.uid() or (owner is null and public.is_manager()));

-- ---------- Positions en direct (seulement en service) ----------
create table if not exists public.driver_locations (
  driver_id  uuid primary key references public.profiles (id) on delete cascade,
  lat        double precision not null,
  lng        double precision not null,
  accuracy   real,
  updated_at timestamptz not null default now()
);

alter table public.driver_locations enable row level security;

drop policy if exists "position: lire" on public.driver_locations;
create policy "position: lire" on public.driver_locations for select to authenticated
  using (driver_id = auth.uid() or public.is_manager());

-- Le chauffeur envoie sa position. Ignorée s'il est hors service.
create or replace function public.report_location(p_lat double precision, p_lng double precision, p_acc real)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and active and on_duty) then
    return;
  end if;
  insert into public.driver_locations (driver_id, lat, lng, accuracy, updated_at)
  values (auth.uid(), p_lat, p_lng, p_acc, now())
  on conflict (driver_id) do update
    set lat = excluded.lat, lng = excluded.lng, accuracy = excluded.accuracy, updated_at = now();
end;
$$;

-- Hors service (ou compte désactivé) : la position est effacée aussitôt
create or replace function public.clear_location_off_duty()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not new.on_duty or not new.active then
    delete from public.driver_locations where driver_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists clear_location_off_duty on public.profiles;
create trigger clear_location_off_duty after update of on_duty, active on public.profiles
  for each row execute function public.clear_location_off_duty();

-- Remplacer la carte Loyal d'un coup (import du fichier KML de My Maps)
create or replace function public.replace_loyal_zones(p_zones jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_manager() then raise exception 'Réservé au gestionnaire'; end if;
  delete from public.zones where owner is null;
  insert into public.zones (owner, name, color, geom, sort)
  select null, left(z->>'name', 80), coalesce(z->>'color', '#3d8fd6'), z->'geom', (row_number() over ())::int
  from jsonb_array_elements(p_zones) z;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------- Droits ----------
revoke all on function public.report_location(double precision, double precision, real) from public, anon;
grant execute on function public.report_location(double precision, double precision, real) to authenticated;
revoke all on function public.replace_loyal_zones(jsonb) from public, anon;
grant execute on function public.replace_loyal_zones(jsonb) to authenticated;
