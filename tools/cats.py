import json,re,time,urllib.request,urllib.parse
UA={'User-Agent':'PaddockPhotoBot/1.0 (https://paddock.click; github.com/EKAOS/paddock)'}
def get(p):
    url='https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode(dict(p,format='json'))
    for a in range(5):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=30))
        except Exception: time.sleep(3+a*5)
    return {}
roots=json.load(open('tools/cats.json'));cats=[];seen=set()
def walk(c,depth):
    if c in seen or len(seen)>160: return
    seen.add(c);cats.append(c)
    if depth==0: return
    r=get({'action':'query','list':'categorymembers','cmtitle':c,'cmtype':'subcat','cmlimit':'100'})
    for m in r.get('query',{}).get('categorymembers',[]): walk(m['title'],depth-1)
for c in roots: walk(c,2)
files={}
for c in cats:
    cont={}
    while True:
        r=get(dict({'action':'query','generator':'categorymembers','gcmtitle':c,'gcmtype':'file','gcmlimit':'100','prop':'imageinfo','iiprop':'extmetadata|url|size','iiurlwidth':'330'},**cont))
        for p in r.get('query',{}).get('pages',{}).values():
            ii=(p.get('imageinfo') or [{}])[0]; m=ii.get('extmetadata',{})
            lic=(m.get('LicenseShortName') or {}).get('value','')
            art=re.sub('<[^>]+>','',(m.get('Artist') or {}).get('value','')).strip()
            if not lic or not art or 'fair' in lic.lower(): continue
            if not re.search(r'\.(jpe?g|png)$',p['title'],re.I): continue
            files[p['title'][5:]]={'cat':c[9:],'th':ii.get('thumburl',''),'w':ii.get('width'),'h':ii.get('height'),'license':lic,'author':art[:80],'page':ii.get('descriptionurl',''),'desc':re.sub('<[^>]+>','',(m.get('ImageDescription') or {}).get('value',''))[:200]}
        if 'continue' in r and len(files)<4000: cont=r['continue']
        else: break
        time.sleep(.5)
json.dump(files,open('tools/cats_result.json','w'),ensure_ascii=False,indent=0)
print(len(cats),len(files))
