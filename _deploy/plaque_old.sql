-- Accepte les plaques à l'ancien format (123 ABC 75) en plus du format actuel.
do $x$ declare r text; begin
  if to_regprocedure('public._set_plate_base(text)') is null then
    alter function public.set_plate(text) rename to _set_plate_base;
  end if;
  revoke all on function public._set_plate_base(text) from public, anon, authenticated;
  r := pg_get_function_result('public._set_plate_base(text)'::regprocedure);
  execute format($f$
create or replace function public.set_plate(v text) returns %s
language plpgsql security definer set search_path = public as $b$
declare s text := upper(regexp_replace(trim(coalesce(v, '')), '\s+', ' ', 'g')); m text[];
begin
  m := regexp_match(s, '^([0-9]{1,4}) ?([A-Z]{1,3}) ?([0-9]{2}|2A|2B|97[1-6])$');
  if m is not null then
    s := m[1] || ' ' || m[2] || ' ' || m[3];
    if exists (select 1 from profiles where plate = s and id <> auth.uid()) then raise exception 'Cette plaque est déjà prise.'; end if;
    update profiles set plate = s where id = auth.uid();
    return s;
  end if;
  return public._set_plate_base(v);
end $b$;$f$, r);
  execute 'grant execute on function public.set_plate(text) to authenticated';
end $x$;
