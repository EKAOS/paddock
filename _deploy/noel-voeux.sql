-- =====================================================================
--  Paddock — Vœux de Noël
--  Du 24 décembre 19 h au 26 décembre minuit (heure de Paris), chaque joueur peut souhaiter
--  un joyeux Noël à chacun de ses amis (une fois par ami). L'ami reçoit une notification animée.
-- =====================================================================
create table if not exists public.xmas_wish (
  user_id uuid not null references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (user_id, to_id)
);
alter table public.xmas_wish enable row level security;

create or replace function public.send_xmas_wish(nm text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := _uid(); f uuid := _friend_id(nm); me text;
begin
  if now() < '2026-12-24 18:00+00' or now() >= '2026-12-26 23:00+00' then raise exception 'Les vœux de Noël s''envoient du 24 décembre 19 h au 26 décembre.'; end if;
  insert into xmas_wish(user_id, to_id) values (u, f) on conflict do nothing;
  if not found then raise exception 'Vous avez déjà souhaité un joyeux Noël à ce joueur.'; end if;
  select username into me from profiles where id = u;
  perform _notify(f, me || ' vous souhaite un joyeux Noël ! 🎄');
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.send_xmas_wish(text) from public, anon;
grant execute on function public.send_xmas_wish(text) to authenticated;
