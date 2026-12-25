-- Écuries v2 : places par niveau, chef transférable, message de bienvenue, duels, liste complète, badges, page enrichie.
alter table public.guild_extra add column if not exists welcome text;

-- places selon le niveau : 10 (niv 1-2), 15 (3-4), 20 (5-6), 25 (7-8), 30 (9+)
create or replace function public._gcap(g bigint) returns int language sql stable security definer set search_path = public as $f$
  select least(30, 10 + 5 * ((_glv(g) - 1) / 2)) $f$;

create or replace function public._gjoin_cap() returns trigger language plpgsql security definer set search_path = public as $f$
declare n int; c int;
begin
  if new.guild_id is not null and new.guild_id is distinct from old.guild_id then
    select count(*) into n from profiles where guild_id = new.guild_id;
    c := _gcap(new.guild_id);
    if n >= c then raise exception 'Cette écurie est complète (% places). Elle doit monter de niveau pour accueillir plus de pilotes.', c; end if;
  end if;
  return new;
end $f$;
drop trigger if exists gjoin_cap on public.profiles;
create trigger gjoin_cap before update of guild_id on public.profiles for each row execute function public._gjoin_cap();

-- colonnes « vu pour la dernière fois » et « créée le », quel que soit leur nom
create or replace function public._gcol(t text, names text[]) returns text language sql stable as $f$
  select column_name::text from information_schema.columns where table_schema = 'public' and table_name = t and column_name = any(names)
  order by array_position(names, column_name::text) limit 1 $f$;

create or replace function public.guild_page(gname text) returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare g bigint; e record; x bigint; rk int; tot int; u uuid := _uid(); sc text; cc text; seen jsonb := '{}'::jsonb; created timestamptz; fnd boolean;
begin
  select id into g from guilds where name = gname; if g is null then return null; end if;
  select * into e from guild_extra where guild_id = g;
  x := _gxp(g);
  select count(*) + 1 into rk from guilds o where o.id <> g and (select coalesce(sum(p.xp), 0) from profiles p where p.guild_id = o.id) > x;
  select count(*) into tot from guilds o where exists (select 1 from profiles p where p.guild_id = o.id);
  sc := _gcol('profiles', array['last_seen', 'seen_at', 'last_active', 'last_seen_at', 'seen', 'updated_at']);
  if sc is not null then execute format('select coalesce(jsonb_object_agg(username, %I), ''{}''::jsonb) from profiles where guild_id = $1', sc) into seen using g; end if;
  cc := _gcol('guilds', array['created_at', 'created', 'inserted_at']);
  if cc is not null then execute format('select %I::timestamptz from guilds where id = $1', cc) into created using g; end if;
  select g in (select id from guilds order by id limit 10) into fnd;
  return jsonb_build_object(
    'name', gname, 'logo', e.logo, 'color', e.color, 'recruit', coalesce(e.recruit, false), 'msg', e.msg, 'welcome', e.welcome,
    'banner', e.banner, 'shape', e.shape, 'min_lv', coalesce(e.min_lv, 1),
    'xp', x, 'lv', _glv(g), 'cap', _gcap(g), 'rank', rk, 'of', tot, 'created', created, 'founder', fnd,
    'wins', (select count(*) from guild_trophies t where t.guild_id = g and t.rank = 1),
    'podiums', (select count(*) from guild_trophies t where t.guild_id = g),
    'duels', (select count(*) from guild_duels d where d.status = 'done' and d.winner = g),
    'cards', (select count(*) from inventory i join profiles p on p.id = i.user_id where p.guild_id = g),
    'roles', coalesce((select jsonb_object_agg(p.username, r.role) from guild_roles r join profiles p on p.id = r.user_id and p.guild_id = g where r.guild_id = g), '{}'::jsonb),
    'xps', coalesce((select jsonb_object_agg(p.username, p.xp) from profiles p where p.guild_id = g), '{}'::jsonb),
    'seen', seen,
    'mine', coalesce(_gmine() = g, false),
    'applied', u is not null and exists (select 1 from guild_requests r where r.guild_id = g and r.user_id = u));
end $f$;

-- toutes les écuries
create or replace function public.guild_list() returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(x order by (x->>'xp')::bigint desc), '[]'::jsonb) from (
    select jsonb_build_object('name', g.name, 'logo', e.logo, 'color', e.color, 'recruit', coalesce(e.recruit, false), 'msg', e.msg, 'banner', e.banner,
      'n', (select count(*) from profiles p where p.guild_id = g.id), 'xp', _gxp(g.id), 'lv', _glv(g.id), 'cap', _gcap(g.id), 'min_lv', coalesce(e.min_lv, 1)) x
    from guilds g left join guild_extra e on e.guild_id = g.id
    where exists (select 1 from profiles p where p.guild_id = g.id)) s $f$;

-- badge d'écurie à côté des pseudos
create or replace function public.guild_badges() returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_object_agg(p.username, jsonb_build_object('g', g.name, 'l', coalesce(e.logo, '🏁'), 'c', coalesce(e.color, '#cfb27a'))), '{}'::jsonb)
  from profiles p join guilds g on g.id = p.guild_id left join guild_extra e on e.guild_id = g.id $f$;

-- message de bienvenue (chef ou capitaine)
create or replace function public.guild_set_welcome(txt text) returns void language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine();
begin
  if g is null or not _gstaff(g) then raise exception 'Réservé au chef et aux capitaines.'; end if;
  insert into guild_extra(guild_id, welcome) values (g, nullif(left(trim(coalesce(txt, '')), 300), ''))
  on conflict (guild_id) do update set welcome = excluded.welcome, updated = now();
end $f$;

-- transférer le rôle de chef
create or replace function public.guild_transfer(name text) returns void language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); g bigint := _gmine(); t uuid; nm text; col text;
begin
  if g is null or _guild_owner(g) is distinct from u then raise exception 'Seul le chef peut transférer l''écurie.'; end if;
  select id, username into t, nm from profiles where lower(username) = lower(trim(name)) and guild_id = g;
  if t is null then raise exception 'Ce pilote n''est pas dans ton écurie.'; end if;
  if t = u then raise exception 'Tu es déjà le chef.'; end if;
  col := _gcol('guilds', array['owner', 'owner_id', 'leader', 'leader_id', 'created_by', 'chef']);
  if col is null then raise exception 'Transfert impossible pour le moment.'; end if;
  execute format('update guilds set %I = $1 where id = $2', col) using t, g;
  delete from guild_roles where guild_id = g and user_id = t;
  insert into guild_roles(guild_id, user_id, role) values (g, u, 'capitaine') on conflict (guild_id, user_id) do update set role = 'capitaine';
  perform _glog(g, 'chef', nm || ' est le nouveau chef de l''écurie');
end $f$;

-- duels d'écuries : 48 h, l'écurie qui gagne le plus d'XP l'emporte (+500 pistons dans son coffre)
create table if not exists public.guild_duels(id bigserial primary key, a bigint not null, b bigint not null, a_xp0 bigint, b_xp0 bigint,
  status text not null default 'pending', starts timestamptz, ends timestamptz, winner bigint, a_gain bigint, b_gain bigint, at timestamptz not null default now());
alter table public.guild_duels enable row level security;

create or replace function public._gduel_settle() returns void language plpgsql security definer set search_path = public as $f$
declare d record; ga bigint; gb bigint; w bigint;
begin
  update guild_duels set status = 'expired' where status = 'pending' and at < now() - interval '24 hours';
  for d in select * from guild_duels where status = 'on' and ends <= now() for update skip locked loop
    ga := _gxp(d.a) - coalesce(d.a_xp0, 0); gb := _gxp(d.b) - coalesce(d.b_xp0, 0);
    w := case when ga > gb then d.a when gb > ga then d.b else null end;
    update guild_duels set status = 'done', winner = w, a_gain = ga, b_gain = gb where id = d.id;
    if w is not null then
      insert into guild_chest(guild_id, coins) values (w, 500) on conflict (guild_id) do update set coins = guild_chest.coins + 500;
      perform _glog(w, 'duel', 'Duel gagné contre ' || (select name from guilds where id = case when w = d.a then d.b else d.a end) || ' : +500 pistons dans le coffre');
      perform _glog(case when w = d.a then d.b else d.a end, 'duel', 'Duel perdu contre ' || (select name from guilds where id = w));
    end if;
  end loop;
end $f$;

create or replace function public.guild_duel_challenge(gname text) returns void language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine(); t bigint;
begin
  if g is null or not _gstaff(g) then raise exception 'Réservé au chef et aux capitaines.'; end if;
  if _glv(g) < 3 then raise exception 'Les duels se débloquent au niveau 3 de l''écurie.'; end if;
  select id into t from guilds where name = gname; if t is null then raise exception 'Écurie introuvable.'; end if;
  if t = g then raise exception 'Choisis une autre écurie.'; end if;
  perform _gduel_settle();
  if exists (select 1 from guild_duels where status in ('pending', 'on') and (a in (g, t) or b in (g, t))) then raise exception 'Une des deux écuries a déjà un duel en cours.'; end if;
  insert into guild_duels(a, b) values (g, t);
  perform _glog(g, 'duel', 'Défi lancé à ' || gname);
  perform _glog(t, 'duel', (select name from guilds where id = g) || ' vous défie en duel !');
end $f$;

create or replace function public.guild_duel_answer(did bigint, ok boolean) returns void language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine(); d record;
begin
  if g is null or not _gstaff(g) then raise exception 'Réservé au chef et aux capitaines.'; end if;
  select * into d from guild_duels where id = did and status = 'pending' for update;
  if d.id is null then raise exception 'Ce défi n''existe plus.'; end if;
  if d.b <> g and not (d.a = g and not ok) then raise exception 'Ce défi ne te concerne pas.'; end if;
  if not ok then update guild_duels set status = 'refused' where id = did; return; end if;
  update guild_duels set status = 'on', starts = now(), ends = now() + interval '48 hours', a_xp0 = _gxp(d.a), b_xp0 = _gxp(d.b) where id = did;
  perform _glog(d.a, 'duel', 'Duel accepté par ' || (select name from guilds where id = d.b) || ' : 48 h pour gagner le plus d''XP !');
  perform _glog(d.b, 'duel', 'Duel contre ' || (select name from guilds where id = d.a) || ' : c''est parti pour 48 h !');
end $f$;

create or replace function public.guild_duel_state() returns jsonb language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine(); d record; r jsonb := '[]'::jsonb;
begin
  if g is null then return '[]'::jsonb; end if;
  perform _gduel_settle();
  for d in select * from guild_duels where (a = g or b = g) and (status in ('pending', 'on') or (status = 'done' and ends > now() - interval '3 days')) order by id desc limit 5 loop
    r := r || jsonb_build_array(jsonb_build_object('id', d.id, 'status', d.status, 'me_a', d.a = g,
      'a', (select name from guilds where id = d.a), 'b', (select name from guilds where id = d.b),
      'ga', case when d.status = 'on' then _gxp(d.a) - d.a_xp0 else d.a_gain end,
      'gb', case when d.status = 'on' then _gxp(d.b) - d.b_xp0 else d.b_gain end,
      'ends', d.ends, 'won', case when d.status = 'done' then d.winner = g end));
  end loop;
  return r;
end $f$;

do $c$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'paddock-duels';
    perform cron.schedule('paddock-duels', '*/15 * * * *', 'select public._gduel_settle()');
  end if;
exception when others then raise notice 'pg_cron indisponible : %', sqlerrm; end $c$;

grant execute on function public.guild_page(text), public.guild_list(), public.guild_badges() to anon, authenticated;
revoke all on function public.guild_set_welcome(text), public.guild_transfer(text), public.guild_duel_challenge(text), public.guild_duel_answer(bigint, boolean), public.guild_duel_state(), public._gduel_settle() from public, anon;
grant execute on function public.guild_set_welcome(text), public.guild_transfer(text), public.guild_duel_challenge(text), public.guild_duel_answer(bigint, boolean), public.guild_duel_state() to authenticated;
notify pgrst, 'reload schema';
