-- Vague 2 : écuries (guerre du week-end, coffre, annonce épinglée, avantages par niveau, niveau minimum,
-- historique, trophées) et atelier (recyclage en poussière, fabrication), enchères de l'équipe Paddock.

-- ================= ÉCURIES =================
alter table public.guild_extra add column if not exists pin text;
alter table public.guild_extra add column if not exists min_lv int not null default 1;
create table if not exists public.guild_chest(guild_id bigint primary key, coins bigint not null default 0);
create table if not exists public.guild_log(id bigserial primary key, guild_id bigint not null, kind text not null, txt text not null, at timestamptz not null default now());
create index if not exists guild_log_g on public.guild_log(guild_id, at desc);
create table if not exists public.guild_war(wk text not null, guild_id bigint not null, xp0 bigint not null, primary key (wk, guild_id));
create table if not exists public.guild_trophies(guild_id bigint not null, wk text not null, rank int not null, primary key (guild_id, wk));
create table if not exists public.guild_weekly(user_id uuid not null, wk text not null, primary key (user_id, wk));
alter table public.guild_chest enable row level security; alter table public.guild_log enable row level security;
alter table public.guild_war enable row level security; alter table public.guild_trophies enable row level security;
alter table public.guild_weekly enable row level security;

create or replace function public._gwk() returns text language sql stable as $f$
  select to_char((now() at time zone 'Europe/Paris') - interval '4 days', 'IYYY-IW') $f$;  -- semaine qui commence le vendredi
create or replace function public._glv(g bigint) returns int language sql stable security definer set search_path = public as $f$
  select floor(sqrt(greatest(0, coalesce(sum(xp), 0)) / 2000.0))::int + 1 from profiles where guild_id = g $f$;
create or replace function public._gxp(g bigint) returns bigint language sql stable security definer set search_path = public as $f$
  select coalesce(sum(xp), 0)::bigint from profiles where guild_id = g $f$;
create or replace function public._gmine() returns bigint language sql stable security definer set search_path = public as $f$
  select guild_id from profiles where id = _uid() $f$;
create or replace function public._gstaff(g bigint) returns boolean language sql stable security definer set search_path = public as $f$
  select _guild_owner(g) = _uid() or exists (select 1 from guild_roles where guild_id = g and user_id = _uid() and role = 'capitaine') $f$;
create or replace function public._glog(g bigint, k text, t text) returns void language sql security definer set search_path = public as $f$
  insert into guild_log(guild_id, kind, txt) values (g, k, left(t, 200)) $f$;

-- infos d'écurie en plus : annonce, niveau minimum, coffre, avantages, guerre, trophées, historique
create or replace function public.guild_more(gname text) returns jsonb
language plpgsql stable security definer set search_path = public as $f$
declare g bigint; lv int; cw text := _gwk(); mine boolean;
begin
  select id into g from guilds where name = gname; if g is null then return null; end if;
  lv := _glv(g); mine := _gmine() = g;
  return jsonb_build_object('lv', lv, 'pin', (select pin from guild_extra where guild_id = g), 'min_lv', coalesce((select min_lv from guild_extra where guild_id = g), 1),
    'chest', case when mine then coalesce((select coins from guild_chest where guild_id = g), 0) end,
    'staff', mine and _gstaff(g),
    'weekly', case when mine then not exists (select 1 from guild_weekly where user_id = _uid() and guild_weekly.wk = to_char(now() at time zone 'Europe/Paris', 'IYYY-IW')) end,
    'war', (select jsonb_build_object('on', extract(isodow from now() at time zone 'Europe/Paris') in (5, 6, 7),
        'top', coalesce((select jsonb_agg(jsonb_build_object('n', gg.name, 'pts', _gxp(w.guild_id) - w.xp0) order by _gxp(w.guild_id) - w.xp0 desc)
          from (select * from guild_war where guild_war.wk = cw) w join guilds gg on gg.id = w.guild_id), '[]'::jsonb),
        'me', (select _gxp(g) - xp0 from guild_war where guild_war.wk = cw and guild_id = g))),
    'trophies', coalesce((select jsonb_agg(jsonb_build_object('wk', t.wk, 'r', t.rank) order by t.wk desc) from guild_trophies t where t.guild_id = g), '[]'::jsonb),
    'log', case when mine then coalesce((select jsonb_agg(jsonb_build_object('k', kind, 't', txt, 'at', at) order by at desc) from (select * from guild_log where guild_id = g order by at desc limit 30) x), '[]'::jsonb) end);
end $f$;

create or replace function public.guild_set_pin(txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine();
begin
  if g is null or not _gstaff(g) then raise exception 'Réservé au chef et aux capitaines.'; end if;
  insert into guild_extra(guild_id, pin) values (g, nullif(left(trim(txt), 200), '')) on conflict (guild_id) do update set pin = excluded.pin, updated = now();
  perform _glog(g, 'pin', '📌 Nouvelle annonce épinglée');
end $f$;

create or replace function public.guild_set_minlv(v int) returns void
language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine();
begin
  if g is null or _guild_owner(g) <> _uid() then raise exception 'Réservé au chef de l''écurie.'; end if;
  insert into guild_extra(guild_id, min_lv) values (g, greatest(1, least(coalesce(v, 1), 100))) on conflict (guild_id) do update set min_lv = excluded.min_lv, updated = now();
end $f$;

-- coffre : les membres déposent, le chef et les capitaines distribuent (niveau d'écurie 3 minimum)
create or replace function public.guild_chest_put(amount int) returns bigint
language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine(); u uuid := _uid(); c bigint;
begin
  if g is null then raise exception 'Vous n''êtes dans aucune écurie.'; end if;
  if _glv(g) < 3 then raise exception 'Le coffre se débloque au niveau 3 de l''écurie.'; end if;
  if amount is null or amount < 10 then raise exception 'Dépôt minimum : 10 pistons.'; end if;
  update wallets set coins = coins - amount where user_id = u and coins >= amount;
  if not found then raise exception 'Pas assez de pistons.'; end if;
  insert into guild_chest(guild_id, coins) values (g, amount) on conflict (guild_id) do update set coins = guild_chest.coins + excluded.coins returning coins into c;
  perform _glog(g, 'chest', (select username from profiles where id = u) || ' a déposé ' || amount || ' pistons dans le coffre');
  return c;
end $f$;
create or replace function public.guild_chest_give(name text, amount int) returns bigint
language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine(); t uuid; c bigint;
begin
  if g is null or not _gstaff(g) then raise exception 'Réservé au chef et aux capitaines.'; end if;
  select id into t from profiles where lower(username) = lower(trim(name)) and guild_id = g;
  if t is null then raise exception 'Membre introuvable.'; end if;
  if amount is null or amount < 1 then raise exception 'Montant invalide.'; end if;
  update guild_chest set coins = coins - amount where guild_id = g and coins >= amount returning coins into c;
  if c is null then raise exception 'Le coffre ne contient pas assez de pistons.'; end if;
  update wallets set coins = coins + amount where user_id = t;
  perform _pd_notif(t, '🏁 Ton écurie t''a envoyé ' || amount || ' pistons depuis le coffre !');
  perform _glog(g, 'chest', (select username from profiles where id = _uid()) || ' a donné ' || amount || ' pistons à ' || (select username from profiles where id = t));
  return c;
end $f$;

-- avantage hebdomadaire : des paquets selon le niveau de l'écurie (niv. 2 : 1, niv. 4 : 2, niv. 6 : 3…, 5 max)
create or replace function public.guild_weekly_claim() returns int
language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine(); u uuid := _uid(); n int; w text := to_char(now() at time zone 'Europe/Paris', 'IYYY-IW');
begin
  if g is null then raise exception 'Vous n''êtes dans aucune écurie.'; end if;
  n := least(5, _glv(g) / 2);
  if n < 1 then raise exception 'Le bonus de la semaine se débloque au niveau 2 de l''écurie.'; end if;
  insert into guild_weekly(user_id, wk) values (u, w) on conflict do nothing;
  if not found then raise exception 'Bonus déjà récupéré cette semaine.'; end if;
  update wallets set packs = packs + n where user_id = u;
  return n;
end $f$;

-- guerre d'écuries : du vendredi 18 h au dimanche 22 h, l'XP gagnée par les membres compte
create or replace function public._gwar_start() returns void language plpgsql security definer set search_path = public as $f$
begin
  insert into guild_war(wk, guild_id, xp0) select _gwk(), g.id, _gxp(g.id) from guilds g on conflict do nothing;
end $f$;
create or replace function public._gwar_end() returns void language plpgsql security definer set search_path = public as $f$
declare r record; i int := 0; pk int;
begin
  for r in select w.guild_id, _gxp(w.guild_id) - w.xp0 pts from guild_war w where w.wk = _gwk() and _gxp(w.guild_id) - w.xp0 > 0 order by 2 desc limit 3 loop
    i := i + 1; pk := case i when 1 then 5 when 2 then 3 else 2 end;
    insert into guild_trophies(guild_id, wk, rank) values (r.guild_id, _gwk(), i) on conflict do nothing;
    update wallets set packs = packs + pk where user_id in (select id from profiles where guild_id = r.guild_id);
    perform _pd_notif(p.id, case i when 1 then '🏆' when 2 then '🥈' else '🥉' end || ' Guerre d''écuries : ton écurie termine ' || i || case i when 1 then 're' else 'e' end || ' ! +' || pk || ' paquets.') from profiles p where p.guild_id = r.guild_id;
    perform _glog(r.guild_id, 'war', case i when 1 then '🏆' when 2 then '🥈' else '🥉' end || ' ' || i || case i when 1 then 're' else 'e' end || ' place à la guerre d''écuries (' || r.pts || ' XP)');
  end loop;
end $f$;
revoke all on function public._gwar_start(), public._gwar_end(), public._glog(bigint, text, text) from public, anon, authenticated;

-- trophées d'écurie visibles sur le profil d'un joueur
create or replace function public.guild_trophies_of(name text) returns jsonb
language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_build_object('g', g.name, 'w', (select count(*) from guild_trophies t where t.guild_id = g.id and t.rank = 1),
    'p', (select count(*) from guild_trophies t where t.guild_id = g.id)), null)
  from profiles p join guilds g on g.id = p.guild_id where lower(p.username) = lower(trim(name)) limit 1
$f$;

grant execute on function public.guild_more(text), public.guild_trophies_of(text) to anon, authenticated;
grant execute on function public.guild_set_pin(text), public.guild_set_minlv(int), public.guild_chest_put(int), public.guild_chest_give(text, int), public.guild_weekly_claim() to authenticated;

-- ================= ATELIER : poussière =================
create table if not exists public.dust(user_id uuid primary key, amount bigint not null default 0);
alter table public.dust enable row level security;
create or replace function public._dust_val(r text) returns int language sql immutable as $f$
  select case r when 'C' then 1 when 'PC' then 2 when 'R' then 5 when 'SR' then 12 when 'UR' then 30 when 'L' then 80 else 0 end $f$;
create or replace function public.get_dust() returns bigint language sql stable security definer set search_path = public as $f$
  select coalesce((select amount from dust where user_id = _uid()), 0) $f$;
create or replace function public.recycle_card(cid int, k int) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); r text; have int; v int; tot bigint;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  select rarity into r from cards where id = cid; v := _dust_val(r);
  if v = 0 then raise exception 'Cette carte ne peut pas être recyclée.'; end if;
  select n into have from inventory where user_id = u and card_id = cid for update;
  k := greatest(1, coalesce(k, 1));
  if coalesce(have, 0) - k < 1 then raise exception 'Vous devez garder au moins un exemplaire.'; end if;
  update inventory set n = n - k where user_id = u and card_id = cid;
  insert into dust(user_id, amount) values (u, v * k) on conflict (user_id) do update set amount = dust.amount + excluded.amount returning amount into tot;
  return jsonb_build_object('got', v * k, 'dust', tot, 'n', have - k);
end $f$;
create or replace function public.recycle_all(rar text) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); v int := _dust_val(rar); cnt int; tot bigint; g bigint;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  if rar not in ('C', 'PC', 'R') then raise exception 'Recyclage groupé : communes, peu communes ou rares uniquement.'; end if;
  select coalesce(sum(i.n - 1), 0) into cnt from inventory i join cards c on c.id = i.card_id where i.user_id = u and c.rarity = rar and i.n > 1;
  if cnt = 0 then raise exception 'Aucun double à recycler.'; end if;
  update inventory i set n = 1 from cards c where c.id = i.card_id and i.user_id = u and c.rarity = rar and i.n > 1;
  g := cnt * v;
  insert into dust(user_id, amount) values (u, g) on conflict (user_id) do update set amount = dust.amount + excluded.amount returning amount into tot;
  return jsonb_build_object('cards', cnt, 'got', g, 'dust', tot);
end $f$;
create or replace function public.craft_card(cid int) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); r text; cost int; tot bigint;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  select rarity into r from cards where id = cid; cost := _dust_val(r) * 10;
  if cost = 0 or cid = 6670 then raise exception 'Cette carte ne peut pas être fabriquée.'; end if;
  update dust set amount = amount - cost where user_id = u and amount >= cost returning amount into tot;
  if tot is null then raise exception 'Il vous faut % poussières d''atelier.', cost; end if;
  perform _give(u, cid, false);
  return jsonb_build_object('cost', cost, 'dust', tot);
end $f$;
grant execute on function public.get_dust(), public.recycle_card(int, int), public.recycle_all(text), public.craft_card(int) to authenticated;

-- ================= ENCHÈRES DE L'ÉQUIPE PADDOCK =================
create or replace function public.mod_house_auction(card int, price int, hours int) returns bigint
language plpgsql security definer set search_path = public as $f$
declare id bigint;
begin
  perform _pd_need('founder');
  if not exists (select 1 from cards where cards.id = card) then raise exception 'Carte inconnue.'; end if;
  insert into listings(seller_id, card_id, holo, start_price, ends_at, status)
    values (null, card, false, greatest(5, coalesce(price, 100)), now() + make_interval(hours => greatest(1, least(coalesce(hours, 24), 72))), 'open')
    returning listings.id into id;
  return id;
end $f$;
grant execute on function public.mod_house_auction(int, int, int) to authenticated;

-- ================= tâches automatiques =================
do $c$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('paddock-guerre-debut', 'paddock-guerre-fin');
    perform cron.schedule('paddock-guerre-debut', '0 17 * * 5', 'select public._gwar_start()');  -- vendredi 18 h (heure d'hiver)
    perform cron.schedule('paddock-guerre-fin', '0 21 * * 0', 'select public._gwar_end()');      -- dimanche 22 h
  end if;
exception when others then raise notice 'pg_cron indisponible : %', sqlerrm; end $c$;
