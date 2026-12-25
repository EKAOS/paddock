-- Candidatures aux écuries : un joueur sans écurie postule, le chef ou un capitaine accepte ou refuse.
create table if not exists public.guild_requests(guild_id bigint not null, user_id uuid not null, at timestamptz not null default now(), primary key (guild_id, user_id));
alter table public.guild_requests enable row level security;

create or replace function public.guild_apply(gname text) returns void language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid(); g bigint; nm text;
begin
  if u is null then raise exception 'Connecte-toi pour postuler.'; end if;
  if (select guild_id from profiles where id = u) is not null then raise exception 'Tu es déjà dans une écurie.'; end if;
  select id into g from guilds where name = gname; if g is null then raise exception 'Écurie introuvable.'; end if;
  if not coalesce((select recruit from guild_extra where guild_id = g), false) then raise exception 'Cette écurie ne recrute pas en ce moment.'; end if;
  if exists (select 1 from guild_requests where guild_id = g and user_id = u) then raise exception 'Ta candidature est déjà envoyée.'; end if;
  if (select count(*) from guild_requests where user_id = u) >= 3 then raise exception 'Tu as déjà 3 candidatures en attente.'; end if;
  insert into guild_requests(guild_id, user_id) values (g, u);
  select username into nm from profiles where id = u;
  perform _glog(g, 'apply', coalesce(nm, '?') || ' a postulé');
end $f$;

create or replace function public.guild_my_requests() returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(g.name), '[]'::jsonb) from guild_requests r join guilds g on g.id = r.guild_id where r.user_id = _uid() $f$;

create or replace function public.guild_requests_list() returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare g bigint := _gmine();
begin
  if g is null or not _gstaff(g) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('u', p.username, 'xp', p.xp, 'at', r.at) order by r.at)
    from guild_requests r join profiles p on p.id = r.user_id where r.guild_id = g), '[]'::jsonb);
end $f$;

create or replace function public.guild_answer(name text, ok boolean) returns void language plpgsql security definer set search_path = public as $f$
declare g bigint := _gmine(); t uuid; nm text; n int;
begin
  if g is null or not _gstaff(g) then raise exception 'Réservé au chef et aux capitaines.'; end if;
  select p.id, p.username into t, nm from profiles p join guild_requests r on r.user_id = p.id and r.guild_id = g where lower(p.username) = lower(trim(name));
  if t is null then raise exception 'Candidature introuvable.'; end if;
  delete from guild_requests where guild_id = g and user_id = t;
  if not ok then perform _glog(g, 'apply', nm || ' : candidature refusée'); return; end if;
  update profiles set guild_id = g where id = t and guild_id is null; get diagnostics n = row_count;
  if n = 0 then raise exception '% a déjà rejoint une autre écurie.', nm; end if;
  delete from guild_requests where user_id = t;
  perform _glog(g, 'join', nm || ' a rejoint l''écurie');
end $f$;

revoke all on function public.guild_apply(text), public.guild_my_requests(), public.guild_requests_list(), public.guild_answer(text, boolean) from public, anon;
grant execute on function public.guild_apply(text), public.guild_my_requests(), public.guild_requests_list(), public.guild_answer(text, boolean) to authenticated;
