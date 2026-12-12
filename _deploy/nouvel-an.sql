-- =====================================================================
--  Paddock — Nouvel An 2027
--  Réveillon doublé (31/12 23 h → 1/1 1 h, heure de Paris), cadeau du Nouvel An (27 paquets,
--  + une légendaire numérotée « Édition 2027 » le 1er janvier), champions 2026.
-- =====================================================================
create table if not exists public.ny_2027 (
  user_id uuid primary key references auth.users(id) on delete cascade,
  gift boolean not null default false, gift_at timestamptz,
  card int, num int, rev int not null default 0
);
alter table public.ny_2027 enable row level security;

create table if not exists public.year_champs (
  year int not null, cat text not null, rank int not null, user_id uuid not null references auth.users(id) on delete cascade, val int not null,
  primary key (year, cat, rank)
);
alter table public.year_champs enable row level security;

-- réveillon : chaque paquet normal ou Pro ouvert en rend un (30 au maximum)
create or replace function public._ny_rev(u uuid) returns void language plpgsql security definer set search_path = public as $$
declare r int;
begin
  if now() < '2026-12-31 22:00+00' or now() >= '2027-01-01 00:00+00' then return; end if;
  insert into ny_2027(user_id) values (u) on conflict do nothing;
  update ny_2027 set rev = rev + 1 where user_id = u and rev < 30 returning rev into r;
  if found then update wallets set packs = packs + 1 where user_id = u; end if;
end $$;

-- appelée par open_pack pour chaque paquet normal ou Pro (reprise de la version Série 02 + réveillon)
create or replace function public._launch_count(u uuid, ids int[]) returns void language plpgsql security definer set search_path = public as $$
declare p int;
begin
  perform _ny_rev(u);
  if not _launch_on() then return; end if;
  select coalesce(sum(case c.rarity when 'C' then 1 when 'PC' then 1 when 'R' then 2 when 'SR' then 3 when 'UR' then 5 else 10 end), 0) into p
    from unnest(ids) x(id) join cards c on c.id = x.id where c.id >= 4327;
  update inventory set ed1 = true where user_id = u and card_id = any(ids) and card_id >= 4327 and not ed1;
  insert into launch_stats(user_id, packs, eve, pts) values (u, 1, case when now() < '2026-11-30 23:00+00' then 1 else 0 end, p)
  on conflict (user_id) do update set packs = launch_stats.packs + 1, eve = launch_stats.eve + case when now() < '2026-11-30 23:00+00' then 1 else 0 end, pts = launch_stats.pts + p;
end $$;

create or replace function public.get_ny_state() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('gift', gift, 'card', card, 'num', num, 'rev', rev) from ny_2027 where user_id = _uid()), '{}'::jsonb);
$$;

create or replace function public.claim_ny_gift() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); c int; k int; p int;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  if now() < '2026-12-31 23:00+00' or now() >= '2027-01-03 23:00+00' then raise exception 'Le cadeau du Nouvel An est disponible du 1er au 3 janvier.'; end if;
  insert into ny_2027(user_id) values (u) on conflict do nothing;
  update ny_2027 set gift = true, gift_at = now() where user_id = u and not gift;
  if not found then raise exception 'Cadeau du Nouvel An déjà récupéré.'; end if;
  update wallets set packs = packs + 27 where user_id = u returning packs into p;
  -- le 1er janvier seulement : une légendaire numérotée « Édition 2027 »
  if now() < '2027-01-01 23:00+00' then
    perform pg_advisory_xact_lock(2027);
    select id into c from cards where rarity = 'L' order by random() limit 1;
    select coalesce(max(num), 0) + 1 into k from ny_2027;
    perform _give(u, c, false);
    update ny_2027 set card = c, num = k where user_id = u;
  end if;
  return get_ny_state() || jsonb_build_object('packs', p);
end $$;

-- champions 2026 : collection (voitures uniques), légendaires, Série 02 — calculés à minuit le 1er janvier
create or replace function public._ny_champs() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if exists (select 1 from year_champs where year = 2026) then return 0; end if;
  insert into year_champs(year, cat, rank, user_id, val)
  select 2026, 'collection', row_number() over (order by v desc, user_id), user_id, v from (
    select i.user_id, count(*)::int v from inventory i join profiles p on p.id = i.user_id and not p.banned where i.n > 0 group by i.user_id order by v desc limit 3) a;
  insert into year_champs(year, cat, rank, user_id, val)
  select 2026, 'legend', row_number() over (order by v desc, user_id), user_id, v from (
    select i.user_id, count(*)::int v from inventory i join cards c on c.id = i.card_id and c.rarity = 'L' join profiles p on p.id = i.user_id and not p.banned where i.n > 0 group by i.user_id order by v desc limit 3) a;
  insert into year_champs(year, cat, rank, user_id, val)
  select 2026, 's02', row_number() over (order by v desc, user_id), user_id, v from (
    select i.user_id, count(*)::int v from inventory i join profiles p on p.id = i.user_id and not p.banned where i.n > 0 and i.card_id >= 4327 group by i.user_id order by v desc limit 3) a;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.get_year_champs() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('cat', y.cat, 'rank', y.rank, 'n', p.username, 'val', y.val) order by y.cat, y.rank), '[]'::jsonb)
  from year_champs y join profiles p on p.id = y.user_id where y.year = 2026;
$$;

revoke all on function public._ny_rev(uuid), public._ny_champs() from public, anon, authenticated;
revoke all on function public.get_ny_state(), public.claim_ny_gift(), public.get_year_champs() from public, anon;
grant execute on function public.get_ny_state(), public.claim_ny_gift(), public.get_year_champs() to authenticated;

-- calcul des champions le 1er janvier 2027 à minuit (heure de Paris)
select cron.unschedule(jobid) from cron.job where jobname = 'paddock-champions-2026';
select cron.schedule('paddock-champions-2026', '0 23 31 12 *', 'select public._ny_champs()');
