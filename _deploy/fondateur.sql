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

-- ============ réactions (emojis) et mode muet dans le chat ============
create table if not exists public.gchat_reacts(msg_id bigint not null, user_id uuid not null, emoji text not null, at timestamptz not null default now(), primary key (msg_id, user_id, emoji));
alter table public.gchat_reacts enable row level security;
create table if not exists public.gchat_mutes(user_id uuid primary key, until timestamptz not null, by_name text, at timestamptz not null default now());
alter table public.gchat_mutes enable row level security;

create or replace function public.gchat_react(id_ bigint, emoji text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if emoji not in ('👍','❤️','😂','🔥','😮','😢','🏎️','👑') then raise exception 'Emoji non disponible.'; end if;
  if not exists (select 1 from gchat where id = id_ and not deleted) then raise exception 'Message introuvable.'; end if;
  if exists (select 1 from gchat_reacts where msg_id = id_ and user_id = auth.uid() and gchat_reacts.emoji = gchat_react.emoji) then
    delete from gchat_reacts where msg_id = id_ and user_id = auth.uid() and gchat_reacts.emoji = gchat_react.emoji;
  else
    insert into gchat_reacts(msg_id, user_id, emoji) values (id_, auth.uid(), emoji);
  end if;
end $f$;

create or replace function public.gchat_mute(name text, hours int) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('chat');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if exists (select 1 from jsonb_each_text((select to_jsonb(p) from profiles p where p.id = t)) e where (e.key ilike '%admin%' or e.key ilike '%mod%') and e.value = 'true') then raise exception 'Impossible de rendre muet un modérateur.'; end if;
  if coalesce(hours, 0) <= 0 then
    delete from gchat_mutes where user_id = t; perform _pd_log(t, 'unmute', null); return;
  end if;
  insert into gchat_mutes(user_id, until, by_name) values (t, now() + make_interval(hours => least(hours, 720)), (select username from profiles where id = auth.uid()))
  on conflict (user_id) do update set until = excluded.until, by_name = excluded.by_name, at = now();
  perform _pd_log(t, 'mute', hours || ' h');
  perform _pd_notif(t, 'Vous ne pouvez plus écrire dans le chat pendant ' || case when hours >= 24 then (hours / 24) || ' jour' || case when hours >= 48 then 's' else '' end else hours || ' h' end || ' (décision de la modération).');
end $f$;

create or replace function public.gchat_send(txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare cs jsonb := coalesce((select v from pd_flags where k = 'chat'), '{}'::jsonb); r text := _pd_role(); mu timestamptz;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if coalesce((select banned from profiles where id = auth.uid()), false) then raise exception 'Compte suspendu.'; end if;
  select until into mu from gchat_mutes where user_id = auth.uid() and until > now();
  if mu is not null then raise exception 'Vous êtes muet dans le chat jusqu''au %.', to_char(mu at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI'); end if;
  if coalesce((cs->>'closed')::boolean, false) and r = '' then raise exception 'Le chat est fermé pour le moment.'; end if;
  txt := trim(coalesce(txt, ''));
  if length(txt) = 0 then return; end if;
  if length(txt) > 300 then raise exception 'Message trop long (300 caractères maximum).'; end if;
  if r = '' and exists (select 1 from gchat where user_id = auth.uid() and at > now() - interval '3 seconds') then raise exception 'Doucement ! Attendez quelques secondes.'; end if;
  insert into gchat(user_id, txt) values (auth.uid(), _gchat_clean(txt));
end $f$;

create or replace function public.gchat_get(after bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare cs jsonb := coalesce((select v from pd_flags where k = 'chat'), '{}'::jsonb); lo bigint;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  select coalesce(min(id), 0) into lo from (select id from gchat where not deleted order by id desc limit 120) z;
  return jsonb_build_object(
    'closed', coalesce((cs->>'closed')::boolean, false), 'pin', cs->>'pin',
    'muted', (select until from gchat_mutes where user_id = auth.uid() and until > now()),
    'msgs', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'u', p.username, 't', m.txt, 'at', m.at,
                'ai', case when p.avatar_img is not null then p.avatar_thumb end, 'ac', p.avatar_card,
                'pro', coalesce(p.pro_permanent, false) or coalesce(p.pro_until > now(), false),
                'adm', exists (select 1 from jsonb_each_text(to_jsonb(p)) e where e.key ilike '%admin%' and e.value = 'true'),
                'mod', exists (select 1 from jsonb_each_text(to_jsonb(p)) e where (e.key ilike '%admin%' or e.key ilike '%mod%') and e.value = 'true')) order by m.id)
              from (select * from gchat where id > coalesce(after, 0) and not deleted order by id desc limit 60) m join profiles p on p.id = m.user_id), '[]'::jsonb),
    'rx', coalesce((select jsonb_object_agg(x.msg_id, x.r) from (
              select msg_id, jsonb_object_agg(emoji, jsonb_build_object('n', n, 'me', me)) r from (
                select msg_id, emoji, count(*) n, bool_or(user_id = auth.uid()) me from gchat_reacts where msg_id >= lo group by msg_id, emoji) y group by msg_id) x), '{}'::jsonb),
    'del', coalesce((select jsonb_agg(id) from gchat where deleted and at > now() - interval '1 day'), '[]'::jsonb));
end $f$;

revoke all on function public.gchat_react(bigint,text), public.gchat_mute(text,int) from public, anon;
grant execute on function public.gchat_react(bigint,text), public.gchat_mute(text,int) to authenticated;

-- ============ parrainages (modération) ============
create or replace function public.mod_referrals() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('full');
  return coalesce((select jsonb_agg(x order by x.n desc, x.u) from (
    select par.username u, count(*) n,
           count(*) filter (where k.id in (select kid from ref_offer)) noel,
           count(*) filter (where k.ref_rewarded) lv5,
           jsonb_agg(jsonb_build_object('u', k.username, 'lv', _lvl(k.xp), 'at', k.created_at, 'ban', coalesce(k.banned, false)) order by k.created_at desc) kids
    from profiles k join profiles par on par.id = k.invited_by
    group by par.username) x), '[]'::jsonb);
end $f$;
revoke all on function public.mod_referrals() from public, anon;
grant execute on function public.mod_referrals() to authenticated;
