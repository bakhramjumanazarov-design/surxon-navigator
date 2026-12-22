import urllib.request as u,re,json,sys
from concurrent.futures import ThreadPoolExecutor
B='https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
def ls(p):
    return re.findall(r'<CommonPrefixes><Prefix>([^<]*)',u.urlopen(B+'?list-type=2&delimiter=/&prefix='+p).read().decode())
jobs=[]
sq=[x for c in 'TUV' for x in ls('sentinel-s2-l2a-cogs/42/S/'+c)]
print(sq)
def scenes(a):
    s,m=a
    return ls(f'{s}2026/{m}/')
def meta(p):
    n=p.rstrip('/').split('/')[-1]
    try: j=json.load(u.urlopen(B+p+n+'.json'))
    except Exception as e: return None
    q=j['properties'];return dict(p=p,cc=q.get('eo:cloud_cover'),nd=q.get('s2:nodata_pixel_percentage',q.get('sentinel:data_coverage')),bb=j['bbox'],t=q['datetime'])
with ThreadPoolExecutor(24) as e:
    S=[p for l in e.map(scenes,[(s,m) for s in sq for m in(8,9,10)]) for p in l]
    M=[m for m in e.map(meta,S) if m]
M=[m for m in M if m['bb'][2]>66.45 and m['bb'][0]<68.45 and m['bb'][3]>37.1 and m['bb'][1]<39.1]
json.dump(M,open('data/sat.json','w'))
import collections;d=collections.defaultdict(list)
for m in M:d[m['p'].split('/')[3]].append(m)
for k,v in d.items():
    v.sort(key=lambda m:(m['nd'] or 0)+m['cc']*2);print(k,len(v),[(m['t'][:10],round(m['cc'],2),m['nd']) for m in v[:4]],[round(x,2) for x in v[0]['bb']])
