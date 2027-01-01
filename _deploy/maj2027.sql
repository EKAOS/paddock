-- Mise à jour de janvier 2027 : statut, départements, sondages, défis, ticket du jour, boutique de style, cagnotte, variantes de cartes, séries d'évolution, événements datés

-- 45. Statut « je cherche »
create table if not exists public.player_status(user_id uuid primary key, txt text not null, at timestamptz not null default now());
alter table public.player_status enable row level security;
create or replace function public.set_status(t text) returns text language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); v text := left(btrim(coalesce(t, '')), 80);
begin
  if u is null then raise exception 'Connecte-toi.'; end if;
  if v = '' then delete from player_status where user_id = u; return null; end if;
  insert into player_status(user_id, txt) values (u, v) on conflict (user_id) do update set txt = excluded.txt, at = now();
  return v;
end $f$;
create or replace function public.get_status(name text) returns text language sql stable security definer set search_path = public as $f$
  select s.txt from player_status s join profiles p on p.id = s.user_id where p.username = name $f$;

-- 97. Classement des départements (plaque)
create or replace function public.dept_ranking() returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare r jsonb;
begin
  with x as (
    select d, count(*) pilotes, sum(u) voitures from (
      select get_plate_dep(p.username) d, (select count(*) from inventory i where i.user_id = p.id and i.n > 0) u from profiles p where coalesce(p.xp, 0) > 0
    ) y where d is not null and d <> '' group by d)
  select coalesce(jsonb_agg(jsonb_build_object('d', d, 'p', pilotes, 'v', voitures) order by voitures desc), '[]'::jsonb) into r from x;
  return r;
end $f$;

-- 41. Sondages d'écurie
create table if not exists public.guild_polls(id bigserial primary key, guild_id bigint not null, by_user uuid not null, q text not null, opts text[] not null, at timestamptz not null default now(), ends timestamptz not null);
create table if not exists public.guild_poll_votes(poll_id bigint not null, user_id uuid not null, opt int not null, primary key (poll_id, user_id));
alter table public.guild_polls enable row level security;
alter table public.guild_poll_votes enable row level security;
create or replace function public.gpoll_create(q text, opts text[]) returns void language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine(); o text[]; nm text;
begin
  if g is null then raise exception 'Tu n''es pas dans une écurie.'; end if;
  select array_agg(left(btrim(x), 40)) into o from unnest(opts) x where btrim(x) <> '';
  if length(btrim(coalesce(q, ''))) < 3 then raise exception 'Écris une question.'; end if;
  if coalesce(array_length(o, 1), 0) < 2 or array_length(o, 1) > 4 then raise exception 'Mets entre 2 et 4 réponses.'; end if;
  if (select count(*) from guild_polls where guild_id = g and ends > now()) >= 3 then raise exception 'Déjà 3 sondages en cours dans l''écurie.'; end if;
  insert into guild_polls(guild_id, by_user, q, opts, ends) values (g, _uid(), left(btrim(q), 120), o, now() + interval '48 hours');
  select username into nm from profiles where id = _uid();
  perform _glog(g, 'poll', coalesce(nm, '?') || ' a lancé un sondage');
end $f$;
create or replace function public.gpoll_vote(pid bigint, o int) returns void language plpgsql security definer set search_path = public as $f$
declare p guild_polls;
begin
  select * into p from guild_polls where id = pid;
  if p.id is null or p.guild_id is distinct from _gmine() then raise exception 'Sondage introuvable.'; end if;
  if p.ends <= now() then raise exception 'Ce sondage est terminé.'; end if;
  if o < 0 or o >= array_length(p.opts, 1) then raise exception 'Réponse invalide.'; end if;
  insert into guild_poll_votes(poll_id, user_id, opt) values (pid, _uid(), o) on conflict (poll_id, user_id) do update set opt = excluded.opt;
end $f$;
create or replace function public.gpoll_list() returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'q', p.q, 'opts', to_jsonb(p.opts), 'ends', p.ends, 'on', p.ends > now(),
    'by', (select username from profiles where id = p.by_user),
    'n', (select coalesce(jsonb_agg(c order by i), '[]'::jsonb) from (select i, (select count(*) from guild_poll_votes v where v.poll_id = p.id and v.opt = i - 1) c from generate_subscripts(p.opts, 1) i) z),
    'mine', (select opt from guild_poll_votes v where v.poll_id = p.id and v.user_id = _uid())) order by p.id desc), '[]'::jsonb)
  from guild_polls p where p.guild_id = _gmine() and p.ends > now() - interval '3 days' $f$;

-- 47. Tableau des défis entre écuries
create or replace function public.guild_duels_board() returns jsonb language plpgsql security definer set search_path = public as $f$
begin
  perform _gduel_settle();
  return coalesce((select jsonb_agg(x order by (x->>'k')::int, (x->>'id')::bigint desc) from (
    select jsonb_build_object('id', d.id, 'status', d.status, 'k', case d.status when 'on' then 0 when 'pending' then 1 else 2 end,
      'a', (select name from guilds where id = d.a), 'b', (select name from guilds where id = d.b),
      'ga', case when d.status = 'on' then _gxp(d.a) - d.a_xp0 else d.a_gain end,
      'gb', case when d.status = 'on' then _gxp(d.b) - d.b_xp0 else d.b_gain end,
      'ends', d.ends, 'w', (select name from guilds where id = d.winner)) x
    from guild_duels d where d.status in ('on', 'pending') or (d.status = 'done' and d.ends > now() - interval '14 days') order by d.id desc limit 30) t), '[]'::jsonb);
end $f$;

-- 51. Ticket à gratter du jour (gratuit)
create table if not exists public.daily_scratch(user_id uuid not null, day date not null, reward jsonb not null, primary key (user_id, day));
alter table public.daily_scratch enable row level security;
create or replace function public.scratch_state() returns jsonb language sql stable security definer set search_path = public as $f$
  select jsonb_build_object('done', exists (select 1 from daily_scratch where user_id = _uid() and day = (now() at time zone 'Europe/Paris')::date)) $f$;
create or replace function public.scratch_daily() returns jsonb language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); d date := (now() at time zone 'Europe/Paris')::date; x float := random(); r jsonb;
begin
  if u is null then raise exception 'Connecte-toi.'; end if;
  if exists (select 1 from daily_scratch where user_id = u and day = d) then raise exception 'Ticket déjà gratté aujourd''hui. Reviens demain !'; end if;
  r := case when x < 0.50 then '{"coins":10}' when x < 0.75 then '{"coins":25}' when x < 0.88 then '{"packs":1}' when x < 0.95 then '{"coins":50}' when x < 0.99 then '{"packs":3}' else '{"coins":250}' end::jsonb;
  insert into daily_scratch(user_id, day, reward) values (u, d, r);
  update wallets set coins = coins + coalesce((r->>'coins')::int, 0), packs = packs + coalesce((r->>'packs')::int, 0) where user_id = u;
  return r;
end $f$;

-- 54. Boutique de style (titres et cadres achetés avec des pistons)
create table if not exists public.style_owned(user_id uuid not null, item text not null, at timestamptz not null default now(), primary key (user_id, item));
create table if not exists public.style_equip(user_id uuid primary key, title text, frame text);
alter table public.style_owned enable row level security;
alter table public.style_equip enable row level security;
create or replace function public._style_price(k text) returns int language sql immutable as $f$
  select case k when 't-nuit' then 500 when 't-drift' then 800 when 't-fou' then 1200 when 't-vitesse' then 1500 when 't-legende' then 3000
    when 'f-neon' then 600 when 'f-carbone' then 900 when 'f-orrose' then 1500 when 'f-arc' then 2500 else null end $f$;
create or replace function public.style_buy(k text) returns jsonb language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); p int := _style_price(k); c bigint;
begin
  if u is null then raise exception 'Connecte-toi.'; end if;
  if p is null then raise exception 'Article introuvable.'; end if;
  if exists (select 1 from style_owned where user_id = u and item = k) then raise exception 'Tu l''as déjà.'; end if;
  select coins into c from wallets where user_id = u for update;
  if coalesce(c, 0) < p then raise exception 'Pas assez de pistons.'; end if;
  update wallets set coins = coins - p where user_id = u;
  insert into style_owned(user_id, item) values (u, k);
  return jsonb_build_object('coins', c - p);
end $f$;
create or replace function public.style_set(k text, slot text) returns void language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid();
begin
  if k is not null and k <> '' and not exists (select 1 from style_owned where user_id = u and item = k) then raise exception 'Tu ne l''as pas encore.'; end if;
  insert into style_equip(user_id) values (u) on conflict (user_id) do nothing;
  if slot = 'title' then update style_equip set title = nullif(k, '') where user_id = u;
  elsif slot = 'frame' then update style_equip set frame = nullif(k, '') where user_id = u; end if;
end $f$;
create or replace function public.style_mine() returns jsonb language sql stable security definer set search_path = public as $f$
  select jsonb_build_object('owned', coalesce((select jsonb_agg(item) from style_owned where user_id = _uid()), '[]'::jsonb),
    'title', (select title from style_equip where user_id = _uid()), 'frame', (select frame from style_equip where user_id = _uid())) $f$;
create or replace function public.style_of(name text) returns jsonb language sql stable security definer set search_path = public as $f$
  select jsonb_build_object('title', e.title, 'frame', e.frame) from style_equip e join profiles p on p.id = e.user_id where p.username = name $f$;

-- 58. Cagnotte d'écurie : un paquet pour chaque pilote
create or replace function public.guild_chest_packs() returns int language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine(); n int; cost int; c bigint; nm text;
begin
  if g is null or not _gstaff(g) then raise exception 'Réservé au chef et aux capitaines.'; end if;
  select count(*) into n from profiles where guild_id = g;
  cost := n * 100;
  select coins into c from guild_chest where guild_id = g for update;
  if coalesce(c, 0) < cost then raise exception 'Il faut % pistons dans le coffre (100 par pilote).', cost; end if;
  update guild_chest set coins = coins - cost where guild_id = g;
  update wallets set packs = packs + 1 where user_id in (select id from profiles where guild_id = g);
  select username into nm from profiles where id = _uid();
  perform _glog(g, 'chest', coalesce(nm, '?') || ' a offert un paquet à chaque pilote avec le coffre (' || cost || ' pistons)');
  begin perform _notify(p.id, '🎁 Ton écurie t''offre un paquet avec la cagnotte !') from profiles p where p.guild_id = g; exception when others then null; end;
  return n;
end $f$;

-- 21, 22, 24. Variantes de cartes (animée, arc-en-ciel, pluie, neige), tirées à chaque nouvelle carte reçue
create table if not exists public.card_variants(user_id uuid not null, card_id int not null, kind text not null, at timestamptz not null default now(), primary key (user_id, card_id, kind));
alter table public.card_variants enable row level security;
create or replace function public._card_variant_roll() returns trigger language plpgsql security definer set search_path = public as $f$
declare k int := least(coalesce(new.n, 0) - coalesce(case when tg_op = 'UPDATE' then old.n end, 0), 20); x float; v text;
begin
  if coalesce(new.n, 0) <= 0 then delete from card_variants where user_id = new.user_id and card_id = new.card_id; return new; end if;
  for i in 1..greatest(k, 0) loop
    x := random();
    v := case when x < 0.0025 then 'arc' when x < 0.0065 then 'anim' when x < 0.0115 then 'pluie' when x < 0.0165 then 'neige' else null end;
    if v is not null then insert into card_variants(user_id, card_id, kind) values (new.user_id, new.card_id, v) on conflict do nothing; end if;
  end loop;
  return new;
end $f$;
drop trigger if exists card_variant_roll on public.inventory;
create trigger card_variant_roll after insert or update of n on public.inventory for each row execute function public._card_variant_roll();
create or replace function public.my_variants() returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_object_agg(card_id, kinds), '{}'::jsonb) from (select card_id, jsonb_agg(kind) kinds from card_variants where user_id = _uid() group by card_id) t $f$;

-- 25. Séries d'évolution
create table if not exists public.evo_claims(user_id uuid not null, sk text not null, at timestamptz not null default now(), primary key (user_id, sk));
alter table public.evo_claims enable row level security;
create or replace function public._evo_def(sk text) returns jsonb language sql immutable as $f$
  select case sk
    when 'evo-mx5' then '{"p":5,"ids":[452,3524,3525,3526,3527]}'
    when 'evo-z' then '{"p":6,"ids":[428,3508,3509,3183,437,1620,3511]}'
    when 'evo-supra' then '{"p":5,"ids":[3487,3177,415,416]}'
    when 'evo-sti' then '{"p":5,"ids":[3556,463,3557,3558]}'
    when 'evo-clio' then '{"p":5,"ids":[4,1434,1635,1947,7]}'
    when 'evo-20x' then '{"p":7,"ids":[840,841,35,36,40,44,46,1929,47]}'
    when 'evo-vette' then '{"p":7,"ids":[491,492,3945,1258,1352,3948,1758,493]}'
    when 'evo-cox' then '{"p":4,"ids":[91,105,1997]}'
    when 'evo-500' then '{"p":4,"ids":[794,239,240]}'
    else null end::jsonb $f$;
create or replace function public.claim_evo_series(sk text) returns int language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); d jsonb := _evo_def(sk); miss int;
begin
  if u is null then raise exception 'Connecte-toi.'; end if;
  if d is null then raise exception 'Série introuvable.'; end if;
  if exists (select 1 from evo_claims where user_id = u and evo_claims.sk = claim_evo_series.sk) then raise exception 'Série déjà récupérée.'; end if;
  select count(*) into miss from jsonb_array_elements_text(d->'ids') x where not exists (select 1 from inventory i where i.user_id = u and i.card_id = x::int and i.n > 0);
  if miss > 0 then raise exception 'Il te manque % voiture(s) de la série.', miss; end if;
  insert into evo_claims(user_id, sk) values (u, claim_evo_series.sk);
  update wallets set packs = packs + (d->>'p')::int where user_id = u;
  return (d->>'p')::int;
end $f$;
create or replace function public.my_evo_claims() returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(sk), '[]'::jsonb) from evo_claims where user_id = _uid() $f$;

-- 61 à 69. Événements datés (un objet caché à trouver) + 80. trophée de participation
create table if not exists public.dated_claims(user_id uuid not null, ev text not null, at timestamptz not null default now(), primary key (user_id, ev));
alter table public.dated_claims enable row level security;
create or replace function public.claim_dated_event(ev text) returns jsonb language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); d date := (now() at time zone 'Europe/Paris')::date; p int;
begin
  if u is null then raise exception 'Connecte-toi.'; end if;
  p := case
    when ev = 'epiphanie-2027' and d = date '2027-01-06' then 3
    when ev = 'chandeleur-2027' and d = date '2027-02-02' then 3
    when ev = 'avril-2027' and d = date '2027-04-01' then 3
    when ev = 'peres-2027' and d = date '2027-06-20' then 3
    when ev = 'tdf-' || to_char(d, 'YYYY-MM-DD') and d between date '2027-07-03' and date '2027-07-25' then 1
    when ev = 'rentree-2027' and d between date '2027-09-01' and date '2027-09-03' then 3
    when ev = 'sansvoiture-2027' and d = date '2027-09-22' then 3
    else null end;
  if p is null then raise exception 'Cet événement n''est pas en cours.'; end if;
  if exists (select 1 from dated_claims where user_id = u and dated_claims.ev = claim_dated_event.ev) then raise exception 'Déjà trouvé !'; end if;
  insert into dated_claims(user_id, ev) values (u, claim_dated_event.ev);
  update wallets set packs = packs + p where user_id = u;
  return jsonb_build_object('packs', p, 'count', (select count(*) from dated_claims where user_id = u));
end $f$;
create or replace function public.my_dated_events() returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(ev), '[]'::jsonb) from dated_claims where user_id = _uid() $f$;
create or replace function public.dated_event_count(name text) returns int language sql stable security definer set search_path = public as $f$
  select count(*)::int from dated_claims e join profiles p on p.id = e.user_id where p.username = name $f$;

revoke all on function public.set_status(text), public.get_status(text), public.dept_ranking(), public.gpoll_create(text, text[]), public.gpoll_vote(bigint, int), public.gpoll_list(), public.guild_duels_board(), public.scratch_state(), public.scratch_daily(), public._style_price(text), public.style_buy(text), public.style_set(text, text), public.style_mine(), public.style_of(text), public.guild_chest_packs(), public.my_variants(), public._evo_def(text), public.claim_evo_series(text), public.my_evo_claims(), public.claim_dated_event(text), public.my_dated_events(), public.dated_event_count(text) from public, anon;
grant execute on function public.set_status(text), public.get_status(text), public.dept_ranking(), public.gpoll_create(text, text[]), public.gpoll_vote(bigint, int), public.gpoll_list(), public.guild_duels_board(), public.scratch_state(), public.scratch_daily(), public.style_buy(text), public.style_set(text, text), public.style_mine(), public.style_of(text), public.guild_chest_packs(), public.my_variants(), public.claim_evo_series(text), public.my_evo_claims(), public.claim_dated_event(text), public.my_dated_events(), public.dated_event_count(text) to authenticated;
notify pgrst, 'reload schema';
