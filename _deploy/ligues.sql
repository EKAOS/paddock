-- =====================================================================
--  Paddock — Ligues mensuelles (Bronze, Argent, Or, Diamant)
--  Points : chaque paquet ouvert rapporte 1 point + les points des cartes tirées
--           (commune/peu commune 1, rare 2, super rare 3, ultra rare 5, légendaire 10),
--           plus l'activité du jour, plafonnée : connexion 5, Autodle réussi 15, roue 3,
--           cadeau à un ami 5, défi d'ouverture 5 (3 par jour), bataille gagnée 8 (5 par jour).
--  Fin du mois : le premier quart de chaque ligue (avec au moins 1 point) monte, le dernier quart
--  (et ceux à 0 point) descend. Récompense à récupérer selon la ligue et la place.
-- =====================================================================
create table if not exists public.lg_month (
  m date not null, user_id uuid not null references auth.users(id) on delete cascade,
  tier int not null default 1, pts int not null default 0, claimed bool not null default false,
  primary key (m, user_id)
);
alter table public.lg_month enable row level security;
create index if not exists lg_month_m_tier on public.lg_month(m, tier, pts desc);

create or replace function public._lg_m() returns date language sql stable as $$ select date_trunc('month', now() at time zone 'Europe/Paris')::date $$;

-- résultat d'un joueur sur un mois : place et nombre de joueurs dans sa ligue
create or replace function public._lg_rank(mm date, u uuid) returns table(tier int, pts int, rk int, n int) language sql stable security definer set search_path = public as $$
  with me as (select * from lg_month where m = mm and user_id = u)
  select me.tier, me.pts,
    (select count(*) + 1 from lg_month o where o.m = mm and o.tier = me.tier and (o.pts > me.pts or (o.pts = me.pts and o.user_id < me.user_id)))::int,
    (select count(*) from lg_month o where o.m = mm and o.tier = me.tier)::int
  from me;
$$;

create or replace function public._lg_row(u uuid) returns lg_month language plpgsql security definer set search_path = public as $$
declare r lg_month; mm date := _lg_m(); pv record; t int := 1;
begin
  select * into r from lg_month where m = mm and user_id = u;
  if found then return r; end if;
  select * into pv from _lg_rank((mm - interval '1 month')::date, u);
  if pv.tier is not null then
    t := pv.tier;
    if pv.pts > 0 and pv.rk <= greatest(1, ceil(pv.n * 0.25)) and pv.n >= 2 then t := least(4, t + 1);
    elsif t > 1 and (pv.pts = 0 or (pv.n >= 4 and pv.rk > pv.n - floor(pv.n * 0.25))) then t := t - 1; end if;
  end if;
  insert into lg_month(m, user_id, tier) values (mm, u, t) on conflict do nothing;
  select * into r from lg_month where m = mm and user_id = u;
  return r;
end $$;

create or replace function public._lg_add(u uuid, ids int[]) returns void language plpgsql security definer set search_path = public as $$
declare p int;
begin
  perform _lg_row(u);
  select 1 + coalesce(sum(case c.rarity when 'C' then 1 when 'PC' then 1 when 'R' then 2 when 'SR' then 3 when 'UR' then 5 else 10 end), 0) into p
    from unnest(ids) x(id) join cards c on c.id = x.id;
  update lg_month set pts = pts + p where m = _lg_m() and user_id = u;
end $$;

-- appelée par open_pack pour chaque paquet normal ou Pro (Nouvel An + Édition Noël + ligues)
create or replace function public._launch_count(u uuid, ids int[]) returns void language plpgsql security definer set search_path = public as $$
declare p int;
begin
  perform _ny_rev(u);
  perform _xmas_ed(u, ids);
  begin perform _lg_add(u, ids); exception when others then null; end;
  if not _launch_on() then return; end if;
  select coalesce(sum(case c.rarity when 'C' then 1 when 'PC' then 1 when 'R' then 2 when 'SR' then 3 when 'UR' then 5 else 10 end), 0) into p
    from unnest(ids) x(id) join cards c on c.id = x.id where c.id >= 4327;
  update inventory set ed1 = true where user_id = u and card_id = any(ids) and card_id >= 4327 and not ed1;
  insert into launch_stats(user_id, packs, eve, pts) values (u, 1, case when now() < '2026-11-30 23:00+00' then 1 else 0 end, p)
  on conflict (user_id) do update set packs = launch_stats.packs + 1, eve = launch_stats.eve + case when now() < '2026-11-30 23:00+00' then 1 else 0 end, pts = launch_stats.pts + p;
end $$;

create or replace function public._lg_reward(tier int, rk int, n int) returns int language sql immutable as $$
  select (array[2, 4, 7, 12])[tier] + case when rk = 1 then 5 when rk <= 3 then 3 when rk <= greatest(1, ceil(n * 0.25)) then 1 else 0 end;
$$;

create or replace function public.get_lg() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); r lg_month; me record; pv record; top jsonb; mm date := _lg_m(); pr lg_month;
begin
  if u is null then return null; end if;
  r := _lg_row(u);
  select * into me from _lg_rank(mm, u);
  select coalesce(jsonb_agg(jsonb_build_object('u', p.username, 'pts', x.pts, 'me', x.user_id = u) order by x.pts desc, x.user_id), '[]'::jsonb) into top
    from (select * from lg_month where m = mm and tier = r.tier order by pts desc, user_id limit 30) x join profiles p on p.id = x.user_id;
  select * into pr from lg_month where m = (mm - interval '1 month')::date and user_id = u;
  if found and pr.pts > 0 and not pr.claimed then select * into pv from _lg_rank(pr.m, u); end if;
  return jsonb_build_object('tier', r.tier, 'pts', r.pts, 'rk', me.rk, 'n', me.n, 'top', top,
    'ends', extract(epoch from ((mm + interval '1 month')::timestamp at time zone 'Europe/Paris')) * 1000,
    'up', greatest(1, ceil(me.n * 0.25)), 'down', case when r.tier > 1 and me.n >= 4 then me.n - floor(me.n * 0.25) + 1 else null end,
    'prev', case when pv.tier is not null then jsonb_build_object('tier', pv.tier, 'rk', pv.rk, 'n', pv.n, 'packs', _lg_reward(pv.tier, pv.rk, pv.n)) else null end);
end $$;

create or replace function public.claim_lg() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); mm date := (_lg_m() - interval '1 month')::date; pv record; k int;
begin
  update lg_month set claimed = true where m = mm and user_id = u and not claimed and pts > 0;
  if not found then raise exception 'Rien à récupérer.'; end if;
  select * into pv from _lg_rank(mm, u);
  k := _lg_reward(pv.tier, pv.rk, pv.n);
  update wallets set packs = packs + k where user_id = u;
  return jsonb_build_object('packs', k, 'tier', pv.tier, 'rk', pv.rk);
end $$;

create table if not exists public.lg_ev (
  day date not null, user_id uuid not null references auth.users(id) on delete cascade, kind text not null, n int not null default 0,
  primary key (day, user_id, kind)
);
alter table public.lg_ev enable row level security;

create or replace function public.lg_event(kind text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); gain int; mx int; c int;
begin
  if u is null then return null; end if;
  select x.p, x.m into gain, mx from (values ('login', 5, 1), ('dle', 15, 1), ('wheel', 3, 1), ('gift', 5, 1), ('duel', 5, 3), ('battle', 8, 5)) x(k, p, m) where x.k = lg_event.kind;
  if gain is null then raise exception 'Inconnu.'; end if;
  insert into lg_ev as e(day, user_id, kind, n) values (_paris_day(), u, lg_event.kind, 1)
    on conflict on constraint lg_ev_pkey do update set n = e.n + 1 where e.n < mx
    returning e.n into c;
  if c is null then return jsonb_build_object('pts', 0); end if;
  perform _lg_row(u);
  update lg_month set pts = lg_month.pts + gain where m = _lg_m() and user_id = u;
  return jsonb_build_object('pts', gain);
end $$;
create or replace function public._paris_day() returns date language sql stable as $$ select (now() at time zone 'Europe/Paris')::date $$;
revoke all on function public.lg_event(text) from public, anon;
grant execute on function public.lg_event(text) to authenticated;

revoke all on function public._lg_row(uuid), public._lg_add(uuid, int[]), public._lg_rank(date, uuid) from public, anon, authenticated;
revoke all on function public.get_lg(), public.claim_lg() from public, anon;
grant execute on function public.get_lg(), public.claim_lg() to authenticated;
