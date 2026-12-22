import json,urllib.request,time,sys,base64
B='https://api.meshy.ai/openapi/v1/'
def call(path,body=None):
    r=urllib.request.Request(B+path,data=json.dumps(body).encode() if body else None,headers={'Content-Type':'application/json','User-Agent':'curl/8'})
    try: return json.load(urllib.request.urlopen(r,timeout=60))
    except urllib.error.HTTPError as e: print(e.code,e.read().decode()[:500]); raise
def uri(p): return 'data:image/png;base64,'+base64.b64encode(open(p,'rb').read()).decode()
def wait(kind,i,limit=540):
    t=time.time()
    while time.time()-t<limit:
        d=call(f'{kind}/{i}')
        if d['status'] in('SUCCEEDED','FAILED','CANCELED','EXPIRED'): return d
        time.sleep(5)
    return d
def get(u,p): open(p,'wb').write(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'curl/8'}),timeout=120).read())
