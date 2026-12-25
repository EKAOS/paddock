import json,re,time,urllib.request,urllib.parse
UA={'User-Agent':'PaddockPhotoBot/1.0 (https://paddock.click; github.com/EKAOS/paddock)'}
def get(p):
    url='https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode(dict(p,format='json'))
    for a in range(6):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=40))
        except Exception: time.sleep(3+a*6)
    return {}
def subcats(c):
    out=[];cont={}
    while True:
        r=get(dict({'action':'query','list':'categorymembers','cmtitle':c,'cmtype':'subcat','cmlimit':'500'},**cont))
        out+= [m['title'] for m in r.get('query',{}).get('categorymembers',[])]
        if 'continue' in r: cont=r['continue']
        else: return out
def files(c,n):
    r=get({'action':'query','generator':'categorymembers','gcmtitle':c,'gcmtype':'file','gcmlimit':str(n),'prop':'imageinfo','iiprop':'extmetadata|url|size','iiurlwidth':'330'})
    res=[]
    for p in r.get('query',{}).get('pages',{}).values():
        ii=(p.get('imageinfo') or [{}])[0]; m=ii.get('extmetadata',{})
        lic=(m.get('LicenseShortName') or {}).get('value','');art=re.sub('<[^>]+>','',(m.get('Artist') or {}).get('value','')).strip()
        if not lic or not art or 'fair' in lic.lower() or not re.search(r'\.(jpe?g|png)$',p['title'],re.I): continue
        if (ii.get('width') or 0)<800: continue
        res.append({'file':p['title'][5:],'th':ii.get('thumburl',''),'w':ii.get('width'),'h':ii.get('height'),'license':lic,'author':art[:80],'page':ii.get('descriptionurl',''),'desc':re.sub('<[^>]+>','',(m.get('ImageDescription') or {}).get('value',''))[:200]})
    return res
CFG=json.load(open('tools/models.json'));OUT={}
for key,cfg in CFG.items():
    res={}
    if cfg['mode']=='models':
        for root in cfg['roots']:
            for sc in subcats(root)[:400]:
                f=files(sc,25)
                f=[x for x in f if x['w']>x['h']*1.15] or f
                if f: res[sc[9:]]={'root':root[9:],'files':f[:3]}
                time.sleep(.3)
    else:
        for root in cfg['roots']:
            cats=[root]+subcats(root)[:80]
            for c in cats:
                for x in files(c,200): x['cat']=c[9:]; res[x['file']]=x
                time.sleep(.3)
    OUT[key]=res;print(key,len(res))
json.dump(OUT,open('tools/models_result.json','w'),ensure_ascii=False)
