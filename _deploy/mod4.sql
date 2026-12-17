-- Paddock : modération 4 (images restaurables, plaque, appareils bannis, pseudos interdits, score de risque,
-- joueurs surveillés, historique de connexion, chat : signalements, liens, anti-spam, niveau 3, annonces, sondages,
-- réponses, mentions ; stats : inactifs, inscriptions, origine, temps de jeu)

-- ============ 2. images retirées : copie gardée 30 jours ============
create table if not exists public.img_backup(user_id uuid not null, what text not null, data text, thumb text, at timestamptz not null default now(), primary key (user_id, what));
alter table public.img_backup enable row level security;

create or replace function public.mod_clear_img(name text, what text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name); d text; th text;
begin
  perform _pd_need('full');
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

create or replace function public.mod_restore_img(name text, what text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name); b img_backup;
begin
  perform _pd_need('full');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  select * into b from img_backup where user_id = t and img_backup.what = mod_restore_img.what and at > now() - interval '30 days';
  if b.user_id is null then raise exception 'Aucune copie à restaurer.'; end if;
  if what = 'banner' then update profiles set banner_img = b.data where id = t;
  else update profiles set avatar_img = b.data, avatar_thumb = b.thumb where id = t; end if;
  delete from img_backup where user_id = t and img_backup.what = mod_restore_img.what;
  perform _pd_log(t, 'img', case when what = 'banner' then 'bannière restaurée' else 'photo de profil restaurée' end);
  perform _pd_notif(t, case when what = 'banner' then 'Votre bannière' else 'Votre photo de profil' end || ' a été remise : c''était une erreur, désolé !');
end $f$;

-- ============ 8. réinitialiser la plaque ou le code d'invitation perso ============
create or replace function public.mod_reset(name text, what text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('full');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if what = 'plate' then update profiles set plate = null, plate_dep = null where id = t;
  elsif what = 'invite' then execute 'update profiles set custom_invite = null where id = $1' using t;
  else raise exception 'Inconnu.'; end if;
  perform _pd_log(t, 'reset', case when what = 'plate' then 'plaque réinitialisée' else 'code d''invitation réinitialisé' end);
  perform _pd_notif(t, case when what = 'plate' then 'Votre plaque' else 'Votre code d''invitation personnalisé' end || ' a été réinitialisé par la modération.');
end $f$;

-- ============ 17. appareils bannis ============
create table if not exists public.banned_devices(dev text primary key, by_name text, from_user text, at timestamptz not null default now());
alter table public.banned_devices enable row level security;

create or replace function public.mod_ban_device(name text, on_ boolean) returns int
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name); n int := 0; d text;
begin
  perform _pd_need('admin');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  for d in select dev from devices where user_id = t
           union select raw_user_meta_data->>'device' from auth.users where id = t and coalesce(raw_user_meta_data->>'device', '') <> '' loop
    if on_ then insert into banned_devices(dev, by_name, from_user) values (d, (select username from profiles where id = auth.uid()), name) on conflict do nothing;
    else delete from banned_devices where dev = d; end if;
    n := n + 1;
  end loop;
  perform _pd_log(t, case when on_ then 'devban' else 'devunban' end, n || ' appareil(s)');
  return n;
end $f$;

-- ============ 18. pseudos interdits ============
create or replace function public._name_bad(nm text) returns boolean language plpgsql stable security definer set search_path = public as $f$
declare tok text; w text; base text[]; extra text[];
begin
  base := _gc_badlist();
  select coalesce(array_agg(lower(trim(v))), '{}') into extra from jsonb_array_elements_text(coalesce((select v from pd_flags where k = 'badnames'), '[]'::jsonb)) v;
  foreach w in array extra loop if length(w) > 1 and _gc_norm(nm) like '%' || _gc_norm(w) || '%' then return true; end if; end loop;
  foreach tok in array regexp_split_to_array(_gc_norm(regexp_replace(nm, '([a-z])([A-Z])', '\1_\2', 'g')), '[^a-z]+') loop
    if length(tok) < 2 then continue; end if;
    foreach w in array base loop
      if position(' ' in w) > 0 then continue; end if;
      if right(w, 1) = '*' then if length(left(w, -1)) >= 3 and tok like _gc_norm(left(w, -1)) || '%' then return true; end if;
      elsif length(w) >= 3 and tok = _gc_norm(w) then return true; end if;
    end loop;
  end loop;
  return false;
exception when others then return false;
end $f$;

create or replace function public._name_check() returns trigger language plpgsql security definer set search_path = public as $f$
begin
  if new.username is not null and (tg_op = 'INSERT' or new.username is distinct from old.username) and _name_bad(new.username) then
    raise exception 'Ce pseudo n''est pas autorisé.';
  end if;
  return new;
end $f$;
drop trigger if exists name_check on public.profiles;
create trigger name_check before insert or update of username on public.profiles for each row execute function public._name_check();

create or replace function public.set_badnames(words text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('full');
  insert into pd_flags(k, v, at) values ('badnames', coalesce((select jsonb_agg(distinct lower(trim(w))) from unnest(string_to_array(coalesce(words, ''), ',')) w where length(trim(w)) > 1), '[]'::jsonb), now())
  on conflict (k) do update set v = excluded.v, at = now();
end $f$;

-- ============ 33. joueurs surveillés ============
create table if not exists public.mod_watchlist(user_id uuid primary key, by_id uuid, by_name text, note text, at timestamptz not null default now());
alter table public.mod_watchlist enable row level security;

create or replace function public.mod_watch_set(name text, on_ boolean, note text default null) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('full');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if on_ then insert into mod_watchlist(user_id, by_id, by_name, note) values (t, auth.uid(), (select username from profiles where id = auth.uid()), nullif(left(trim(coalesce(note, '')), 200), ''))
              on conflict (user_id) do update set by_id = excluded.by_id, by_name = excluded.by_name, note = coalesce(excluded.note, mod_watchlist.note), at = now();
  else delete from mod_watchlist where user_id = t; end if;
  perform _pd_log(t, case when on_ then 'watch' else 'unwatch' end, nullif(trim(coalesce(note, '')), ''));
end $f$;

-- ============ connexions : temps de jeu, appareil banni, alerte surveillance ============
alter table public.visits add column if not exists secs int not null default 0;

drop function if exists public.log_visit();
create or replace function public.log_visit(dev text default null) returns void
language plpgsql security definer set search_path = public as $f$
declare d date := (now() at time zone 'Europe/Paris')::date; prev timestamptz; w mod_watchlist;
begin
  if auth.uid() is null then return; end if;
  select max(last) into prev from visits where user_id = auth.uid();
  insert into visits(user_id, day) values (auth.uid(), d)
  on conflict (user_id, day) do update
    set n = visits.n + case when visits.last < now() - interval '30 minutes' then 1 else 0 end,
        secs = visits.secs + case when visits.last > now() - interval '3 minutes' then least(180, extract(epoch from now() - visits.last)::int) else 0 end,
        last = now();
  insert into visits_h(user_id, h) values (auth.uid(), date_trunc('hour', now())) on conflict do nothing;
  if coalesce(log_visit.dev, '') <> '' then
    insert into devices(user_id, dev) values (auth.uid(), left(log_visit.dev, 64)) on conflict on constraint devices_pkey do update set last = now();
    if exists (select 1 from banned_devices b where b.dev = left(log_visit.dev, 64)) and not coalesce((select banned from profiles where id = auth.uid()), false)
       and _pd_role() = '' then
      update profiles set banned = true where id = auth.uid();
      insert into mod_log(by_name, target, target_name, kind, txt) values ('Système', auth.uid(), (select username from profiles where id = auth.uid()), 'ban', 'Appareil banni');
    end if;
  end if;
  -- joueur surveillé : alerte au modérateur à chaque nouvelle session
  if prev is null or prev < now() - interval '30 minutes' then
    select * into w from mod_watchlist where user_id = auth.uid();
    if w.user_id is not null and w.by_id is not null then
      perform _pd_notif(w.by_id, '👁 ' || (select username from profiles where id = auth.uid()) || ' (surveillé) vient de se connecter.');
    end if;
  end if;
end $f$;

-- ============ fiche joueur : connexions, chat, copies d'images, surveillance, risque ============
create or replace function public._risk(t uuid) returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare s int := 0; why text[] := '{}'; n int;
begin
  select count(*) into n from (select d2.user_id from devices d1 join devices d2 on d2.dev = d1.dev and d2.user_id <> t where d1.user_id = t
                               union select u2.id from auth.users u1 join auth.users u2 on u2.raw_user_meta_data->>'device' = u1.raw_user_meta_data->>'device' and u2.id <> t
                               where u1.id = t and coalesce(u1.raw_user_meta_data->>'device', '') <> '') a;
  if n > 0 then s := s + least(40, 20 * n); why := why || (n || ' compte(s) sur le même appareil'); end if;
  select count(*) into n from mod_warns where user_id = t;
  if n > 0 then s := s + least(30, 10 * n); why := why || (n || ' avertissement(s)'); end if;
  select count(*) into n from mod_log where target = t and kind in ('mute', 'chat_del', 'take');
  if n > 0 then s := s + least(20, 5 * n); why := why || (n || ' sanction(s) chat ou retrait'); end if;
  select count(*) into n from (select l.seller_id from bids b join listings l on l.id = b.listing_id where b.bidder_id = t and l.seller_id <> t group by l.seller_id having count(distinct l.id) >= 3) x;
  if n > 0 then s := s + 20; why := why || 'enchères répétées sur le même vendeur'; end if;
  select count(*) into n from profiles k where k.invited_by = t and _ref_same_dev(k.id, t);
  if n > 0 then s := s + 20; why := why || (n || ' filleul(s) sur son appareil'); end if;
  if exists (select 1 from devices d join banned_devices b on b.dev = d.dev where d.user_id = t) then s := s + 40; why := why || 'appareil banni'; end if;
  return jsonb_build_object('s', least(100, s), 'why', to_jsonb(why));
exception when others then return jsonb_build_object('s', least(100, s), 'why', to_jsonb(why));
end $f$;

create or replace function public.mod_inv2(name text) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('chat');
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

-- ============ surveillance : score de risque + liste surveillée ============
create or replace function public.mod_watch2() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('full');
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

-- ============ stats : inactifs, inscriptions, origine, temps de jeu ============
create or replace function public.mod_stats2() returns jsonb
language plpgsql security definer set search_path = public as $f$
declare d date := (now() at time zone 'Europe/Paris')::date;
begin
  perform _pd_need('full');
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

-- ============ chat : niveau 3, liens, anti-spam, annonces, sondages, réponses, mentions, signalements ============
alter table public.gchat add column if not exists kind text not null default 'msg';
alter table public.gchat add column if not exists reply_to bigint;
alter table public.gchat add column if not exists poll jsonb;
create table if not exists public.gchat_votes(msg_id bigint not null, user_id uuid not null, opt int not null, primary key (msg_id, user_id));
alter table public.gchat_votes enable row level security;
create table if not exists public.gchat_reports(id bigserial primary key, msg_id bigint not null, by_id uuid not null, reason text, at timestamptz not null default now(), done boolean not null default false, unique (msg_id, by_id));
alter table public.gchat_reports enable row level security;

drop function if exists public.gchat_send(text);
create or replace function public.gchat_send(txt text, reply bigint default null) returns void
language plpgsql security definer set search_path = public as $f$
declare cs jsonb := coalesce((select v from pd_flags where k = 'chat'), '{}'::jsonb); r text := _pd_role(); mu timestamptz; nid bigint; m text; t uuid; k int := 0; lv int;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if coalesce((select banned from profiles where id = auth.uid()), false) then raise exception 'Compte suspendu.'; end if;
  select until into mu from gchat_mutes where user_id = auth.uid() and until > now();
  if mu is not null then raise exception 'Vous êtes muet dans le chat jusqu''au %.', to_char(mu at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI'); end if;
  if coalesce((cs->>'closed')::boolean, false) and r = '' then raise exception 'Le chat est fermé pour le moment.'; end if;
  txt := trim(coalesce(txt, ''));
  if length(txt) = 0 then return; end if;
  if length(txt) > 300 then raise exception 'Message trop long (300 caractères maximum).'; end if;
  if r = '' then
    begin select _lvl(xp) into lv from profiles where id = auth.uid(); exception when others then lv := 99; end;
    if coalesce(lv, 99) < 3 then raise exception 'Le chat s''ouvre au niveau 3. Ouvrez encore quelques paquets !'; end if;
    if txt ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|fr|net|org|io|gg|be|ch|ca|me|co|xyz|link|ly|tv|app)\M)' and txt !~* 'paddock\.click' then
      raise exception 'Les liens ne sont pas autorisés dans le chat.'; end if;
    if exists (select 1 from gchat where user_id = auth.uid() and at > now() - interval '3 seconds') then raise exception 'Doucement ! Attendez quelques secondes.'; end if;
    if exists (select 1 from (select g.txt x from gchat g where g.user_id = auth.uid() and g.at > now() - interval '2 minutes' order by g.id desc limit 3) z where regexp_replace(_gc_norm(z.x), '[^a-z0-9]', '', 'g') = regexp_replace(_gc_norm(txt), '[^a-z0-9]', '', 'g')) then
      raise exception 'Message identique déjà envoyé : évitez de répéter.'; end if;
  end if;
  if reply is not null and not exists (select 1 from gchat where id = reply and not deleted) then reply := null; end if;
  insert into gchat(user_id, txt, reply_to) values (auth.uid(), _gchat_clean(txt), reply) returning id into nid;
  -- mentions @pseudo : notification (3 au maximum)
  for m in select distinct (regexp_matches(txt, '@([A-Za-z0-9_.-]{3,20})', 'g'))[1] loop
    exit when k >= 3;
    select id into t from profiles where lower(username) = lower(m) and id <> auth.uid() and not coalesce(banned, false);
    if t is not null then perform _pd_notif(t, (select username from profiles where id = auth.uid()) || ' vous a mentionné dans le chat : « ' || left(_gchat_clean(txt), 120) || ' »'); k := k + 1; end if;
  end loop;
  -- réponse : notifie l'auteur du message cité
  if reply is not null then
    select user_id into t from gchat where id = reply;
    if t is not null and t <> auth.uid() and k < 3 then perform _pd_notif(t, (select username from profiles where id = auth.uid()) || ' vous a répondu dans le chat : « ' || left(_gchat_clean(txt), 120) || ' »'); end if;
  end if;
end $f$;

create or replace function public.gchat_announce(txt text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  txt := trim(coalesce(txt, ''));
  if length(txt) < 2 or length(txt) > 300 then raise exception 'Annonce : 2 à 300 caractères.'; end if;
  insert into gchat(user_id, txt, kind) values (auth.uid(), txt, 'ann');
end $f$;

create or replace function public.gchat_poll(question text, opts text) returns void
language plpgsql security definer set search_path = public as $f$
declare o text[];
begin
  perform _pd_need('chat');
  select array_agg(left(trim(x), 40)) into o from unnest(string_to_array(coalesce(opts, ''), '|')) x where length(trim(x)) > 0;
  if length(trim(coalesce(question, ''))) < 3 then raise exception 'Écrivez la question.'; end if;
  if coalesce(array_length(o, 1), 0) < 2 or array_length(o, 1) > 4 then raise exception 'Il faut 2 à 4 réponses.'; end if;
  insert into gchat(user_id, txt, kind, poll) values (auth.uid(), left(trim(question), 200), 'poll', to_jsonb(o));
end $f$;

create or replace function public.gchat_vote(id_ bigint, opt int) returns void
language plpgsql security definer set search_path = public as $f$
declare p jsonb;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  select poll into p from gchat where id = id_ and kind = 'poll' and not deleted;
  if p is null then raise exception 'Sondage introuvable.'; end if;
  if opt < 0 or opt >= jsonb_array_length(p) then raise exception 'Réponse inconnue.'; end if;
  insert into gchat_votes(msg_id, user_id, opt) values (id_, auth.uid(), opt) on conflict (msg_id, user_id) do update set opt = excluded.opt;
end $f$;

create or replace function public.gchat_report(id_ bigint, reason text) returns void
language plpgsql security definer set search_path = public as $f$
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  if not exists (select 1 from gchat where id = id_ and not deleted) then raise exception 'Message introuvable.'; end if;
  if (select count(*) from gchat_reports where by_id = auth.uid() and at > now() - interval '1 hour') >= 10 then raise exception 'Trop de signalements, réessayez plus tard.'; end if;
  insert into gchat_reports(msg_id, by_id, reason) values (id_, auth.uid(), nullif(left(trim(coalesce(reason, '')), 120), '')) on conflict (msg_id, by_id) do nothing;
end $f$;

create or replace function public.mod_chat_reports() returns jsonb
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  return coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    select jsonb_build_object('id', m.id, 'u', p.username, 't', m.txt, 'at', max(r.at), 'n', count(*), 'why', jsonb_agg(distinct r.reason) filter (where r.reason is not null),
                              'by', jsonb_agg(distinct pb.username)) x
    from gchat_reports r join gchat m on m.id = r.msg_id join profiles p on p.id = m.user_id join profiles pb on pb.id = r.by_id
    where not r.done and not m.deleted group by m.id, p.username, m.txt) y), '[]'::jsonb);
end $f$;

create or replace function public.mod_chat_report_done(id_ bigint) returns void
language plpgsql security definer set search_path = public as $f$
begin perform _pd_need('chat'); update gchat_reports set done = true where msg_id = id_; end $f$;

create or replace function public.gchat_get(after bigint default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare cs jsonb := coalesce((select v from pd_flags where k = 'chat'), '{}'::jsonb); lo bigint;
begin
  if auth.uid() is null then raise exception 'Connectez-vous.'; end if;
  select coalesce(min(id), 0) into lo from (select id from gchat where not deleted order by id desc limit 120) z;
  return jsonb_build_object(
    'closed', coalesce((cs->>'closed')::boolean, false), 'pin', cs->>'pin',
    'muted', (select until from gchat_mutes where user_id = auth.uid() and until > now()),
    'msgs', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'u', p.username, 't', m.txt, 'at', m.at, 'k', m.kind,
                'ai', case when p.avatar_img is not null then p.avatar_thumb end, 'ac', p.avatar_card,
                'pro', coalesce(p.pro_permanent, false) or coalesce(p.pro_until > now(), false),
                'adm', exists (select 1 from jsonb_each_text(to_jsonb(p)) e where e.key ilike '%admin%' and e.value = 'true'),
                'mod', exists (select 1 from jsonb_each_text(to_jsonb(p)) e where (e.key ilike '%admin%' or e.key ilike '%mod%') and e.value = 'true'),
                'rp', (select jsonb_build_object('id', q.id, 'u', qp.username, 't', case when q.deleted then null else left(q.txt, 80) end) from gchat q join profiles qp on qp.id = q.user_id where q.id = m.reply_to),
                'poll', m.poll) order by m.id)
              from (select * from gchat where id > coalesce(after, 0) and not deleted order by id desc limit 60) m join profiles p on p.id = m.user_id), '[]'::jsonb),
    'rx', coalesce((select jsonb_object_agg(x.msg_id, x.r) from (
              select msg_id, jsonb_object_agg(emoji, jsonb_build_object('n', n, 'me', me)) r from (
                select msg_id, emoji, count(*) n, bool_or(user_id = auth.uid()) me from gchat_reacts where msg_id >= lo group by msg_id, emoji) y group by msg_id) x), '{}'::jsonb),
    'votes', coalesce((select jsonb_object_agg(v.msg_id, v.r) from (
              select msg_id, jsonb_build_object('c', jsonb_agg(n order by opt), 'o', jsonb_agg(opt order by opt), 'me', max(case when me then opt end)) r from (
                select msg_id, opt, count(*) n, bool_or(user_id = auth.uid()) me from gchat_votes where msg_id >= lo group by msg_id, opt) y group by msg_id) v), '{}'::jsonb),
    'lvl', (select _lvl(xp) from profiles where id = auth.uid()),
    'del', coalesce((select jsonb_agg(id) from gchat where deleted and at > now() - interval '1 day'), '[]'::jsonb));
end $f$;

-- ============ droits ============
revoke all on function public._name_bad(text), public._name_check(), public._risk(uuid) from public, anon, authenticated;
do $g$ declare f text; begin
  foreach f in array array['mod_clear_img(text,text)','mod_restore_img(text,text)','mod_reset(text,text)','mod_ban_device(text,boolean)','set_badnames(text)',
    'mod_watch_set(text,boolean,text)','log_visit(text)','mod_inv2(text)','mod_watch2()','mod_stats2()','gchat_send(text,bigint)','gchat_announce(text)',
    'gchat_poll(text,text)','gchat_vote(bigint,int)','gchat_report(bigint,text)','mod_chat_reports()','mod_chat_report_done(bigint)','gchat_get(bigint)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $g$;
