import pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc,pyarrow.parquet as pq,os,time,sys
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse
u=urlparse(os.environ.get('HTTPS_PROXY') or os.environ['https_proxy'])
po=dict(scheme=u.scheme,host=u.hostname,port=u.port)
if u.username: po.update(username=u.username,password=u.password)
F=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=po,tls_ca_file_path='/root/.ccr/ca-bundle.crt')
R='overturemaps-us-west-2/release/2026-12-16.0/'
B=(66.35,37.10,68.55,39.10)
f=lambda a:pc.field('bbox',a)
flt=(f('xmin')<B[2])&(f('xmax')>B[0])&(f('ymin')<B[3])&(f('ymax')>B[1])
def g(t):
    t0=time.time();o='data/'+t.split('type=')[1]+'.parquet'
    d=ds.dataset(R+t,filesystem=F,format='parquet')
    x=d.to_table(filter=flt);pq.write_table(x,o);print(t,x.num_rows,round(time.time()-t0),'s',flush=True)
T=sys.argv[1:] or ['theme=divisions/type=division_area','theme=divisions/type=division','theme=transportation/type=segment','theme=transportation/type=connector','theme=places/type=place','theme=base/type=water','theme=base/type=land_use','theme=base/type=infrastructure','theme=buildings/type=building','theme=addresses/type=address','theme=base/type=land']
with ThreadPoolExecutor(3) as e: 
    for r in [e.submit(g,t) for t in T]:
        try:r.result()
        except Exception as x:print('ERR',str(x)[:400],flush=True)
