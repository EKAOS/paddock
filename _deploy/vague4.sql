-- =====================================================================
--  Paddock — Prototype du mois et cartes signées par Valentin
--  Prototype : chaque mois, un concept-car en 100 exemplaires numérotés. Chaque paquet ouvert
--              a 1,5 % de chances d'en donner un (un seul par joueur et par mois).
--  Signées   : pendant certains événements, chaque joueur peut récupérer une carte signée Valentin.
-- =====================================================================
create table if not exists public.proto_ed (
  user_id uuid not null references auth.users(id) on delete cascade,
  m date not null, card_id int not null, num int not null, at timestamptz not null default now(),
  primary key (user_id, m)
);
alter table public.proto_ed enable row level security;

create or replace function public._proto_card(mm date) returns int language sql immutable as $$
  select (array[1739, 3685, 2267, 1750, 6088, 2173, 2081, 1493, 4147, 2984, 2770, 1909])
    [1 + (((extract(year from mm)::int * 12 + extract(month from mm)::int) - (2026 * 12 + 12)) % 12 + 12) % 12];
$$;

create or replace function public._proto_try(u uuid) returns void language plpgsql security definer set search_path = public as $$
declare mm date := date_trunc('month', now() at time zone 'Europe/Paris')::date; c int := _proto_card(mm); k int;
begin
  if random() >= 0.015 then return; end if;
  if exists (select 1 from proto_ed where user_id = u and m = mm) then return; end if;
  perform pg_advisory_xact_lock(77002, extract(month from mm)::int);
  select count(*) into k from proto_ed where m = mm;
  if k >= 100 then return; end if;
  insert into proto_ed(user_id, m, card_id, num) values (u, mm, c, k + 1) on conflict do nothing;
  if found then perform _give(u, c, false); end if;
end $$;

create or replace function public.get_proto() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('card', _proto_card(date_trunc('month', now() at time zone 'Europe/Paris')::date),
    'left', 100 - (select count(*) from proto_ed where m = date_trunc('month', now() at time zone 'Europe/Paris')::date),
    'mine', coalesce((select jsonb_agg(jsonb_build_array(card_id, num, m) order by m) from proto_ed where user_id = _uid()), '[]'::jsonb));
$$;

create table if not exists public.vsig (
  user_id uuid not null references auth.users(id) on delete cascade,
  ev text not null, card_id int not null, at timestamptz not null default now(),
  primary key (user_id, ev)
);
alter table public.vsig enable row level security;

create or replace function public._vsig_events() returns table(k text, title text, starts timestamptz, ends timestamptz, card int) language sql immutable as $$
  values ('noel26', 'Noël 2026', '2026-12-24 18:00+00'::timestamptz, '2026-12-26 23:00+00'::timestamptz, 288),
         ('an27', 'Nouvel An 2027', '2026-12-31 23:00+00'::timestamptz, '2027-01-02 23:00+00'::timestamptz, 3180);
$$;

create or replace function public.get_vsig() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'mine', coalesce((select jsonb_agg(jsonb_build_array(v.card_id, v.ev, e.title)) from vsig v join _vsig_events() e on e.k = v.ev where v.user_id = _uid()), '[]'::jsonb),
    'ev', (select jsonb_build_object('k', e.k, 'title', e.title, 'card', e.card, 'ends', extract(epoch from e.ends) * 1000,
             'got', exists (select 1 from vsig v where v.user_id = _uid() and v.ev = e.k))
           from _vsig_events() e where now() >= e.starts and now() < e.ends limit 1));
$$;

create or replace function public.claim_vsig() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); e record;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  select * into e from _vsig_events() x where now() >= x.starts and now() < x.ends limit 1;
  if e.k is null then raise exception 'Pas de carte signée à récupérer en ce moment.'; end if;
  insert into vsig(user_id, ev, card_id) values (u, e.k, e.card) on conflict do nothing;
  if not found then raise exception 'Déjà récupérée.'; end if;
  perform _give(u, e.card, false);
  return jsonb_build_object('card', e.card, 'ev', e.k, 'title', e.title);
end $$;

-- appelée par open_pack pour chaque paquet (Nouvel An + Édition Noël + ligues + prototype)
create or replace function public._launch_count(u uuid, ids int[]) returns void language plpgsql security definer set search_path = public as $$
declare p int;
begin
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

revoke all on function public._proto_try(uuid) from public, anon, authenticated;
revoke all on function public.get_proto(), public.get_vsig(), public.claim_vsig() from public, anon;
grant execute on function public.get_proto(), public.get_vsig(), public.claim_vsig() to authenticated;
