-- Nouvelles plaques d'immatriculation
create or replace function public.set_cosm(k text, v text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); d date := (now() at time zone 'Europe/Paris')::date;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  if v = '' then v := null; end if;
  if k = 'frame' and v in ('sapin','feux','coeur','paques') then
    if not ((v = 'sapin' and d <= date '2027-01-07') or (v = 'feux' and d between date '2026-12-31' and date '2027-01-15')
         or (v = 'coeur' and d between date '2027-02-07' and date '2027-02-21') or (v = 'paques' and d between date '2027-03-22' and date '2027-04-05'))
       and not exists (select 1 from cosm where user_id = u and frame = v) then
      raise exception 'Ce cadre n''est pas disponible en ce moment.';
    end if;
    insert into cosm(user_id, frame) values (u, v) on conflict (user_id) do update set frame = excluded.frame, updated = now();
  elsif k = 'frame' and (v is null or v in ('acier','argent','or','carbone','neon','diamant','givre')) then
    insert into cosm(user_id, frame) values (u, v) on conflict (user_id) do update set frame = excluded.frame, updated = now();
  elsif k = 'plate' and (v is null or v in ('fr','ancienne','us','jdm','uk','de','it','ch','be','nl','rallye','carbone','neon','or')) then
    if v in ('neon','or') and not _is_pro(u) then raise exception 'Cette plaque est réservée aux membres Paddock Pro.'; end if;
    insert into cosm(user_id, plate_style) values (u, v) on conflict (user_id) do update set plate_style = excluded.plate_style, updated = now();
  elsif k = 'floor' and (v is null or v in ('miroir','damier','beton','neige','bois')) then
    insert into cosm(user_id, g_floor) values (u, v) on conflict (user_id) do update set g_floor = excluded.g_floor, updated = now();
  elsif k = 'light' and (v is null or v in ('chaud','blanc','neon','noel','coucher')) then
    insert into cosm(user_id, g_light) values (u, v) on conflict (user_id) do update set g_light = excluded.g_light, updated = now();
  elsif k = 'vbg' and (v is null or v in ('circuit','tokyo','ring','desert','monaco')) then
    insert into cosm(user_id, vbg) values (u, v) on conflict (user_id) do update set vbg = excluded.vbg, updated = now();
  elsif k = 'hb' and (v is null or (length(v) <= 60 and v ~ '^[a-z,]*$')) then
    insert into cosm(user_id, hb) values (u, v) on conflict (user_id) do update set hb = excluded.hb, updated = now();
  elsif k = 'nc' and (v is null or v in ('or','rubis','saphir','emeraude','amethyste','corail','glace','arcenciel')) then
    if v is not null and not _is_pro(u) then raise exception 'La couleur du pseudo est réservée aux membres Paddock Pro.'; end if;
    insert into cosm(user_id, nc) values (u, v) on conflict (user_id) do update set nc = excluded.nc, updated = now();
  elsif k = 'st' and (v is null or v in ('absent','occupe')) then
    insert into cosm(user_id, st) values (u, v) on conflict (user_id) do update set st = excluded.st, updated = now();
  else raise exception 'Réglage inconnu.'; end if;
  return jsonb_build_object('ok', true);
end $$;
