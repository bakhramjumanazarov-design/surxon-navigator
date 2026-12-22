import pyarrow as pa,pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc,pyarrow.parquet as pq,os,time,sys,json,shapely,numpy as np
from urllib.parse import urlparse
u=urlparse(os.environ.get('HTTPS_PROXY') or os.environ['https_proxy'])
po=dict(scheme=u.scheme,host=u.hostname,port=u.port)
if u.username: po.update(username=u.username,password=u.password)
F=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=po,tls_ca_file_path='/etc/ssl/certs/ca-certificates.crt')
R='overturemaps-us-west-2/release/2026-12-16.0/'
P=shapely.geometry.shape(json.load(open('uz.geojson'))['geometry']);B=P.bounds;shapely.prepare(P)
f=lambda a:pc.field('bbox',a)
flt=(f('xmin')<B[2])&(f('xmax')>B[0])&(f('ymin')<B[3])&(f('ymax')>B[1])
COL=dict(building=['id','names','class','subtype','height','num_floors','geometry','bbox'])
pa.set_cpu_count(3);pa.set_io_thread_count(24)
def g(t):
    k=t.split('type=')[1];t0=time.time();o=f'ov_{k}.parquet';d=ds.dataset(R+t,filesystem=F,format='parquet');w=None;n=0
    for b in d.scanner(columns=COL.get(k),filter=flt,batch_size=65536,batch_readahead=4,fragment_readahead=4).to_batches():
        if not b.num_rows:continue
        m=shapely.intersects(P,shapely.from_wkb(b['geometry'].to_numpy(zero_copy_only=False)));b=b.filter(pa.array(m))
        if not b.num_rows:continue
        w=w or pq.ParquetWriter(o+'.t',b.schema,compression='zstd');w.write_batch(b);n+=b.num_rows
    if w:w.close();os.rename(o+'.t',o)
    print(k,n,round(time.time()-t0),'s',flush=True)
for t in sys.argv[1:]:g(t)
