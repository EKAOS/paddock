-- =====================================================================
--  Paddock — Cartes Édition Noël 2026
--  Jusqu'au 25 décembre minuit (heure de Paris), chaque carte tirée dans un paquet normal ou Pro
--  a 4 % de chances d'arriver en « Édition Noël », numérotée (N° 1, 2, 3… pour chaque voiture).
-- =====================================================================
create table if not exists public.xmas_ed (
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id int not null,
  num int not null,
  at timestamptz not null default now(),
  primary key (user_id, card_id)
);
alter table public.xmas_ed enable row level security;

create or replace function public._xmas_ed(u uuid, ids int[]) returns void language plpgsql security definer set search_path = public as $$
declare c int; k int;
begin
  if now() >= '2026-12-25 23:00+00' then return; end if;
  for c in select distinct x from unnest(ids) x loop
    if random() < 0.04 and not exists (select 1 from xmas_ed where user_id = u and card_id = c) then
      perform pg_advisory_xact_lock(77001, c);
      select coalesce(max(num), 0) + 1 into k from xmas_ed where card_id = c;
      insert into xmas_ed(user_id, card_id, num) values (u, c, k) on conflict do nothing;
    end if;
  end loop;
end $$;

-- appelée par open_pack pour chaque paquet normal ou Pro (version Nouvel An + Édition Noël)
create or replace function public._launch_count(u uuid, ids int[]) returns void language plpgsql security definer set search_path = public as $$
declare p int;
begin
  perform _ny_rev(u);
  perform _xmas_ed(u, ids);
  if not _launch_on() then return; end if;
  select coalesce(sum(case c.rarity when 'C' then 1 when 'PC' then 1 when 'R' then 2 when 'SR' then 3 when 'UR' then 5 else 10 end), 0) into p
    from unnest(ids) x(id) join cards c on c.id = x.id where c.id >= 4327;
  update inventory set ed1 = true where user_id = u and card_id = any(ids) and card_id >= 4327 and not ed1;
  insert into launch_stats(user_id, packs, eve, pts) values (u, 1, case when now() < '2026-11-30 23:00+00' then 1 else 0 end, p)
  on conflict (user_id) do update set packs = launch_stats.packs + 1, eve = launch_stats.eve + case when now() < '2026-11-30 23:00+00' then 1 else 0 end, pts = launch_stats.pts + p;
end $$;

create or replace function public.get_xmas_ed() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_agg(jsonb_build_array(card_id, num) order by at) from xmas_ed where user_id = _uid()), '[]'::jsonb);
$$;

revoke all on function public._xmas_ed(uuid, int[]) from public, anon, authenticated;
revoke all on function public.get_xmas_ed() from public, anon;
grant execute on function public.get_xmas_ed() to authenticated;
