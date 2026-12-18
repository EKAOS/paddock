-- Collection par pays : récompenses réduites, seulement les pays d'au moins 50 voitures.
-- 25 % → 200 pistons · 50 % → 1 paquet · 75 % → 2 paquets · 100 % → 5 paquets
create or replace function public.claim_country(cc_ text, tier int) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); tot int; own int; th int; rw int; co int;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  if tier not between 1 and 4 then raise exception 'Palier inconnu.'; end if;
  th := (array[25,50,75,100])[tier]; rw := (array[0,1,2,5])[tier]; co := (array[200,0,0,0])[tier];
  select count(*), count(i.card_id) filter (where i.n > 0) into tot, own from cards_cc c left join inventory i on i.card_id = c.card_id and i.user_id = u where c.cc = cc_;
  if tot < 50 then raise exception 'Ce pays n''a pas de récompense.'; end if;
  if own * 100 < tot * th then raise exception 'Il vous faut % %% des voitures de ce pays.', th; end if;
  insert into cc_claims(user_id, cc, tier) values (u, cc_, tier) on conflict do nothing;
  if not found then raise exception 'Récompense déjà récupérée.'; end if;
  if rw > 0 then perform _add_packs(u, rw); end if;
  if co > 0 then perform _add_coins(u, co); end if;
  return jsonb_build_object('packs', rw, 'coins', co);
end $$;
