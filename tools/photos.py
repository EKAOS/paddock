import json,re,time,urllib.request,urllib.parse
s=open('cars.js',encoding='utf-8').read();i=s.index('const RAW=');j=s.index('];',i);d=json.loads(s[i+10:j+1])
UA={'User-Agent':'PaddockPhotoBot/1.0 (https://paddock.click; github.com/EKAOS/paddock)'}
def get(url):
    for a in range(5):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=30))
        except Exception as e: time.sleep(3+a*5)
    return {}
todo={}
import os
if os.path.exists('tools/titles.json'):
    for lang,ts in json.load(open('tools/titles.json')).items(): todo[lang]=[(lang+':'+t,t) for t in ts]
else:
  for k,c in enumerate(d):
    if not c[12] and k not in (5535,6670): todo.setdefault(c[10] or 'fr',[]).append((k,c[11] or (c[0]+' '+c[1])))
out={}
for lang,items in todo.items():
    for b in range(0,len(items),40):
        chunk=items[b:b+40]
        q=get(f'https://{lang}.wikipedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json','prop':'pageimages','piprop':'thumbnail|name','pithumbsize':'330','pilicense':'free','redirects':'1','titles':'|'.join(t for _,t in chunk)}))
        qq=q.get('query',{}); norm={x['from']:x['to'] for x in qq.get('normalized',[])}; red={x['from']:x['to'] for x in qq.get('redirects',[])}
        pages={p.get('title'):p for p in qq.get('pages',{}).values()}
        for k,t in chunk:
            tt=red.get(norm.get(t,t),norm.get(t,t)); p=pages.get(tt) or {}
            if p.get('thumbnail') and p.get('pageimage'): out[k]={'th':p['thumbnail']['source'],'file':p['pageimage'],'w':p['thumbnail'].get('width')}
        time.sleep(1)
files=sorted({v['file'] for v in out.values()})
meta={}
for b in range(0,len(files),40):
    q=get('https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json','prop':'imageinfo','iiprop':'extmetadata|url','titles':'|'.join('File:'+f for f in files[b:b+40])}))
    for p in q.get('query',{}).get('pages',{}).values():
        ii=(p.get('imageinfo') or [{}])[0]; m=ii.get('extmetadata',{})
        name=p.get('title','')[5:].replace(' ','_')
        art=re.sub('<[^>]+>','',(m.get('Artist') or {}).get('value','')).strip()
        meta[name]={'author':art[:80],'license':(m.get('LicenseShortName') or {}).get('value',''),'page':ii.get('descriptionurl','')}
    time.sleep(1)
for k,v in out.items(): v.update(meta.get(v['file'],{}))
json.dump(out,open('tools/photos_result.json','w'),ensure_ascii=False,indent=0)
print('trouvées',len(out),'sur',sum(len(v) for v in todo.values()))
