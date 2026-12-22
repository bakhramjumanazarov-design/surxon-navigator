import json,os,collections,numpy as np,mercantile,rasterio,shapely,sys,pickle,time,pyarrow.parquet as pq
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from multiprocessing import Pool
from PIL import Image
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',AWS_NO_SIGN_REQUEST='YES',GDAL_HTTP_MAX_RETRY='6',GDAL_HTTP_RETRY_DELAY='1',CURL_CA_BUNDLE='/etc/ssl/certs/ca-certificates.crt',GDAL_HTTP_MULTIPLEX='YES',GDAL_HTTP_VERSION='1.1',CPL_VSIL_CURL_CHUNK_SIZE='1048576',GDAL_CACHEMAX='400',AWS_REGION='us-west-2',VSI_CACHE='TRUE')
P=shapely.geometry.shape(json.load(open('uz.geojson'))['geometry']);shapely.prepare(P)
if not os.path.exists('dens.pkl'):
    c=collections.Counter()
    for b in pq.ParquetFile('ov_building.parquet').iter_batches(500000,columns=['bbox']):
        x=b['bbox'].field('xmin').to_numpy(zero_copy_only=False).astype(float);y=np.radians(b['bbox'].field('ymin').to_numpy(zero_copy_only=False).astype(float));X=((x+180)/360*8192).astype(int);Y=((1-np.arcsinh(np.tan(y))/np.pi)/2*8192).astype(int)
        u,n=np.unique(X*10000+Y,return_counts=True)
        for a,k in zip(u,n):c[int(a)]+=int(k)
    pickle.dump(c,open('dens.pkl','wb'))
D=pickle.load(open('dens.pkl','rb'));HOT={(k//10000,k%10000) for k,v in D.items() if v>=40}
M=json.load(open('sat.json'));by=collections.defaultdict(list)
for m in M:m['s']=shapely.geometry.shape(m['g']);by['/'.join(m['p'].split('/')[1:4])].append(m)
SC=[]
# har bir MGRS katak uchun: eng tiniq sahna, keyin qolgan bo'shliq to'lguncha qo'shimcha sahnalar
for k,v in by.items():
    full=shapely.unary_union([m['s'] for m in v]);FA=full.area
    for m in v:m['a']=m['s'].area/FA
    f=[m for m in v if m['cc']<3 and m['a']>.97] or [m for m in v if m['cc']<3] or sorted(v,key=lambda m:m['cc'])[:4]
    f.sort(key=lambda m:(-round(m['a'],1),round(m['cc']),-int(m['t'][5:7])*31-int(m['t'][8:10])));b=f[0];SC.append((0,b));cov=b['s'];used={id(b)};full=full.intersection(P);A0=max(full.area,1e-6)
    for n in range(1,5):
        rest=full.difference(cov.buffer(.003))
        if rest.area<.002*A0:break
        o=[(m['s'].intersection(rest).area/rest.area-m['cc']*.04,id(m),m) for m in v if id(m) not in used and m['s'].intersection(rest).area>.05*rest.area]
        if not o:break
        m=max(o)[2];used.add(id(m));SC.append((n,m));cov=cov.union(m['s'])
LUT=(np.clip((1-np.exp(-1.35*(np.arange(256)/255-.02)))/.8,0,1)*254+1).astype(np.uint8)
def save(im,z,x,y):
    if im.max()==0:return
    os.makedirs(f'sat/{z}/{x}',exist_ok=True);a=im.max(2)>0
    (Image.fromarray(im) if a.all() else Image.fromarray(np.dstack([im,a*np.uint8(255)]))).save(f'sat/{z}/{x}/{y}.webp',quality=60,method=4)
def job(t):
    x,y=t;o=f'sat/z9/{x}_{y}.png'
    if os.path.exists(o):return
    b=mercantile.xy_bounds(x,y,9);N=4096;res=(b.right-b.left)/N;tr=from_origin(b.left,b.top,res,res);bb=shapely.box(*mercantile.bounds(x,y,9));out=np.zeros((N,N,3),np.uint8)
    for _,m in sorted([s for s in SC if s[1]['s'].intersects(bb)],key=lambda s:(s[0],-s[1]['s'].intersection(bb).area)):
        A=out.max(2)==0
        if not A.any():break
        for k in range(4):
            try:
                with rasterio.open('/vsis3/sentinel-cogs/'+m['p']+'TCI.tif') as s,WarpedVRT(s,crs='EPSG:3857',transform=tr,width=N,height=N,resampling=Resampling.cubic,src_nodata=0,nodata=0) as v:g=np.moveaxis(v.read(),0,2)
                break
            except Exception as e:g=None;time.sleep(2)
        if g is None:print('XATO',m['p'],flush=True);continue
        q=A&(g.max(2)>0);out[q]=g[q]
    A=out.max(2)>0;out=LUT[out];out[~A]=0
    for z in(13,12,11,10):
        k=2**(z-9);a=out if z==13 else np.asarray(Image.fromarray(out).resize((k*256,k*256),Image.BOX))
        for i in range(k):
            for j in range(k):
                X,Y=x*k+i,y*k+j
                if z==13 and (X,Y) not in HOT:continue
                if not P.intersects(shapely.box(*mercantile.bounds(X,Y,z))):continue
                save(a[j*256:j*256+256,i*256:i*256+256],z,X,Y)
    Image.fromarray(out).resize((256,256),Image.BOX).save(o)
if __name__=='__main__':
    os.makedirs('sat/z9',exist_ok=True);T=[(t.x,t.y) for t in mercantile.tiles(*P.bounds,9) if P.intersects(shapely.box(*mercantile.bounds(t)))]
    print('z9',len(T),'hot z13',len(HOT),'sahna',len(SC),flush=True);t0=time.time()
    with Pool(int(sys.argv[1])) as p:
        for i,_ in enumerate(p.imap_unordered(job,T)):
            if i%5==0:print(i,len(T),round(time.time()-t0),flush=True)
