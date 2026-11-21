-- =====================================================================
-- Courses Chauffeurs : base de données (phase 1)
-- À coller une seule fois dans Supabase > SQL Editor > New query > Run
-- =====================================================================

-- ---------- Tables ----------

-- Un profil par compte (chauffeur ou gestionnaire)
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  name        text not null,
  username    text not null unique,
  role        text not null default 'driver' check (role in ('driver', 'manager')),
  active      boolean not null default true,
  on_duty     boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Une ligne par course
create table if not exists public.courses (
  id          bigint generated always as identity primary key,
  driver_id   uuid not null references public.profiles (id) on delete cascade,
  amount      numeric(10, 2) not null check (amount > 0 and amount < 100000),
  pay_type    text not null check (pay_type in
               ('comptant', 'interac', 'gouv', 'loyal', 'poste', 'sto', 'tal', 'tad')),
  created_at  timestamptz not null default now()
);
create index if not exists courses_driver_date on public.courses (driver_id, created_at);
create index if not exists courses_date on public.courses (created_at);

-- Historique des passages « en service » / « hors service »
create table if not exists public.duty_log (
  id          bigint generated always as identity primary key,
  driver_id   uuid not null references public.profiles (id) on delete cascade,
  on_duty     boolean not null,
  reason      text not null default 'manuel',
  at          timestamptz not null default now()
);
create index if not exists duty_log_driver on public.duty_log (driver_id, at desc);

-- ---------- Fonctions d'aide ----------

create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'manager');
$$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;

-- Le chauffeur passe en service ou hors service lui-même
create or replace function public.set_duty(p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_user() then
    raise exception 'Compte désactivé';
  end if;
  update public.profiles set on_duty = p_on where id = auth.uid() and on_duty is distinct from p_on;
  if found then
    insert into public.duty_log (driver_id, on_duty, reason) values (auth.uid(), p_on, 'manuel');
  end if;
end;
$$;

-- Règle automatique : entrer une course met le chauffeur en service
create or replace function public.course_sets_duty()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set on_duty = true where id = new.driver_id and not on_duty;
  if found then
    insert into public.duty_log (driver_id, on_duty, reason) values (new.driver_id, true, 'course');
  end if;
  return new;
end;
$$;

drop trigger if exists course_sets_duty on public.courses;
create trigger course_sets_duty after insert on public.courses
  for each row execute function public.course_sets_duty();

-- Utilisé par le robot qui garde la base de données éveillée
create or replace function public.keep_alive()
returns integer language sql stable as $$ select 1; $$;

-- ---------- Sécurité (Row Level Security) ----------
-- Un chauffeur voit seulement ses données. Le gestionnaire voit tout.

alter table public.profiles enable row level security;
alter table public.courses  enable row level security;
alter table public.duty_log enable row level security;

drop policy if exists "profil: lire" on public.profiles;
create policy "profil: lire" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_manager());

drop policy if exists "profil: gestionnaire modifie" on public.profiles;
create policy "profil: gestionnaire modifie" on public.profiles for update to authenticated
  using (public.is_manager()) with check (public.is_manager());

drop policy if exists "course: lire" on public.courses;
create policy "course: lire" on public.courses for select to authenticated
  using (driver_id = auth.uid() or public.is_manager());

drop policy if exists "course: ajouter" on public.courses;
create policy "course: ajouter" on public.courses for insert to authenticated
  with check (driver_id = auth.uid() and public.is_active_user());

drop policy if exists "course: modifier" on public.courses;
create policy "course: modifier" on public.courses for update to authenticated
  using ((driver_id = auth.uid() and public.is_active_user()) or public.is_manager())
  with check ((driver_id = auth.uid() and public.is_active_user()) or public.is_manager());

drop policy if exists "course: supprimer" on public.courses;
create policy "course: supprimer" on public.courses for delete to authenticated
  using ((driver_id = auth.uid() and public.is_active_user()) or public.is_manager());

drop policy if exists "service: lire" on public.duty_log;
create policy "service: lire" on public.duty_log for select to authenticated
  using (driver_id = auth.uid() or public.is_manager());

-- ---------- Droits ----------
revoke all on function public.set_duty(boolean) from public, anon;
grant execute on function public.set_duty(boolean) to authenticated;
grant execute on function public.keep_alive() to anon, authenticated;
