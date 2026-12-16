-- Paddock : filtre anti-insultes du chat (liste de base + mots ajoutés en modération)
-- les mots sont comparés sans accents, sans lettres répétées et sans chiffres déguisés (c0nn4rd, connnard, enculé…)
create or replace function public._gc_norm(x text) returns text language sql immutable as $f$
  select regexp_replace(
           translate(lower(coalesce(x, '')), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæ0134578@$€!|', 'aaaaaaceeeeiiiinooooouuuuyyoaoieastbasei1'),
         '(.)\1+', '\1', 'g')
$f$;

create or replace function public._gc_badlist() returns text[] language sql immutable as $f$
  select array[
    'con','cons','conne','connes','connard*','conasse*','connasse*','conar*','salop*','salaud*','pute','putes','putain*','pétasse*','petasse*','pouffiasse*','grognasse*',
    'encul*','enculé*','batar*','bâtard*','fdp','ntm','nique*','niké','nik','niq','tg','ftg','vtff','fils de pute','ta gueule','ferme ta gueule','ta mere','ta mère','nique ta mere',
    'bouffon*','abruti*','débile*','debile*','cretin*','crétin*','idiot*','imbecile*','imbécile*','mongol*','gogol*','attardé*','attarde*','tocard*','toccard*','clochard*',
    'merde*','chier','chiant*','bite','bites','couille*','branleur*','branleuse*','trou du cul','trouduc*','cul','salo','sal','pd','pédé*','pede*','tarlouze*','tapette*','gouine*',
    'negro*','nègre*','negre*','bougnoul*','youpin*','bicot*','raton*','chintok*','bamboula*','sale noir','sale arabe','sale juif','nazi*','hitler',
    'ta race','de ta race','va te faire','va te faire foutre','suicide toi','va mourir','creve','crève','kys'
  ]
$f$;

create or replace function public._gchat_clean(x text) returns text
language plpgsql stable security definer set search_path = public as $f$
declare bad text[]; w text; tok text[]; out text[] := '{}'; i int; j int; nb int; ph text; hit boolean; pn text; nw text; maxn int := 4;
begin
  select array_agg(distinct _gc_norm(trim(b))) into bad from unnest(_gc_badlist() || coalesce((select array_agg(v) from jsonb_array_elements_text(coalesce((select v from pd_flags where k = 'badwords'), '[]'::jsonb)) v), '{}')) b where length(trim(b)) > 0;
  tok := regexp_split_to_array(trim(x), '\s+');
  nb := coalesce(array_length(tok, 1), 0);
  i := 1;
  while i <= nb loop
    hit := false;
    -- expressions de plusieurs mots d'abord (jusqu'à 4 mots)
    for j in reverse least(maxn, nb - i + 1)..1 loop
      ph := _gc_norm(regexp_replace(array_to_string(tok[i:i + j - 1], ' '), '[^[:alnum:]àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæ@$€!| ]', '', 'g'));
      foreach w in array bad loop
        if right(w, 1) = '*' then
          pn := left(w, -1);
          if (j = 1 and ph like pn || '%' and length(pn) >= 3) or ph = pn then hit := true; end if;
        elsif ph = w then hit := true; end if;
        exit when hit;
      end loop;
      if hit then
        nw := regexp_replace(array_to_string(tok[i:i + j - 1], ' '), '[^ ]', '*', 'g');
        out := out || nw; i := i + j; exit;
      end if;
    end loop;
    if not hit then out := out || tok[i]; i := i + 1; end if;
  end loop;
  return array_to_string(out, ' ');
end $f$;

revoke all on function public._gchat_clean(text), public._gc_norm(text), public._gc_badlist() from public, anon, authenticated;
