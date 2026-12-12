-- =====================================================================
--  Paddock — Paquet de Noël
--  Du 24 décembre 19 h au 26 décembre minuit (heure de Paris), chaque joueur peut ouvrir UNE fois
--  un paquet de Noël : 1 Édition Noël garantie (R 50 %, SR 30 %, UR 15 %, L 5 %) + 4 cartes au hasard.
-- =====================================================================
create table if not exists public.xmas_pack (
  user_id uuid primary key references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  cards int[],
  xm int,
  num int
);
alter table public.xmas_pack enable row level security;

create or replace function public.get_xmas_pack() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('got', exists (select 1 from xmas_pack where user_id = _uid()));
$$;

create or replace function public.claim_xmas_pack() returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); r float; rar text; x int; c int; k int; arr int[] := '{}'; i int;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  if now() < '2026-12-24 18:00+00' then raise exception 'Le paquet de Noël arrive le 24 décembre à 19 h.'; end if;
  if now() >= '2026-12-26 23:00+00' then raise exception 'Le paquet de Noël n''est plus disponible.'; end if;
  insert into xmas_pack(user_id) values (u) on conflict do nothing;
  if not found then raise exception 'Paquet de Noël déjà récupéré.'; end if;
  -- l'Édition Noël garantie (une voiture que le joueur n'a pas déjà en Édition Noël)
  r := random();
  rar := case when r < .05 then 'L' when r < .20 then 'UR' when r < .50 then 'SR' else 'R' end;
  select id into x from cards cc where cc.rarity = rar and not exists (select 1 from xmas_ed e where e.user_id = u and e.card_id = cc.id) order by random() limit 1;
  perform _give(u, x, false);
  perform pg_advisory_xact_lock(77001, x);
  select coalesce(max(num), 0) + 1 into k from xmas_ed where card_id = x;
  insert into xmas_ed(user_id, card_id, num) values (u, x, k) on conflict do nothing;
  -- 4 cartes au hasard
  for i in 1..4 loop
    r := random();
    rar := case when r < .005 then 'L' when r < .03 then 'UR' when r < .10 then 'SR' when r < .25 then 'R' when r < .50 then 'PC' else 'C' end;
    select id into c from cards where rarity = rar order by random() limit 1;
    perform _give(u, c, false);
    arr := arr || c;
  end loop;
  update xmas_pack set cards = arr, xm = x, num = k where user_id = u;
  return jsonb_build_object('cards', to_jsonb(array[x] || arr), 'xm', x, 'num', k);
end $$;

revoke all on function public.get_xmas_pack() from public, anon;
revoke all on function public.claim_xmas_pack() from public, anon;
grant execute on function public.get_xmas_pack() to authenticated;
grant execute on function public.claim_xmas_pack() to authenticated;
