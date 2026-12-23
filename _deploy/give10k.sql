-- Dons du fondateur : jusqu'à 10 000 paquets et 1 000 000 de pistons par envoi.
do $x$ declare d text; d2 text; begin
  d := pg_get_functiondef('public.mod_give(text,int,int)'::regprocedure);
  d2 := replace(replace(d, 'least(coalesce(packs, 0), 100)', 'least(coalesce(packs, 0), 10000)'), 'least(coalesce(coins, 0), 100000)', 'least(coalesce(coins, 0), 1000000)');
  if d2 = d then raise exception 'mod_give : plafond introuvable, rien n''a été changé.'; end if;
  execute d2;
end $x$;
