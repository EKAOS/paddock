import json,time,urllib.request,urllib.parse
UA={'User-Agent':'PaddockPhotoBot/1.0 (https://paddock.click; github.com/EKAOS/paddock)'}
def get(host,p):
    url=f'https://{host}/w/api.php?'+urllib.parse.urlencode(dict(p,format='json'))
    for a in range(5):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=30))
        except Exception: time.sleep(3+a*5)
    return {}
out={}
for host,q in [('commons.wikimedia.org','NASCAR cars'),('commons.wikimedia.org','NASCAR Cup Series'),('commons.wikimedia.org','stock car racing cars'),('commons.wikimedia.org','drifting cars'),('commons.wikimedia.org','land speed record cars'),('commons.wikimedia.org','rally cars'),('commons.wikimedia.org','kei cars'),('en.wikipedia.org','NASCAR'),('en.wikipedia.org','land speed record'),('en.wikipedia.org','drifting')]:
    r=get(host,{'action':'query','list':'search','srsearch':q,'srnamespace':'14','srlimit':'40'})
    out[host+' '+q]=[(x['title'],x.get('size')) for x in r.get('query',{}).get('search',[])]
    time.sleep(.5)
json.dump(out,open('tools/catsearch_result.json','w'),ensure_ascii=False,indent=0)
