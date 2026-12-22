import urllib.request as u,re,json,shapely,collections
from concurrent.futures import ThreadPoolExecutor
B='https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
P=shapely.geometry.shape(json.load(open('uz.geojson'))['geometry']);shapely.prepare(P)
def ls(p):
    for _ in range(4):
        try:return re.findall(r'<CommonPrefixes><Prefix>([^<]*)',u.urlopen(B+'?list-type=2&delimiter=/&prefix='+p,timeout=30).read().decode())
        except Exception:pass
    return []
def meta(p):
    n=p.rstrip('/').split('/')[-1]
    for _ in range(3):
        try:j=json.load(u.urlopen(B+p+n+'.json',timeout=30));break
        except Exception:j=None
    if not j:return
    q=j['properties'];return dict(p=p,cc=q.get('eo:cloud_cover'),nd=q.get('s2:nodata_pixel_percentage') or 0,g=j['geometry'],t=q['datetime'])
with ThreadPoolExecutor(64) as e:
    sq=[x for l in e.map(ls,[f'sentinel-s2-l2a-cogs/{z}/{b}/{c}' for z,b in((40,'T'),(41,'S'),(41,'T'),(42,'S'),(42,'T'),(43,'T'),(43,'S')) for c in 'ABCDEFGHJKLMNPQRSTUVWXYZ']) for x in l]
    print(len(sq))
    one=list(e.map(lambda s:next((m for q in ls(s+'2026/9/')[:3] if (m:=meta(q))),None),sq))
    sq=[s for s,m in zip(sq,one) if m and shapely.geometry.shape(m['g']).buffer(.1).intersects(P)]
    print(len(sq),flush=True)
    S=[p for l in e.map(lambda a:ls(f'{a[0]}2026/{a[1]}/'),[(s,m) for s in sq for m in(9,10)]) for p in l]
    M=[m for m in e.map(meta,S) if m]
json.dump(M,open('sat.json','w'));d=collections.defaultdict(list)
for m in M:d['/'.join(m['p'].split('/')[1:4])].append(m)
print(len(M),{k:(len(v),round(min(m['cc'] for m in v),1)) for k,v in d.items()})
