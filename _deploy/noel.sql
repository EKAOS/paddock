-- Livrée Noël : équipable jusqu'au 1er janvier 2027 (heure de Paris), gardée ensuite par ceux qui l'ont.
create or replace function public._livery_lv(k text) returns int language sql immutable as $$
  select case k when 'or' then 1 when 'rouge' then 3 when 'bleu' then 5 when 'vert' then 8 when 'orange' then 12
    when 'violet' then 16 when 'carbone' then 20 when 'arcenciel' then 25 when 'chrome' then 0 when 'noel' then 1 end
$$;
create or replace function public.set_livery(k text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); p profiles; need int := _livery_lv(k);
begin
  select * into p from profiles where id = u;
  if need is null then raise exception 'Livrée inconnue.'; end if;
  if k = 'chrome' and not _is_pro(u) then raise exception 'La livrée Chrome est réservée aux membres Paddock Pro.'; end if;
  if k = 'noel' and now() >= timestamptz '2027-01-01 00:00 Europe/Paris' then raise exception 'La livrée Noël n''est plus disponible.'; end if;
  if p.prestige = 0 and _lvl(p.xp) < need then raise exception 'Livrée débloquée au niveau %.', need; end if;
  update profiles set livery = nullif(k, 'or') where id = u;
end $$;
