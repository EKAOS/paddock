-- Réserve les actions sensibles (dons, retraits, cadeaux, boosts, objectif, niveaux, suppression) au fondateur seul.
create or replace function public._pd_need(lv text) returns void
language plpgsql stable security definer set search_path = public as $f$
declare r text := _pd_role();
begin
  if lv = 'founder' then
    if not exists (select 1 from profiles where id = auth.uid() and lower(username) = 'valenting') then
      raise exception 'Réservé au fondateur.'; end if;
    return;
  end if;
  if lv = 'admin' and r <> 'admin' then raise exception 'Réservé aux administrateurs.'; end if;
  if lv = 'full' and r not in ('admin', 'full') then raise exception 'Réservé aux modérateurs.'; end if;
  if lv = 'chat' and r = '' then raise exception 'Réservé aux modérateurs.'; end if;
end $f$;
revoke all on function public._pd_need(text) from public, anon, authenticated;

create or replace function public.am_founder() returns boolean
language sql stable security definer set search_path = public as $f$
  select exists (select 1 from profiles where id = auth.uid() and lower(username) = 'valenting')
$f$;
grant execute on function public.am_founder() to authenticated;

do $x$ declare f record; d text; n int := 0; begin
  for f in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname in ('mod_give','mod_take','mod_gift_all','mod_gift_target','set_boost','mod_comm_set','mod_set_level','mod_set_perm','mod_delete_account','set_maint','mod_notify_all','set_banner','mod_notify_target')
  loop
    d := pg_get_functiondef(f.oid);
    if position('_pd_need(''admin'')' in d) > 0 or position('_pd_role() <> ''admin'' then raise' in d) > 0 then
      d := replace(d, '_pd_need(''admin'')', '_pd_need(''founder'')');
      d := replace(d, 'if _pd_role() <> ''admin'' then raise exception ''Réservé aux administrateurs.''; end if;', 'perform _pd_need(''founder'');');
      execute d; n := n + 1;
    end if;
  end loop;
  raise notice 'fonctions verrouillées : %', n;
end $x$;
