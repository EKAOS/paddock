import json,re,time,urllib.request,urllib.parse
UA={'User-Agent':'PaddockPhotoBot/1.0 (https://paddock.click; github.com/EKAOS/paddock)'}
def get(host,p):
    url=f'https://{host}/w/api.php?'+urllib.parse.urlencode(dict(p,format='json'))
    for a in range(6):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=40))
        except Exception: time.sleep(3+a*6)
    return {}
CFG=json.load(open('tools/wiki.json'));OUT={}
for key,cfg in CFG.items():
    host=cfg.get('host','en.wikipedia.org');titles={};seen=set()
    def walk(c,depth):
        if c in seen or len(seen)>250: return
        seen.add(c);cont={}
        while True:
            r=get(host,dict({'action':'query','list':'categorymembers','cmtitle':c,'cmlimit':'500','cmtype':'page|subcat'},**cont))
            for m in r.get('query',{}).get('categorymembers',[]):
                if m['ns']==0: titles.setdefault(m['title'],c[9:])
                elif m['ns']==14 and depth>0: walk(m['title'],depth-1)
            if 'continue' in r: cont=r['continue']
            else: break
    for c in cfg['cats']: walk(c,cfg.get('depth',1))
    T=list(titles);res={}
    for b in range(0,len(T),40):
        ch=T[b:b+40]
        r=get(host,{'action':'query','prop':'pageimages|revisions','piprop':'thumbnail|name','pithumbsize':'330','pilicense':'free','rvprop':'content','rvslots':'main','rvsection':'0','redirects':'1','titles':'|'.join(ch)})
        for p in r.get('query',{}).get('pages',{}).values():
            if 'missing' in p: continue
            wt=((p.get('revisions') or [{}])[0].get('slots',{}).get('main',{}).get('*',''))
            m=re.search(r'\{\{\s*Infobox[^|\n]*',wt)
            box=wt[m.start():m.start()+6000] if m else ''
            f={}
            for k in ['manufacturer','production','model_years','engine','power','designer','class','top_speed','speed','layout','body_style','aka','name','team','driver']:
                mm=re.search(r'\|\s*'+k+r'\s*=\s*(.*)',box)
                if mm: f[k]=re.sub(r'<ref[^>]*/>|<ref.*?</ref>','',mm.group(1))[:300]
            res[p['title']]={'cat':titles.get(p['title'],''),'th':(p.get('thumbnail') or {}).get('source',''),'file':p.get('pageimage',''),'box':f,'ib':(m.group(0)[:60] if m else '')}
        time.sleep(1)
    files=sorted({v['file'] for v in res.values() if v['th'] and v['file']})
    meta={}
    for b in range(0,len(files),40):
        r=get('commons.wikimedia.org',{'action':'query','prop':'imageinfo','iiprop':'extmetadata|url','titles':'|'.join('File:'+f for f in files[b:b+40])})
        for p in r.get('query',{}).get('pages',{}).values():
            ii=(p.get('imageinfo') or [{}])[0];m=ii.get('extmetadata',{})
            meta[p.get('title','')[5:].replace(' ','_')]={'author':re.sub('<[^>]+>','',(m.get('Artist') or {}).get('value','')).strip()[:80],'license':(m.get('LicenseShortName') or {}).get('value',''),'page':ii.get('descriptionurl','')}
        time.sleep(1)
    for v in res.values(): v.update(meta.get(v['file'],{}))
    OUT[key]=res
    print(key,len(titles),sum(1 for v in res.values() if v['th']))
json.dump(OUT,open('tools/wiki_result.json','w'),ensure_ascii=False)
