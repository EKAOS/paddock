-- Objectif commun : 35 paquets par joueur
create or replace function public.claim_gift(k text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); d date := _paris_day(); cr date; yrs int; key text; c int; rw int := 0;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  if k = 'bday' then
    select (created_at at time zone 'Europe/Paris')::date into cr from profiles where id = u;
    yrs := extract(year from d)::int - extract(year from cr)::int;
    if cr is null or yrs < 1 or to_char(cr, 'MM-DD') <> to_char(d, 'MM-DD') then raise exception 'Ce n''est pas votre anniversaire Paddock aujourd''hui.'; end if;
    key := 'bday' || extract(year from d); rw := 5;
  elsif k = 'valentin' then
    if d not between date '2027-02-10' and date '2027-02-16' then raise exception 'La Saint-Valentin n''a pas commencé.'; end if;
    key := 'val' || d;
  elsif k = 'paques' then
    if d not between date '2027-03-26' and date '2027-04-01' then raise exception 'Pâques n''a pas commencé.'; end if;
    key := 'paq' || d;
  elsif k = 'anniv' then
    if d not between date '2027-10-22' and date '2027-10-28' then raise exception 'L''anniversaire de Paddock, c''est le 22 octobre.'; end if;
    key := 'anniv2027'; rw := 10;
  elsif k = 'million' then
    if coalesce((select pc.n from pd_counter pc where pc.k = 'packs_all'), 0) < coalesce((select (v->>'target')::bigint from pd_flags where pd_flags.k = 'million'), 1000000) then raise exception 'L''objectif n''est pas encore atteint.'; end if;
    key := 'million'; rw := 35;
  else raise exception 'Cadeau inconnu.'; end if;
  insert into gift_claims(user_id, k) values (u, key) on conflict do nothing;
  if not found then raise exception 'Cadeau déjà récupéré.'; end if;
  if rw > 0 then perform _add_packs(u, rw); end if;
  if k in ('valentin', 'paques') then
    select id into c from cards where rarity in ('SR', 'UR', 'L') order by random() limit 1;
    perform _give(u, c, false);
  end if;
  return jsonb_build_object('packs', rw, 'card', c);
end $$;
