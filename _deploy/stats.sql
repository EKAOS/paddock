-- Paddock : fréquentation (modération)
create table if not exists public.visits(
  user_id uuid not null,
  day date not null,
  n int not null default 1,
  last timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.visits enable row level security;
create index if not exists visits_last on public.visits(last);

create or replace function public.log_visit() returns void
language plpgsql security definer set search_path = public as $f$
declare d date := (now() at time zone 'Europe/Paris')::date;
begin
  if auth.uid() is null then return; end if;
  insert into visits(user_id, day) values (auth.uid(), d)
  on conflict (user_id, day) do update
    set n = visits.n + case when visits.last < now() - interval '30 minutes' then 1 else 0 end,
        last = now();
end $f$;

create or replace function public.mod_traffic() returns jsonb
language plpgsql security definer set search_path = public as $f$
declare j jsonb; d date := (now() at time zone 'Europe/Paris')::date; r jsonb;
begin
  select to_jsonb(p) into j from profiles p where p.id = auth.uid();
  if j is null or not exists (select 1 from jsonb_each_text(j) e where (e.key ilike '%admin%' or e.key ilike '%mod%') and e.value = 'true') then
    raise exception 'Accès réservé aux modérateurs.';
  end if;
  select jsonb_build_object(
    'online', (select count(*) from visits where last > now() - interval '3 minutes'),
    'du', count(distinct user_id) filter (where day = d),
    'dc', coalesce(sum(n) filter (where day = d), 0),
    'wu', count(distinct user_id) filter (where day >= date_trunc('week', d)::date),
    'wc', coalesce(sum(n) filter (where day >= date_trunc('week', d)::date), 0),
    'mu', count(distinct user_id) filter (where day >= date_trunc('month', d)::date),
    'mc', coalesce(sum(n) filter (where day >= date_trunc('month', d)::date), 0),
    'yu', count(distinct user_id) filter (where day >= date_trunc('year', d)::date),
    'yc', coalesce(sum(n) filter (where day >= date_trunc('year', d)::date), 0),
    'since', (select min(day) from visits))
  into r from visits where day >= date_trunc('year', d)::date;
  return r;
end $f$;

revoke all on function public.log_visit() from public, anon;
revoke all on function public.mod_traffic() from public, anon;
grant execute on function public.log_visit() to authenticated;
grant execute on function public.mod_traffic() to authenticated;
