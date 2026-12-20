-- Historique du marché : ventes clôturées (vendues ou non), nombre d'enchérisseurs et d'enchères
create or replace function public.my_market_history() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'at' desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'k', case when l.seller_id = _uid() then (case when b.bidder_id is null then 'unsold' else 'sold' end) else 'bought' end,
      'card', l.card_id, 'holo', l.holo, 'price', coalesce(b.amount, l.start_price), 'start', l.start_price, 'at', l.ends_at,
      'nb', (select count(distinct bb.bidder_id) from bids bb where bb.listing_id = l.id),
      'nbids', (select count(*) from bids bb where bb.listing_id = l.id),
      'who', (select username from profiles where id = case when l.seller_id = _uid() then b.bidder_id else l.seller_id end)) x
    from listings l left join lateral (select bidder_id, amount from bids where listing_id = l.id order by amount desc limit 1) b on true
    where l.status = 'done' and (l.seller_id = _uid() or b.bidder_id = _uid()) order by l.ends_at desc limit 150) y $$;
