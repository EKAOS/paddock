-- Ménage de la base + vérification de tout ce qui a été installé ces derniers jours.

-- ---------- ménage (relançable, et programmé chaque dimanche à 4 h) ----------
create or replace function public._pd_cleanup() returns text
language plpgsql security definer set search_path = public as $f$
declare n1 int := 0; n2 int := 0; n3 int := 0; n4 int := 0; d text; tb text; tc text;
begin
  if to_regclass('public.listing_views') is not null then
    delete from listing_views v where v.at < now() - interval '30 days' or not exists (select 1 from listings l where l.id = v.listing_id);
    get diagnostics n1 = row_count; end if;
  if to_regclass('public.gift_pings') is not null then
    delete from gift_pings where seen and at < now() - interval '7 days'; get diagnostics n2 = row_count; end if;
  if to_regclass('public.visits_h') is not null then
    delete from visits_h where h < now() - interval '120 days'; get diagnostics n3 = row_count; end if;
  -- notifications lues de plus de 60 jours (table trouvée dans _notify)
  begin
    d := pg_get_functiondef('public._notify(uuid,text)'::regprocedure);
    tb := (regexp_match(d, 'insert\s+into\s+(?:public\.)?(\w+)', 'i'))[1];
    if tb is not null and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = tb and column_name = 'read') then
      select column_name into tc from information_schema.columns where table_schema = 'public' and table_name = tb and column_name in ('created_at', 't', 'at', 'ts') limit 1;
      if tc is not null then
        execute format('delete from public.%I where read and %I < now() - interval ''60 days''', tb, tc); get diagnostics n4 = row_count;
      end if;
    end if;
  exception when others then null; end;
  return format('Ménage : %s vues de ventes, %s pop-ups cadeaux, %s heures de visites, %s notifications lues supprimées.', n1, n2, n3, n4);
end $f$;
revoke all on function public._pd_cleanup() from public, anon, authenticated;

do $c$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'paddock-menage';
    perform cron.schedule('paddock-menage', '0 3 * * 0', 'select public._pd_cleanup()');
  end if;
exception when others then null; end $c$;

-- ---------- vérification ----------
create or replace function public._pd_verif() returns text
language plpgsql security definer set search_path = public as $f$
declare miss text[] := '{}'; f text; d text;
begin
  foreach f in array array['am_founder','mod_pro_list','get_pro_info','get_pro_gift','claim_pro_gift','set_title_fidele','log_listing_view',
    'listing_viewers','get_rarity_avg','get_pro_wall','set_profile_gif','guild_pro','set_guild_pro','set_guild_role','guild_garage_put',
    'guild_garage_rm','my_gift_ping','_set_plate_base','get_ny_state','claim_ny_gift'] loop
    if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = f) then miss := miss || f; end if;
  end loop;
  begin d := pg_get_functiondef('public.mod_give(text,int,int)'::regprocedure);
    if position('10000' in d) = 0 then miss := miss || 'dons 10 000 (give10k)'::text; end if;
    if position('gift_pings' in d) = 0 then miss := miss || 'pop-up cadeau (giftpop)'::text; end if;
    if position('founder' in d) = 0 then miss := miss || 'dons fondateur (founder)'::text; end if;
  exception when others then miss := miss || 'mod_give'::text; end;
  begin d := pg_get_functiondef('public.set_cosm(text,text)'::regprocedure);
    if position('''galaxie''' in d) = 0 then miss := miss || 'fonds animés (pro2)'::text; end if;
    if position('''saisons''' in d) = 0 then miss := miss || 'cadre Saisons (pro3)'::text; end if;
  exception when others then miss := miss || 'set_cosm'::text; end;
  begin d := pg_get_functiondef('public.open_pack(text)'::regprocedure);
    if position('isodow' in d) = 0 then miss := miss || 'pack du dimanche (pro3)'::text; end if;
  exception when others then miss := miss || 'open_pack'::text; end;
  if array_length(miss, 1) is null then return 'Tout est installé ✅'; end if;
  return 'Manquant : ' || array_to_string(miss, ', ');
end $f$;
revoke all on function public._pd_verif() from public, anon, authenticated;
