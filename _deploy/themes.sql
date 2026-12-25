-- Collections à thème (films, police, rallye, concept cars, électriques, drag)
create table if not exists public.theme_sets(k text primary key, n text not null, p int not null, ids int[] not null);
create table if not exists public.theme_claims(user_id uuid not null, k text not null, at timestamptz not null default now(), primary key (user_id, k));
alter table public.theme_sets enable row level security;
alter table public.theme_claims enable row level security;
insert into public.theme_sets(k, n, p, ids) values ('films', 'Stars du grand écran', 7, array[383,339,415,505,91,502,156,4038,282,1206,65]) on conflict (k) do update set n = excluded.n, p = excluded.p, ids = excluded.ids;
insert into public.theme_sets(k, n, p, ids) values ('police', 'Forces de l''ordre', 6, array[3942,6423,32,463,11,311,309,38,0,5840]) on conflict (k) do update set n = excluded.n, p = excluded.p, ids = excluded.ids;
insert into public.theme_sets(k, n, p, ids) values ('rallye', 'Rois du rallye', 7, array[263,2859,3561,3260,3482,220,3823,4420,5165,3265]) on conflict (k) do update set n = excluded.n, p = excluded.p, ids = excluded.ids;
insert into public.theme_sets(k, n, p, ids) values ('concept', 'Concept cars', 5, array[4147,3685,2955,1739,1750,5435,2267,2196,1909,3651]) on conflict (k) do update set n = excluded.n, p = excluded.p, ids = excluded.ids;
insert into public.theme_sets(k, n, p, ids) values ('elec', '100 % électrique', 6, array[483,484,16,27,199,538,435,150,490,475,406,564]) on conflict (k) do update set n = excluded.n, p = excluded.p, ids = excluded.ids;
insert into public.theme_sets(k, n, p, ids) values ('drag', 'Monstres du drag', 7, array[508,3977,3976,3973,3989,3961,3921,3998,3982,3979]) on conflict (k) do update set n = excluded.n, p = excluded.p, ids = excluded.ids;

create or replace function public.get_theme_claims() returns jsonb
language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(k), '[]'::jsonb) from theme_claims where user_id = _uid()
$f$;
create or replace function public.claim_theme(tk text) returns int
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); t record; miss int;
begin
  if u is null then raise exception 'Connectez-vous.'; end if;
  select * into t from theme_sets where k = tk; if t is null then raise exception 'Collection inconnue.'; end if;
  if exists (select 1 from theme_claims where user_id = u and k = tk) then raise exception 'Récompense déjà récupérée.'; end if;
  select count(*) into miss from unnest(t.ids) x where not exists (select 1 from inventory i where i.user_id = u and i.card_id = x and i.n > 0);
  if miss > 0 then raise exception 'Il vous manque encore % voiture(s).', miss; end if;
  insert into theme_claims(user_id, k) values (u, tk);
  update wallets set packs = packs + t.p where user_id = u;
  return t.p;
end $f$;
grant execute on function public.get_theme_claims(), public.claim_theme(text) to authenticated;
