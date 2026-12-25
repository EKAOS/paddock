-- Chat : voir qui a mis chaque réaction (appui long sur une réaction).
create or replace function public.gchat_reactors(id_ bigint) returns jsonb
language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_object_agg(emoji, names), '{}'::jsonb) from (
    select r.emoji, jsonb_agg(p.username order by r.at) filter (where p.username is not null) names
    from gchat_reacts r left join profiles p on p.id = r.user_id
    where r.msg_id = id_ and auth.uid() is not null group by r.emoji) x $f$;
revoke all on function public.gchat_reactors(bigint) from public, anon;
grant execute on function public.gchat_reactors(bigint) to authenticated;
notify pgrst, 'reload schema';
