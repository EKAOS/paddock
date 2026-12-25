-- Enchère de l'équipe : la vente est faite au nom du compte fondateur qui la lance.
create or replace function public.mod_house_auction(card int, price int, hours int) returns bigint
language plpgsql security definer set search_path = public as $f$
declare id bigint;
begin
  perform _pd_need('founder');
  if not exists (select 1 from cards where cards.id = card) then raise exception 'Carte inconnue.'; end if;
  insert into listings(seller_id, card_id, holo, start_price, ends_at, status)
    values (_uid(), card, false, greatest(5, coalesce(price, 100)), now() + make_interval(hours => greatest(1, least(coalesce(hours, 24), 72))), 'open')
    returning listings.id into id;
  return id;
end $f$;
grant execute on function public.mod_house_auction(int, int, int) to authenticated;
notify pgrst, 'reload schema';
