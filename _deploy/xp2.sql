-- Week-end double XP du Nouvel An : toute XP gagnée compte double jusqu'au dimanche 3 janvier 2027 à minuit (Paris)
create or replace function public._xp_double() returns trigger language plpgsql as $f$
begin
  if new.xp > old.xp and now() < timestamptz '2027-01-04 00:00:00+01' and now() >= timestamptz '2027-01-01 00:00:00+01' then
    new.xp := old.xp + (new.xp - old.xp) * 2;
  end if;
  return new;
end $f$;
drop trigger if exists xp_double on public.profiles;
create trigger xp_double before update of xp on public.profiles for each row execute function public._xp_double();
-- annonce dans la cloche pour les joueurs venus ces 30 derniers jours
do $n$ declare r record; begin
  for r in select id from public.profiles p where exists (select 1 from public.wallets w where w.user_id = p.id) and coalesce((to_jsonb(p)->>'last_seen')::timestamptz, (to_jsonb(p)->>'seen')::timestamptz, now()) > now() - interval '30 days' loop
    begin perform public._notify(r.id, '🎆 Bonne année ! Week-end double XP : toute l''XP compte double jusqu''à dimanche minuit.'); exception when others then null; end;
  end loop;
end $n$;
notify pgrst, 'reload schema';
