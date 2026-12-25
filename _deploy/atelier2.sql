-- Atelier : à partir du 26 décembre 2026 13 h (Paris), fabrication plus chère et 10 fabrications max par 7 jours.
create table if not exists public.craft_log(id bigserial primary key, user_id uuid not null, card_id int not null, cost int not null, at timestamptz not null default now());
create index if not exists craft_log_u on public.craft_log(user_id, at);
alter table public.craft_log enable row level security;

create or replace function public._craft_cost(r text) returns int language sql stable as $f$
  select case when now() >= timestamptz '2026-12-26 12:00:00+00'
    then case r when 'C' then 50 when 'PC' then 80 when 'R' then 150 when 'SR' then 300 when 'UR' then 600 when 'L' then 1200 else 0 end
    else _dust_val(r) * 10 end $f$;

create or replace function public.craft_card(cid int) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); r text; cost int; tot bigint; used int := 0;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  select rarity into r from cards where id = cid; cost := _craft_cost(r);
  if cost = 0 or cid = 6670 then raise exception 'Cette carte ne peut pas être fabriquée.'; end if;
  perform pg_advisory_xact_lock(hashtext('craft' || u::text));
  if now() >= timestamptz '2026-12-26 12:00:00+00' then
    select count(*) into used from craft_log where user_id = u and at > now() - interval '7 days' and at >= timestamptz '2026-12-26 12:00:00+00';
    if used >= 10 then raise exception 'Tu as déjà fabriqué 10 cartes cette semaine. Reviens dans quelques jours !'; end if;
  end if;
  update dust set amount = amount - cost where user_id = u and amount >= cost returning amount into tot;
  if tot is null then raise exception 'Il vous faut % poussières d''atelier.', cost; end if;
  perform _give(u, cid, false);
  insert into craft_log(user_id, card_id, cost) values (u, cid, cost);
  return jsonb_build_object('cost', cost, 'dust', tot, 'left', case when now() >= timestamptz '2026-12-26 12:00:00+00' then 9 - used else null end);
end $f$;
grant execute on function public.craft_card(int) to authenticated;
