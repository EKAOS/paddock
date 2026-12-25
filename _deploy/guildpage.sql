-- Page d'écurie : toutes les infos publiques d'une écurie en un appel.
create or replace function public.guild_page(gname text) returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare g bigint; e record; x bigint; rk int; tot int; u uuid := _uid();
begin
  select id into g from guilds where name = gname; if g is null then return null; end if;
  select * into e from guild_extra where guild_id = g;
  x := _gxp(g);
  select count(*) + 1 into rk from guilds o where o.id <> g and (select coalesce(sum(p.xp), 0) from profiles p where p.guild_id = o.id) > x;
  select count(*) into tot from guilds o where exists (select 1 from profiles p where p.guild_id = o.id);
  return jsonb_build_object(
    'name', gname, 'logo', e.logo, 'color', e.color, 'recruit', coalesce(e.recruit, false), 'msg', e.msg,
    'banner', e.banner, 'shape', e.shape, 'min_lv', coalesce(e.min_lv, 1),
    'xp', x, 'lv', _glv(g), 'rank', rk, 'of', tot,
    'wins', (select count(*) from guild_trophies t where t.guild_id = g and t.rank = 1),
    'podiums', (select count(*) from guild_trophies t where t.guild_id = g),
    'cards', (select count(*) from inventory i join profiles p on p.id = i.user_id where p.guild_id = g),
    'roles', coalesce((select jsonb_object_agg(p.username, r.role) from guild_roles r join profiles p on p.id = r.user_id and p.guild_id = g where r.guild_id = g), '{}'::jsonb),
    'xps', coalesce((select jsonb_object_agg(p.username, p.xp) from profiles p where p.guild_id = g), '{}'::jsonb),
    'mine', coalesce(_gmine() = g, false),
    'applied', u is not null and exists (select 1 from guild_requests r where r.guild_id = g and r.user_id = u));
end $f$;
grant execute on function public.guild_page(text) to anon, authenticated;
notify pgrst, 'reload schema';
