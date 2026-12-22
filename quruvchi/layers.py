import os
import pyarrow.parquet as pq,shapely,numpy as np,json,re,pickle,collections as C,sys,time
from names import ov,fix
t0=time.time();log=lambda *a:print(round(time.time()-t0),*a,flush=True)
rnd=lambda g:shapely.transform(g,lambda c:np.round(c[:,:2],6))
UZ=shapely.from_wkb(open('uz.wkb','rb').read());shapely.prepare(UZ)
def rd(k,drop=()):
    t=pq.read_table(f'ov_{k}.parquet');g=rnd(shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)));return t.drop(['geometry','bbox']).to_pylist(),g
def w(n,it):
    G=[];P=[]
    for g,p in it:G.append(g);P.append(p)
    J=shapely.to_geojson(np.array(G,dtype=object))
    with open(f'g_{n}.geojsonl','w') as f:
        for g,p in zip(J,P):
            z=p.pop('_z',None);f.write('{"type":"Feature",'+(f'"tippecanoe":{{"minzoom":{z}}},' if z is not None else '')+'"properties":'+json.dumps({k:v for k,v in p.items() if v not in(None,'',0)},ensure_ascii=False)+',"geometry":'+g+'}\n')
    log(n,len(G))
km2=lambda g:shapely.area(g)*111*85
def roads():
    BO=pickle.load(open('bolak.pkl','rb')) if os.path.exists('bolak.pkl') else {}
    if os.path.exists('chiziqsiz.pkl'):w('stn',((shapely.Point(p),dict(n=n,_z=14)) for n,p,c in pickle.load(open('chiziqsiz.pkl','rb'))))
    NM,REF,src=pickle.load(open('roadnames.pkl','rb'));R,_=pickle.load(open('seg.pkl','rb'))
    g=rnd(shapely.from_wkb(pq.read_table('ov_segment.parquet',columns=['geometry'])['geometry'].to_numpy(zero_copy_only=False)))
    MZ=dict(motorway=5,trunk=5,primary=6,secondary=8,tertiary=10,unclassified=11,residential=12,living_street=13,service=13,track=12)
    def it():
        for i,(a,q) in enumerate(zip(R,g)):
            if a[1]=='water':continue
            F=a[8] or ();c=a[2];sf=a[9]
            if a[1]=='rail':c='metro' if c=='subway' else 'rail'
            ow=None
            for x in a[10] or []:
                h=(x['when'] or {}).get('heading')
                if x['access_type']=='denied' and h and not x['when'].get('mode'):ow=1 if h=='backward' else -1
            pr=dict(_z=8 if c=='rail' else MZ.get(c,13),c=c,n=NM[i],r=REF[i],b=1 if 'is_bridge' in F else None,t=1 if 'is_tunnel' in F else None,o=ow,u=1 if sf and sf<={'unpaved','gravel','dirt'} else None,x=1 if 'is_under_construction' in F else None)
            if i in BO:                          # bir qismi rasmiy nomlangan yo'l: bo'laklab chiqaramiz
                L=[]
                for n,p in BO[i]:
                    if L and L[-1][0]==n and tuple(L[-1][1][-1])==tuple(p[0]):L[-1][1]+=[tuple(z) for z in p[1:]]
                    else:L.append([n,[tuple(z) for z in p]])
                for n,p in L:yield shapely.linestrings(np.array(p)*1e-6),dict(pr,n=n)
            else:yield q,pr
    w('roads',it())
def wname(n):
    if not n:return n
    n=re.sub(r'\b[Ss]uv [Oo]mbor[iı]\b','suv ombori',n);n=re.sub(r'^(?:ozero|oz\.) (.+)$',r'\1 koʻli',n,flags=re.I);n=re.sub(r'^(.+?),? ozero$',r'\1 koʻli',n,flags=re.I);n=re.sub(r'(?i)^aydarkul$','Haydarkoʻl',n);n=re.sub(r'kul$','koʻl',n)
    return re.sub(r' vodoxranilishche$| vodohranilishe$| vodoxranilishe$',' suv ombori',n,flags=re.I)
def water():
    r,g=rd('water');A=km2(g)
    w('water',((q,dict(c=a['class'],n=ov(a['names']) if 'Line' in q.geom_type else None,_z=(5 if k>2 else 8 if k>.1 else 10) if 'Poly' in q.geom_type else {'river':6,'canal':8,'stream':11}.get(a['class'],12))) for a,q,k in zip(r,g,A) if q.geom_type!='Point'))
    L={}
    for a,q,k in zip(r,g,A):
        n=wname(ov(a['names']))
        if not n or 'Line' in q.geom_type:continue
        if a['subtype'] in('river','stream','canal') :continue
        p=shapely.maximum_inscribed_circle(q).coords[0] if 'Poly' in q.geom_type else (q.x,q.y)
        key=(re.sub('[^a-z]','',n.lower())[:14],round(p[0]*2),round(p[1]*2))
        if key not in L or L[key][0]<k:L[key]=(k,p,n,a['class'],a['subtype'])
    def it():
        for k,p,n,c,s in L.values():
            yield shapely.Point(np.round(p,5)),dict(n=n,c='spring' if s=='spring' else c,z=6 if k>150 else 7.5 if k>25 else 9 if k>4 else 10 if k>.8 else 12 if k>.08 else 13.5,_z=5 if k>150 else 7 if k>25 else 8 if k>4 else 10 if k>.8 else 12)
    w('wlabel',it());pickle.dump([(v[2],v[3],v[1],v[0]) for v in L.values()],open('suv.pkl','wb'))
def land():
    r,g=rd('land_use');A=km2(g)
    w('landuse',((q,dict(c={'agriculture':'farm','horticulture':'orchard'}.get(a['subtype'],a['subtype']),k=a['class'] if a['class'] in('cemetery','airfield') else None,_z=6 if k>3 else 9 if k>.3 else 11)) for a,q,k in zip(r,g,A) if 'Poly' in q.geom_type and a['subtype'] not in('pedestrian','protected','transportation','campground')))
    r,g=rd('land');A=km2(g)
    w('land',((q,dict(c=a['subtype'],_z=6 if k>5 else 9 if k>.3 else 11)) for a,q,k in zip(r,g,A) if 'Poly' in q.geom_type and a['subtype'] in('forest','wetland','glacier','grass','shrub','sand','rock')))
    PK=dict(peak='peak',volcano='peak',hill='peak',saddle='pass',ridge='ridge',mountain_range='range',valley='valley',desert='desert',plateau='plateau',cave_entrance='cave',glacier='glacier',forest='forest',wood='forest',sand='desert',island='island',cliff='ridge',wetland='wet',grassland='valley',meadow='valley')
    w('nature',((q if q.geom_type in('Point','LineString') else shapely.Point(np.round(shapely.maximum_inscribed_circle(q).coords[0],5)) if 'Poly' in q.geom_type else shapely.line_merge(q),dict(n=ov(a['names']),c=PK[a['class']],e=a['elevation'],_z={'range':6,'desert':7,'plateau':7}.get(PK[a['class']],9 if k>5 else 10))) for a,q,k in zip(r,g,A) if a['names'] and a['class'] in PK))
    r,g=rd('infrastructure')
    w('infra',((q,dict(c=a['class'],_z=10 if a['class'] in('runway','dam') else 13)) for a,q in zip(r,g) if a['class'] in('runway','taxiway','apron','dam','pier','power_line') and q.geom_type!='Point'))
def place():
    d=pq.read_table('ov_division_area.parquet').to_pylist();B=[]
    for a in d:
        if a['country']=='UZ' and a['subtype'] in('region','county'):B.append((rnd(shapely.from_wkb(a['geometry'])).boundary,dict(k=a['subtype'],_z=5 if a['subtype']=='region' else 8)))
    B.append((rnd(UZ).boundary,dict(k='country',_z=5)));w('border',B)
    r,g=rd('division');CAP={'Toshkent','Samarqand','Buxoro','Navoiy','Qarshi','Termiz','Guliston','Jizzax','Fargʻona','Andijon','Namangan','Urganch','Nukus'};N=[]
    for a,q in zip(r,g):
        n=ov(a['names'])
        if not n or a['subtype'] not in('locality','neighborhood','macrohood','microhood'):continue
        if a['class'] in('city','town'):n=re.sub(r'\s+(?:shahri|shaharchasi|shahar|qalası)$','',n)
        k=a['class'] or ('mahalla' if a['subtype']!='locality' else 'hamlet');pop=a['population'] or 0;uz=UZ.contains(q)
        cap=k=='city' and n in CAP
        N.append((q,dict(n=n,k='cap' if cap else k,p=pop or None,f=None if uz else 1,_z=5 if cap else {'city':6,'town':8,'village':10}.get(k,11 if a['subtype']=='macrohood' else 12)),a))
    print('poytaxtlar',sorted(p['n'] for _,p,_ in N if p['k']=='cap'));pickle.dump([(p['n'],p['k'],q.x,q.y,p.get('f'),(dict(a['names']['common'] or {})).get('ru'),a['region']) for q,p,a in N],open('joy.pkl','wb'))
    w('divs',((q,p) for q,p,_ in N))
def poi():
    P=pickle.load(open('poi.pkl','rb'))
    w('poi',((shapely.Point(p[0],p[1]),dict(n=p[3],c=p[2],s=p[4],t=p[5],h=p[6],a=p[7],z=p[9],_z=min(14,max(5,int(p[9]))))) for p in P))
    O=pickle.load(open('osm.pkl','rb'))
    w('house',((shapely.Point(round(x,6),round(y,6)),dict(n=h[:8],_z=14)) for x,y,s,h in O['ADR'] if h));w('signals',((shapely.Point(x,y),dict(_z=13)) for x,y in O['SIG']))
def bld():
    f=pq.ParquetFile('ov_building.parquet');n=0
    with open('g_building.geojsonl','w') as o:
        for b in f.iter_batches(200000,columns=['geometry','height','num_floors']):
            g=rnd(shapely.from_wkb(b['geometry'].to_numpy(zero_copy_only=False)));J=shapely.to_geojson(g);A=shapely.area(g)*85000*111000
            for j,h,fl,a in zip(J,b['height'].to_pylist(),b['num_floors'].to_pylist(),A):
                if a<14:continue
                h=round(h or (fl or 0)*3.2);o.write('{"type":"Feature","tippecanoe":{"minzoom":14},"properties":'+(f'{{"h":{h}}}' if h else '{}')+',"geometry":'+j+'}\n');n+=1
    log('building',n)
if __name__=='__main__':
    for a in sys.argv[1:]:globals()[a]()
