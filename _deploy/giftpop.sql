-- Pop-up instantané des dons du fondateur.
create table if not exists public.gift_pings(id bigserial primary key, user_id uuid not null, packs int not null default 0, coins int not null default 0, at timestamptz not null default now(), seen boolean not null default false);
create index if not exists gift_pings_user on public.gift_pings(user_id) where not seen;
alter table public.gift_pings enable row level security;

create or replace function public.my_gift_ping() returns jsonb
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); r jsonb;
begin
  if u is null then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('p', packs, 'c', coins) order by id), '[]'::jsonb) into r
    from gift_pings where user_id = u and not seen and at > now() - interval '3 days';
  update gift_pings set seen = true where user_id = u and not seen;
  return r;
end $f$;
grant execute on function public.my_gift_ping() to authenticated;

do $x$ declare d text; d2 text; begin
  d := pg_get_functiondef('public.mod_give(text,int,int)'::regprocedure);
  if position('gift_pings' in d) = 0 then
    d2 := replace(d, $r$perform _pd_log(t, 'give'$r$, $r$insert into gift_pings(user_id, packs, coins) values (t, mod_give.packs, mod_give.coins);
  perform _pd_log(t, 'give'$r$);
    if d2 = d then raise exception 'mod_give : point d''insertion introuvable, rien n''a été changé.'; end if;
    execute d2;
  end if;
end $x$;
