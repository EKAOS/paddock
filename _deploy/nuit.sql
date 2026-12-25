-- Nuit du 25/12 : journal des erreurs, photos cassées, soldes négatifs, sauvegarde hebdo, alerte fin d'abonnement Pro.

-- ---------- journal des erreurs des joueurs ----------
create table if not exists public.client_errors(id bigserial primary key, user_id uuid, m text not null, src text, ua text, v text, n int not null default 1, at timestamptz not null default now());
create index if not exists client_errors_at on public.client_errors(at desc);
alter table public.client_errors enable row level security;
create or replace function public.log_client_error(m text, src text, ua text, v text) returns void
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); x bigint;
begin
  if (select count(*) from client_errors where user_id is not distinct from u and at > now() - interval '1 hour') >= 20 then return; end if;
  select id into x from client_errors where client_errors.m = left(log_client_error.m, 300) and user_id is not distinct from u and at > now() - interval '1 day' limit 1;
  if x is not null then update client_errors set n = n + 1, at = now() where id = x; return; end if;
  insert into client_errors(user_id, m, src, ua, v) values (u, left(m, 300), left(src, 200), left(ua, 200), left(v, 120));
end $f$;
create or replace function public.mod_client_errors() returns jsonb
language plpgsql stable security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  return coalesce((select jsonb_agg(jsonb_build_object('m', e.m, 'src', e.src, 'ua', e.ua, 'v', e.v, 'n', e.n, 'at', e.at, 'u', p.username) order by e.at desc)
    from (select * from client_errors order by at desc limit 80) e left join profiles p on p.id = e.user_id), '[]'::jsonb);
end $f$;
grant execute on function public.log_client_error(text, text, text, text) to anon, authenticated;
grant execute on function public.mod_client_errors() to authenticated;

-- ---------- photos de voitures cassées ----------
create table if not exists public.broken_imgs(card_id int not null, user_id uuid not null, at timestamptz not null default now(), primary key (card_id, user_id));
alter table public.broken_imgs enable row level security;
create or replace function public.report_broken_imgs(ids int[]) returns void
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid();
begin
  if u is null or ids is null then return; end if;
  insert into broken_imgs(card_id, user_id) select distinct x, u from unnest(ids[1:30]) x where x >= 0
  on conflict (card_id, user_id) do update set at = now();
end $f$;
create or replace function public.mod_broken_imgs() returns jsonb
language plpgsql stable security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  return coalesce((select jsonb_agg(jsonb_build_object('c', card_id, 'n', n) order by n desc, card_id)
    from (select card_id, count(*) n from broken_imgs where at > now() - interval '30 days' group by card_id order by 2 desc limit 200) t), '[]'::jsonb);
end $f$;
grant execute on function public.report_broken_imgs(int[]) to authenticated;
grant execute on function public.mod_broken_imgs() to authenticated;

-- ---------- soldes négatifs remis à zéro ----------
create or replace function public._pd_fix_negative() returns int
language plpgsql security definer set search_path = public as $f$
declare n int;
begin
  update wallets set packs = greatest(packs, 0), coins = greatest(coins, 0) where packs < 0 or coins < 0;
  get diagnostics n = row_count; return n;
end $f$;
revoke all on function public._pd_fix_negative() from public, anon, authenticated;

-- ---------- sauvegarde hebdomadaire (portefeuilles, cartes, profils) : 4 dernières gardées ----------
create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;
create or replace function public._pd_backup() returns text
language plpgsql security definer set search_path = public as $f$
declare tag text := to_char(now() at time zone 'Europe/Paris', 'YYYYMMDD'); t text; r record;
begin
  foreach t in array array['wallets', 'inventory', 'profiles'] loop
    execute format('drop table if exists backup.%I', t || '_' || tag);
    if t = 'profiles' then
      execute format('create table backup.%I as select %s from public.profiles', t || '_' || tag,
        (select string_agg(quote_ident(column_name), ', ' order by ordinal_position) from information_schema.columns
          where table_schema = 'public' and table_name = 'profiles' and column_name not in ('avatar_img', 'banner_img')));
    else
      execute format('create table backup.%I as table public.%I', t || '_' || tag, t);
    end if;
  end loop;
  for r in select table_name from information_schema.tables where table_schema = 'backup'
           and table_name ~ '^(wallets|inventory|profiles)_[0-9]{8}$'
           and right(table_name, 8) < to_char((now() at time zone 'Europe/Paris') - interval '27 days', 'YYYYMMDD') loop
    execute format('drop table if exists backup.%I', r.table_name);
  end loop;
  return 'Sauvegarde ' || tag || ' faite.';
end $f$;
revoke all on function public._pd_backup() from public, anon, authenticated;

-- ---------- alerte quand un abonnement Pro se termine ----------
create table if not exists public.pro_expiry_seen(user_id uuid not null, until timestamptz not null, primary key (user_id, until));
alter table public.pro_expiry_seen enable row level security;
create or replace function public._pd_pro_expiry() returns int
language plpgsql security definer set search_path = public as $f$
declare f uuid; r record; n int := 0;
begin
  select id into f from profiles where lower(username) = 'valenting';
  if f is null then return 0; end if;
  for r in select id, username, pro_until from profiles
           where not coalesce(pro_permanent, false) and pro_until <= now() and pro_until > now() - interval '3 days'
             and not exists (select 1 from pro_expiry_seen s where s.user_id = profiles.id and s.until = profiles.pro_until) loop
    insert into pro_expiry_seen values (r.id, r.pro_until) on conflict do nothing;
    perform _pd_notif(f, '💎 L''abonnement Pro de ' || r.username || ' vient de se terminer (non renouvelé).');
    n := n + 1;
  end loop;
  return n;
end $f$;
revoke all on function public._pd_pro_expiry() from public, anon, authenticated;

-- ---------- tâches automatiques ----------
do $c$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('paddock-sauvegarde', 'paddock-fin-pro', 'paddock-soldes');
    perform cron.schedule('paddock-sauvegarde', '30 3 * * 0', 'select public._pd_backup()');
    perform cron.schedule('paddock-fin-pro', '17 * * * *', 'select public._pd_pro_expiry()');
    perform cron.schedule('paddock-soldes', '45 3 * * *', 'select public._pd_fix_negative()');
  end if;
exception when others then raise notice 'pg_cron indisponible : %', sqlerrm; end $c$;

-- premier passage tout de suite
select public._pd_fix_negative();
select public._pd_backup();
