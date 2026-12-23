-- Pro : ancienneté (« Pro depuis… ») et fonds de vitrine animés réservés aux Pro.
alter table public.profiles add column if not exists pro_since timestamptz;

update public.profiles set pro_since = pro_until - interval '1 month'
  where pro_since is null and pro_until > now() and not coalesce(pro_permanent, false);
-- Pro à vie : depuis la création du compte si on la connaît
do $b$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'created_at') then
    execute 'update public.profiles set pro_since = coalesce(created_at, now()) where pro_since is null and coalesce(pro_permanent, false)';
  else
    update public.profiles set pro_since = now() where pro_since is null and coalesce(pro_permanent, false);
  end if;
end $b$;

create or replace function public._pro_since_trg() returns trigger
language plpgsql set search_path = public as $f$
declare was boolean; isn boolean;
begin
  was := coalesce(old.pro_permanent, false) or coalesce(old.pro_until > now() - interval '3 days', false);
  isn := coalesce(new.pro_permanent, false) or coalesce(new.pro_until > now(), false);
  if isn and not was then new.pro_since := now(); end if;
  return new;
end $f$;
drop trigger if exists pro_since_trg on public.profiles;
create trigger pro_since_trg before update of pro_until, pro_permanent on public.profiles
  for each row execute function public._pro_since_trg();

create or replace function public.get_pro_info(name text) returns jsonb
language sql stable security definer set search_path = public as $f$
  select case when coalesce(p.pro_permanent, false) or p.pro_until > now()
              then jsonb_build_object('perm', coalesce(p.pro_permanent, false), 'since', coalesce(p.pro_since, now()))
              else null end
  from profiles p where lower(p.username) = lower(trim(name)) limit 1
$f$;
revoke all on function public.get_pro_info(text) from public;
grant execute on function public.get_pro_info(text) to anon, authenticated;

-- fonds de vitrine animés (Pro)
do $x$ declare d text; begin
  d := pg_get_functiondef('public.set_cosm(text,text)'::regprocedure);
  if position('''galaxie''' in d) = 0 then
    d := replace(d, $r$k = 'vbg' and (v is null or v in ('circuit','tokyo','ring','desert','monaco')) then$r$,
      $r$k = 'vbg' and (v is null or v in ('circuit','tokyo','ring','desert','monaco','aurore','hyper','galaxie')) then
    if v in ('aurore','hyper','galaxie') and not _is_pro(u) then raise exception 'Ce fond est réservé aux membres Paddock Pro.'; end if;$r$);
    if position('''galaxie''' in d) = 0 then raise exception 'set_cosm : ligne vbg introuvable, rien n''a été changé.'; end if;
    execute d;
  end if;
end $x$;
