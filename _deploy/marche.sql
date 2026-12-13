-- =====================================================================
--  Paddock — Boutique du jour et enchère du soir
--  Boutique : chaque jour (heure de Paris), 3 cartes à prix fixe (super rare, ultra rare, légendaire),
--             chacune achetable une fois par joueur et par jour.
--  Enchère du soir : chaque soir de 21 h à 21 h 10, une légendaire aux enchères pour tout le monde.
--             L'offre est bloquée sur le compte ; si quelqu'un surenchérit, elle est rendue.
--             Une offre dans les 20 dernières secondes prolonge l'enchère de 20 secondes.
-- =====================================================================
create or replace function public._paris_day() returns date language sql stable as $$ select (now() at time zone 'Europe/Paris')::date $$;

create table if not exists public.shop_buys (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null, slot int not null, card int not null, price int not null,
  at timestamptz not null default now(),
  primary key (user_id, day, slot)
);
alter table public.shop_buys enable row level security;

create or replace function public._shop_items(d date) returns table(slot int, card int, price int) language sql stable set search_path = public as $$
  select s.slot, (select c.id from cards c where c.rarity = s.rar order by md5(d::text || ':' || s.slot || ':' || c.id) limit 1), s.price
  from (values (1, 'SR', 500), (2, 'UR', 1200), (3, 'L', 3500)) s(slot, rar, price) order by s.slot;
$$;

create or replace function public.get_shop() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('day', _paris_day(), 'items', coalesce(jsonb_agg(jsonb_build_object('slot', i.slot, 'card', i.card, 'price', i.price,
    'bought', exists (select 1 from shop_buys b where b.user_id = _uid() and b.day = _paris_day() and b.slot = i.slot)) order by i.slot), '[]'::jsonb))
  from _shop_items(_paris_day()) i;
$$;

create or replace function public.buy_shop(slot int) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); d date := _paris_day(); it record; c int;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  select * into it from _shop_items(d) i where i.slot = buy_shop.slot;
  if it.card is null then raise exception 'Article introuvable.'; end if;
  select coins into c from wallets where user_id = u for update;
  if coalesce(c, 0) < it.price then raise exception 'Pas assez de pistons.'; end if;
  insert into shop_buys(user_id, day, slot, card, price) values (u, d, it.slot, it.card, it.price) on conflict do nothing;
  if not found then raise exception 'Déjà acheté aujourd''hui.'; end if;
  update wallets set coins = coins - it.price where user_id = u;
  perform _give(u, it.card, false);
  return jsonb_build_object('card', it.card, 'coins', c - it.price);
end $$;

create table if not exists public.eve_auct (
  day date primary key, card int not null, starts timestamptz not null, ends timestamptz not null,
  best_user uuid references auth.users(id) on delete set null, best_bid int, n_bids int not null default 0, done bool not null default false
);
alter table public.eve_auct enable row level security;

create or replace function public._eve_row(d date) returns eve_auct language plpgsql security definer set search_path = public as $$
declare r eve_auct;
begin
  select * into r from eve_auct where day = d;
  if not found then
    insert into eve_auct(day, card, starts, ends)
      values (d, (select c.id from cards c where c.rarity = 'L' order by md5('eve:' || d::text || ':' || c.id) limit 1),
              (d + time '21:00') at time zone 'Europe/Paris', (d + time '21:10') at time zone 'Europe/Paris')
      on conflict do nothing;
    select * into r from eve_auct where day = d;
  end if;
  if not r.done and now() >= r.ends then
    update eve_auct set done = true where day = d and not done returning * into r;
    if found and r.best_user is not null then
      perform _give(r.best_user, r.card, false);
      perform _notify(r.best_user, 'Vous avez remporté l''enchère du soir ! 🔨');
    end if;
    select * into r from eve_auct where day = d;
  end if;
  return r;
end $$;

create or replace function public.get_eve_auction() returns jsonb language plpgsql security definer set search_path = public as $$
declare r eve_auct; nm text;
begin
  r := _eve_row(_paris_day());
  select username into nm from profiles where id = r.best_user;
  return jsonb_build_object('card', r.card, 'starts', extract(epoch from r.starts) * 1000, 'ends', extract(epoch from r.ends) * 1000,
    'best', r.best_bid, 'who', nm, 'mine', r.best_user = _uid(), 'n', r.n_bids, 'done', r.done,
    'min', coalesce(r.best_bid + greatest(50, (r.best_bid * 0.05)::int), 500), 'now', extract(epoch from now()) * 1000);
end $$;

create or replace function public.bid_eve(amount int) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); d date := _paris_day(); r eve_auct; c int; mn int;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  perform _eve_row(d);
  select * into r from eve_auct where day = d for update;
  if now() < r.starts then raise exception 'L''enchère du soir commence à 21 h.'; end if;
  if r.done or now() >= r.ends then raise exception 'L''enchère du soir est terminée.'; end if;
  mn := coalesce(r.best_bid + greatest(50, (r.best_bid * 0.05)::int), 500);
  if amount < mn then raise exception 'Offre minimum : % pistons.', mn; end if;
  -- on rend l'offre précédente (même si c'est la sienne), puis on bloque la nouvelle
  if r.best_user is not null then update wallets set coins = coins + r.best_bid where user_id = r.best_user; end if;
  select coins into c from wallets where user_id = u for update;
  if coalesce(c, 0) < amount then
    if r.best_user is not null then update wallets set coins = coins - r.best_bid where user_id = r.best_user; end if;
    raise exception 'Pas assez de pistons.';
  end if;
  update wallets set coins = coins - amount where user_id = u;
  if r.best_user is not null and r.best_user <> u then perform _notify(r.best_user, 'Votre offre à l''enchère du soir a été dépassée ! 🔨'); end if;
  update eve_auct set best_user = u, best_bid = amount, n_bids = n_bids + 1,
    ends = case when ends - now() < interval '20 seconds' then now() + interval '20 seconds' else ends end
  where day = d;
  return get_eve_auction();
end $$;

revoke all on function public._shop_items(date) from public, anon, authenticated;
revoke all on function public._eve_row(date) from public, anon, authenticated;
revoke all on function public.get_shop() from public, anon;
revoke all on function public.buy_shop(int) from public, anon;
revoke all on function public.get_eve_auction() from public, anon;
revoke all on function public.bid_eve(int) from public, anon;
grant execute on function public.get_shop(), public.buy_shop(int), public.get_eve_auction(), public.bid_eve(int) to authenticated;

-- Historique des prix d'une carte : chaque vente des 90 derniers jours (date de fin, meilleure offre)
create or replace function public.get_price_hist(card int) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_array((extract(epoch from x.t) * 1000)::bigint, x.p) order by x.t), '[]'::jsonb) from (
    select l.ends_at as t, (select max(b.amount) from bids b where b.listing_id = l.id) as p
    from listings l
    where l.card_id = get_price_hist.card and l.ends_at <= now() and l.ends_at > now() - interval '90 days'
      and coalesce(l.status, '') not in ('cancelled', 'canceled', 'annulee', 'annulée', 'deleted')
      and exists (select 1 from bids b where b.listing_id = l.id)
    order by l.ends_at desc limit 80) x;
$$;
revoke all on function public.get_price_hist(int) from public, anon;
grant execute on function public.get_price_hist(int) to authenticated;
