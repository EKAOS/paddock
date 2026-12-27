-- Écuries : passer Prestige ne fait plus perdre d'XP à l'écurie (l'XP remise à zéro est mise de côté dans xp_bank)
-- 1) progression actuelle des guerres et duels avec l'ancien calcul
create temp table _old_war on commit drop as
  select w.wk, w.guild_id, greatest(0, (select coalesce(sum(p.xp), 0) from public.profiles p where p.guild_id = w.guild_id) - w.xp0) pts
  from public.guild_war w where w.wk = public._gwk();
create temp table _old_duel on commit drop as
  select d.id, greatest(0, (select coalesce(sum(p.xp), 0) from public.profiles p where p.guild_id = d.a) - d.a_xp0) ga,
               greatest(0, (select coalesce(sum(p.xp), 0) from public.profiles p where p.guild_id = d.b) - d.b_xp0) gb
  from public.guild_duels d where d.status = 'on';
-- 2) réserve d'XP des prestiges (30 niveaux = 42 050 XP par prestige déjà passé)
alter table public.profiles add column if not exists xp_bank bigint not null default 0;
update public.profiles set xp_bank = coalesce(prestige, 0) * 42050 where coalesce(prestige, 0) > 0 and xp_bank = 0;
create or replace function public._xp_bank_keep() returns trigger language plpgsql as $f$
begin
  if new.xp < old.xp and (coalesce(new.prestige, 0) > coalesce(old.prestige, 0) or old.xp >= 42050) then
    new.xp_bank := coalesce(old.xp_bank, 0) + (old.xp - new.xp);
  end if;
  return new;
end $f$;
drop trigger if exists xp_bank_keep on public.profiles;
create trigger xp_bank_keep before update of xp on public.profiles for each row execute function public._xp_bank_keep();
-- 3) l'XP d'une écurie compte l'XP de toute la carrière de ses pilotes
create or replace function public._gxp(g bigint) returns bigint language sql stable security definer set search_path = public as $f$
  select coalesce(sum(p.xp + coalesce(p.xp_bank, 0)), 0)::bigint from profiles p where p.guild_id = g $f$;
-- 4) on garde la progression de la semaine (jamais négative) avec le nouveau calcul
update public.guild_war w set xp0 = public._gxp(w.guild_id) - o.pts from _old_war o where o.wk = w.wk and o.guild_id = w.guild_id;
update public.guild_duels d set a_xp0 = public._gxp(d.a) - o.ga, b_xp0 = public._gxp(d.b) - o.gb from _old_duel o where o.id = d.id;
-- 5) classement de la page d'écurie avec le même calcul
do $p$ declare src text; begin
  select pg_get_functiondef('public.guild_page(text)'::regprocedure) into src;
  src := replace(src, '(select coalesce(sum(p.xp), 0) from profiles p where p.guild_id = o.id) > x', '_gxp(o.id) > x');
  execute src;
end $p$;
notify pgrst, 'reload schema';
