-- Liste des membres Pro (abonnés et à vie) pour la modération.
create or replace function public.mod_pro_list() returns table(u text, until timestamptz, perm boolean)
language plpgsql stable security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  return query select p.username::text, p.pro_until, coalesce(p.pro_permanent, false)
    from profiles p where p.pro_until > now() or p.pro_permanent;
end $f$;
revoke all on function public.mod_pro_list() from public, anon;
grant execute on function public.mod_pro_list() to authenticated;
