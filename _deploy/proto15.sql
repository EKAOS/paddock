-- Prototype du mois : 15 exemplaires au lieu de 100
create or replace function public._proto_try(u uuid) returns void language plpgsql security definer set search_path = public as $$
declare mm date := date_trunc('month', now() at time zone 'Europe/Paris')::date; c int := _proto_card(mm); k int;
begin
  if random() >= 0.015 then return; end if;
  if exists (select 1 from proto_ed where user_id = u and m = mm) then return; end if;
  perform pg_advisory_xact_lock(77002, extract(month from mm)::int);
  select count(*) into k from proto_ed where m = mm;
  if k >= 15 then return; end if;
  insert into proto_ed(user_id, m, card_id, num) values (u, mm, c, k + 1) on conflict do nothing;
  if found then perform _give(u, c, false); end if;
end $$;
create or replace function public.get_proto() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('card', _proto_card(date_trunc('month', now() at time zone 'Europe/Paris')::date),
    'left', greatest(0, 15 - (select count(*) from proto_ed where m = date_trunc('month', now() at time zone 'Europe/Paris')::date)),
    'mine', coalesce((select jsonb_agg(jsonb_build_array(card_id, num, m) order by m) from proto_ed where user_id = _uid()), '[]'::jsonb));
$$;
revoke all on function public._proto_try(uuid) from public, anon, authenticated;
revoke all on function public.get_proto() from public, anon;
grant execute on function public.get_proto() to authenticated;
