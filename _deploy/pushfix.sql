-- Notifications téléphone : on laisse 20 s au serveur d'envoi au lieu de 5 s (les envois lents étaient abandonnés)
do $p$ declare src text; f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosrc ilike '%net.http_post(%' and p.prosrc not ilike '%timeout_milliseconds%' and p.proname ilike '%push%' loop
    src := pg_get_functiondef(f);
    begin
      execute regexp_replace(src, 'net\.http_post\(\s*url\s*:=', 'net.http_post(timeout_milliseconds := 20000, url :=', 'gi');
      raise notice 'ok %', f;
    exception when others then raise notice 'non modifié % : %', f, sqlerrm; end;
  end loop;
end $p$;
notify pgrst, 'reload schema';
