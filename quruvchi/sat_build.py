import shapely.ops,json,os,collections,numpy as np,mercantile,rasterio,shapely
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.windows import from_bounds
from rasterio.transform import from_origin
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from common import REG
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',AWS_NO_SIGN_REQUEST='YES',GDAL_HTTP_MAX_RETRY='5',GDAL_HTTP_RETRY_DELAY='1',CURL_CA_BUNDLE='/root/.ccr/ca-bundle.crt',GDAL_HTTP_MULTIPLEX='YES')
R=REG.buffer(.03);shapely.prepare(R)
Z=13
M=json.load(open('data/sat.json'));by=collections.defaultdict(list)
for m in M:
    if '2026-10' in m['t'] and m['cc']<1.5: by[m['p'].split('/')[3]].append(m)
by_all=collections.defaultdict(list)
for m in M:by_all[m['p'].split('/')[3]].append(m)
use={}
for k,v in by.items():
    v.sort(key=lambda m:(round(m['cc'],1)+(m['nd']>20)*50, -int(m['t'][8:10])));use[k]=v[0];print(k,v[0]['t'][:10],v[0]['cc'],v[0]['nd'])
res=2*20037508.342789244/2**Z/256
ts=[t for t in mercantile.tiles(*R.bounds,Z) if R.intersects(shapely.box(*mercantile.bounds(t)))]
print('tiles',len(ts))
x0,x1=min(t.x for t in ts),max(t.x for t in ts);y0,y1=min(t.y for t in ts),max(t.y for t in ts)
H,Wd=(y1-y0+1)*256,(x1-x0+1)*256
tr=from_origin(mercantile.xy_bounds(x0,y0,Z).left,mercantile.xy_bounds(x0,y0,Z).top,res,res)
out=np.zeros((H,Wd,3),np.uint8)
def rd(k):
    p='/vsis3/sentinel-cogs/'+use[k]['p']+'TCI.tif'
    from rasterio.warp import reproject
    with rasterio.Env(AWS_REGION='us-west-2',GDAL_CACHEMAX=512):
        with rasterio.open(p) as s: a=s.read();st=s.transform;crs=s.crs;nd=s.nodata
    o=np.zeros((3,H,Wd),np.uint8)
    reproject(a,o,src_transform=st,src_crs=crs,src_nodata=0,dst_transform=tr,dst_crs='EPSG:3857',dst_nodata=0,resampling=Resampling.cubic,num_threads=2)
    print('ok',k,flush=True);return k,o
fill=sorted([m for m in by_all['VH'] if abs((m['nd'] or 0)-use['VH']['nd'])>3 and m['cc']<4],key=lambda m:m['cc'])[:1]
for i,m in enumerate(fill):use['VH2']=m;print('fill',m['t'],m['nd'],m['cc'])
order=['UH','UG','VG','VH','UJ','VJ','TG','TH','TJ','VH2']
with ThreadPoolExecutor(3) as e:
    G=dict(e.map(rd,[k for k in order if k in use]))
for k in order:
    if k in G:
        m=(out.max(2)==0)&(G[k].max(0)>0);out[m]=np.moveaxis(G[k],0,2)[m]
lut=(np.clip((np.arange(256)/255-.02)*1.18,0,1)**.86*254+1).astype(np.uint8);A=out.max(2)>0;out=lut[out];out[~A]=0
from common import REG as _r
from rasterio.features import rasterize
k8=8;rg=rasterize([(shapely.ops.transform(lambda x,y:mercantile.xy(x,y) if np.isscalar(x) else tuple(zip(*[mercantile.xy(a,b) for a,b in zip(x,y)])),_r),1)],out_shape=(H//k8,Wd//k8),transform=tr*tr.scale(k8))
print('viloyat ichida bosh piksel %:',100*(~A[::k8,::k8]&(rg>0)).sum()/(rg>0).sum(),flush=True)
def save(im,z,x,y):
    if im.max()==0:return
    os.makedirs(f'data/sat/{z}/{x}',exist_ok=True);(Image.fromarray(np.dstack([im,(im.max(2)>0)*np.uint8(255)])) if (im.max(2)==0).any() else Image.fromarray(im)).save(f'data/sat/{z}/{x}/{y}.webp',quality=62,method=4)
def lvl(z,arr,X,Y):
    J=[(x,y) for y in range(arr.shape[0]//256) for x in range(arr.shape[1]//256)]
    def f(j):
        x,y=j
        if z>8 and not R.intersects(shapely.box(*mercantile.bounds(X+x,Y+y,z))):return
        save(arr[y*256:y*256+256,x*256:x*256+256],z,X+x,Y+y)
    with ThreadPoolExecutor(4) as e:list(e.map(f,J))
z,X,Y,a=Z,x0,y0,out
while z>=7:
    lvl(z,a,X,Y)
    px,py=X%2,Y%2;h,w=a.shape[0]//256,a.shape[1]//256
    nh,nw=(py+h+1)//2,(px+w+1)//2;b=np.zeros((nh*512,nw*512,3),np.uint8);b[py*256:py*256+a.shape[0],px*256:px*256+a.shape[1]]=a
    a=np.asarray(Image.fromarray(b).resize((nw*256,nh*256),Image.BOX));X//=2;Y//=2;z-=1
json.dump({k:v['t'][:10] for k,v in use.items()},open('data/sat_used.json','w'))
