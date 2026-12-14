-- =====================================================================
--  Paddock — Personnalisation : cadre d'avatar, style de plaque, garage 3D, fond de vitrine
--  Un réglage par joueur, visible par tous sur son profil.
-- =====================================================================
create table if not exists public.cosm (
  user_id uuid primary key references auth.users(id) on delete cascade,
  frame text, plate_style text, g_floor text, g_light text,
  updated timestamptz not null default now()
);
alter table public.cosm enable row level security;
alter table public.cosm add column if not exists vbg text;
alter table public.cosm add column if not exists hb text;

create or replace function public.set_cosm(k text, v text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid();
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  if v = '' then v := null; end if;
  if k = 'frame' and (v is null or v in ('acier','argent','or','carbone','neon','diamant','givre')) then
    insert into cosm(user_id, frame) values (u, v) on conflict (user_id) do update set frame = excluded.frame, updated = now();
  elsif k = 'plate' and (v is null or v in ('fr','ancienne','us','jdm','uk')) then
    insert into cosm(user_id, plate_style) values (u, v) on conflict (user_id) do update set plate_style = excluded.plate_style, updated = now();
  elsif k = 'floor' and (v is null or v in ('miroir','damier','beton','neige','bois')) then
    insert into cosm(user_id, g_floor) values (u, v) on conflict (user_id) do update set g_floor = excluded.g_floor, updated = now();
  elsif k = 'light' and (v is null or v in ('chaud','blanc','neon','noel','coucher')) then
    insert into cosm(user_id, g_light) values (u, v) on conflict (user_id) do update set g_light = excluded.g_light, updated = now();
  elsif k = 'vbg' and (v is null or v in ('circuit','tokyo','ring','desert','monaco')) then
    insert into cosm(user_id, vbg) values (u, v) on conflict (user_id) do update set vbg = excluded.vbg, updated = now();
  elsif k = 'hb' and (v is null or (length(v) <= 60 and v ~ '^[a-z,]*$')) then
    insert into cosm(user_id, hb) values (u, v) on conflict (user_id) do update set hb = excluded.hb, updated = now();
  else raise exception 'Réglage inconnu.'; end if;
  return jsonb_build_object('ok', true);
end $$;

create table if not exists public.wrap_seen (user_id uuid primary key references auth.users(id) on delete cascade, at timestamptz not null default now());
alter table public.wrap_seen enable row level security;
create or replace function public.mark_wrap() returns void language sql security definer set search_path = public as $$
  insert into wrap_seen(user_id) select _uid() where _uid() is not null on conflict do nothing;
$$;
revoke all on function public.mark_wrap() from public, anon;
grant execute on function public.mark_wrap() to authenticated;

create or replace function public.get_cosm(name text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('f', c.frame, 'ps', c.plate_style, 'gf', c.g_floor, 'gl', c.g_light, 'vb', c.vbg, 'hb', c.hb,
      'w26', exists (select 1 from wrap_seen w where w.user_id = p.id))
    from profiles p left join cosm c on c.user_id = p.id where lower(p.username) = lower(name) limit 1), '{}'::jsonb);
$$;

revoke all on function public.set_cosm(text, text) from public, anon;
grant execute on function public.set_cosm(text, text) to authenticated;
revoke all on function public.get_cosm(text) from public;
grant execute on function public.get_cosm(text) to anon, authenticated;
