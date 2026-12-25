import json,re,time,urllib.request,urllib.parse
UA={'User-Agent':'PaddockPhotoBot/1.0 (https://paddock.click; github.com/EKAOS/paddock)'}
def get(url):
    for a in range(5):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=30))
        except Exception: time.sleep(3+a*5)
    return {}
Q=json.load(open('tools/queries.json'));out={}
for q in Q:
    r=get('https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json','generator':'search','gsrsearch':q+' filetype:bitmap','gsrnamespace':'6','gsrlimit':'25','prop':'imageinfo','iiprop':'extmetadata|url|size','iiurlwidth':'330'}))
    for p in r.get('query',{}).get('pages',{}).values():
        ii=(p.get('imageinfo') or [{}])[0]; m=ii.get('extmetadata',{})
        lic=(m.get('LicenseShortName') or {}).get('value','')
        if not lic or 'fair' in lic.lower(): continue
        art=re.sub('<[^>]+>','',(m.get('Artist') or {}).get('value','')).strip()
        out.setdefault(q,[]).append({'file':p['title'][5:],'th':ii.get('thumburl',''),'w':ii.get('width'),'h':ii.get('height'),'license':lic,'author':art[:80],'page':ii.get('descriptionurl',''),'desc':re.sub('<[^>]+>','',(m.get('ImageDescription') or {}).get('value',''))[:160]})
    time.sleep(1)
json.dump(out,open('tools/search_result.json','w'),ensure_ascii=False,indent=0)
print(sum(len(v) for v in out.values()))
