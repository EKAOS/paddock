-- Paddock : modération 3 (sanctions, surveillance, annonces, statistiques, équipe) + chat en jeu
-- ============ rôles ============
create table if not exists public.mod_levels(user_id uuid primary key, lvl text not null default 'full');
alter table public.mod_levels enable row level security;

-- 'admin' | 'full' (modérateur complet) | 'chat' (modérateur du chat) | ''
create or replace function public._pd_role() returns text
language plpgsql stable security definer set search_path = public as $f$
declare j jsonb; l text;
begin
  select to_jsonb(p) into j from profiles p where p.id = auth.uid();
  if j is null then return ''; end if;
  if exists (select 1 from jsonb_each_text(j) e where e.key ilike '%admin%' and e.value = 'true') then return 'admin'; end if;
  if exists (select 1 from jsonb_each_text(j) e where e.key ilike '%mod%' and e.value = 'true') then
    select lvl into l from mod_levels where user_id = auth.uid();
    return case when l = 'chat' then 'chat' else 'full' end;
  end if;
  return '';
end $f$;

-- compatibilité avec les fonctions précédentes (mod2) : 'mod' = modérateur complet
create or replace function public._pd_need(lv text) returns void
language plpgsql stable security definer set search_path = public as $f$
declare r text := _pd_role();
begin
  if lv = 'admin' and r <> 'admin' then raise exception 'Réservé aux administrateurs.'; end if;
  if lv = 'full' and r not in ('admin', 'full') then raise exception 'Réservé aux modérateurs.'; end if;
  if lv = 'chat' and r = '' then raise exception 'Réservé aux modérateurs.'; end if;
end $f$;

create or replace function public._pd_uid(nm text) returns uuid
language sql stable security definer set search_path = public as $f$
  select id from profiles where lower(username) = lower(trim(nm)) limit 1
$f$;

-- ============ journal (historique des sanctions et actions) ============
create table if not exists public.mod_log(
  id bigserial primary key, at timestamptz not null default now(),
  by_id uuid, by_name text, target uuid, target_name text, kind text not null, txt text);
alter table public.mod_log enable row level security;
create index if not exists mod_log_target on public.mod_log(target, at desc);

create or replace function public._pd_log(t uuid, k text, x text) returns void
language sql security definer set search_path = public as $f$
  insert into mod_log(by_id, by_name, target, target_name, kind, txt)
  values (auth.uid(), (select username from profiles where id = auth.uid()), t, (select username from profiles where id = t), k, x)
$f$;

create or replace function public._pd_notif(t uuid, x text) returns void
language plpgsql security definer set search_path = public as $f$
begin perform _notify(t, x); exception when others then null; end $f$;

-- ============ notes internes ============
create table if not exists public.mod_notes(id bigserial primary key, target uuid not null, by_name text, txt text not null, at timestamptz not null default now());
alter table public.mod_notes enable row level security;

create or replace function public.mod_note(name text, txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('full');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if length(trim(coalesce(txt, ''))) < 2 then raise exception 'Note vide.'; end if;
  insert into mod_notes(target, by_name, txt) values (t, (select username from profiles where id = auth.uid()), left(trim(txt), 500));
end $f$;

create or replace function public.mod_note_del(id_ bigint) returns void
language plpgsql security definer set search_path = public as $f$
begin perform _pd_need('full'); delete from mod_notes where id = id_; end $f$;

-- ============ avertissements (re-définis avec journal) ============
create table if not exists public.mod_warns(
  id bigserial primary key, user_id uuid not null, txt text not null, by_name text, at timestamptz not null default now(), seen boolean not null default false);
alter table public.mod_warns enable row level security;

create or replace function public.mod_warn(name text, txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('chat');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if length(trim(coalesce(txt, ''))) < 3 then raise exception 'Écrivez le motif de l''avertissement.'; end if;
  insert into mod_warns(user_id, txt, by_name) values (t, left(trim(txt), 300), (select username from profiles where id = auth.uid()));
  perform _pd_log(t, 'warn', left(trim(txt), 300));
end $f$;

create or replace function public.mod_unwarn(id_ bigint) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid; x text;
begin
  perform _pd_need('full');
  delete from mod_warns where id = id_ returning user_id, txt into t, x;
  if t is null then raise exception 'Avertissement introuvable.'; end if;
  perform _pd_log(t, 'unwarn', x);
end $f$;

-- ============ sanctions ============
-- motif de suspension (la suspension elle-même passe par mod_set, comme avant)
create or replace function public.mod_ban_reason(name text, txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('full');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  perform _pd_log(t, case when length(trim(coalesce(txt, ''))) = 0 then 'unban' else 'ban' end, nullif(left(trim(coalesce(txt, '')), 300), ''));
end $f$;

create or replace function public.get_my_ban() returns jsonb
language sql stable security definer set search_path = public as $f$
  select case when (select banned from profiles where id = auth.uid()) then
    jsonb_build_object('reason', (select txt from mod_log where target = auth.uid() and kind = 'ban' order by at desc limit 1),
                       'at', (select at from mod_log where target = auth.uid() and kind = 'ban' order by at desc limit 1))
  end
$f$;

create or replace function public.mod_give(name text, packs int, coins int) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('admin');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  packs := greatest(0, least(coalesce(packs, 0), 100)); coins := greatest(0, least(coalesce(coins, 0), 100000));
  if packs = 0 and coins = 0 then raise exception 'Rien à donner.'; end if;
  update wallets set packs = wallets.packs + mod_give.packs, coins = wallets.coins + mod_give.coins where user_id = t;
  perform _pd_notif(t, 'Cadeau de l''équipe Paddock : ' || concat_ws(' + ',
      case when packs > 0 then packs || ' paquet' || case when packs > 1 then 's' else '' end end,
      case when coins > 0 then coins || ' pistons' end) || ' !');
  perform _pd_log(t, 'give', concat_ws(' + ', case when packs > 0 then packs || ' paquets' end, case when coins > 0 then coins || ' pistons' end));
end $f$;

create or replace function public.mod_take(name text, packs int, coins int, txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('admin');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  packs := greatest(0, coalesce(packs, 0)); coins := greatest(0, coalesce(coins, 0));
  if packs = 0 and coins = 0 then raise exception 'Rien à retirer.'; end if;
  update wallets set packs = greatest(0, wallets.packs - mod_take.packs), coins = greatest(0, wallets.coins - mod_take.coins) where user_id = t;
  perform _pd_log(t, 'take', concat_ws(' + ', case when packs > 0 then packs || ' paquets' end, case when coins > 0 then coins || ' pistons' end)
    || coalesce(' · ' || nullif(trim(txt), ''), ''));
end $f$;

create or replace function public.mod_rename(name text, newname text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name); old text;
begin
  perform _pd_need('full');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  newname := trim(coalesce(newname, ''));
  if newname !~ '^[A-Za-z0-9_.-]{3,20}$' then raise exception 'Nouveau pseudo : 3 à 20 caractères (lettres, chiffres, _ . -).'; end if;
  if exists (select 1 from profiles where lower(username) = lower(newname) and id <> t) then raise exception 'Ce pseudo est déjà pris.'; end if;
  select username into old from profiles where id = t;
  update profiles set username = newname where id = t;
  perform _pd_log(t, 'rename', old || ' → ' || newname);
  perform _pd_notif(t, 'Votre pseudo a été changé en « ' || newname || ' » par la modération.');
end $f$;

create or replace function public.mod_clear_img(name text, what text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('full');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if what = 'banner' then update profiles set banner_img = null where id = t;
  else update profiles set avatar_img = null, avatar_thumb = null where id = t; end if;
  perform _pd_log(t, 'img', case when what = 'banner' then 'bannière supprimée' else 'photo de profil supprimée' end);
  perform _pd_notif(t, case when what = 'banner' then 'Votre bannière' else 'Votre photo de profil' end || ' a été retirée par la modération.');
end $f$;

-- notification à un joueur
create or replace function public.mod_notify(name text, txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('full');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if length(trim(coalesce(txt, ''))) < 2 then raise exception 'Message vide.'; end if;
  perform _pd_notif(t, left(trim(txt), 300));
  perform _pd_log(t, 'notif', left(trim(txt), 300));
end $f$;

-- fiche d'un joueur : collection + historique + notes + appareils
create or replace function public.mod_inv(name text) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('chat');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  return jsonb_build_object(
    'inv', case when _pd_role() <> 'chat' then coalesce((select jsonb_agg(to_jsonb(i) - 'user_id') from inventory i where i.user_id = t), '[]'::jsonb) else '[]'::jsonb end,
    'coins', (select coins from wallets where user_id = t), 'packs', (select w.packs from wallets w where w.user_id = t),
    'banned', (select banned from profiles where id = t),
    'warns', (select count(*) from mod_warns where user_id = t),
    'since', (select created_at from auth.users where id = t),
    'hasimg', (select avatar_img is not null from profiles where id = t), 'hasban', (select banner_img is not null from profiles where id = t),
    'hist', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'k', l.kind, 't', l.txt, 'by', l.by_name) order by l.at desc)
                      from (select * from mod_log where target = t order by at desc limit 40) l), '[]'::jsonb),
    'wl', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'at', w.at, 't', w.txt, 'by', w.by_name) order by w.at desc) from mod_warns w where w.user_id = t), '[]'::jsonb),
    'notes', case when _pd_role() <> 'chat' then coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'at', n.at, 't', n.txt, 'by', n.by_name) order by n.at desc) from mod_notes n where n.target = t), '[]'::jsonb) else '[]'::jsonb end,
    'alts', (select coalesce(jsonb_agg(distinct p.username), '[]'::jsonb) from (
               select d2.user_id from devices d1 join devices d2 on d2.dev = d1.dev and d2.user_id <> t where d1.user_id = t
               union
               select u2.id from auth.users u1 join auth.users u2 on u2.raw_user_meta_data->>'device' = u1.raw_user_meta_data->>'device' and u2.id <> t
               where u1.id = t and coalesce(u1.raw_user_meta_data->>'device', '') <> '') a join profiles p on p.id = a.user_id));
end $f$;

-- ============ fréquentation détaillée ============
create table if not exists public.visits(user_id uuid not null, day date not null, n int not null default 1, last timestamptz not null default now(), primary key (user_id, day));
alter table public.visits enable row level security;
create table if not exists public.visits_h(user_id uuid not null, h timestamptz not null, primary key (user_id, h));
alter table public.visits_h enable row level security;
create table if not exists public.devices(user_id uuid not null, dev text not null, last timestamptz not null default now(), primary key (user_id, dev));
alter table public.devices enable row level security;
create index if not exists devices_dev on public.devices(dev);

drop function if exists public.log_visit();
create or replace function public.log_visit(dev text default null) returns void
language plpgsql security definer set search_path = public as $f$
declare d date := (now() at time zone 'Europe/Paris')::date;
begin
  if auth.uid() is null then return; end if;
  insert into visits(user_id, day) values (auth.uid(), d)
  on conflict (user_id, day) do update
    set n = visits.n + case when visits.last < now() - interval '30 minutes' then 1 else 0 end, last = now();
  insert into visits_h(user_id, h) values (auth.uid(), date_trunc('hour', now())) on conflict do nothing;
  if coalesce(log_visit.dev, '') <> '' then
    insert into devices(user_id, dev) values (auth.uid(), left(log_visit.dev, 64)) on conflict on constraint devices_pkey do update set last = now();
  end if;
end $f$;

-- ============ paquets ouverts + boost (branché sur _launch_count, appelé à chaque paquet) ============
create table if not exists public.pack_log(user_id uuid not null, day date not null, n int not null default 0, primary key (user_id, day));
alter table public.pack_log enable row level security;
create table if not exists public.pd_flags(k text primary key, v jsonb, at timestamptz default now());
alter table public.pd_flags enable row level security;

create or replace function public._pd_pack_hook(u uuid) returns void
language plpgsql security definer set search_path = public as $f$
declare b jsonb; c int;
begin
  insert into pack_log(user_id, day, n) values (u, (now() at time zone 'Europe/Paris')::date, 1)
  on conflict (user_id, day) do update set n = pack_log.n + 1;
  select v into b from pd_flags where k = 'boost';
  if b is null or coalesce((b->>'until')::timestamptz, now()) <= now() then return; end if;
  if b->>'kind' = 'coins' then
    update wallets set coins = coins + greatest(0, least(coalesce((b->>'amt')::int, 50), 1000)) where user_id = u;
  elsif b->>'kind' = 'leg' and random() * 100 < greatest(0, least(coalesce((b->>'amt')::int, 5), 50)) then
    select id into c from cards where rarity = 'L' order by random() limit 1;
    if c is not null then
      perform _give(u, c, false);
      perform _pd_notif(u, 'Boost Légendaire : une carte Légendaire bonus vient de rejoindre votre collection !');
    end if;
  end if;
end $f$;

create or replace function public._launch_count(u uuid, ids int[]) returns void language plpgsql security definer set search_path = public as $$
declare p int;
begin
  begin perform _pd_pack_hook(u); exception when others then null; end;
  perform _ny_rev(u);
  perform _xmas_ed(u, ids);
  begin perform _lg_add(u, ids); exception when others then null; end;
  begin perform _proto_try(u); exception when others then null; end;
  if not _launch_on() then return; end if;
  select coalesce(sum(case c.rarity when 'C' then 1 when 'PC' then 1 when 'R' then 2 when 'SR' then 3 when 'UR' then 5 else 10 end), 0) into p
    from unnest(ids) x(id) join cards c on c.id = x.id where c.id >= 4327;
  update inventory set ed1 = true where user_id = u and card_id = any(ids) and card_id >= 4327 and not ed1;
  insert into launch_stats(user_id, packs, eve, pts) values (u, 1, case when now() < '2026-11-30 23:00+00' then 1 else 0 end, p)
  on conflict (user_id) do update set packs = launch_stats.packs + 1, eve = launch_stats.eve + case when now() < '2026-11-30 23:00+00' then 1 else 0 end, pts = launch_stats.pts + p;
end $$;

create or replace function public.set_boost(kind text, hours int, amt int) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('admin');
  if coalesce(hours, 0) <= 0 then delete from pd_flags where k = 'boost'; perform _pd_log(null, 'boost', 'arrêté'); return; end if;
  if kind not in ('coins', 'leg') then raise exception 'Type de boost inconnu.'; end if;
  insert into pd_flags(k, v, at) values ('boost', jsonb_build_object('kind', kind, 'amt', amt, 'until', now() + make_interval(hours => least(hours, 168))), now())
  on conflict (k) do update set v = excluded.v, at = now();
  perform _pd_log(null, 'boost', kind || ' ' || amt || ' · ' || hours || ' h');
end $f$;

-- ============ statistiques ============
create table if not exists public.pro_daily(day date primary key, n int not null);
alter table public.pro_daily enable row level security;

create or replace function public.mod_stats() returns jsonb
language plpgsql security definer set search_path = public as $f$
declare d date := (now() at time zone 'Europe/Paris')::date; npro int;
begin
  perform _pd_need('full');
  select count(*) into npro from profiles where not coalesce(banned, false) and (coalesce(pro_permanent, false) or coalesce(pro_until > now(), false));
  insert into pro_daily(day, n) values (d, npro) on conflict (day) do update set n = excluded.n;
  return jsonb_build_object(
    'days', coalesce((select jsonb_agg(jsonb_build_object('d', g.day, 'u', coalesce(v.u, 0), 'c', coalesce(v.c, 0)) order by g.day)
              from generate_series(d - 29, d, interval '1 day') g(day)
              left join (select day, count(*) u, sum(n) c from visits where day > d - 30 group by day) v on v.day = g.day::date), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('h', x.h, 'u', x.u) order by x.h) from (
              select extract(hour from h at time zone 'Europe/Paris')::int h, count(*) u from visits_h where h > now() - interval '14 days' group by 1) x), '[]'::jsonb),
    'pk_d', (select coalesce(sum(n), 0) from pack_log where day = d),
    'pk_w', (select coalesce(sum(n), 0) from pack_log where day >= date_trunc('week', d)::date),
    'pk_m', (select coalesce(sum(n), 0) from pack_log where day >= date_trunc('month', d)::date),
    'pk_since', (select min(day) from pack_log),
    'pk_top', coalesce((select jsonb_agg(jsonb_build_object('u', p.username, 'n', l.n) order by l.n desc)
              from (select user_id, n from pack_log where day = d order by n desc limit 10) l join profiles p on p.id = l.user_id), '[]'::jsonb),
    'coins', (select coalesce(sum(coins), 0) from wallets w join profiles p on p.id = w.user_id and not coalesce(p.banned, false)),
    'coins_avg', (select coalesce(round(avg(coins)), 0) from wallets w join profiles p on p.id = w.user_id and not coalesce(p.banned, false)),
    'coins_top', coalesce((select jsonb_agg(jsonb_build_object('u', x.username, 'c', x.coins) order by x.coins desc) from (
              select p.username, w.coins from wallets w join profiles p on p.id = w.user_id and not coalesce(p.banned, false) order by w.coins desc limit 5) x), '[]'::jsonb),
    'pro', npro,
    'pro_hist', coalesce((select jsonb_agg(jsonb_build_object('d', day, 'n', n) order by day) from (select * from pro_daily order by day desc limit 30) z), '[]'::jsonb));
end $f$;

-- ============ surveillance ============
create or replace function public.mod_watch() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('full');
  return jsonb_build_object(
    -- même appareil, plusieurs comptes
    'multi', coalesce((select jsonb_agg(jsonb_build_object('n', x.n, 'users', x.users) order by x.n desc) from (
       select count(distinct a.user_id) n, jsonb_agg(distinct p.username) users from (
         select user_id, dev from devices
         union select id, raw_user_meta_data->>'device' from auth.users where coalesce(raw_user_meta_data->>'device', '') <> '') a
       join profiles p on p.id = a.user_id group by a.dev having count(distinct a.user_id) > 1 order by 1 desc limit 30) x), '[]'::jsonb),
    -- enchères : un joueur qui enchérit très souvent sur le même vendeur
    'bids', coalesce((select jsonb_agg(jsonb_build_object('b', pb.username, 's', ps.username, 'n', x.n, 'tot', x.tot) order by x.n desc) from (
       select b.bidder_id, l.seller_id, count(distinct l.id) n,
              (select count(distinct b2.listing_id) from bids b2 where b2.bidder_id = b.bidder_id) tot
       from bids b join listings l on l.id = b.listing_id where b.bidder_id <> l.seller_id
       group by b.bidder_id, l.seller_id having count(distinct l.id) >= 3 order by 3 desc limit 20) x
       join profiles pb on pb.id = x.bidder_id join profiles ps on ps.id = x.seller_id), '[]'::jsonb),
    -- cartes numérotées
    'numbered', coalesce((select jsonb_agg(jsonb_build_object('c', n.card_id, 's', n.serial, 'u', p.username) order by n.card_id, n.serial)
       from numbered n join profiles p on p.id = n.user_id), '[]'::jsonb));
end $f$;

create or replace function public.mod_code_users(k text) returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('admin');
  return coalesce((select jsonb_agg(jsonb_build_object('u', p.username, 'at', c.at) order by c.at desc)
    from cheat_uses c join profiles p on p.id = c.user_id where c.code = k), '[]'::jsonb);
end $f$;

-- ============ annonces ============
create or replace function public.mod_notify_all(txt text) returns int
language plpgsql security definer set search_path = public as $f$
declare r record; n int := 0;
begin
  perform _pd_need('admin');
  if length(trim(coalesce(txt, ''))) < 3 then raise exception 'Message trop court.'; end if;
  for r in select id from profiles where not coalesce(banned, false) loop perform _pd_notif(r.id, left(trim(txt), 300)); n := n + 1; end loop;
  perform _pd_log(null, 'notif_all', left(trim(txt), 300));
  return n;
end $f$;

create or replace function public.mod_gift_all(packs int, coins int, txt text) returns int
language plpgsql security definer set search_path = public as $f$
declare r record; n int := 0; m text;
begin
  perform _pd_need('admin');
  packs := greatest(0, least(coalesce(packs, 0), 20)); coins := greatest(0, least(coalesce(coins, 0), 20000));
  if packs = 0 and coins = 0 then raise exception 'Rien à donner.'; end if;
  m := 'Cadeau pour tout le monde : ' || concat_ws(' + ', case when packs > 0 then packs || ' paquet' || case when packs > 1 then 's' else '' end end,
       case when coins > 0 then coins || ' pistons' end) || ' !' || coalesce(' ' || nullif(trim(txt), ''), '');
  update wallets w set packs = w.packs + mod_gift_all.packs, coins = w.coins + mod_gift_all.coins
    from profiles p where p.id = w.user_id and not coalesce(p.banned, false);
  for r in select id from profiles where not coalesce(banned, false) loop perform _pd_notif(r.id, left(m, 300)); n := n + 1; end loop;
  perform _pd_log(null, 'gift_all', m);
  return n;
end $f$;

create or replace function public.set_banner(txt text, hours int) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('admin');
  if length(trim(coalesce(txt, ''))) = 0 or coalesce(hours, 0) <= 0 then delete from pd_flags where k = 'banner'; return; end if;
  insert into pd_flags(k, v, at) values ('banner', jsonb_build_object('txt', left(trim(txt), 160), 'id', extract(epoch from now())::bigint, 'until', now() + make_interval(hours => least(hours, 720))), now())
  on conflict (k) do update set v = excluded.v, at = now();
  perform _pd_log(null, 'banner', left(trim(txt), 160));
end $f$;

-- drapeaux publics : maintenance, bandeau, boost, chat
create or replace function public.get_flags() returns jsonb
language sql stable security definer set search_path = public as $f$
  select jsonb_build_object(
    'maint', coalesce((select v from pd_flags where k = 'maint'), '{"on":false}'::jsonb),
    'banner', (select v from pd_flags where k = 'banner' and (v->>'until')::timestamptz > now()),
    'boost', (select v from pd_flags where k = 'boost' and (v->>'until')::timestamptz > now()))
$f$;

-- ============ équipe : niveaux de modérateurs ============
create or replace function public.mod_team() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('full');
  return coalesce((select jsonb_agg(jsonb_build_object('u', p.username, 'lvl', case when coalesce((to_jsonb(p)->>'is_admin')::boolean, false) then 'admin' else coalesce(l.lvl, 'full') end,
      'acts', (select count(*) from mod_log g where g.by_id = p.id and g.at > now() - interval '30 days')) order by p.username)
    from profiles p left join mod_levels l on l.user_id = p.id
    where exists (select 1 from jsonb_each_text(to_jsonb(p)) e where (e.key ilike '%admin%' or e.key ilike '%mod%') and e.value = 'true')), '[]'::jsonb);
end $f$;

create or replace function public.mod_set_level(name text, lvl text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('admin');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if lvl not in ('chat', 'full') then raise exception 'Niveau inconnu.'; end if;
  insert into mod_levels(user_id, lvl) values (t, lvl) on conflict (user_id) do update set lvl = excluded.lvl;
  perform _pd_log(t, 'level', case when lvl = 'chat' then 'modérateur du chat' else 'modérateur complet' end);
end $f$;

create or replace function public.my_mod_level() returns text
language sql stable security definer set search_path = public as $f$ select _pd_role() $f$;

-- ============ chat en jeu ============
create table if not exists public.gchat(id bigserial primary key, user_id uuid not null, txt text not null, at timestamptz not null default now(), deleted boolean not null default false);
alter table public.gchat enable row level security;
create index if not exists gchat_at on public.gchat(id desc);

create or replace function public._gchat_clean(x text) returns text
language plpgsql stable security definer set search_path = public as $f$
declare w text;
begin
  for w in select jsonb_array_elements_text(coalesce((select v from pd_flags where k = 'badwords'), '[]'::jsonb)) loop
    if length(trim(w)) > 0 then x := regexp_replace(x, '\m' || regexp_replace(trim(w), '([.*+?^${}()|\[\]\\])', '\\\1', 'g') || '\M', repeat('*', length(trim(w))), 'gi'); end if;
  end loop;
  return x;
end $f$;

create or replace function public.gchat_get(after bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare cs jsonb := coalesce((select v from pd_flags where k = 'chat'), '{}'::jsonb);
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  return jsonb_build_object(
    'closed', coalesce((cs->>'closed')::boolean, false), 'pin', cs->>'pin',
    'msgs', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'u', p.username, 't', m.txt, 'at', m.at,
                'ai', case when p.avatar_img is not null then p.avatar_thumb end, 'ac', p.avatar_card,
                'pro', coalesce(p.pro_permanent, false) or coalesce(p.pro_until > now(), false),
                'mod', exists (select 1 from jsonb_each_text(to_jsonb(p)) e where (e.key ilike '%admin%' or e.key ilike '%mod%') and e.value = 'true')) order by m.id)
              from (select * from gchat where id > coalesce(after, 0) and not deleted order by id desc limit 60) m join profiles p on p.id = m.user_id), '[]'::jsonb),
    'del', coalesce((select jsonb_agg(id) from gchat where deleted and at > now() - interval '1 day'), '[]'::jsonb));
end $f$;

create or replace function public.gchat_send(txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare cs jsonb := coalesce((select v from pd_flags where k = 'chat'), '{}'::jsonb); r text := _pd_role();
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if coalesce((select banned from profiles where id = auth.uid()), false) then raise exception 'Compte suspendu.'; end if;
  if coalesce((cs->>'closed')::boolean, false) and r = '' then raise exception 'Le chat est fermé pour le moment.'; end if;
  txt := trim(coalesce(txt, ''));
  if length(txt) = 0 then return; end if;
  if length(txt) > 300 then raise exception 'Message trop long (300 caractères maximum).'; end if;
  if r = '' and exists (select 1 from gchat where user_id = auth.uid() and at > now() - interval '3 seconds') then raise exception 'Doucement ! Attendez quelques secondes.'; end if;
  insert into gchat(user_id, txt) values (auth.uid(), _gchat_clean(txt));
end $f$;

create or replace function public.gchat_del(id_ bigint) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid; x text;
begin
  perform _pd_need('chat');
  update gchat set deleted = true where id = id_ returning user_id, txt into t, x;
  if t is not null then perform _pd_log(t, 'chat_del', left(x, 200)); end if;
end $f$;

create or replace function public.set_chat(closed boolean, pin text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  insert into pd_flags(k, v, at) values ('chat', jsonb_build_object('closed', coalesce(closed, false), 'pin', nullif(left(trim(coalesce(pin, '')), 200), '')), now())
  on conflict (k) do update set v = excluded.v, at = now();
  perform _pd_log(null, 'chat', case when closed then 'chat fermé' else 'chat ouvert' end || coalesce(' · épinglé : ' || nullif(trim(pin), ''), ''));
end $f$;

create or replace function public.set_badwords(words text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  insert into pd_flags(k, v, at) values ('badwords', coalesce((select jsonb_agg(distinct lower(trim(w))) from unnest(string_to_array(coalesce(words, ''), ',')) w where length(trim(w)) > 1), '[]'::jsonb), now())
  on conflict (k) do update set v = excluded.v, at = now();
end $f$;

create or replace function public.get_chat_cfg() returns jsonb
language plpgsql stable security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  return jsonb_build_object('chat', coalesce((select v from pd_flags where k = 'chat'), '{}'::jsonb), 'badwords', coalesce((select v from pd_flags where k = 'badwords'), '[]'::jsonb));
end $f$;

-- ============ droits ============
revoke all on function public._pd_role(), public._pd_need(text), public._pd_uid(text), public._pd_log(uuid,text,text), public._pd_notif(uuid,text),
  public._pd_pack_hook(uuid), public._launch_count(uuid,int[]), public._gchat_clean(text) from public, anon, authenticated;
do $g$ declare f text; begin
  foreach f in array array['mod_note(text,text)','mod_note_del(bigint)','mod_warn(text,text)','mod_unwarn(bigint)','mod_ban_reason(text,text)','get_my_ban()',
    'mod_give(text,int,int)','mod_take(text,int,int,text)','mod_rename(text,text)','mod_clear_img(text,text)','mod_notify(text,text)','mod_inv(text)',
    'log_visit(text)','set_boost(text,int,int)','mod_stats()','mod_watch()','mod_code_users(text)','mod_notify_all(text)','mod_gift_all(int,int,text)',
    'set_banner(text,int)','mod_team()','mod_set_level(text,text)','my_mod_level()','gchat_get(bigint)','gchat_send(text)','gchat_del(bigint)',
    'set_chat(boolean,text)','set_badwords(text)','get_chat_cfg()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $g$;
grant execute on function public.get_flags() to anon, authenticated;
