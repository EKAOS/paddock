-- Paddock Pro, vague 3 : cadeau mensuel, pack du dimanche, 200 amis, titre Fidèle, vues des ventes,
-- raretés vs moyenne, mur des Pro, cadre des saisons, GIF animés, écuries Pro.

-- ---------- ancienneté (mois complets) ----------
create or replace function public._pro_months(u uuid) returns int
language sql stable security definer set search_path = public as $f$
  select case when coalesce(p.pro_permanent, false) or p.pro_until > now()
    then floor(extract(epoch from (now() - coalesce(p.pro_since, now()))) / 86400 / 30.44)::int else null end
  from profiles p where p.id = u
$f$;
revoke all on function public._pro_months(uuid) from public, anon, authenticated;

-- ---------- cadeau mensuel Pro (paquets + pistons + surprise) ----------
create table if not exists public.pro_gifts(user_id uuid not null, m int not null, at timestamptz not null default now(), what jsonb, primary key (user_id, m));
alter table public.pro_gifts enable row level security;

create or replace function public.get_pro_gift() returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare u uuid := _uid(); mm int; s timestamptz;
begin
  if u is null or not _is_pro(u) then return null; end if;
  mm := _pro_months(u); select coalesce(pro_since, now()) into s from profiles where id = u;
  return jsonb_build_object('m', mm, 'ready', mm >= 1 and not exists (select 1 from pro_gifts g where g.user_id = u and g.m = mm),
    'next', extract(epoch from s + make_interval(days => ceil((mm + 1) * 30.44)::int)) * 1000);
end $f$;

create or replace function public.claim_pro_gift() returns jsonb
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); mm int; r float := random(); xp int := 0; xc int := 0; c int; res jsonb;
begin
  if u is null or not _is_pro(u) then raise exception 'Réservé aux membres Paddock Pro.'; end if;
  mm := _pro_months(u);
  if mm < 1 then raise exception 'Ton premier cadeau arrive au bout d''un mois d''abonnement.'; end if;
  if exists (select 1 from pro_gifts g where g.user_id = u and g.m = mm) then raise exception 'Cadeau déjà récupéré ce mois-ci.'; end if;
  if r < 0.40 then xp := 3;
  elsif r < 0.75 then xc := 2500;
  elsif r < 0.95 then select id into c from cards where rarity = 'UR' order by random() limit 1;
  else select id into c from cards where rarity = 'L' order by random() limit 1; end if;
  update wallets set packs = packs + 5 + xp, coins = coins + 1000 + xc where user_id = u;
  if c is not null then perform _give(u, c, false); end if;
  res := jsonb_build_object('m', mm, 'packs', 5 + xp, 'coins', 1000 + xc, 'card', c);
  insert into pro_gifts(user_id, m, what) values (u, mm, res);
  return res;
end $f$;
grant execute on function public.get_pro_gift(), public.claim_pro_gift() to authenticated;

-- ---------- titre « Fidèle » (6 mois de Pro) ----------
create or replace function public.set_title_fidele() returns void
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid();
begin
  if coalesce(_pro_months(u), 0) < 6 then raise exception 'Le titre « Fidèle » se débloque après 6 mois de Paddock Pro.'; end if;
  update profiles set title = 'fidele' where id = u;
end $f$;
grant execute on function public.set_title_fidele() to authenticated;

-- ---------- qui a regardé ma vente ----------
create table if not exists public.listing_views(listing_id bigint not null, user_id uuid not null, at timestamptz not null default now(), primary key (listing_id, user_id));
alter table public.listing_views enable row level security;
create or replace function public.log_listing_view(lid bigint) returns void
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid();
begin
  if u is null then return; end if;
  if exists (select 1 from listings where id = lid and seller_id <> u) then
    insert into listing_views(listing_id, user_id) values (lid, u) on conflict (listing_id, user_id) do update set at = now();
  end if;
end $f$;
create or replace function public.listing_viewers(lid bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare u uuid := _uid();
begin
  if not exists (select 1 from listings where id = lid and seller_id = u) then return null; end if;
  if not _is_pro(u) then return jsonb_build_object('n', (select count(*) from listing_views where listing_id = lid), 'pro', false); end if;
  return jsonb_build_object('n', (select count(*) from listing_views where listing_id = lid), 'pro', true,
    'who', coalesce((select jsonb_agg(jsonb_build_object('u', p.username, 'at', v.at) order by v.at desc)
      from (select * from listing_views where listing_id = lid order by at desc limit 40) v join profiles p on p.id = v.user_id), '[]'::jsonb));
end $f$;
grant execute on function public.log_listing_view(bigint), public.listing_viewers(bigint) to authenticated;

-- ---------- ma collection face à la moyenne des joueurs ----------
create or replace function public.get_rarity_avg() returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare u uuid := _uid();
begin
  if not _is_pro(u) then raise exception 'Réservé aux membres Paddock Pro.'; end if;
  return (with per as (select i.user_id, c.rarity, count(*) n from inventory i join cards c on c.id = i.card_id where i.n > 0 group by 1, 2),
               pl as (select count(distinct user_id)::float k from inventory where n > 0)
    select jsonb_object_agg(r, jsonb_build_object('me', coalesce((select n from per where user_id = u and rarity = r), 0),
                                                  'avg', round(coalesce((select sum(n) from per where rarity = r), 0) / greatest((select k from pl), 1))::int))
    from unnest(array['L','UR','SR','R','PC','C']) r);
end $f$;
grant execute on function public.get_rarity_avg() to authenticated;

-- ---------- mur des Pro (crédits) ----------
create or replace function public.get_pro_wall() returns jsonb
language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(p.username order by coalesce(p.pro_since, now()), p.username), '[]'::jsonb)
  from profiles p where (coalesce(p.pro_permanent, false) or p.pro_until > now()) and not coalesce(p.banned, false)
$f$;
grant execute on function public.get_pro_wall() to anon, authenticated;

-- ---------- GIF animés (photo de profil et bannière) ----------
create or replace function public.set_profile_gif(field text, val text) returns void
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid();
begin
  if u is null or not _is_pro(u) then raise exception 'Les GIF animés sont réservés aux membres Paddock Pro.'; end if;
  if val !~ '^data:image/gif;base64,[A-Za-z0-9+/=]+$' then raise exception 'Fichier GIF invalide.'; end if;
  if field = 'avatar_img' then
    if length(val) > 900000 then raise exception 'GIF trop lourd (650 Ko maximum pour la photo).'; end if;
    update profiles set avatar_img = val where id = u;
  elsif field = 'banner_img' then
    if length(val) > 2100000 then raise exception 'GIF trop lourd (1,5 Mo maximum pour la bannière).'; end if;
    update profiles set banner_img = val where id = u;
  else raise exception 'Champ inconnu.'; end if;
end $f$;
grant execute on function public.set_profile_gif(text, text) to authenticated;

-- ---------- écuries Pro : bannière, blason, rôles, garage partagé ----------
alter table public.guild_extra add column if not exists banner text;
alter table public.guild_extra add column if not exists shape text;
create table if not exists public.guild_roles(guild_id bigint not null, user_id uuid not null, role text not null, primary key (guild_id, user_id));
create table if not exists public.guild_garage(guild_id bigint not null, slot int not null, card_id int not null, user_id uuid not null, at timestamptz not null default now(), primary key (guild_id, slot));
alter table public.guild_roles enable row level security;
alter table public.guild_garage enable row level security;

create or replace function public._guild_pro(g bigint) returns boolean
language sql stable security definer set search_path = public as $f$ select coalesce(_is_pro(_guild_owner(g)), false) $f$;

create or replace function public.guild_pro(gname text) returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare g bigint;
begin
  select id into g from guilds where name = gname;
  if g is null then return null; end if;
  return jsonb_build_object('pro', _guild_pro(g),
    'banner', (select banner from guild_extra where guild_id = g), 'shape', (select shape from guild_extra where guild_id = g),
    'roles', coalesce((select jsonb_object_agg(p.username, r.role) from guild_roles r join profiles p on p.id = r.user_id and p.guild_id = g where r.guild_id = g), '{}'::jsonb),
    'garage', coalesce((select jsonb_agg(jsonb_build_object('s', x.slot, 'c', x.card_id, 'u', p.username) order by x.slot)
      from guild_garage x join profiles p on p.id = x.user_id where x.guild_id = g), '[]'::jsonb));
end $f$;

create or replace function public.set_guild_pro(banner text, shape text) returns void
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); g bigint;
begin
  select guild_id into g from profiles where id = u;
  if g is null then raise exception 'Vous n''êtes dans aucune écurie.'; end if;
  if _guild_owner(g) <> u then raise exception 'Seul le chef de l''écurie peut modifier ça.'; end if;
  if not _is_pro(u) then raise exception 'Réservé aux chefs d''écurie Paddock Pro.'; end if;
  if banner is not null and banner not in ('flamme','ocean','nuit','or','carbone','aurore') then raise exception 'Bannière inconnue.'; end if;
  if shape is not null and shape not in ('ecu','rond','hexa','losange') then raise exception 'Blason inconnu.'; end if;
  insert into guild_extra(guild_id, banner, shape) values (g, banner, shape)
  on conflict (guild_id) do update set banner = excluded.banner, shape = excluded.shape, updated = now();
end $f$;

create or replace function public.set_guild_role(name text, role text) returns void
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); g bigint; t uuid;
begin
  select guild_id into g from profiles where id = u;
  if g is null or _guild_owner(g) <> u then raise exception 'Seul le chef de l''écurie peut donner des rôles.'; end if;
  if not _is_pro(u) then raise exception 'Réservé aux chefs d''écurie Paddock Pro.'; end if;
  select id into t from profiles where lower(username) = lower(trim(name)) and guild_id = g;
  if t is null or t = u then raise exception 'Membre introuvable.'; end if;
  if role is null or role = '' then delete from guild_roles where guild_id = g and user_id = t; return; end if;
  if role not in ('capitaine','mecanicien','pilote','recrue') then raise exception 'Rôle inconnu.'; end if;
  insert into guild_roles(guild_id, user_id, role) values (g, t, role) on conflict (guild_id, user_id) do update set role = excluded.role;
end $f$;

drop function if exists public.guild_garage_put(int, int);
create or replace function public.guild_garage_put(s int, card int) returns void
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); g bigint;
begin
  select guild_id into g from profiles where id = u;
  if g is null then raise exception 'Vous n''êtes dans aucune écurie.'; end if;
  if not _guild_pro(g) then raise exception 'Le garage partagé est réservé aux écuries dont le chef est Paddock Pro.'; end if;
  if s < 0 or s > 11 then raise exception 'Place invalide.'; end if;
  if not exists (select 1 from inventory where user_id = u and card_id = card and n > 0) then raise exception 'Vous ne possédez pas cette voiture.'; end if;
  if exists (select 1 from guild_garage x where x.guild_id = g and x.slot = s and x.user_id <> u) and _guild_owner(g) <> u then
    raise exception 'Cette place est déjà prise par un autre membre.'; end if;
  insert into guild_garage(guild_id, slot, card_id, user_id) values (g, s, card, u)
  on conflict on constraint guild_garage_pkey do update set card_id = excluded.card_id, user_id = excluded.user_id, at = now();
end $f$;

drop function if exists public.guild_garage_rm(int);
create or replace function public.guild_garage_rm(s int) returns void
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); g bigint;
begin
  select guild_id into g from profiles where id = u;
  if g is null then return; end if;
  delete from guild_garage x where x.guild_id = g and x.slot = s and (x.user_id = u or _guild_owner(g) = u);
end $f$;
grant execute on function public.guild_pro(text) to anon, authenticated;
grant execute on function public.set_guild_pro(text, text), public.set_guild_role(text, text), public.guild_garage_put(int, int), public.guild_garage_rm(int) to authenticated;
revoke all on function public._guild_pro(bigint) from public, anon, authenticated;

-- ---------- patchs de fonctions existantes (sans les réécrire) ----------
do $x$ declare d text; d2 text; f record; n int := 0; begin
  -- cadre « Saisons » (Pro)
  d := pg_get_functiondef('public.set_cosm(text,text)'::regprocedure);
  if position('''saisons''' in d) = 0 then
    d2 := replace(d, $r$k = 'frame' and (v is null or v in ('acier','argent','or','carbone','neon','diamant','givre')) then$r$,
      $r$k = 'frame' and (v is null or v in ('acier','argent','or','carbone','neon','diamant','givre','saisons')) then
    if v = 'saisons' and not _is_pro(u) then raise exception 'Ce cadre est réservé aux membres Paddock Pro.'; end if;$r$);
    if d2 = d then raise notice 'Cadre Saisons : ligne introuvable dans set_cosm.'; else execute d2; end if;
  end if;
  -- pack Pro du dimanche : 12 cartes
  d := pg_get_functiondef('public.open_pack(text)'::regprocedure);
  if position('isodow' in d) = 0 then
    d2 := replace(d, $r$update wallets set pro_pack_ts = now(), pro_notified = false where user_id = u;
    n := 10;$r$, $r$update wallets set pro_pack_ts = now(), pro_notified = false where user_id = u;
    n := case when extract(isodow from (now() at time zone 'Europe/Paris')) = 7 then 12 else 10 end;$r$);
    if d2 = d then raise notice 'Pack du dimanche : ligne introuvable dans open_pack.'; else execute d2; end if;
  end if;
  -- 200 amis pour les Pro
  for f in select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.proname ilike '%friend%' loop
    d := pg_get_functiondef(f.oid);
    if d ~ '>=\s*100\M' and position('then 200 else 100' in d) = 0 then
      d2 := regexp_replace(d, '>=\s*100\M', '>= (case when _is_pro(_uid()) then 200 else 100 end)', 'g');
      execute d2; n := n + 1; raise notice 'Limite d''amis passée à 200 pour les Pro dans %', f.proname;
    end if;
  end loop;
  if n = 0 then raise notice 'Aucune limite d''amis à 100 trouvée côté serveur.'; end if;
end $x$;
