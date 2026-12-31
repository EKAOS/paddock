-- Codes créateur (bêta) : un joueur entre le code d'un créateur une seule fois -> 10 paquets ; le créateur gagne des pistons
create table if not exists public.creator_codes(code text primary key, user_id uuid not null, reward int not null default 50, active boolean not null default true, created_at timestamptz not null default now());
create table if not exists public.creator_uses(user_id uuid primary key, code text not null, at timestamptz not null default now(), paid int not null default 0);
create index if not exists creator_uses_code on public.creator_uses(code);
alter table public.creator_codes enable row level security;
alter table public.creator_uses enable row level security;

create or replace function public._is_admin_me() returns boolean language sql stable security definer set search_path = public as $f$
  select exists (select 1 from profiles where id = _uid() and coalesce((to_jsonb(profiles)->>'is_admin')::boolean, false)) $f$;

create or replace function public.use_creator_code(c text) returns jsonb language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); k text := upper(trim(coalesce(c, ''))); cc creator_codes; nm text; cn text; pay int := 0;
begin
  if u is null then raise exception 'Connecte-toi pour utiliser un code.'; end if;
  select * into cc from creator_codes where code = k and active;
  if cc.code is null then return jsonb_build_object('none', true); end if;
  if cc.user_id = u then raise exception 'Tu ne peux pas utiliser ton propre code créateur.'; end if;
  if exists (select 1 from creator_uses where user_id = u) then raise exception 'Tu as déjà utilisé un code créateur.'; end if;
  if (select count(*) from creator_uses where code = k and paid > 0 and at > now() - interval '1 day') < 100 then pay := cc.reward; end if;
  insert into creator_uses(user_id, code, paid) values (u, k, pay);
  update wallets set packs = packs + 10 where user_id = u;
  select username into nm from profiles where id = u;
  select username into cn from profiles where id = cc.user_id;
  if pay > 0 then
    update wallets set coins = coins + pay where user_id = cc.user_id;
    begin perform _notify(cc.user_id, coalesce(nm, 'Un joueur') || ' a utilisé ton code créateur ' || k || ' : +' || pay || ' pistons !'); exception when others then null; end;
  end if;
  return jsonb_build_object('packs', 10, 'coins', 0, 'creator', cn);
end $f$;

create or replace function public.my_creator_code() returns jsonb language sql stable security definer set search_path = public as $f$
  select jsonb_build_object('code', c.code, 'reward', c.reward, 'active', c.active,
    'uses', (select count(*) from creator_uses x where x.code = c.code),
    'earned', (select coalesce(sum(paid), 0) from creator_uses x where x.code = c.code))
  from creator_codes c where c.user_id = _uid() order by c.created_at limit 1 $f$;

create or replace function public.creator_names() returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(distinct p.username), '[]'::jsonb) from creator_codes c join profiles p on p.id = c.user_id where c.active $f$;

create or replace function public.mod_creator_list() returns jsonb language plpgsql stable security definer set search_path = public as $f$
begin
  if not _is_admin_me() then raise exception 'Réservé aux administrateurs.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'u', p.username, 'reward', c.reward, 'active', c.active,
      'uses', (select count(*) from creator_uses x where x.code = c.code),
      'earned', (select coalesce(sum(paid), 0) from creator_uses x where x.code = c.code)) order by c.created_at desc)
    from creator_codes c left join profiles p on p.id = c.user_id), '[]'::jsonb);
end $f$;

create or replace function public.mod_creator_save(c text, uname text, pts int, on_ boolean) returns void language plpgsql security definer set search_path = public as $f$
declare k text := upper(trim(coalesce(c, ''))); t uuid;
begin
  if not _is_admin_me() then raise exception 'Réservé aux administrateurs.'; end if;
  if k !~ '^[A-Z0-9_-]{3,20}$' then raise exception 'Le code doit faire 3 à 20 caractères (lettres, chiffres, - ou _).'; end if;
  select id into t from profiles where lower(username) = lower(trim(coalesce(uname, '')));
  if t is null then raise exception 'Joueur introuvable.'; end if;
  insert into creator_codes(code, user_id, reward, active) values (k, t, greatest(0, least(coalesce(pts, 50), 1000)), coalesce(on_, true))
  on conflict (code) do update set user_id = excluded.user_id, reward = excluded.reward, active = excluded.active;
end $f$;

create or replace function public.mod_creator_delete(c text) returns void language plpgsql security definer set search_path = public as $f$
begin
  if not _is_admin_me() then raise exception 'Réservé aux administrateurs.'; end if;
  delete from creator_codes where code = upper(trim(c));
end $f$;

revoke all on function public._is_admin_me(), public.use_creator_code(text), public.my_creator_code(), public.creator_names(), public.mod_creator_list(), public.mod_creator_save(text, text, int, boolean), public.mod_creator_delete(text) from public, anon;
grant execute on function public.use_creator_code(text), public.my_creator_code(), public.creator_names(), public.mod_creator_list(), public.mod_creator_save(text, text, int, boolean), public.mod_creator_delete(text) to authenticated;
notify pgrst, 'reload schema';
