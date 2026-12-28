-- Le niveau d'écurie utilise la même XP que la barre (prestiges compris)
create or replace function public._glv(g bigint) returns int language sql stable security definer set search_path = public as $f$
  select floor(sqrt(greatest(0, public._gxp(g)) / 2000.0))::int + 1 $f$;
notify pgrst, 'reload schema';
