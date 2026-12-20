-- Historique du marché : ventes clôturées (vendues ou non), nombre d'enchérisseurs et d'enchères
create or replace function public.my_market_history() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'at' desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'k', case when l.seller_id = _uid() then (case when b.bidder_id is null then 'unsold' else 'sold' end) else 'bought' end,
      'id', l.id, 'card', l.card_id, 'holo', l.holo, 'price', coalesce(b.amount, l.start_price), 'start', l.start_price, 'at', l.ends_at,
      'nb', (select count(distinct bb.bidder_id) from bids bb where bb.listing_id = l.id),
      'nbids', (select count(*) from bids bb where bb.listing_id = l.id),
      'who', (select username from profiles where id = case when l.seller_id = _uid() then b.bidder_id else l.seller_id end)) x
    from listings l left join lateral (select bidder_id, amount from bids where listing_id = l.id order by amount desc limit 1) b on true
    where l.status = 'done' and (l.seller_id = _uid() or b.bidder_id = _uid()) order by l.ends_at desc limit 150) y $$;

-- Détail des enchères d'une vente (visible par le vendeur et par les enchérisseurs)
create or replace function public.listing_bids(lid bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := _uid();
begin
  if not exists (select 1 from listings l where l.id = lid and (l.seller_id = u or exists (select 1 from bids b where b.listing_id = l.id and b.bidder_id = u))) then
    raise exception 'Vente introuvable.';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('u', p.username, 'a', b.amount, 't', coalesce(to_jsonb(b)->>'at', to_jsonb(b)->>'created_at')) order by b.amount desc)
    from bids b left join profiles p on p.id = b.bidder_id where b.listing_id = lid), '[]'::jsonb);
end $$;
revoke all on function public.listing_bids(bigint) from public, anon;
grant execute on function public.listing_bids(bigint) to authenticated;
