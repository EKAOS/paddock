-- Signaler un bug : les joueurs envoient un message (+ capture facultative), la modération les lit.
create table if not exists public.bug_reports(id bigserial primary key, user_id uuid, txt text not null, page text, ua text, v text, img text, done boolean not null default false, at timestamptz not null default now());
create index if not exists bug_reports_at on public.bug_reports(at desc);
alter table public.bug_reports enable row level security;

create or replace function public.report_bug(txt text, page text, ua text, v text, img text) returns void
language plpgsql security definer set search_path = public as $f$
declare u uuid := _uid();
begin
  if u is null then raise exception 'Connecte-toi pour signaler un bug.'; end if;
  if length(trim(coalesce(txt, ''))) < 5 then raise exception 'Décris le bug en quelques mots.'; end if;
  if (select count(*) from bug_reports where user_id = u and at > now() - interval '1 hour') >= 5 then raise exception 'Merci ! Tu as déjà envoyé 5 signalements cette heure-ci.'; end if;
  if img is not null and (length(img) > 450000 or img !~ '^data:image/(jpeg|png|webp);base64,') then img := null; end if;
  insert into bug_reports(user_id, txt, page, ua, v, img) values (u, left(trim(txt), 1500), left(page, 60), left(ua, 200), left(v, 120), img);
end $f$;

create or replace function public.mod_bug_reports() returns jsonb
language plpgsql stable security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  return coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'txt', b.txt, 'page', b.page, 'ua', b.ua, 'v', b.v, 'img', b.img, 'done', b.done, 'at', b.at, 'u', p.username) order by b.done, b.at desc)
    from (select * from bug_reports order by at desc limit 60) b left join profiles p on p.id = b.user_id), '[]'::jsonb);
end $f$;

create or replace function public.mod_bug_done(bid bigint) returns void
language plpgsql security definer set search_path = public as $f$
begin
  perform _pd_need('chat');
  update bug_reports set done = not done where id = bid;
end $f$;

revoke all on function public.report_bug(text, text, text, text, text), public.mod_bug_reports(), public.mod_bug_done(bigint) from public, anon;
grant execute on function public.report_bug(text, text, text, text, text), public.mod_bug_reports(), public.mod_bug_done(bigint) to authenticated;
