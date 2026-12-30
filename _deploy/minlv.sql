-- Écuries : le niveau minimum est vérifié par le serveur (candidature, acceptation, invitation)
create or replace function public._guild_minlv_check() returns trigger language plpgsql security definer set search_path = public as $f$
declare need int;
begin
  if new.guild_id is null or new.guild_id is not distinct from old.guild_id then return new; end if;
  select coalesce(min_lv, 1) into need from guild_extra where guild_id = new.guild_id;
  if coalesce(need, 1) > 1 and coalesce(new.prestige, 0) = 0 and _lvl(new.xp::int) < need then
    raise exception 'Il faut être niveau % pour rejoindre cette écurie.', need;
  end if;
  return new;
end $f$;
drop trigger if exists guild_minlv_check on public.profiles;
create trigger guild_minlv_check before update of guild_id on public.profiles for each row execute function public._guild_minlv_check();

create or replace function public.guild_apply(gname text) returns void language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); g bigint; nm text; need int; me record;
begin
  if u is null then raise exception 'Connecte-toi pour postuler.'; end if;
  select guild_id, xp, coalesce(prestige, 0) pr into me from profiles where id = u;
  if me.guild_id is not null then raise exception 'Tu es déjà dans une écurie.'; end if;
  select id into g from guilds where name = gname; if g is null then raise exception 'Écurie introuvable.'; end if;
  if not coalesce((select recruit from guild_extra where guild_id = g), false) then raise exception 'Cette écurie ne recrute pas en ce moment.'; end if;
  need := coalesce((select min_lv from guild_extra where guild_id = g), 1);
  if need > 1 and me.pr = 0 and _lvl(me.xp::int) < need then raise exception 'Il faut être niveau % pour postuler dans cette écurie.', need; end if;
  if exists (select 1 from guild_requests where guild_id = g and user_id = u) then raise exception 'Ta candidature est déjà envoyée.'; end if;
  if (select count(*) from guild_requests where user_id = u) >= 3 then raise exception 'Tu as déjà 3 candidatures en attente.'; end if;
  insert into guild_requests(guild_id, user_id) values (g, u);
  select username into nm from profiles where id = u;
  perform _glog(g, 'apply', coalesce(nm, '?') || ' a postulé');
end $f$;
revoke all on function public.guild_apply(text) from public, anon;
grant execute on function public.guild_apply(text) to authenticated;
notify pgrst, 'reload schema';
