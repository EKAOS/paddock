-- Vague 3 : événements datés qui se lancent tout seuls (cadeau d'événement, chasse aux œufs, anniversaire).
create table if not exists public.event_claims(user_id uuid not null, k text not null, at timestamptz not null default now(), primary key (user_id, k));
alter table public.event_claims enable row level security;

-- calendrier : clé, début, fin (heure de Paris), paquets offerts
create table if not exists public.event_cal(k text primary key, a timestamp not null, b timestamp not null, p int not null);
alter table public.event_cal enable row level security;
insert into public.event_cal values
  ('valentin27', '2027-02-12 00:00', '2027-02-15 23:59', 3),
  ('paques27',   '2027-03-26 00:00', '2027-03-29 23:59', 3),
  ('avril27',    '2027-04-01 00:00', '2027-04-01 23:59', 1),
  ('ete27',      '2027-07-01 00:00', '2027-08-31 23:59', 3),
  ('anniv27',    '2027-10-01 00:00', '2027-10-07 23:59', 5),
  ('halloween27','2027-10-29 00:00', '2027-11-01 23:59', 3),
  ('bf27',       '2027-11-26 00:00', '2027-11-29 23:59', 5)
on conflict (k) do update set a = excluded.a, b = excluded.b, p = excluded.p;

create or replace function public.event_state() returns jsonb
language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(k), '[]'::jsonb) from event_claims where user_id = _uid()
$f$;

create or replace function public.claim_event(ek text) returns int
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); a timestamp; b timestamp; p int; t timestamp := now() at time zone 'Europe/Paris'; base text; egg int;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  -- œufs de Pâques : paques27-egg1 … egg5 (1 paquet chacun)
  base := split_part(ek, '-', 1); egg := nullif(regexp_replace(split_part(ek, '-', 2), '\D', '', 'g'), '')::int;
  select c.a, c.b, c.p into a, b, p from event_cal c where c.k = base;
  if a is null then raise exception 'Événement inconnu.'; end if;
  if t < a or t > b then raise exception 'Cet événement n''est pas en cours.'; end if;
  if egg is not null then
    if base <> 'paques27' or egg < 1 or egg > 5 then raise exception 'Œuf inconnu.'; end if;
    p := 1;
  end if;
  if base = 'anniv27' and not exists (select 1 from auth.users where id = u and created_at < timestamp '2027-01-01') then
    raise exception 'Le cadeau d''anniversaire est réservé aux joueurs inscrits en 2026.';
  end if;
  insert into event_claims(user_id, k) values (u, ek) on conflict do nothing;
  if not found then raise exception 'Déjà récupéré !'; end if;
  update wallets set packs = packs + p where user_id = u;
  return p;
end $f$;
grant execute on function public.event_state(), public.claim_event(text) to authenticated;
