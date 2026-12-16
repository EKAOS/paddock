-- Paddock : offre de parrainage de Noël (jusqu'au 31 décembre 2026 inclus)
-- parrain : 15 paquets dès l'inscription d'un ami avec son lien, puis 5 paquets quand l'ami atteint le niveau 5
create or replace function public._ref_offer_on() returns boolean language sql stable as $$
  select now() < '2027-01-01 00:00:00 Europe/Paris'::timestamptz
$$;

create table if not exists public.devices(user_id uuid not null, dev text not null, last timestamptz not null default now(), primary key (user_id, dev));
alter table public.devices enable row level security;
create table if not exists public.ref_offer(kid uuid primary key, parrain uuid not null, packs int not null, at timestamptz not null default now());
alter table public.ref_offer enable row level security;

-- même appareil que le parrain = auto-parrainage : pas de bonus
create or replace function public._ref_same_dev(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from auth.users x join auth.users y on y.id = b
                 where x.id = a and coalesce(x.raw_user_meta_data->>'device', '') <> '' and x.raw_user_meta_data->>'device' = y.raw_user_meta_data->>'device')
      or exists (select 1 from devices d1 join devices d2 on d2.dev = d1.dev where d1.user_id = a and d2.user_id = b)
$$;

create or replace function public._ref_offer_give(k uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare p profiles; par profiles; n int;
begin
  if not _ref_offer_on() then return false; end if;
  select * into p from profiles where id = k;
  if p.id is null or p.invited_by is null then return false; end if;
  select * into par from profiles where id = p.invited_by;
  if par.id is null or coalesce(par.banned, false) then return false; end if;
  if _ref_same_dev(k, par.id) then return false; end if;
  insert into ref_offer(kid, parrain, packs) values (k, par.id, 15) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;
  update wallets set packs = packs + 15 where user_id = par.id;
  perform _notify(par.id, coalesce(p.username, 'Un ami') || ' s''est inscrit avec votre lien : +15 paquets ! (offre de Noël)');
  return true;
exception when others then return false;
end $$;

-- inscription par e-mail (création du portefeuille)
create or replace function public._ref_welcome() returns trigger language plpgsql security definer set search_path = public as $$
declare p profiles;
begin
  begin
    select * into p from profiles where id = new.user_id;
    if p.invited_by is not null then
      new.packs := coalesce(new.packs, 0) + 1;
      if not _ref_offer_give(new.user_id) then
        update wallets set packs = packs + 1 where user_id = p.invited_by;
        perform _notify(p.invited_by, coalesce(p.username, 'Un joueur') || ' s''est inscrit avec votre lien : +1 paquet !');
      end if;
    end if;
  exception when others then null;
  end;
  return new;
end $$;

-- inscription Google / Apple (le parrain est renseigné au choix du pseudo)
create or replace function public._ref_offer_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.invited_by is null and new.invited_by is not null then perform _ref_offer_give(new.id); end if;
  return new;
end $$;
drop trigger if exists ref_offer_upd on public.profiles;
create trigger ref_offer_upd after update of invited_by on public.profiles for each row execute function public._ref_offer_trg();

-- niveau 5 du filleul : 5 paquets pour le parrain pendant l'offre (3 sinon), 3 pour le filleul
create or replace function public._ref_reward(u uuid) returns void language plpgsql security definer set search_path = public as $$
declare p profiles; par profiles; g int := case when _ref_offer_on() then 5 else 3 end;
begin
  select * into p from profiles where id = u for update;
  if p.id is null or p.invited_by is null or p.ref_rewarded or p.banned then return; end if;
  select * into par from profiles where id = p.invited_by;
  update profiles set ref_rewarded = true where id = u;
  update wallets set packs = packs + 3 where user_id = u;
  perform _notify(u, 'Parrainage : vous avez atteint le niveau 5 ! Vous gagnez 3 paquets' || case when par.id is not null and not par.banned then ', et ' || par.username || ' aussi.' else '.' end);
  if par.id is not null and not par.banned and not (g = 5 and _ref_same_dev(u, par.id)) then
    update wallets set packs = packs + g where user_id = par.id;
    perform _notify(par.id, 'Parrainage : ' || p.username || ' a atteint le niveau 5. Vous gagnez ' || g || ' paquets !');
  end if;
end $$;

create or replace function public.get_ref_offer() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('on', _ref_offer_on(), 'n', (select count(*) from ref_offer where parrain = auth.uid()), 'packs', (select coalesce(sum(packs), 0) from ref_offer where parrain = auth.uid()))
$$;

revoke all on function public._ref_offer_give(uuid), public._ref_same_dev(uuid,uuid), public._ref_offer_trg() from public, anon, authenticated;
revoke all on function public.get_ref_offer() from public, anon;
grant execute on function public.get_ref_offer() to authenticated;
