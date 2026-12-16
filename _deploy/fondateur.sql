-- Paddock : badge Fondateur dans le chat (administrateurs)
create or replace function public.gchat_get(after bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare cs jsonb := coalesce((select v from pd_flags where k = 'chat'), '{}'::jsonb);
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  return jsonb_build_object(
    'closed', coalesce((cs->>'closed')::boolean, false), 'pin', cs->>'pin',
    'msgs', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'u', p.username, 't', m.txt, 'at', m.at,
                'ai', case when p.avatar_img is not null then p.avatar_thumb end, 'ac', p.avatar_card,
                'pro', coalesce(p.pro_permanent, false) or coalesce(p.pro_until > now(), false),
                'adm', exists (select 1 from jsonb_each_text(to_jsonb(p)) e where e.key ilike '%admin%' and e.value = 'true'),
                'mod', exists (select 1 from jsonb_each_text(to_jsonb(p)) e where (e.key ilike '%admin%' or e.key ilike '%mod%') and e.value = 'true')) order by m.id)
              from (select * from gchat where id > coalesce(after, 0) and not deleted order by id desc limit 60) m join profiles p on p.id = m.user_id), '[]'::jsonb),
    'del', coalesce((select jsonb_agg(id) from gchat where deleted and at > now() - interval '1 day'), '[]'::jsonb));
end $f$;

-- pastille du chat : nombre de nouveaux messages depuis la dernière visite
create or replace function public.gchat_unread(after bigint default 0) returns jsonb
language sql stable security definer set search_path = public as $f$
  select jsonb_build_object(
    'n', (select count(*) from gchat where id > coalesce(after, 0) and not deleted and user_id <> auth.uid()),
    'last', (select coalesce(max(id), 0) from gchat))
$f$;
revoke all on function public.gchat_unread(bigint) from public, anon;
grant execute on function public.gchat_unread(bigint) to authenticated;
