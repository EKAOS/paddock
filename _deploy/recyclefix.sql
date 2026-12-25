-- Atelier : le recyclage garde les holos cohérents (holos jamais plus nombreux que les exemplaires).
do $d$
declare hc text; cdef text;
begin
  select pg_get_constraintdef(oid) into cdef from pg_constraint where conname = 'inventory_check' and conrelid = 'public.inventory'::regclass;
  select column_name into hc from information_schema.columns
   where table_schema = 'public' and table_name = 'inventory' and column_name <> 'n' and data_type in ('integer','smallint','bigint')
     and cdef is not null and position(column_name in cdef) > 0
   order by (column_name ~ 'holo') desc limit 1;
  if hc is null then raise exception 'Colonne holo introuvable (contrainte : %)', cdef; end if;
  raise notice 'contrainte % / colonne %', cdef, hc;

  execute format($q$
create or replace function public.recycle_card(cid int, k int) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); r text; have int; v int; tot bigint;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  select rarity into r from cards where id = cid; v := _dust_val(r);
  if v = 0 then raise exception 'Cette carte ne peut pas être recyclée.'; end if;
  select n into have from inventory where user_id = u and card_id = cid for update;
  k := greatest(1, coalesce(k, 1));
  if coalesce(have, 0) - k < 1 then raise exception 'Vous devez garder au moins un exemplaire.'; end if;
  update inventory set n = n - k, %1$I = least(coalesce(%1$I, 0), n - k) where user_id = u and card_id = cid;
  insert into dust(user_id, amount) values (u, v * k) on conflict (user_id) do update set amount = dust.amount + excluded.amount returning amount into tot;
  return jsonb_build_object('got', v * k, 'dust', tot, 'n', have - k);
end $f$;$q$, hc);

  execute format($q$
create or replace function public.recycle_all(rar text) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); v int := _dust_val(rar); cnt int; tot bigint; g bigint;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  if rar not in ('C', 'PC', 'R') then raise exception 'Recyclage groupé : communes, peu communes ou rares uniquement.'; end if;
  select coalesce(sum(i.n - 1), 0) into cnt from inventory i join cards c on c.id = i.card_id where i.user_id = u and c.rarity = rar and i.n > 1;
  if cnt = 0 then raise exception 'Aucun double à recycler.'; end if;
  update inventory i set n = 1, %1$I = least(coalesce(i.%1$I, 0), 1) from cards c where c.id = i.card_id and i.user_id = u and c.rarity = rar and i.n > 1;
  g := cnt * v;
  insert into dust(user_id, amount) values (u, g) on conflict (user_id) do update set amount = dust.amount + excluded.amount returning amount into tot;
  return jsonb_build_object('cards', cnt, 'got', g, 'dust', tot);
end $f$;$q$, hc);
end $d$;
