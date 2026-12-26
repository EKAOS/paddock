-- Modération : vider la liste des erreurs des joueurs ou des photos cassées
create or replace function public.mod_clear_logs(what text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  if what = 'errors' then delete from client_errors;
  elsif what = 'imgs' then delete from broken_imgs;
  else raise exception 'Liste inconnue.'; end if;
end $f$;
revoke all on function public.mod_clear_logs(text) from public, anon;
grant execute on function public.mod_clear_logs(text) to authenticated;
notify pgrst, 'reload schema';
