-- =====================================================================
-- Courses Chauffeurs : corrections de sécurité et d'historique (phase 4)
-- À coller une seule fois dans Supabase > SQL Editor > Run. Peut être relancé.
-- =====================================================================

-- 1. Seuls les comptes ACTIFS créés par le gestionnaire lisent les messages et la carte
drop policy if exists "message: lire" on public.messages;
create policy "message: lire" on public.messages for select to authenticated
  using (public.is_manager()
         or (public.is_active_user() and (to_driver is null or to_driver = auth.uid()) and send_at <= now()));

drop policy if exists "zone: lire" on public.zones;
create policy "zone: lire" on public.zones for select to authenticated
  using (public.is_manager() or (public.is_active_user() and (owner is null or owner = auth.uid())));

-- Les fonctions réservées aux chauffeurs refusent aussi les comptes inconnus
create or replace function public.save_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_user() then raise exception 'Compte non autorisé'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth);
end;
$$;

-- 2. Désactiver un chauffeur : il passe hors service ET c'est noté dans l'historique
create or replace function public.deactivate_sets_off_duty()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.active and not new.active and old.on_duty then
    new.on_duty := false;
    insert into public.duty_log (driver_id, on_duty, reason) values (new.id, false, 'désactivé');
  end if;
  return new;
end;
$$;

drop trigger if exists deactivate_sets_off_duty on public.profiles;
create trigger deactivate_sets_off_duty before update of active on public.profiles
  for each row execute function public.deactivate_sets_off_duty();

-- 3. Import KML : garder l'ordre exact des zones du fichier
create or replace function public.replace_loyal_zones(p_zones jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_manager() then raise exception 'Réservé au gestionnaire'; end if;
  delete from public.zones where owner is null;
  insert into public.zones (owner, name, color, geom, sort)
  select null, left(t.z->>'name', 80), coalesce(t.z->>'color', '#3d8fd6'), t.z->'geom', t.i::int
  from jsonb_array_elements(p_zones) with ordinality as t(z, i)
  order by t.i;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Vérification : doit afficher 3 lignes « ok »
select 'message: lire' as regle, 'ok' as etat from pg_policies where policyname = 'message: lire'
union all select 'zone: lire', 'ok' from pg_policies where policyname = 'zone: lire'
union all select 'désactivation', 'ok' from pg_trigger where tgname = 'deactivate_sets_off_duty';
