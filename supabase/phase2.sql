-- =====================================================================
-- Courses Chauffeurs : phase 2 (notes, notifications, messages, avis)
-- À coller une seule fois dans Supabase > SQL Editor > Run
-- (après schema.sql). Peut être relancé sans danger.
-- =====================================================================

-- ---------- Préférences de notification (dans le profil) ----------
alter table public.profiles
  add column if not exists notif_enabled boolean not null default true,
  add column if not exists notif_lead    integer not null default 10,
  add column if not exists notif_vibrate boolean not null default true;

-- Le chauffeur change ses propres préférences
create or replace function public.set_prefs(p_enabled boolean, p_lead integer, p_vibrate boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_lead not in (0, 5, 10, 15) then raise exception 'Valeur de rappel invalide'; end if;
  update public.profiles
     set notif_enabled = p_enabled, notif_lead = p_lead, notif_vibrate = p_vibrate
   where id = auth.uid();
end;
$$;

-- ---------- Notes / rappels ----------
-- days : 1 = lundi … 7 = dimanche. Si days est vide, la note sonne une fois (once_date).
create table if not exists public.notes (
  id           bigint generated always as identity primary key,
  driver_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  at_time      time not null,
  days         smallint[],
  once_date    date,
  zone         text not null default '',
  body         text not null check (length(body) between 1 and 500),
  active       boolean not null default true,
  last_sent_on date,
  created_at   timestamptz not null default now(),
  check (days is not null or once_date is not null)
);
create index if not exists notes_driver on public.notes (driver_id);

-- ---------- Messages du gestionnaire ----------
-- to_driver vide = tous les chauffeurs
create table if not exists public.messages (
  id         bigint generated always as identity primary key,
  to_driver  uuid references public.profiles (id) on delete cascade,
  body       text not null check (length(body) between 1 and 1000),
  send_at    timestamptz not null default now(),
  sent       boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists messages_pending on public.messages (send_at) where not sent;

create table if not exists public.message_reads (
  message_id bigint not null references public.messages (id) on delete cascade,
  driver_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  read_at    timestamptz not null default now(),
  primary key (message_id, driver_id)
);

-- ---------- Avis des chauffeurs ----------
create table if not exists public.feedback (
  id         bigint generated always as identity primary key,
  driver_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category   text not null check (category in ('idee', 'probleme', 'autre')),
  body       text not null check (length(body) between 1 and 2000),
  status     text not null default 'nouveau' check (status in ('nouveau', 'lu', 'fait')),
  notified   boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Abonnements aux notifications (un par téléphone) ----------
create table if not exists public.push_subscriptions (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);

create or replace function public.save_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth);
end;
$$;

create or replace function public.remove_subscription(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- ---------- Sécurité ----------
alter table public.notes              enable row level security;
alter table public.messages           enable row level security;
alter table public.message_reads      enable row level security;
alter table public.feedback           enable row level security;
alter table public.push_subscriptions enable row level security;

-- Notes : le chauffeur gère les siennes, le gestionnaire les voit toutes
drop policy if exists "note: lire" on public.notes;
create policy "note: lire" on public.notes for select to authenticated
  using (driver_id = auth.uid() or public.is_manager());
drop policy if exists "note: ajouter" on public.notes;
create policy "note: ajouter" on public.notes for insert to authenticated
  with check (driver_id = auth.uid() and public.is_active_user());
drop policy if exists "note: modifier" on public.notes;
create policy "note: modifier" on public.notes for update to authenticated
  using (driver_id = auth.uid()) with check (driver_id = auth.uid());
drop policy if exists "note: supprimer" on public.notes;
create policy "note: supprimer" on public.notes for delete to authenticated
  using (driver_id = auth.uid() or public.is_manager());

-- Messages : le chauffeur voit ceux qui lui sont destinés (une fois l'heure venue)
drop policy if exists "message: lire" on public.messages;
create policy "message: lire" on public.messages for select to authenticated
  using (public.is_manager() or ((to_driver is null or to_driver = auth.uid()) and send_at <= now()));
drop policy if exists "message: gestionnaire" on public.messages;
create policy "message: gestionnaire" on public.messages for all to authenticated
  using (public.is_manager()) with check (public.is_manager());

drop policy if exists "lu: lire" on public.message_reads;
create policy "lu: lire" on public.message_reads for select to authenticated
  using (driver_id = auth.uid());
drop policy if exists "lu: ajouter" on public.message_reads;
create policy "lu: ajouter" on public.message_reads for insert to authenticated
  with check (driver_id = auth.uid());

-- Avis : le chauffeur envoie et voit les siens, le gestionnaire voit et change l'état
drop policy if exists "avis: lire" on public.feedback;
create policy "avis: lire" on public.feedback for select to authenticated
  using (driver_id = auth.uid() or public.is_manager());
drop policy if exists "avis: ajouter" on public.feedback;
create policy "avis: ajouter" on public.feedback for insert to authenticated
  with check (driver_id = auth.uid() and public.is_active_user() and status = 'nouveau' and not notified);
drop policy if exists "avis: gestionnaire" on public.feedback;
create policy "avis: gestionnaire" on public.feedback for update to authenticated
  using (public.is_manager()) with check (public.is_manager());

-- Abonnements : seulement via les fonctions ci-dessus (aucun accès direct)

-- ---------- Droits ----------
revoke all on function public.set_prefs(boolean, integer, boolean) from public, anon;
grant execute on function public.set_prefs(boolean, integer, boolean) to authenticated;
revoke all on function public.save_subscription(text, text, text) from public, anon;
grant execute on function public.save_subscription(text, text, text) to authenticated;
revoke all on function public.remove_subscription(text) from public, anon;
grant execute on function public.remove_subscription(text) to authenticated;

-- ---------- Horloge : chaque minute, envoyer les notifications prévues ----------
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('envoyer-notifications')
where exists (select 1 from cron.job where jobname = 'envoyer-notifications');

select cron.schedule(
  'envoyer-notifications',
  '* * * * *',
  $$ select net.http_post(
       url := 'https://eyosvjzqgdlemzkwcrlo.supabase.co/functions/v1/dispatch',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{}'::jsonb
     ); $$
);
