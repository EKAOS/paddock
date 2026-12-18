-- Fin de la collection par pays (plus aucune récompense)
create or replace function public.claim_country(cc_ text, tier int) returns jsonb language plpgsql security definer set search_path = public as $$
begin raise exception 'Les récompenses par pays ont été retirées.'; end $$;
-- Remet à zéro les paquets non ouverts du compte Valenting (demande du fondateur)
update public.wallets set packs = 0 where user_id = (select id from public.profiles where lower(username) = 'valenting');
