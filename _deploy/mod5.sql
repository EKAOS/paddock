-- Paddock : modération 5
-- suppression de compte, appels de muet, sanctions groupées, fiche complète (ventes, achats, parrainage, codes, succès),
-- chat (majuscules, bienvenue, épingler, éphémères, réservé Pro, présents, supprimés, badge Nouveau), signalement des messages privés,
-- notifications aux inactifs, cadeaux ciblés, objectif commun, stats (ventes, chat, pages, succès), permissions par modo

-- ============ permissions à la carte ============
alter table public.mod_levels add column if not exists perms jsonb not null default '{}'::jsonb;

create or replace function public._pd_perm(k text) returns void
language plpgsql stable security definer set search_path = public as $f$
declare p jsonb;
begin
  if _pd_role() = 'admin' then return; end if;
  select perms into p from mod_levels where user_id = auth.uid();
  if coalesce(p->>k, 'true') = 'false' then raise exception 'Tu n''as pas cette permission de modération.'; end if;
end $f$;

create or replace function public.my_mod_perms() returns jsonb
language sql stable security definer set search_path = public as $f$
  select jsonb_build_object('lvl', _pd_role(), 'perms', coalesce((select perms from mod_levels where user_id = auth.uid()), '{}'::jsonb))
$f$;

create or replace function public.mod_set_perm(name text, k text, on_ boolean) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('admin');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  insert into mod_levels(user_id, lvl, perms) values (t, 'full', jsonb_build_object(k, on_))
  on conflict (user_id) do update set perms = mod_levels.perms || jsonb_build_object(k, on_);
  perform _pd_log(t, 'perm', k || case when on_ then ' autorisé' else ' retiré' end);
end $f$;

create or replace function public.mod_team() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('full');
  return coalesce((select jsonb_agg(jsonb_build_object('u', p.username, 'lvl', case when coalesce((to_jsonb(p)->>'is_admin')::boolean, false) then 'admin' else coalesce(l.lvl, 'full') end,
      'perms', coalesce(l.perms, '{}'::jsonb),
      'acts', (select count(*) from mod_log g where g.by_id = p.id and g.at > now() - interval '30 days')) order by p.username)
    from profiles p left join mod_levels l on l.user_id = p.id
    where exists (select 1 from jsonb_each_text(to_jsonb(p)) e where (e.key ilike '%admin%' or e.key ilike '%mod%') and e.value = 'true')), '[]'::jsonb);
end $f$;

-- ============ 17. supprimer un compte (à la demande du joueur) ============
create or replace function public.mod_delete_account(name text, confirm text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name); nn text;
begin
  perform _pd_need('admin');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if t = auth.uid() then raise exception 'Tu ne peux pas supprimer ton propre compte ici.'; end if;
  if lower(trim(coalesce(confirm, ''))) <> lower(name) then raise exception 'Recopie exactement le pseudo pour confirmer.'; end if;
  nn := 'supprime_' || left(replace(t::text, '-', ''), 8);
  perform _pd_log(t, 'delete', 'compte supprimé (' || name || ')');
  delete from inventory where user_id = t;
  update wallets set coins = 0, packs = 0 where user_id = t;
  update gchat set deleted = true where user_id = t;
  begin update profiles set plate = null, plate_dep = null where id = t; exception when others then null; end;
  update profiles set username = nn, avatar_img = null, avatar_thumb = null, banner_img = null, banned = true where id = t;
  delete from img_backup where user_id = t;
end $f$;

-- ============ 19. demande de levée du muet ============
create table if not exists public.gchat_appeals(id bigserial primary key, user_id uuid not null, txt text, at timestamptz not null default now(), done boolean not null default false);
alter table public.gchat_appeals enable row level security;

create or replace function public.gchat_appeal(txt text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  if not exists (select 1 from gchat_mutes where user_id = auth.uid() and until > now()) then raise exception 'Tu n''es pas muet.'; end if;
  if exists (select 1 from gchat_appeals where user_id = auth.uid() and not done) then raise exception 'Ta demande est déjà envoyée, un modérateur va la lire.'; end if;
  if length(trim(coalesce(txt, ''))) < 5 then raise exception 'Écris quelques mots d''excuse.'; end if;
  insert into gchat_appeals(user_id, txt) values (auth.uid(), left(trim(txt), 300));
end $f$;

create or replace function public.mod_appeals() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat'); perform _pd_perm('mute');
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'u', p.username, 't', a.txt, 'at', a.at, 'until', m.until) order by a.at)
    from gchat_appeals a join profiles p on p.id = a.user_id left join gchat_mutes m on m.user_id = a.user_id where not a.done), '[]'::jsonb);
end $f$;

create or replace function public.mod_appeal_ok(id_ bigint, accept boolean) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid;
begin
  perform _pd_need('chat'); perform _pd_perm('mute');
  update gchat_appeals set done = true where id = id_ returning user_id into t;
  if t is null then return; end if;
  if accept then
    delete from gchat_mutes where user_id = t;
    perform _pd_log(t, 'unmute', 'excuses acceptées');
    perform _pd_notif(t, 'Excuses acceptées : tu peux de nouveau écrire dans le chat. Merci de rester respectueux !');
  else
    perform _pd_notif(t, 'Ta demande a été refusée : tu restes muet jusqu''à la fin de ta sanction.');
  end if;
end $f$;

-- ============ 20. sanctions groupées ============
create or replace function public.mod_bulk(names text[], action text, hours int, txt text) returns int
language plpgsql security definer set search_path = public as $f$
declare nm text; t uuid; n int := 0; r text := _pd_role();
begin
  perform _pd_need('full');
  if coalesce(array_length(names, 1), 0) = 0 then raise exception 'Sélectionne au moins un compte.'; end if;
  if action = 'ban' and r <> 'admin' then raise exception 'Réservé aux administrateurs.'; end if;
  if action in ('warn', 'ban') and length(trim(coalesce(txt, ''))) < 3 then raise exception 'Écris le motif.'; end if;
  foreach nm in array names loop
    t := _pd_uid(nm);
    continue when t is null or t = auth.uid();
    continue when exists (select 1 from jsonb_each_text((select to_jsonb(p) from profiles p where p.id = t)) e where (e.key ilike '%admin%' or e.key ilike '%mod%') and e.value = 'true');
    if action = 'warn' then
      perform _pd_perm('warn');
      insert into mod_warns(user_id, txt, by_name) values (t, left(trim(txt), 300), (select username from profiles where id = auth.uid()));
      perform _pd_log(t, 'warn', left(trim(txt), 300));
    elsif action = 'mute' then
      perform _pd_perm('mute');
      insert into gchat_mutes(user_id, until, by_name) values (t, now() + make_interval(hours => greatest(1, least(coalesce(hours, 24), 720))), (select username from profiles where id = auth.uid()))
      on conflict (user_id) do update set until = excluded.until, by_name = excluded.by_name, at = now();
      perform _pd_log(t, 'mute', coalesce(hours, 24) || ' h');
      perform _pd_notif(t, 'Vous ne pouvez plus écrire dans le chat pendant ' || coalesce(hours, 24) || ' h (décision de la modération).');
    elsif action = 'ban' then
      update profiles set banned = true where id = t;
      perform _pd_log(t, 'ban', left(trim(txt), 300));
    elsif action = 'unban' then
      perform _pd_need('admin');
      update profiles set banned = false where id = t;
      perform _pd_log(t, 'unban', null);
    else raise exception 'Action inconnue.'; end if;
    n := n + 1;
  end loop;
  return n;
end $f$;

-- ============ 37, 44, 45, 46. fiche : ventes, achats, parrainage, codes, succès ============
create or replace function public.mod_inv3(name text) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name); r jsonb := '{}'::jsonb; lv int;
begin
  perform _pd_need('full'); perform _pd_perm('inv');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  begin
    r := r || jsonb_build_object('sales', coalesce((select jsonb_agg(jsonb_build_object('c', l.card_id, 'h', l.holo, 'p', l.start_price, 'st', l.status, 'end', l.ends_at,
             'top', (select max(amount) from bids b where b.listing_id = l.id),
             'buyer', (select p.username from bids b join profiles p on p.id = b.bidder_id where b.listing_id = l.id order by b.amount desc limit 1)) order by l.created_at desc)
           from (select * from listings where seller_id = t order by created_at desc limit 20) l), '[]'::jsonb));
    r := r || jsonb_build_object('buys', coalesce((select jsonb_agg(jsonb_build_object('c', x.card_id, 'p', x.amount, 'seller', x.seller, 'end', x.ends_at) order by x.ends_at desc) from (
             select l.card_id, b.amount, ps.username seller, l.ends_at from listings l join profiles ps on ps.id = l.seller_id
             join lateral (select bidder_id, amount from bids where listing_id = l.id order by amount desc limit 1) b on true
             where b.bidder_id = t and l.ends_at < now() order by l.ends_at desc limit 20) x), '[]'::jsonb));
  exception when others then null; end;
  r := r || jsonb_build_object(
    'parrain', (select p2.username from profiles p join profiles p2 on p2.id = p.invited_by where p.id = t),
    'kids', coalesce((select jsonb_agg(jsonb_build_object('u', k.username, 'at', k.created_at) order by k.created_at desc) from profiles k where k.invited_by = t), '[]'::jsonb),
    'codes', coalesce((select jsonb_agg(jsonb_build_object('k', c.code, 'at', c.at) order by c.at desc) from cheat_uses c where c.user_id = t), '[]'::jsonb));
  begin select _lvl(xp) into lv from profiles where id = t; exception when others then lv := null; end;
  r := r || jsonb_build_object('xp', (select xp from profiles where id = t), 'lvl', lv,
    'ach', (select count(*) from ach2 where user_id = t), 'ach_tot', (select count(*) from ach2_defs));
  begin r := r || jsonb_build_object('prestige', (select prestige from profiles where id = t), 'title', (select title from profiles where id = t)); exception when others then null; end;
  return r;
end $f$;

-- ============ chat : présence, éphémères, réservé Pro, majuscules, bienvenue, badge Nouveau, supprimés ============
alter table public.gchat add column if not exists expires_at timestamptz;
alter table public.gchat add column if not exists deleted_by text;
alter table public.gchat add column if not exists deleted_at timestamptz;
create table if not exists public.gchat_presence(user_id uuid primary key, at timestamptz not null default now());
alter table public.gchat_presence enable row level security;

create or replace function public.gchat_del(id_ bigint) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid; x text;
begin
  perform _pd_need('chat'); perform _pd_perm('chat_del');
  update gchat set deleted = true, deleted_by = (select username from profiles where id = auth.uid()), deleted_at = now() where id = id_ returning user_id, txt into t, x;
  if t is not null then perform _pd_log(t, 'chat_del', left(x, 200)); end if;
end $f$;

create or replace function public.mod_chat_deleted() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'u', p.username, 't', m.txt, 'at', m.at, 'by', m.deleted_by, 'del', m.deleted_at) order by coalesce(m.deleted_at, m.at) desc)
    from (select * from gchat where deleted and kind <> 'sys' order by coalesce(deleted_at, at) desc limit 30) m join profiles p on p.id = m.user_id), '[]'::jsonb);
end $f$;

create or replace function public.set_chat_pro(on_ boolean) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat'); perform _pd_perm('chatcfg');
  insert into pd_flags(k, v, at) values ('chat', jsonb_build_object('pro_only', on_), now())
  on conflict (k) do update set v = coalesce(pd_flags.v, '{}'::jsonb) || jsonb_build_object('pro_only', on_), at = now();
  perform _pd_log(null, 'chat', case when on_ then 'chat réservé aux Pro' else 'chat ouvert à tous' end);
end $f$;

-- set_chat garde le réglage « réservé Pro »
create or replace function public.set_chat(closed boolean, pin text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat'); perform _pd_perm('chatcfg');
  insert into pd_flags(k, v, at) values ('chat', jsonb_build_object('closed', coalesce(closed, false), 'pin', nullif(left(trim(coalesce(pin, '')), 200), '')), now())
  on conflict (k) do update set v = coalesce(pd_flags.v, '{}'::jsonb) || jsonb_build_object('closed', coalesce(closed, false), 'pin', nullif(left(trim(coalesce(pin, '')), 200), '')), at = now();
  perform _pd_log(null, 'chat', case when closed then 'chat fermé' else 'chat ouvert' end || coalesce(' · épinglé : ' || nullif(trim(pin), ''), ''));
end $f$;

create or replace function public.gchat_ephemeral(txt text, minutes int) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat'); perform _pd_perm('announce');
  txt := trim(coalesce(txt, ''));
  if length(txt) < 2 or length(txt) > 300 then raise exception 'Message : 2 à 300 caractères.'; end if;
  insert into gchat(user_id, txt, kind, expires_at) values (auth.uid(), txt, 'ephem', now() + make_interval(mins => greatest(5, least(coalesce(minutes, 60), 1440))));
end $f$;

drop function if exists public.gchat_send(text);
create or replace function public.gchat_send(txt text, reply bigint default null) returns void
language plpgsql security definer set search_path = public as $f$
declare cs jsonb := coalesce((select v from pd_flags where k = 'chat'), '{}'::jsonb); r text := _pd_role(); mu timestamptz; nid bigint; m text; t uuid; k int := 0; lv int;
        first boolean; up int; lo int;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if coalesce((select banned from profiles where id = auth.uid()), false) then raise exception 'Compte suspendu.'; end if;
  select until into mu from gchat_mutes where user_id = auth.uid() and until > now();
  if mu is not null then raise exception 'Vous êtes muet dans le chat jusqu''au %.', to_char(mu at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI'); end if;
  if coalesce((cs->>'closed')::boolean, false) and r = '' then raise exception 'Le chat est fermé pour le moment.'; end if;
  if coalesce((cs->>'pro_only')::boolean, false) and r = '' and not coalesce((select coalesce(pro_permanent, false) or coalesce(pro_until > now(), false) from profiles where id = auth.uid()), false) then
    raise exception 'Le chat est réservé aux membres Paddock Pro pendant l''événement.'; end if;
  txt := trim(coalesce(txt, ''));
  if length(txt) = 0 then return; end if;
  if length(txt) > 300 then raise exception 'Message trop long (300 caractères maximum).'; end if;
  if r = '' then
    begin select _lvl(xp) into lv from profiles where id = auth.uid(); exception when others then lv := 99; end;
    if coalesce(lv, 99) < 3 then raise exception 'Le chat s''ouvre au niveau 3. Ouvrez encore quelques paquets !'; end if;
    if txt ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|fr|net|org|io|gg|be|ch|ca|me|co|xyz|link|ly|tv|app)\M)' and txt !~* 'paddock\.click' then
      raise exception 'Les liens ne sont pas autorisés dans le chat.'; end if;
    if exists (select 1 from gchat where user_id = auth.uid() and at > now() - interval '3 seconds') then raise exception 'Doucement ! Attendez quelques secondes.'; end if;
    if exists (select 1 from (select g.txt x from gchat g where g.user_id = auth.uid() and g.at > now() - interval '2 minutes' order by g.id desc limit 3) z
               where regexp_replace(_gc_norm(z.x), '[^a-z0-9]', '', 'g') = regexp_replace(_gc_norm(txt), '[^a-z0-9]', '', 'g')) then
      raise exception 'Message identique déjà envoyé : évitez de répéter.'; end if;
    -- anti-CRIS : un message presque tout en majuscules est remis en minuscules
    up := length(regexp_replace(txt, '[^A-ZÀ-Ý]', '', 'g')); lo := length(regexp_replace(txt, '[^a-zß-ÿ]', '', 'g'));
    if up >= 8 and up > 3 * lo then txt := upper(left(lower(txt), 1)) || substr(lower(txt), 2); end if;
  end if;
  if reply is not null and not exists (select 1 from gchat where id = reply and not deleted) then reply := null; end if;
  first := not exists (select 1 from gchat where user_id = auth.uid() and kind = 'msg');
  insert into gchat(user_id, txt, reply_to) values (auth.uid(), _gchat_clean(txt), reply) returning id into nid;
  if first then insert into gchat(user_id, txt, kind) values (auth.uid(), '👋 Bienvenue ' || (select username from profiles where id = auth.uid()) || ' dans le chat !', 'sys'); end if;
  for m in select distinct (regexp_matches(txt, '@([A-Za-z0-9_.-]{3,20})', 'g'))[1] loop
    exit when k >= 3;
    select id into t from profiles where lower(username) = lower(m) and id <> auth.uid() and not coalesce(banned, false);
    if t is not null then perform _pd_notif(t, (select username from profiles where id = auth.uid()) || ' vous a mentionné dans le chat : « ' || left(_gchat_clean(txt), 120) || ' »'); k := k + 1; end if;
  end loop;
  if reply is not null then
    select user_id into t from gchat where id = reply;
    if t is not null and t <> auth.uid() and k < 3 then perform _pd_notif(t, (select username from profiles where id = auth.uid()) || ' vous a répondu dans le chat : « ' || left(_gchat_clean(txt), 120) || ' »'); end if;
  end if;
end $f$;

create or replace function public.gchat_get(after bigint default 0) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare cs jsonb := coalesce((select v from pd_flags where k = 'chat'), '{}'::jsonb); lo bigint;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  insert into gchat_presence(user_id, at) values (auth.uid(), now()) on conflict (user_id) do update set at = now();
  select coalesce(min(id), 0) into lo from (select id from gchat where not deleted order by id desc limit 120) z;
  return jsonb_build_object(
    'closed', coalesce((cs->>'closed')::boolean, false), 'pin', cs->>'pin', 'pro_only', coalesce((cs->>'pro_only')::boolean, false),
    'muted', (select until from gchat_mutes where user_id = auth.uid() and until > now()),
    'appealed', exists (select 1 from gchat_appeals where user_id = auth.uid() and not done),
    'here', coalesce((select jsonb_agg(p.username order by p.username) from gchat_presence g join profiles p on p.id = g.user_id where g.at > now() - interval '90 seconds'), '[]'::jsonb),
    'msgs', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'u', p.username, 't', m.txt, 'at', m.at, 'k', m.kind, 'exp', m.expires_at,
                'ai', case when p.avatar_img is not null then p.avatar_thumb end, 'ac', p.avatar_card,
                'pro', coalesce(p.pro_permanent, false) or coalesce(p.pro_until > now(), false),
                'adm', exists (select 1 from jsonb_each_text(to_jsonb(p)) e where e.key ilike '%admin%' and e.value = 'true'),
                'mod', exists (select 1 from jsonb_each_text(to_jsonb(p)) e where (e.key ilike '%admin%' or e.key ilike '%mod%') and e.value = 'true'),
                'new', coalesce((select u.created_at > now() - interval '7 days' from auth.users u where u.id = p.id), false),
                'rp', (select jsonb_build_object('id', q.id, 'u', qp.username, 't', case when q.deleted then null else left(q.txt, 80) end) from gchat q join profiles qp on qp.id = q.user_id where q.id = m.reply_to),
                'poll', m.poll) order by m.id)
              from (select * from gchat where id > coalesce(after, 0) and not deleted and (expires_at is null or expires_at > now()) order by id desc limit 60) m join profiles p on p.id = m.user_id), '[]'::jsonb),
    'rx', coalesce((select jsonb_object_agg(x.msg_id, x.r) from (
              select msg_id, jsonb_object_agg(emoji, jsonb_build_object('n', n, 'me', me)) r from (
                select msg_id, emoji, count(*) n, bool_or(user_id = auth.uid()) me from gchat_reacts where msg_id >= lo group by msg_id, emoji) y group by msg_id) x), '{}'::jsonb),
    'votes', coalesce((select jsonb_object_agg(v.msg_id, v.r) from (
              select msg_id, jsonb_build_object('c', jsonb_agg(n order by opt), 'o', jsonb_agg(opt order by opt), 'me', max(case when me then opt end)) r from (
                select msg_id, opt, count(*) n, bool_or(user_id = auth.uid()) me from gchat_votes where msg_id >= lo group by msg_id, opt) y group by msg_id) v), '{}'::jsonb),
    'lvl', (select _lvl(xp) from profiles where id = auth.uid()),
    'del', coalesce((select jsonb_agg(id) from gchat where (deleted and at > now() - interval '1 day') or (expires_at between now() - interval '1 day' and now())), '[]'::jsonb));
end $f$;

-- ============ 62. signaler une conversation privée ============
create table if not exists public.dm_reports(id bigserial primary key, by_id uuid not null, target uuid not null, reason text, snap jsonb, at timestamptz not null default now(), done boolean not null default false);
alter table public.dm_reports enable row level security;

create or replace function public.dm_report(name text, reason text, snap jsonb) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if (select count(*) from dm_reports where by_id = auth.uid() and at > now() - interval '1 hour') >= 5 then raise exception 'Trop de signalements, réessayez plus tard.'; end if;
  insert into dm_reports(by_id, target, reason, snap) values (auth.uid(), t, nullif(left(trim(coalesce(reason, '')), 200), ''),
    (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select jsonb_build_object('me', coalesce((e->>'me')::boolean, false), 't', left(e->>'txt', 300)) x from jsonb_array_elements(coalesce(snap, '[]'::jsonb)) e limit 30) z));
end $f$;

create or replace function public.mod_dm_reports() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('full');
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'by', pb.username, 'u', pt.username, 'why', r.reason, 'snap', r.snap, 'at', r.at) order by r.at desc)
    from dm_reports r join profiles pb on pb.id = r.by_id join profiles pt on pt.id = r.target where not r.done), '[]'::jsonb);
end $f$;

create or replace function public.mod_dm_report_done(id_ bigint) returns void
language plpgsql security definer set search_path = public as $f$
begin perform _pd_need('full'); update dm_reports set done = true where id = id_; end $f$;

-- ============ 69, 75. notifications aux inactifs, cadeaux ciblés ============
create or replace function public._pd_target(kind text) returns setof uuid
language plpgsql stable security definer set search_path = public as $f$
begin
  return query
  select p.id from profiles p
  where not coalesce(p.banned, false) and case kind
    when 'all' then true
    when 'pro' then coalesce(p.pro_permanent, false) or coalesce(p.pro_until > now(), false)
    when 'lv1_5' then coalesce(floor(sqrt(coalesce(p.xp, 0) / 50.0))::int + 1, 1) <= 5
    when 'new7' then exists (select 1 from auth.users u where u.id = p.id and u.created_at > now() - interval '7 days')
    when 'active7' then exists (select 1 from visits v where v.user_id = p.id and v.last > now() - interval '7 days')
    when 'inactive7' then not exists (select 1 from visits v where v.user_id = p.id and v.last > now() - interval '7 days')
    when 'inactive30' then not exists (select 1 from visits v where v.user_id = p.id and v.last > now() - interval '30 days')
    else false end;
end $f$;

create or replace function public.mod_target_count(kind text) returns int
language plpgsql security definer set search_path = public as $f$
begin perform _pd_need('admin'); return (select count(*) from _pd_target(kind)); end $f$;

create or replace function public.mod_notify_target(kind text, txt text) returns int
language plpgsql security definer set search_path = public as $f$
declare u uuid; n int := 0;
begin
  perform _pd_need('admin');
  if length(trim(coalesce(txt, ''))) < 3 then raise exception 'Message trop court.'; end if;
  for u in select * from _pd_target(kind) loop perform _pd_notif(u, left(trim(txt), 300)); n := n + 1; end loop;
  perform _pd_log(null, 'notif_' || kind, left(trim(txt), 300));
  return n;
end $f$;

create or replace function public.mod_gift_target(kind text, packs int, coins int, txt text) returns int
language plpgsql security definer set search_path = public as $f$
declare u uuid; n int := 0; m text;
begin
  perform _pd_need('admin');
  packs := greatest(0, least(coalesce(packs, 0), 20)); coins := greatest(0, least(coalesce(coins, 0), 20000));
  if packs = 0 and coins = 0 then raise exception 'Rien à donner.'; end if;
  m := 'Cadeau de l''équipe Paddock : ' || concat_ws(' + ', case when packs > 0 then packs || ' paquet' || case when packs > 1 then 's' else '' end end,
       case when coins > 0 then coins || ' pistons' end) || ' !' || coalesce(' ' || nullif(trim(txt), ''), '');
  for u in select * from _pd_target(kind) loop
    update wallets set packs = wallets.packs + mod_gift_target.packs, coins = wallets.coins + mod_gift_target.coins where user_id = u;
    perform _pd_notif(u, left(m, 300)); n := n + 1;
  end loop;
  perform _pd_log(null, 'gift_' || kind, m);
  return n;
end $f$;

-- ============ 82. objectif commun ============
create or replace function public.mod_comm_set(target int) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('admin');
  if coalesce(target, 0) < 50 then raise exception 'Objectif : au moins 50 paquets.'; end if;
  perform _comm_target();
  update community set target = mod_comm_set.target where week = _week_id() and done_at is null;
  if not found then raise exception 'L''objectif de la semaine est déjà atteint (ou pas encore créé : ouvre un paquet puis réessaie).'; end if;
  update community set done_at = now() where week = _week_id() and done_at is null and packs >= mod_comm_set.target;
  perform _pd_log(null, 'comm', 'objectif commun : ' || target || ' paquets');
end $f$;

create or replace function public.mod_comm_get() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('full');
  return (select to_jsonb(c) - 'week' || jsonb_build_object('week', c.week, 'players', (select count(*) from community_contrib x where x.week = c.week)) from community c where c.week = _week_id());
end $f$;

-- ============ 92. pages visitées ============
create table if not exists public.page_views(day date not null, v text not null, n int not null default 0, primary key (day, v));
alter table public.page_views enable row level security;

create or replace function public.log_pages(p jsonb) returns void
language plpgsql security definer set search_path = public as $f$
declare k text; c int; d date := (now() at time zone 'Europe/Paris')::date; i int := 0;
begin
  if auth.uid() is null or jsonb_typeof(p) <> 'object' then return; end if;
  for k, c in select key, least(greatest(coalesce(value::int, 0), 0), 200) from jsonb_each_text(p) loop
    exit when i >= 40;
    if k ~ '^[a-z0-9_-]{1,24}$' and c > 0 then
      insert into page_views(day, v, n) values (d, k, c) on conflict (day, v) do update set n = page_views.n + excluded.n;
    end if;
    i := i + 1;
  end loop;
end $f$;

-- ============ 88, 91, 92, 93. stats ============
create or replace function public.mod_stats3() returns jsonb
language plpgsql security definer set search_path = public as $f$
declare r jsonb := '{}'::jsonb;
begin
  perform _pd_need('full'); perform _pd_perm('stats');
  begin
    r := r || jsonb_build_object(
      'sold', coalesce((select jsonb_agg(jsonb_build_object('c', x.card_id, 'n', x.n, 'avg', x.avg) order by x.n desc) from (
         select l.card_id, count(*) n, round(avg(b.amount)) avg from listings l
         join lateral (select amount from bids where listing_id = l.id order by amount desc limit 1) b on true
         where l.ends_at < now() group by l.card_id order by 2 desc limit 10) x), '[]'::jsonb),
      'top_sales', coalesce((select jsonb_agg(jsonb_build_object('c', x.card_id, 'p', x.amount, 'u', x.u, 'at', x.ends_at) order by x.amount desc) from (
         select l.card_id, b.amount, ps.username u, l.ends_at from listings l join profiles ps on ps.id = l.seller_id
         join lateral (select amount from bids where listing_id = l.id order by amount desc limit 1) b on true
         where l.ends_at < now() order by b.amount desc limit 10) x), '[]'::jsonb));
  exception when others then null; end;
  r := r || jsonb_build_object(
    'chat_days', coalesce((select jsonb_agg(jsonb_build_object('d', g.day, 'n', coalesce(x.n, 0)) order by g.day)
        from generate_series((now() at time zone 'Europe/Paris')::date - 13, (now() at time zone 'Europe/Paris')::date, interval '1 day') g(day)
        left join (select (at at time zone 'Europe/Paris')::date dd, count(*) n from gchat where kind = 'msg' and at > now() - interval '15 days' group by 1) x on x.dd = g.day::date), '[]'::jsonb),
    'chatters', coalesce((select jsonb_agg(jsonb_build_object('u', p.username, 'n', x.n) order by x.n desc) from (
        select user_id, count(*) n from gchat where kind = 'msg' and at > now() - interval '7 days' group by user_id order by 2 desc limit 10) x join profiles p on p.id = x.user_id), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('v', v, 'n', n) order by n desc) from (
        select v, sum(n) n from page_views where day > (now() at time zone 'Europe/Paris')::date - 7 group by v order by 2 desc limit 15) z), '[]'::jsonb),
    'pages_since', (select min(day) from page_views),
    'ach', coalesce((select jsonb_agg(jsonb_build_object('k', d.k, 'n', (select count(*) from ach2 a where a.k = d.k)) order by (select count(*) from ach2 a where a.k = d.k) desc) from ach2_defs d), '[]'::jsonb),
    'players', (select count(*) from profiles where not coalesce(banned, false)));
  return r;
end $f$;

-- ============ permissions ajoutées aux outils existants ============
create or replace function public.mod_warn(name text, txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('chat'); perform _pd_perm('warn');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if length(trim(coalesce(txt, ''))) < 3 then raise exception 'Écrivez le motif de l''avertissement.'; end if;
  insert into mod_warns(user_id, txt, by_name) values (t, left(trim(txt), 300), (select username from profiles where id = auth.uid()));
  perform _pd_log(t, 'warn', left(trim(txt), 300));
end $f$;
create or replace function public.mod_inv(name text) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('chat'); perform _pd_perm('inv');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  return jsonb_build_object(
    'inv', case when _pd_role() <> 'chat' then coalesce((select jsonb_agg(to_jsonb(i) - 'user_id') from inventory i where i.user_id = t), '[]'::jsonb) else '[]'::jsonb end,
    'coins', (select coins from wallets where user_id = t), 'packs', (select w.packs from wallets w where w.user_id = t),
    'banned', (select banned from profiles where id = t),
    'warns', (select count(*) from mod_warns where user_id = t),
    'since', (select created_at from auth.users where id = t),
    'hasimg', (select avatar_img is not null from profiles where id = t), 'hasban', (select banner_img is not null from profiles where id = t),
    'hist', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'k', l.kind, 't', l.txt, 'by', l.by_name) order by l.at desc)
                      from (select * from mod_log where target = t order by at desc limit 40) l), '[]'::jsonb),
    'wl', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'at', w.at, 't', w.txt, 'by', w.by_name) order by w.at desc) from mod_warns w where w.user_id = t), '[]'::jsonb),
    'notes', case when _pd_role() <> 'chat' then coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'at', n.at, 't', n.txt, 'by', n.by_name) order by n.at desc) from mod_notes n where n.target = t), '[]'::jsonb) else '[]'::jsonb end,
    'alts', (select coalesce(jsonb_agg(distinct p.username), '[]'::jsonb) from (
               select d2.user_id from devices d1 join devices d2 on d2.dev = d1.dev and d2.user_id <> t where d1.user_id = t
               union
               select u2.id from auth.users u1 join auth.users u2 on u2.raw_user_meta_data->>'device' = u1.raw_user_meta_data->>'device' and u2.id <> t
               where u1.id = t and coalesce(u1.raw_user_meta_data->>'device', '') <> '') a join profiles p on p.id = a.user_id));
end $f$;
create or replace function public.mod_note(name text, txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('full'); perform _pd_perm('notes');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if length(trim(coalesce(txt, ''))) < 2 then raise exception 'Note vide.'; end if;
  insert into mod_notes(target, by_name, txt) values (t, (select username from profiles where id = auth.uid()), left(trim(txt), 500));
end $f$;
create or replace function public.mod_note_del(id_ bigint) returns void
language plpgsql security definer set search_path = public as $f$
begin perform _pd_need('full'); perform _pd_perm('notes'); delete from mod_notes where id = id_; end $f$;
create or replace function public.mod_unwarn(id_ bigint) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid; x text;
begin
  perform _pd_need('full'); perform _pd_perm('warn');
  delete from mod_warns where id = id_ returning user_id, txt into t, x;
  if t is null then raise exception 'Avertissement introuvable.'; end if;
  perform _pd_log(t, 'unwarn', x);
end $f$;
create or replace function public.mod_rename(name text, newname text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name); old text;
begin
  perform _pd_need('full'); perform _pd_perm('rename');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  newname := trim(coalesce(newname, ''));
  if newname !~ '^[A-Za-z0-9_.-]{3,20}$' then raise exception 'Nouveau pseudo : 3 à 20 caractères (lettres, chiffres, _ . -).'; end if;
  if exists (select 1 from profiles where lower(username) = lower(newname) and id <> t) then raise exception 'Ce pseudo est déjà pris.'; end if;
  select username into old from profiles where id = t;
  update profiles set username = newname where id = t;
  perform _pd_log(t, 'rename', old || ' → ' || newname);
  perform _pd_notif(t, 'Votre pseudo a été changé en « ' || newname || ' » par la modération.');
end $f$;
create or replace function public.mod_clear_img(name text, what text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name); d text; th text;
begin
  perform _pd_need('full'); perform _pd_perm('images');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  delete from img_backup where at < now() - interval '30 days';
  if what = 'banner' then
    select banner_img into d from profiles where id = t;
    if d is not null then insert into img_backup(user_id, what, data) values (t, 'banner', d) on conflict on constraint img_backup_pkey do update set data = excluded.data, thumb = null, at = now(); end if;
    update profiles set banner_img = null where id = t;
  else
    select avatar_img, avatar_thumb into d, th from profiles where id = t;
    if d is not null then insert into img_backup(user_id, what, data, thumb) values (t, 'avatar', d, th) on conflict on constraint img_backup_pkey do update set data = excluded.data, thumb = excluded.thumb, at = now(); end if;
    update profiles set avatar_img = null, avatar_thumb = null where id = t;
  end if;
  perform _pd_log(t, 'img', case when what = 'banner' then 'bannière supprimée' else 'photo de profil supprimée' end);
  perform _pd_notif(t, case when what = 'banner' then 'Votre bannière' else 'Votre photo de profil' end || ' a été retirée par la modération.');
end $f$;
create or replace function public.mod_notify(name text, txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('full'); perform _pd_perm('notify');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if length(trim(coalesce(txt, ''))) < 2 then raise exception 'Message vide.'; end if;
  perform _pd_notif(t, left(trim(txt), 300));
  insert into mod_msgs(user_id, txt, by_name) values (t, left(trim(txt), 300), (select username from profiles where id = auth.uid()));
  perform _pd_log(t, 'notif', left(trim(txt), 300));
end $f$;
create or replace function public.mod_stats() returns jsonb
language plpgsql security definer set search_path = public as $f$
declare d date := (now() at time zone 'Europe/Paris')::date; npro int;
begin
  perform _pd_need('full'); perform _pd_perm('stats');
  select count(*) into npro from profiles where not coalesce(banned, false) and (coalesce(pro_permanent, false) or coalesce(pro_until > now(), false));
  insert into pro_daily(day, n) values (d, npro) on conflict (day) do update set n = excluded.n;
  return jsonb_build_object(
    'days', coalesce((select jsonb_agg(jsonb_build_object('d', g.day, 'u', coalesce(v.u, 0), 'c', coalesce(v.c, 0)) order by g.day)
              from generate_series(d - 29, d, interval '1 day') g(day)
              left join (select day, count(*) u, sum(n) c from visits where day > d - 30 group by day) v on v.day = g.day::date), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('h', x.h, 'u', x.u) order by x.h) from (
              select extract(hour from h at time zone 'Europe/Paris')::int h, count(*) u from visits_h where h > now() - interval '14 days' group by 1) x), '[]'::jsonb),
    'pk_d', (select coalesce(sum(n), 0) from pack_log where day = d),
    'pk_w', (select coalesce(sum(n), 0) from pack_log where day >= date_trunc('week', d)::date),
    'pk_m', (select coalesce(sum(n), 0) from pack_log where day >= date_trunc('month', d)::date),
    'pk_since', (select min(day) from pack_log),
    'pk_top', coalesce((select jsonb_agg(jsonb_build_object('u', p.username, 'n', l.n) order by l.n desc)
              from (select user_id, n from pack_log where day = d order by n desc limit 10) l join profiles p on p.id = l.user_id), '[]'::jsonb),
    'coins', (select coalesce(sum(coins), 0) from wallets w join profiles p on p.id = w.user_id and not coalesce(p.banned, false)),
    'coins_avg', (select coalesce(round(avg(coins)), 0) from wallets w join profiles p on p.id = w.user_id and not coalesce(p.banned, false)),
    'coins_top', coalesce((select jsonb_agg(jsonb_build_object('u', x.username, 'c', x.coins) order by x.coins desc) from (
              select p.username, w.coins from wallets w join profiles p on p.id = w.user_id and not coalesce(p.banned, false) order by w.coins desc limit 5) x), '[]'::jsonb),
    'pro', npro,
    'pro_hist', coalesce((select jsonb_agg(jsonb_build_object('d', day, 'n', n) order by day) from (select * from pro_daily order by day desc limit 30) z), '[]'::jsonb));
end $f$;
create or replace function public.mod_watch() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('full'); perform _pd_perm('watch');
  return jsonb_build_object(
    -- même appareil, plusieurs comptes
    'multi', coalesce((select jsonb_agg(jsonb_build_object('n', x.n, 'users', x.users) order by x.n desc) from (
       select count(distinct a.user_id) n, jsonb_agg(distinct p.username) users from (
         select user_id, dev from devices
         union select id, raw_user_meta_data->>'device' from auth.users where coalesce(raw_user_meta_data->>'device', '') <> '') a
       join profiles p on p.id = a.user_id group by a.dev having count(distinct a.user_id) > 1 order by 1 desc limit 30) x), '[]'::jsonb),
    -- enchères : un joueur qui enchérit très souvent sur le même vendeur
    'bids', coalesce((select jsonb_agg(jsonb_build_object('b', pb.username, 's', ps.username, 'n', x.n, 'tot', x.tot) order by x.n desc) from (
       select b.bidder_id, l.seller_id, count(distinct l.id) n,
              (select count(distinct b2.listing_id) from bids b2 where b2.bidder_id = b.bidder_id) tot
       from bids b join listings l on l.id = b.listing_id where b.bidder_id <> l.seller_id
       group by b.bidder_id, l.seller_id having count(distinct l.id) >= 3 order by 3 desc limit 20) x
       join profiles pb on pb.id = x.bidder_id join profiles ps on ps.id = x.seller_id), '[]'::jsonb),
    -- cartes numérotées
    'numbered', coalesce((select jsonb_agg(jsonb_build_object('c', n.card_id, 's', n.serial, 'u', p.username) order by n.card_id, n.serial)
       from numbered n join profiles p on p.id = n.user_id), '[]'::jsonb));
end $f$;
create or replace function public.set_badwords(words text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat'); perform _pd_perm('chatcfg');
  insert into pd_flags(k, v, at) values ('badwords', coalesce((select jsonb_agg(distinct lower(trim(w))) from unnest(string_to_array(coalesce(words, ''), ',')) w where length(trim(w)) > 1), '[]'::jsonb), now())
  on conflict (k) do update set v = excluded.v, at = now();
end $f$;
create or replace function public.gchat_mute(name text, hours int) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('chat'); perform _pd_perm('mute');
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
create or replace function public.mod_referrals() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('full'); perform _pd_perm('watch');
  return coalesce((select jsonb_agg(x order by x.n desc, x.u) from (
    select par.username u, count(*) n,
           count(*) filter (where k.id in (select kid from ref_offer)) noel,
           count(*) filter (where k.ref_rewarded) lv5,
           jsonb_agg(jsonb_build_object('u', k.username, 'lv', _lvl(k.xp), 'at', k.created_at, 'ban', coalesce(k.banned, false)) order by k.created_at desc) kids
    from profiles k join profiles par on par.id = k.invited_by
    group by par.username) x), '[]'::jsonb);
end $f$;
create or replace function public.mod_restore_img(name text, what text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name); b img_backup;
begin
  perform _pd_need('full'); perform _pd_perm('images');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  select * into b from img_backup where user_id = t and img_backup.what = mod_restore_img.what and at > now() - interval '30 days';
  if b.user_id is null then raise exception 'Aucune copie à restaurer.'; end if;
  if what = 'banner' then update profiles set banner_img = b.data where id = t;
  else update profiles set avatar_img = b.data, avatar_thumb = b.thumb where id = t; end if;
  delete from img_backup where user_id = t and img_backup.what = mod_restore_img.what;
  perform _pd_log(t, 'img', case when what = 'banner' then 'bannière restaurée' else 'photo de profil restaurée' end);
  perform _pd_notif(t, case when what = 'banner' then 'Votre bannière' else 'Votre photo de profil' end || ' a été remise : c''était une erreur, désolé !');
end $f$;
create or replace function public.mod_reset(name text, what text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('full'); perform _pd_perm('rename');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if what = 'plate' then update profiles set plate = null, plate_dep = null where id = t;
  elsif what = 'invite' then execute 'update profiles set custom_invite = null where id = $1' using t;
  else raise exception 'Inconnu.'; end if;
  perform _pd_log(t, 'reset', case when what = 'plate' then 'plaque réinitialisée' else 'code d''invitation réinitialisé' end);
  perform _pd_notif(t, case when what = 'plate' then 'Votre plaque' else 'Votre code d''invitation personnalisé' end || ' a été réinitialisé par la modération.');
end $f$;
create or replace function public.mod_watch_set(name text, on_ boolean, note text default null) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('full'); perform _pd_perm('watch');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if on_ then insert into mod_watchlist(user_id, by_id, by_name, note) values (t, auth.uid(), (select username from profiles where id = auth.uid()), nullif(left(trim(coalesce(note, '')), 200), ''))
              on conflict (user_id) do update set by_id = excluded.by_id, by_name = excluded.by_name, note = coalesce(excluded.note, mod_watchlist.note), at = now();
  else delete from mod_watchlist where user_id = t; end if;
  perform _pd_log(t, case when on_ then 'watch' else 'unwatch' end, nullif(trim(coalesce(note, '')), ''));
end $f$;
create or replace function public.mod_inv2(name text) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('chat'); perform _pd_perm('inv');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  return jsonb_build_object(
    'visits', coalesce((select jsonb_agg(jsonb_build_object('d', day, 'n', n, 'last', last, 'secs', secs) order by day desc) from (select * from visits where user_id = t order by day desc limit 14) v), '[]'::jsonb),
    'hours', coalesce((select jsonb_agg(h order by h desc) from (select h from visits_h where user_id = t order by h desc limit 40) z), '[]'::jsonb),
    'chat', coalesce((select jsonb_agg(jsonb_build_object('id', id, 't', txt, 'at', at, 'del', deleted) order by id desc) from (select * from gchat where user_id = t order by id desc limit 20) c), '[]'::jsonb),
    'bak', jsonb_build_object('avatar', exists (select 1 from img_backup where user_id = t and what = 'avatar' and at > now() - interval '30 days'),
                              'banner', exists (select 1 from img_backup where user_id = t and what = 'banner' and at > now() - interval '30 days')),
    'watch', (select jsonb_build_object('by', by_name, 'note', note, 'at', at) from mod_watchlist where user_id = t),
    'devban', exists (select 1 from devices d join banned_devices b on b.dev = d.dev where d.user_id = t),
    'muted', (select until from gchat_mutes where user_id = t and until > now()),
    'plate', (select plate from profiles where id = t),
    'risk', _risk(t));
end $f$;
create or replace function public.mod_watch2() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('full'); perform _pd_perm('watch');
  return jsonb_build_object(
    'risk', coalesce((select jsonb_agg(y.x order by (y.x->'r'->>'s')::int desc) from (
        select y0.x from (
          select jsonb_build_object('u', p.username, 'r', _risk(p.id)) x from profiles p
          where not coalesce(p.banned, false) and p.id in (
            select user_id from devices union select user_id from mod_warns union select target from mod_log where target is not null
            union select b.bidder_id from bids b union select invited_by from profiles where invited_by is not null)) y0
        where (y0.x->'r'->>'s')::int >= 20 order by (y0.x->'r'->>'s')::int desc limit 25) y), '[]'::jsonb),
    'watch', coalesce((select jsonb_agg(jsonb_build_object('u', p.username, 'by', w.by_name, 'note', w.note, 'at', w.at,
                 'last', (select max(last) from visits v where v.user_id = w.user_id)) order by w.at desc)
               from mod_watchlist w join profiles p on p.id = w.user_id), '[]'::jsonb),
    'devbans', (select count(*) from banned_devices),
    'badnames', coalesce((select v from pd_flags where k = 'badnames'), '[]'::jsonb));
end $f$;
create or replace function public.mod_stats2() returns jsonb
language plpgsql security definer set search_path = public as $f$
declare d date := (now() at time zone 'Europe/Paris')::date;
begin
  perform _pd_need('full'); perform _pd_perm('stats');
  return (with seen as (
      select p.id, p.username, p.created_at,
             greatest((select max(last) from visits v where v.user_id = p.id),
                      (select e.value::timestamptz from jsonb_each_text(to_jsonb(p)) e where e.key ilike '%seen%' and e.value ~ '^\d{4}-' limit 1)) as last
      from profiles p where not coalesce(p.banned, false))
    select jsonb_build_object(
      'a1', (select count(*) from seen where last > now() - interval '1 day'),
      'a7', (select count(*) from seen where last > now() - interval '7 days'),
      'a30', (select count(*) from seen where last > now() - interval '30 days'),
      'i7', (select count(*) from seen where last <= now() - interval '7 days' or last is null),
      'i30', (select count(*) from seen where last <= now() - interval '30 days' or last is null),
      'gone', coalesce((select jsonb_agg(jsonb_build_object('u', username, 'last', last) order by last desc) from (
                select * from seen where last between now() - interval '30 days' and now() - interval '7 days' order by last desc limit 20) g), '[]'::jsonb),
      'ret', (select jsonb_build_object('n', count(*), 'back', count(*) filter (where exists (
                select 1 from visits v where v.user_id = u.id and v.day = ((u.created_at at time zone 'Europe/Paris')::date + 1))))
              from auth.users u where u.created_at > now() - interval '30 days' and u.created_at < now() - interval '2 days'
                and u.created_at > (select coalesce(min(day), now()::date)::timestamptz from visits)),
      'signups', coalesce((select jsonb_agg(jsonb_build_object('d', g.day, 'n', coalesce(x.n, 0)) order by g.day)
                 from generate_series(d - 29, d, interval '1 day') g(day)
                 left join (select (created_at at time zone 'Europe/Paris')::date dd, count(*) n from auth.users where created_at > now() - interval '31 days' group by 1) x on x.dd = g.day::date), '[]'::jsonb),
      'origin', (select jsonb_build_object(
                  'ref', count(*) filter (where p.invited_by is not null),
                  'google', count(*) filter (where p.invited_by is null and coalesce(u.raw_app_meta_data->>'provider', 'email') = 'google'),
                  'apple', count(*) filter (where p.invited_by is null and coalesce(u.raw_app_meta_data->>'provider', 'email') = 'apple'),
                  'email', count(*) filter (where p.invited_by is null and coalesce(u.raw_app_meta_data->>'provider', 'email') not in ('google', 'apple')),
                  'ref30', count(*) filter (where p.invited_by is not null and u.created_at > now() - interval '30 days'),
                  'tot30', count(*) filter (where u.created_at > now() - interval '30 days'))
                from profiles p join auth.users u on u.id = p.id),
      'play', (select jsonb_build_object(
                  'today', coalesce(round(avg(secs) filter (where day = d and secs > 0)), 0),
                  'week', coalesce(round(avg(secs) filter (where day > d - 7 and secs > 0)), 0),
                  'tot_today', coalesce(sum(secs) filter (where day = d), 0),
                  'since', (select min(day) from visits where secs > 0)) from visits),
      'top_play', coalesce((select jsonb_agg(jsonb_build_object('u', p.username, 's', v.secs) order by v.secs desc) from (
                  select user_id, secs from visits where day = d and secs > 0 order by secs desc limit 5) v join profiles p on p.id = v.user_id), '[]'::jsonb)));
end $f$;
create or replace function public.gchat_announce(txt text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat'); perform _pd_perm('announce');
  txt := trim(coalesce(txt, ''));
  if length(txt) < 2 or length(txt) > 300 then raise exception 'Annonce : 2 à 300 caractères.'; end if;
  insert into gchat(user_id, txt, kind) values (auth.uid(), txt, 'ann');
end $f$;
create or replace function public.gchat_poll(question text, opts text) returns void
language plpgsql security definer set search_path = public as $f$
declare o text[];
begin
  perform _pd_need('chat'); perform _pd_perm('announce');
  select array_agg(left(trim(x), 40)) into o from unnest(string_to_array(coalesce(opts, ''), '|')) x where length(trim(x)) > 0;
  if length(trim(coalesce(question, ''))) < 3 then raise exception 'Écrivez la question.'; end if;
  if coalesce(array_length(o, 1), 0) < 2 or array_length(o, 1) > 4 then raise exception 'Il faut 2 à 4 réponses.'; end if;
  insert into gchat(user_id, txt, kind, poll) values (auth.uid(), left(trim(question), 200), 'poll', to_jsonb(o));
end $f$;
create or replace function public.mod_chat_reports() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat'); perform _pd_perm('chat_del');
  return coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    select jsonb_build_object('id', m.id, 'u', p.username, 't', m.txt, 'at', max(r.at), 'n', count(*), 'why', jsonb_agg(distinct r.reason) filter (where r.reason is not null),
                              'by', jsonb_agg(distinct pb.username)) x
    from gchat_reports r join gchat m on m.id = r.msg_id join profiles p on p.id = m.user_id join profiles pb on pb.id = r.by_id
    where not r.done and not m.deleted group by m.id, p.username, m.txt) y), '[]'::jsonb);
end $f$;
create or replace function public.mod_chat_report_done(id_ bigint) returns void
language plpgsql security definer set search_path = public as $f$
begin perform _pd_need('chat'); perform _pd_perm('chat_del'); update gchat_reports set done = true where msg_id = id_; end $f$;

grant execute on function public.my_mod_perms() to authenticated;
do $g$ declare f text; begin
  foreach f in array array['mod_set_perm(text,text,boolean)','mod_team()','mod_delete_account(text,text)','gchat_appeal(text)','mod_appeals()','mod_appeal_ok(bigint,boolean)',
    'mod_bulk(text[],text,int,text)','mod_inv3(text)','gchat_del(bigint)','mod_chat_deleted()','set_chat_pro(boolean)','set_chat(boolean,text)','gchat_ephemeral(text,int)',
    'gchat_send(text,bigint)','gchat_get(bigint)','dm_report(text,text,jsonb)','mod_dm_reports()','mod_dm_report_done(bigint)','mod_target_count(text)',
    'mod_notify_target(text,text)','mod_gift_target(text,int,int,text)','mod_comm_set(int)','mod_comm_get()','log_pages(jsonb)','mod_stats3()','my_mod_perms()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $g$;
revoke all on function public._pd_perm(text), public._pd_target(text) from public, anon, authenticated;
