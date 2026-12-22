# Yakuniy yig'ish: ma'lumot fayllari, viloyat paketlari, paket.json
import pickle,json,gzip,shapely,pyarrow.parquet as pq,re,os,sys,hashlib,collections as C,mercantile,shutil,numpy as np
from names import ov
from pmtiles.reader import Reader,MmapSource,all_tiles
from pmtiles.writer import Writer
from pmtiles.tile import zxy_to_tileid,TileType,Compression
D='out/d';os.makedirs(D,exist_ok=True)
d=pq.read_table('ov_division_area.parquet').to_pylist();W=shapely.from_wkb
NOM={'UZ-QA':'Qashqadaryo','UZ-SU':'Surxondaryo','UZ-BU':'Buxoro','UZ-XO':'Xorazm','UZ-NW':'Navoiy','UZ-SI':'Sirdaryo','UZ-JI':'Jizzax','UZ-SA':'Samarqand','UZ-QR':'Qoraqalpogʻiston','UZ-FA':'Fargʻona','UZ-AN':'Andijon','UZ-TK':'Toshkent shahri','UZ-TO':'Toshkent viloyati','UZ-NG':'Namangan'}
RG={r['region']:W(r['geometry']) for r in d if r['country']=='UZ' and r['subtype']=='region'}
CT=[(re.sub(' Tumani$',' tumani',ov(r['names'])),r['region'],W(r['geometry'])) for r in d if r['country']=='UZ' and r['subtype']=='county']
CT=[(re.sub(r' hokimiyati$','',n),k,g) for n,k,g in CT]
# viloyat bor-u, tumani belgilanmagan joylar uchun viloyat o'zi
for k,g in RG.items():
    u=shapely.unary_union([c[2] for c in CT if c[1]==k]);r=g.difference(u.buffer(1e-4))
    if r.area>.002:print('tumansiz hudud',k,round(r.area,3));CT.append((NOM[k]+' shahri',k,r))
ct=shapely.STRtree([c[2] for c in CT])
def ci(P):
    o=np.full(len(P),-1);q=ct.query(shapely.points(P),predicate='within')
    o[q[0]]=q[1];return o.tolist()
def radar(inu):
    """OSM: speed_camera nuqtalari + enforcement munosabatlari (tezlik, svetofor)"""
    import subprocess,osmium,datetime
    O=pickle.load(open('osm.pkl','rb'));num=lambda v:int(re.sub(r'\D.*','',v or '') or 0);L={}
    for x,y,t,ts,i in O['CAM']:L[i]=dict(id='o%d'%i,k='radar',p=[round(x,6),round(y,6)],v=num(t.get('maxspeed')),ts=int(datetime.datetime.fromisoformat(ts).timestamp()*1000),osm=1)
    dev={}
    for t,m in O['REL']:
        if t.get('enforcement') not in('maxspeed','traffic_signals','average_speed'):continue
        for ty,r,role in m:
            if ty=='n' and role=='device':dev.setdefault(r,[]).append(t)
    if dev:
        subprocess.run(['osmium','getid','-O','-o','dev.osm.pbf','uz.osm.pbf']+['n%d'%d for d in dev],check=False)
        for o in osmium.FileProcessor('dev.osm.pbf'):
            if not o.is_node():continue
            T=dev[o.id];sp=max(num(t.get('maxspeed')) for t in T);sig=all(t['enforcement']=='traffic_signals' for t in T)
            if o.id in L:L[o.id]['v']=L[o.id]['v'] or sp
            else:L[o.id]=dict(id='o%d'%o.id,k='kamera' if sig else 'radar',p=[round(o.lon,6),round(o.lat,6)],v=sp,ts=int(o.timestamp.timestamp()*1000),osm=1,r=1)
    R=[c for c in L.values() if inu(*c['p'])];print('radar',C.Counter(c['k'] for c in R),'chegarasi maʼlum',sum(1 for c in R if c['v']),'oxirgi 12 oyda yangilangan',sum(1 for c in R if c['ts']>1766361600000-0))
    return R
def info():
    g=pickle.load(open('graf.pkl','rb'));O=pickle.load(open('osm.pkl','rb'));UZ=W(open('uz.wkb','rb').read());shapely.prepare(UZ);inu=lambda x,y:UZ.contains(shapely.Point(x,y))
    J=[j for j in pickle.load(open('joy.pkl','rb')) if not j[4]];c=ci([(j[2],j[3]) for j in J])
    ring=lambda s:[[[round(x,4),round(y,4)] for x,y in p.simplify(.0007).exterior.coords] for p in getattr(s,'geoms',[s]) if p.geom_type=='Polygon' and p.area>1e-5]
    cams=radar(inu)
    I=dict(names=g['names'],refs=g['refs'],ban=g['ban'],nn=g['nn'],places=[[j[0],j[1],round(j[2],5),round(j[3],5),k,j[5] or ''] for j,k in zip(J,c)],counties=[dict(n=n,r=r,b=[round(v,4) for v in s.bounds],g=ring(s)) for n,r,s in CT],cams=cams,bumps=[[round(x,5),round(y,5)] for x,y in O['BUMP'] if inu(x,y)],rx=[[round(x,5),round(y,5)] for x,y in O['RX'] if inu(x,y)])
    P=[p for p in pickle.load(open('poi.pkl','rb')) if inu(p[0],p[1])];P+=[[x,y,'suv',n,'','','','','',9] for n,k,(x,y),a in pickle.load(open('suv.pkl','rb')) if UZ.dwithin(shapely.Point(x,y),.12)]
    c=ci([(p[0],p[1]) for p in P]);poi=[[p[3],p[2],round(p[0],5),round(p[1],5),k,p[7],p[4],p[5],p[6]] for p,k in zip(P,c)]
    st=[];S=pickle.load(open('kocha.pkl','rb'));A=[(k,x/1e6,y/1e6) for k,v in S.items() for x,y in v];c=ci([(a[1],a[2]) for a in A]);B=C.defaultdict(list)
    for a,k in zip(A,c):B[(a[0],k)].append(a[1:])
    for (n,k),v in B.items():
        m=np.median(np.array(v),axis=0);x,y=min(v,key=lambda q:(q[0]-m[0])**2+(q[1]-m[1])**2);st.append([g['names'][n-1],round(x,5),round(y,5),k])
    if os.path.exists('chiziqsiz.pkl'):
        Q=pickle.load(open('chiziqsiz.pkl','rb'));have={(x[0],x[3]) for x in st};cq=ci([q[1] for q in Q])
        for (n,p,_),k in zip(Q,cq):
            if (n,k) not in have:have.add((n,k));st.append([n,p[0],p[1],k])
    for n,o in(('info',I),('qidiruv',dict(st=st,poi=poi))):
        b=json.dumps(o,ensure_ascii=False,separators=(',',':')).encode();open(f'{D}/baza.{n}.bin','wb').write(gzip.compress(b,9,mtime=0));print(n,round(len(b)/1e6,1),'->',round(os.path.getsize(f'{D}/baza.{n}.bin')/1e6,1),'MB')
    print('joy',len(J),'obyekt',len(poi),'kocha',len(st),'radar',len(cams),'notekislik',len(I['bumps']),'temir yol kesishma',len(I['rx']))
    for k in ['baza']+list(RG):shutil.copy(f'out/yol_{k}.bin',f'{D}/{k}.yol.bin')
Z10={k:[(t.x,t.y) for t in mercantile.tiles(*g.buffer(.03).bounds,10) if g.buffer(.03).intersects(shapely.box(*mercantile.bounds(t)))] for k,g in RG.items()}
Z10['UZ-TK']=[t for t in Z10['UZ-TK']]
INV=C.defaultdict(list)
for k,v in Z10.items():
    for t in v:INV[t].append(k)
def split(kind,it,hdr):
    F={};n=C.Counter()
    def wr(k):
        if k not in F:f=open(f'{D}/{k}.{kind}.pmtiles','wb');F[k]=(f,Writer(f))
        return F[k][1]
    for (z,x,y),b in it:
        ks=['baza'] if z<10 else INV.get((x>>(z-10),y>>(z-10)),[])
        for k in ks:wr(k).write_tile(zxy_to_tileid(z,x,y),b);n[k]+=1
    for k,(f,w) in F.items():
        h=dict(hdr);h.update(min_zoom=5 if k=='baza' else 10,max_zoom=9 if k=='baza' else hdr['max_zoom']);w.finalize(h,{});f.close()
    print(kind,{k:round(os.path.getsize(f'{D}/{k}.{kind}.pmtiles')/1e6,1) for k in F})
BB=dict(min_lon_e7=558000000,min_lat_e7=370000000,max_lon_e7=734000000,max_lat_e7=458000000,center_zoom=9,center_lon_e7=650000000,center_lat_e7=410000000)
def tiles():
    f=open('uz.pmtiles','rb');s=MmapSource(f);b=dict(all_tiles(MmapSource(open('bld.pmtiles','rb'))))
    def it():
        for t,v in all_tiles(s):
            w=b.pop(t,None)
            yield t,(gzip.compress(gzip.decompress(v)+gzip.decompress(w),9,mtime=0) if w else v)
        for t in b:print('faqat bino',t);break
    split('xarita',it(),dict(BB,tile_type=TileType.MVT,tile_compression=Compression.GZIP,max_zoom=14))
def sat():
    from PIL import Image
    L=[]
    for z in('10','11','12','13'):
        for x in os.listdir('sat/'+z):
            for y in os.listdir(f'sat/{z}/{x}'):L.append((zxy_to_tileid(int(z),int(x),int(y[:-5])),(int(z),int(x),int(y[:-5])),f'sat/{z}/{x}/{y}'))
    # 9..6 daraja: z9 rasmlaridan
    T={tuple(map(int,f[:-4].split('_'))):Image.open('sat/z9/'+f).convert('RGB') for f in os.listdir('sat/z9') if f.endswith('.png')};z=9
    os.makedirs('sat/low',exist_ok=True)
    while z>=6:
        for (x,y),im in T.items():
            a=np.asarray(im);A=a.max(2)>0;p=f'sat/low/{z}_{x}_{y}.webp';Image.fromarray(np.dstack([a,A*np.uint8(255)])).save(p,quality=70);L.append((zxy_to_tileid(z,x,y),(z,x,y),p))
        N={}
        for (x,y),im in T.items():
            b=N.setdefault((x//2,y//2),Image.new('RGB',(512,512)));b.paste(im,((x%2)*256,(y%2)*256))
        T={k:v.resize((256,256),Image.BOX) for k,v in N.items()};z-=1
    L.sort();split('surat',((t,open(p,'rb').read()) for _,t,p in L),dict(BB,tile_type=TileType.WEBP,tile_compression=Compression.NONE,max_zoom=13))
def meta():
    F={}
    for f in sorted(os.listdir(D)):
        b=open(f'{D}/{f}','rb').read();F[f]=dict(b=len(b),h=hashlib.sha1(b).hexdigest()[:10]);assert len(b)<99e6,(f,len(b))
    pk=[dict(k='baza',nom='Asosiy yoʻllar va qidiruv (butun mamlakat)',f=['baza.info.bin','baza.yol.bin','baza.qidiruv.bin','baza.rasmiy.bin','baza.xarita.pmtiles'],s=[x for x in['baza.surat.pmtiles'] if x in F])]
    for k in sorted(RG,key=lambda k:NOM[k]):pk.append(dict(k=k,nom=NOM[k],f=[f'{k}.xarita.pmtiles',f'{k}.yol.bin'],s=[x for x in[f'{k}.surat.pmtiles'] if x in F],z10=[f'{x},{y}' for x,y in Z10[k]]))
    json.dump(dict(sana='2026-yil 16-dekabr',files=F,packs=pk),open('out/paket.json','w'),ensure_ascii=False,separators=(',',':'));print('jami MB',round(sum(v['b'] for v in F.values())/1e6),[(k,round(v['b']/1e6,1)) for k,v in F.items()])
for a in sys.argv[1:]:globals()[a]()
