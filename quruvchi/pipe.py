# Planetani parallel yuklab, tartib bilan stdout'ga beradi
import urllib.request as u,sys,time,os
from concurrent.futures import ThreadPoolExecutor
from collections import deque
U='https://osm-planet-us-west-2.s3.dualstack.us-west-2.amazonaws.com/planet/pbf/2026/planet-261214.osm.pbf'
SZ=96463946993;CH=32_000_000
def get(i):
    a=i*CH;b=min(a+CH,SZ)-1
    for t in range(12):
        try:
            d=u.urlopen(u.Request(U,headers={'Range':f'bytes={a}-{b}'}),timeout=60).read()
            if len(d)==b-a+1:return d
        except Exception:time.sleep(1+t)
    raise IOError(i)
N=(SZ+CH-1)//CH;t0=time.time();o=sys.stdout.buffer
with ThreadPoolExecutor(32) as e:
    q=deque();n=0
    for i in range(N):
        while n<N and len(q)<56:q.append(e.submit(get,n));n+=1
        o.write(q.popleft().result())
        if i%20==0:print(i,N,round((i+1)*CH/1e6/(time.time()-t0)),'MB/s',round(time.time()-t0),file=sys.stderr,flush=True)
