-- Paddock : outils de modération (dons, avertissements, collection, inscrits, maintenance)
create or replace function public._pd_role() returns text
language plpgsql stable security definer set search_path = public as $f$
declare j jsonb;
begin
  select to_jsonb(p) into j from profiles p where p.id = auth.uid();
  if j is null then return ''; end if;
  if exists (select 1 from jsonb_each_text(j) e where e.key ilike '%admin%' and e.value = 'true') then return 'admin'; end if;
  if exists (select 1 from jsonb_each_text(j) e where e.key ilike '%mod%' and e.value = 'true') then return 'mod'; end if;
  return '';
end $f$;

create or replace function public._pd_uid(nm text) returns uuid
language sql stable security definer set search_path = public as $f$
  select id from profiles where lower(username) = lower(trim(nm)) limit 1
$f$;

-- 2. donner des paquets / pistons (administrateurs)
create or replace function public.mod_give(name text, packs int, coins int) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  if _pd_role() <> 'admin' then raise exception 'Réservé aux administrateurs.'; end if;
  if t is null then raise exception 'Joueur introuvable.'; end if;
  packs := greatest(0, least(coalesce(packs, 0), 100)); coins := greatest(0, least(coalesce(coins, 0), 100000));
  if packs = 0 and coins = 0 then raise exception 'Rien à donner.'; end if;
  update wallets set packs = wallets.packs + mod_give.packs, coins = wallets.coins + mod_give.coins where user_id = t;
  begin
    perform _notify(t, 'Cadeau de l''équipe Paddock : ' || concat_ws(' + ',
      case when packs > 0 then packs || ' paquet' || case when packs > 1 then 's' else '' end end,
      case when coins > 0 then coins || ' pistons' end) || ' !');
  exception when others then null; end;
end $f$;

-- 3. avertissements
create table if not exists public.mod_warns(
  id bigserial primary key, user_id uuid not null, txt text not null, by_name text, at timestamptz not null default now(), seen boolean not null default false);
alter table public.mod_warns enable row level security;

create or replace function public.mod_warn(name text, txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  if _pd_role() = '' then raise exception 'Réservé aux modérateurs.'; end if;
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if length(trim(coalesce(txt, ''))) < 3 then raise exception 'Écrivez le motif de l''avertissement.'; end if;
  insert into mod_warns(user_id, txt, by_name) values (t, left(trim(txt), 300), (select username from profiles where id = auth.uid()));
end $f$;

create or replace function public.get_my_warn() returns jsonb
language plpgsql security definer set search_path = public as $f$
declare r record;
begin
  select * into r from mod_warns where user_id = auth.uid() and not seen order by at limit 1;
  if not found then return null; end if;
  update mod_warns set seen = true where id = r.id;
  return jsonb_build_object('txt', r.txt, 'at', r.at, 'n', (select count(*) from mod_warns where user_id = auth.uid()));
end $f$;

-- 5. voir la collection d'un joueur
create or replace function public.mod_inv(name text) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  if _pd_role() = '' then raise exception 'Réservé aux modérateurs.'; end if;
  if t is null then raise exception 'Joueur introuvable.'; end if;
  return jsonb_build_object(
    'inv', coalesce((select jsonb_agg(to_jsonb(i) - 'user_id') from inventory i where i.user_id = t), '[]'::jsonb),
    'coins', (select coins from wallets where user_id = t), 'packs', (select w.packs from wallets w where w.user_id = t),
    'warns', (select count(*) from mod_warns where user_id = t),
    'since', (select created_at from auth.users where id = t));
end $f$;

-- 6. nouveaux inscrits
create or replace function public.mod_new_users() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  if _pd_role() = '' then raise exception 'Réservé aux modérateurs.'; end if;
  return coalesce((select jsonb_agg(x order by x.at desc) from (
    select p.username u, u.created_at at from profiles p join auth.users u on u.id = p.id
    order by u.created_at desc limit 30) x), '[]'::jsonb);
end $f$;

-- 8. mode maintenance
create table if not exists public.pd_flags(k text primary key, v jsonb, at timestamptz default now());
alter table public.pd_flags enable row level security;

create or replace function public.set_maint(on_ boolean, msg text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  if _pd_role() <> 'admin' then raise exception 'Réservé aux administrateurs.'; end if;
  insert into pd_flags(k, v, at) values ('maint', jsonb_build_object('on', on_, 'msg', left(coalesce(nullif(trim(msg), ''), 'Paddock revient dans quelques minutes.'), 200)), now())
  on conflict (k) do update set v = excluded.v, at = now();
end $f$;

create or replace function public.get_maint() returns jsonb
language sql stable security definer set search_path = public as $f$
  select coalesce((select v from pd_flags where k = 'maint'), '{"on":false}'::jsonb)
$f$;

revoke all on function public._pd_role(), public._pd_uid(text) from public, anon, authenticated;
revoke all on function public.mod_give(text,int,int), public.mod_warn(text,text), public.get_my_warn(), public.mod_inv(text), public.mod_new_users(), public.set_maint(boolean,text) from public, anon;
grant execute on function public.mod_give(text,int,int), public.mod_warn(text,text), public.get_my_warn(), public.mod_inv(text), public.mod_new_users(), public.set_maint(boolean,text) to authenticated;
grant execute on function public.get_maint() to anon, authenticated;
