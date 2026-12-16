-- Paddock : les messages « Notifier » de la modération s'ouvrent en popup à la prochaine connexion
create table if not exists public.mod_msgs(id bigserial primary key, user_id uuid not null, txt text not null, by_name text, at timestamptz not null default now(), seen boolean not null default false);
alter table public.mod_msgs enable row level security;

create or replace function public.mod_notify(name text, txt text) returns void
language plpgsql security definer set search_path = public as $f$
declare t uuid := _pd_uid(name);
begin
  perform _pd_need('full');
  if t is null then raise exception 'Joueur introuvable.'; end if;
  if length(trim(coalesce(txt, ''))) < 2 then raise exception 'Message vide.'; end if;
  perform _pd_notif(t, left(trim(txt), 300));
  insert into mod_msgs(user_id, txt, by_name) values (t, left(trim(txt), 300), (select username from profiles where id = auth.uid()));
  perform _pd_log(t, 'notif', left(trim(txt), 300));
end $f$;

create or replace function public.get_my_msg() returns jsonb
language plpgsql security definer set search_path = public as $f$
declare r record;
begin
  select * into r from mod_msgs where user_id = auth.uid() and not seen order by at limit 1;
  if not found then return null; end if;
  update mod_msgs set seen = true where id = r.id;
  return jsonb_build_object('txt', r.txt, 'at', r.at);
end $f$;

revoke all on function public.get_my_msg() from public, anon;
grant execute on function public.get_my_msg() to authenticated;
