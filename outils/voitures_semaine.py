#!/usr/bin/env python3
# Paddock — ajout automatique des voitures de la semaine.
# Usage : python3 outils/voitures_semaine.py <chemin index.html> [N=100]
# Lit les voitures déjà dans le jeu (RAW d'index.html), cherche sur Wikipédia (catégories « Cars introduced in AAAA »
# et « Automobile des années… ») les voitures les plus consultées qui manquent, avec photo libre, puis :
#  - ajoute N lignes à la fin de RAW dans index.html (les numéros se suivent) ;
#  - écrit cars/nouvelles.json (format serveur : [id, rareté, marque, ch, km/h, année, carrosserie, rk, nom]) ;
#  - affiche un résumé. Le serveur récupère cars/nouvelles.json le lundi à 21 h (pg_cron, fonction _weekly_cars).
import json,re,html,random,unicodedata,statistics,sys,os,time,urllib.request,urllib.parse
IDX=sys.argv[1]; N=int(sys.argv[2]) if len(sys.argv)>2 else 100
CACHE=os.environ.get("CACHE_DIR","/tmp/paddock-voitures"); os.makedirs(CACHE,exist_ok=True)
UA="PaddockCardsBot/1.0 (https://paddock.click)"
def log(*a): print(*a,file=sys.stderr,flush=True)
def get(params,lang):
    params={**params,"format":"json","formatversion":"2"}
    url=f"https://{lang}.wikipedia.org/w/api.php?"+urllib.parse.urlencode(params)
    for k in range(15):
        try:
            r=urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":UA}),timeout=60); d=json.load(r); time.sleep(3); return d
        except urllib.error.HTTPError as e:
            w=int(e.headers.get("retry-after") or 20)+3; log("attente",w); time.sleep(w)
        except Exception as e:
            log("erreur",e); time.sleep(15)
    raise SystemExit("Wikipédia ne répond pas")
S=open(IDX,encoding="utf-8").read(); i=S.index("const RAW=["); j=S.index("];",i)
R=json.loads(S[i+10:j+1]); random.seed(len(R))
pal=list({r[8] for r in R})
brands=sorted({r[0] for r in R}|{"Aurus","Tyrrell","Genty","Togg","Tofaş","PGO","Wuling","XPeng","ARO","Aptera","Chevron","Bitter","Matra-Simca","Geo","Mercury","Chang'an","Holden","Vauxhall","Lada","Moskvitch","Zaporozhets","Hillman","Humber","Singer","Standard","Sunbeam","Morris","Austin","Wolseley","Riley","Jensen","Gilbern","Ginetta","Marcos","Reliant","Rambler","Nash","Hudson","Kaiser","Studebaker","DeSoto","Edsel","Mercury","Oldsmobile","Pontiac","Plymouth","Imperial","Eagle","Saturn","Scion","Datsun","Prince","Isuzu","Daihatsu","Proton","Perodua","Haval","GAC","Hongqi","Nio","Li Auto","Leapmotor","Lynk & Co","Ora","Jetour","Changan","Chery","Geely","SAIC","Roewe","Baojun","Hyundai","Kia","SsangYong","Daewoo","Renault Samsung","Mahindra","Tata","Maruti Suzuki","Hindustan","Premier","Holden","Ford Australia","Volga","GAZ","ZIL","UAZ","Škoda","Tatra","Wartburg","Trabant","Dacia","FSO","Polski Fiat","Zastava","Yugo","Seat","Pegaso","Hispano-Suiza","Lancia","Innocenti","Autobianchi","Abarth","Iso","Bizzarrini","De Tomaso","Maserati","Lamborghini","Ferrari","Alfa Romeo","Fiat"},key=len,reverse=True)
GEN={"first":"I","second":"II","third":"III","fourth":"IV","fifth":"V","sixth":"VI","seventh":"VII","eighth":"VIII","ninth":"IX","tenth":"X","eleventh":"XI","twelfth":"XII"}
def nrm(x): return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFD',x.lower()).encode('ascii','ignore').decode())
def num(s):
    s=s.replace(" ","").replace("\xa0","").replace(" ","").replace(",",".")
    try: return float(s)
    except: return None
def clean(t):
    t=re.sub(r"<ref[^>]*/>|<ref.*?</ref>","",t,flags=re.S);t=re.sub(r"<!--.*?-->","",t,flags=re.S)
    t=re.sub(r"\{\{(?:convert|cvt)\|([\d.,]+)\|(\w+)[^}]*\}\}",r"\1 \2",t,flags=re.I)
    t=re.sub(r"\{\{(?:unité|nobr|nombre|nb)\|([^}|]+)\|?([^}|]*)[^}]*\}\}",r"\1 \2",t,flags=re.I)
    t=re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]",r"\1",t);return t
def field(wt,keys):
    out=[]
    for line in wt.split("\n"):
        m=re.match(r"\s*\|\s*([^=]+?)\s*=(.*)",line)
        if m and any(k in m.group(1).lower() for k in keys): out.append(m.group(2))
    return " ".join(out)
def parse(title,p,f,lang):
    wt=clean(p["wt"]);cats=" ".join(p["cats"]);t=p["title"]
    b=next((x for x in brands if t.startswith(x+" ") or t.startswith(x+"-")),None)
    if not b: return None
    m=t[len(b):].strip(" -")
    m=re.sub(r"\s*\((automobile|voiture|car|automobile \d{4}|vehicle)\)","",m,flags=re.I)
    m=re.sub(r"\((\w+) generation\)",lambda g:GEN.get(g.group(1).lower(),g.group(0)),m,flags=re.I).strip()
    m=re.sub(r"\s*\((\w+) génération\)","",m,flags=re.I)
    if not m: return None
    for a,b2 in [("(North America)","(Amérique du Nord)"),("(Australia)","(Australie)"),("(Japan)","(Japon)"),("(China)","(Chine)"),("(India)","(Inde)"),("(Brazil)","(Brésil)"),("(Europe)","(Europe)"),("(South Africa)","(Afrique du Sud)"),("(Argentina)","(Argentine)")]: m=m.replace(a,b2)
    pf=field(wt,["production","année","période","model_years","years"])
    yrs=[int(y) for y in re.findall(r"\b(18[89]\d|19\d\d|20[0-2]\d)\b",pf)]
    dec=[int(y) for y in re.findall(r"(?:années |introduced in )(\d{4})",cats)]
    y1=min(yrs) if yrs else (min(dec) if dec else None)
    if not y1: return None
    y1=min(y1,2026)
    y2=max(yrs) if len(yrs)>1 else y1
    if re.search(r"aujourd|présent|present|en cours|depuis",pf,re.I): y2=2026
    if y2==y1 and not len(yrs)>1: y2=min(2026,y1+5)
    pw=field(wt,["puissance","power","engine","moteur"])
    hpv=[num(x) for x in re.findall(r"(\d[\d\s \xa0.,]{0,6})\s*(?:ch|cv|hp|bhp|ps)\b",pw,re.I)]
    kw=[(num(x) or 0)*1.36 for x in re.findall(r"(\d[\d\s \xa0.,]{0,6})\s*kw\b",pw,re.I)]
    hpv=[h for h in hpv+kw if h and 8<=h<=2100]
    if not hpv:
        hpv=[num(x) for x in re.findall(r"(\d[\d\s\u202f\xa0.,]{0,6})\s*(?:ch|cv|hp|bhp|ps|chevaux|horsepower)\b",wt,re.I)]+[(num(x) or 0)*1.36 for x in re.findall(r"(\d[\d\s\u202f\xa0.,]{0,6})\s*kw\b",wt,re.I)]
        hpv=[h for h in hpv if h and 15<=h<=2100]
    T=(t+" "+cats+" "+field(wt,["carrosserie","catégorie","type","classe","body","class","layout"])).lower()
    if re.search(r"\b(bus|autocar|camion|truck|tracteur|tractor|motorcycle|moto|military|militaire|armored|blindé)\b",T): return None
    race=re.search(r"formule 1|formula one|monoplace|sport-prototype|sports prototype|gt3|dtm|rally1|imsa|group [bc5]\b|groupe [bc5]\b|race car|voiture de course|racing car|le mans",T)
    typ=("x" if race else "v" if re.search(r"suv|4x4|tout-terrain|off-road|crossover",T) else "m" if re.search(r"monospace|ludospace|minivan|mpv",T) else "p" if re.search(r"pick-up|pickup",T) else "b" if re.search(r"break|estate|station wagon",T) else "r" if re.search(r"cabriolet|roadster|spider|convertible|spyder",T) else "k" if re.search(r"coupé|coupe",T) else "c" if re.search(r"citadine|city car|microcar|kei car",T) else "h" if re.search(r"compacte|hatchback|small family|supermini",T) else "s")
    if y1<1940 and typ!="x": typ="a"
    if hpv: hp=round(statistics.median(hpv))
    else:
        base={"x":550,"v":150,"m":115,"c":65,"h":100,"s":120,"b":115,"k":170,"r":140,"p":140,"a":35}[typ]
        hp=round(base*(0.55 if y1<1960 else 0.75 if y1<1980 else 0.9 if y1<2000 else 1.1)) if typ!="x" else base
        hp=round(hp*(0.85+0.3*((sum(map(ord,t))*2654435761)%1000)/1000))   # petite variation pour que les cartes ne se ressemblent pas toutes
    vv=[num(x) for x in re.findall(r"(\d[\d\s \xa0.,]{0,4})\s*km/h",field(wt,["vitesse","top speed","top_speed","speed"]),re.I)]
    vv+=[(num(x) or 0)*1.609 for x in re.findall(r"(\d{2,3})\s*mph",field(wt,["top speed","top_speed","speed"]),re.I)]
    vv=[v for v in vv if v and 30<=v<=500]
    est=0
    if vv: v=round(max(vv))
    else: v=min(420,round(18*hp**0.45+40)); est=1
    if not f or not f.get("thumb"): return None
    th=re.sub(r"\?.*$","",f["thumb"].replace("https://thumb.wikimedia.org/","https://upload.wikimedia.org/"))
    art=re.sub(r"\s+"," ",html.unescape(re.sub(r"<[^>]+>","",f.get("artist") or ""))).strip()[:60] or "Wikimedia Commons"
    return {"key":nrm(b+" "+m),"row":[b,m,y1,min(2026,max(y1,y2)),hp,v,typ,None,random.choice(pal),p["views"],lang,t,th,art,f.get("lic") or "Voir la page",f.get("page") or ""]+([1] if est else []),"views":p["views"],"hpok":bool(hpv)}

def details(titles,lang):
    D={"pages":{},"files":{}}
    for i in range(0,len(titles),50):
        b=titles[i:i+50]
        d=get({"action":"query","titles":"|".join(b),"redirects":1,"prop":"revisions|categories|pageimages|pageviews","piprop":"name","pvipdays":60,"rvprop":"content","rvslots":"main","cllimit":"max","clshow":"!hidden"},lang)
        red={x["to"]:x["from"] for x in d["query"].get("redirects",[])}
        for p in d["query"]["pages"]:
            if p.get("missing"): continue
            rv=(p.get("revisions") or [{}])[0].get("slots",{}).get("main",{}).get("content","")
            D["pages"][red.get(p["title"],p["title"])]={"title":p["title"],"wt":rv[:5000],"cats":[c["title"] for c in p.get("categories",[])],"img":p.get("pageimage"),"views":sum(v or 0 for v in (p.get("pageviews") or {}).values())}
        log(lang,"pages",i+len(b),"/",len(titles))
    files=sorted({v["img"] for v in D["pages"].values() if v and v["img"]})
    for i in range(0,len(files),50):
        d=get({"action":"query","titles":"|".join("File:"+f for f in files[i:i+50]),"prop":"imageinfo","iiprop":"url|extmetadata","iiurlwidth":330,"iiextmetadatafilter":"Artist|LicenseShortName"},lang)
        norm={x["to"]:x["from"] for x in d["query"].get("normalized",[])}
        for p in d["query"]["pages"]:
            ii=(p.get("imageinfo") or [{}])[0];m=ii.get("extmetadata",{})
            key=norm.get(p["title"],p["title"]).split(":",1)[1].replace(" ","_")
            D["files"][key]={"thumb":ii.get("thumburl"),"page":ii.get("descriptionurl"),"artist":m.get("Artist",{}).get("value",""),"lic":m.get("LicenseShortName",{}).get("value","")}
    return D
def catmembers(cat,lang):
    T=set();cont={}
    while True:
        d=get({"action":"query","list":"categorymembers","cmtitle":cat,"cmlimit":500,"cmnamespace":0,**cont},lang)
        T|={m["title"] for m in d["query"]["categorymembers"]}
        if "continue" in d: cont=d["continue"]
        else: return T
# 1) candidats : catégories anglaises par année et françaises par décennie (mises en cache)
cf=os.environ.get("CANDIDATS") or os.path.join(CACHE,"candidats.json")
if os.path.exists(cf): C=json.load(open(cf))
else:
    C={"en":set(),"fr":set()}
    for y in range(1946,2027): C["en"]|=catmembers(f"Category:Cars introduced in {y}","en"); log("en",y,len(C["en"]))
    for d10 in range(1950,2030,10): C["fr"]|=catmembers(f"Catégorie:Automobile des années {d10}","fr"); log("fr",d10,len(C["fr"]))
    C={k:sorted(v) for k,v in C.items()}; json.dump(C,open(cf,"w"),ensure_ascii=False)
have=set(r[11] for r in R)
names={nrm(r[0]+" "+(r[1][len(r[0]):] if r[1].startswith(r[0]) else r[1])) for r in R}|{nrm(r[11]) for r in R}
bad=re.compile(r"concept|prototype|truck|camion|bus\b|autocar|tractor|tracteur|military|militaire|list of|liste |formula|formule|kart",re.I)
namesL=list(names)
out=[];seen=set()
for lang in ("fr","en"):
    cand=[t for t in C[lang] if t not in have and nrm(re.sub(r"\s*\(.*?\)","",t)) not in names and not bad.search(t)]
    random.shuffle(cand); cand=cand[:int(os.environ.get("PAR_LANGUE","600"))]   # pages regardées par langue et par semaine
    log(lang,"candidats",len(cand))
    D=details(cand,lang)
    for k,p in D["pages"].items():
        if not p or not p.get("img"): continue
        x=parse(k,p,D["files"].get(p["img"]),lang)
        if not x or x["key"] in seen or x["key"] in names: continue
        if len(x["key"])>=8 and any(h.startswith(x["key"]) or x["key"].startswith(h) for h in namesL if len(h)>=8): continue   # même voiture sous un autre nom
        if not x["hpok"]: continue                  # chevaux lus sur la page, pas estimés
        seen.add(x["key"]);out.append(x)
out.sort(key=lambda x:-x["views"]); out=out[:N]; n=len(out)
if n<N*0.8: raise SystemExit(f"Seulement {n} voitures trouvées : rien n'est modifié.")
k=0
for rar,fr in [("L",.03),("UR",.065),("SR",.12),("R",.18),("PC",.23),("C",1)]:
    m=round(n*fr) if rar!="C" else n-k
    for x in out[k:k+m]: x["row"][7]=rar
    k+=m
random.shuffle(out)
first=len(R); rows=[x["row"] for x in out]
views=sorted(r[9] for r in R)
import bisect
srv=[]
for a,r in enumerate(rows):
    rk=bisect.bisect_left(views,r[9])+1
    srv.append([first+a,r[7],r[0],int(r[4]),int(r[5]),int(r[2]),r[6],rk,r[11]])
R2=R+rows
S=S[:i+10]+json.dumps(R2,ensure_ascii=False,separators=(",",":"))[:-1]+S[j:]
open(IDX,"w",encoding="utf-8").write(S)
os.makedirs(os.path.join(os.path.dirname(os.path.abspath(IDX)),"cars"),exist_ok=True)
json.dump(srv,open(os.path.join(os.path.dirname(os.path.abspath(IDX)),"cars","nouvelles.json"),"w",encoding="utf-8"),ensure_ascii=False)
from collections import Counter
print(json.dumps({"ajout":n,"de":first,"a":first+n-1,"total":len(R2),"raretes":Counter(r[7] for r in rows),"legendaires":[r[11] for r in rows if r[7]=="L"],"exemples":[r[11] for r in rows[:12]]},ensure_ascii=False))
