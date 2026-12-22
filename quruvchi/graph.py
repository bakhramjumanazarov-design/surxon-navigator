import json,re,struct,collections,numpy as np,pickle,shapely
from common import *
from layers import name,rd
r,g=rd('segment')
shapely.prepare(UZ);m=shapely.intersects(UZ,g)
CLS=['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','track','unknown']
names=[];ni={};refs=[];ri={}
def idx(l,i,s):
    if not s:return 0
    if s not in i:l.append(s);i[s]=len(l)
    return i[s]
CAR={'motor_vehicle','car','vehicle'}
nodes={};nxy=[];E=[];segE={}
def nid(c,xy):
    if c not in nodes:nodes[c]=len(nxy);nxy.append(xy)
    return nodes[c]
def cov(b,f):return not b or b[0]<=f<=(b[1] if b[1] is not None else 1)
def denied(a,f,h):
    d=False
    for x in a['access_restrictions'] or []:
        w=x['when'] or {}
        if not cov(x['between'],f):continue
        if w.get('during') or w.get('vehicle') or w.get('recognized') or w.get('using'):continue
        md=w.get('mode')
        if md and not CAR&set(md):continue
        if w.get('heading') and w['heading']!=h:continue
        d=x['access_type']=='denied'
    return d
nt=0
for a,q,k in zip(r,g,m):
    if not k or a['subtype']!='road' or a['class'] not in CLS:continue
    c=np.asarray(q.coords)[:,:2];
    dm=np.hypot(np.diff(c[:,0])*np.cos(np.radians(38)),np.diff(c[:,1]))
    cum=np.concatenate([[0],np.cumsum(dm)]);L=cum[-1]
    if L==0:continue
    cs=sorted({x['connector_id']:x['at'] for x in a['connectors']}.items(),key=lambda x:x[1])
    ref=next((x['ref'] for x in a['routes'] or [] if x['ref'] and re.match('^(M|A|R|4R)',x['ref']) and not x['ref'].startswith('AH')),None)
    rb='roundabout' in str(a['subclass'] or '') or any('is_roundabout' in (f['values'] or []) for f in a['road_flags'] or [])
    link=a['subclass']=='link' or any('is_link' in (f['values'] or []) for f in a['road_flags'] or [])
    pn=(a['names'] or {}).get('primary');rules=(a['names'] or {}).get('rules') or []
    pr=[x for x in rules if x['value']==pn and x['between']]
    seen=[]
    for (c0,t0),(c1,t1) in zip(cs,cs[1:]):
        if t1<=t0:continue
        f=(t0+t1)/2
        def at(t):
            d=t*L;i=min(max(np.searchsorted(cum,d,'right')-1,0),len(c)-2);u=(d-cum[i])/(cum[i+1]-cum[i] or 1);return c[i]+(c[i+1]-c[i])*min(u,1)
        mid=[p for p,s in zip(c,cum) if t0*L+1e-9<s<t1*L-1e-9]
        pts=[at(t0)]+mid+[at(t1)]
        n=name(a['names']) if not pr or any(cov(x['between'],f) for x in pr) else None
        sp=0
        for s in a['speed_limits'] or []:
            if s['max_speed'] and cov(s['between'],f) and not s['when']:sp=s['max_speed']['value']
        fw,bw=not denied(a,f,'forward'),not denied(a,f,'backward')
        fl=(1 if fw else 0)|(2 if bw else 0)|(4 if rb else 0)|(8 if link else 0)
        A,B=nid(c0,pts[0]),nid(c1,pts[-1])
        seen.append((c0,c1,len(E)));E.append((A,B,idx(names,ni,n),idx(refs,ri,ref),CLS.index(a['class']),int(sp),fl,pts))
    segE[a['id']]=seen
# taqiqlangan burilishlar: (kirish qirra*2+yo'n, chiqish qirra*2+yo'n)
T=[]
for a in r:
    if a['id'] not in segE:continue
    for t in a['prohibited_transitions'] or []:
        if len(t['sequence'] or [])!=1:continue
        w=t['when'] or {};s=t['sequence'][0];via=s['connector_id']
        if w.get('mode') and not CAR&set(w['mode']):continue
        for c0,c1,e in segE[a['id']]:
            for h,end in((0,c1),(1,c0)):
                if end!=via or (w.get('heading') and w['heading']!=('forward','backward')[h]):continue
                for d0,d1,e2 in segE.get(s['segment_id'],[]):
                    h2=0 if t['final_heading']=='forward' else 1
                    if (d0,d1)[h2]==via:T+=[e*2+h,e2*2+h2]
# ikkilik fayl: Int32 bosh, tugunlar, qirralar, geometriya (1e-6 grad)
ne=len(E);gi=[0];G=[]
for e in E:
    G+=[(round(x*1e6),round(y*1e6)) for x,y in e[7]];gi.append(len(G))
b=struct.pack('<4i',0x53555258,ne,len(G),len(T))+struct.pack('<i',len(nxy))
b+=np.array([[e[0],e[1]] for e in E],'<i4').tobytes()+np.array(gi,'<i4').tobytes()+np.array(G,'<i4').tobytes()+np.array(T,'<i4').tobytes()
b+=np.array([e[2] for e in E],'<u2').tobytes()+np.array([e[3] for e in E],'u1').tobytes()+np.array([e[4] for e in E],'u1').tobytes()+np.array([e[5] for e in E],'u1').tobytes()+np.array([e[6] for e in E],'u1').tobytes()
open('web/data/roads.bin','wb').write(b)
print('edges',ne,'nodes',len(nxy),'pts',len(G),'names',len(names),refs,'restr',len(T)//2,'MB',len(b)/1e6)
Ln=collections.Counter();La=collections.Counter()
for e in E:
    p=np.array(e[7]);l=float(np.hypot(np.diff(p[:,0])*87700,np.diff(p[:,1])*111000).sum())/1000;La[CLS[e[4]]]+=l;Ln[CLS[e[4]]]+=l*bool(e[2] or e[3])
for k in La:print(k,round(La[k]),'km, nomli',round(Ln[k]))
# joylar va qidiruv
cty=[(name(a['names']).replace(' Tumani',' tumani'),W(a['geometry'])) for a in d if a['subtype']=='county' and a['region']=='UZ-SU']
def county(p):
    return next((n for n,s in cty if s.contains(p)),'')
P=[];rows,gp=rd('division')
for a,q in zip(rows,gp):
    if a['subtype'] in('locality','neighborhood') and a['country']=='UZ':P.append([name(a['names']),a['class'] or 'mahalla',round(q.x,5),round(q.y,5),county(q),(dict(a['names']['common'] or {})).get('ru') or ''])
POI=[]
seen=set()
for q,n,c,h in pickle.load(open('data/poi.pkl','rb')):
    if len(n)<3 or n.isdigit() or not UZ.contains(q):continue
    k=(n.lower(),round(q.x,3),round(q.y,3))
    if k in seen:continue
    seen.add(k);POI.append([n,c,round(q.x,5),round(q.y,5),county(q)])
# ko'chalar: nom + tuman bo'yicha bitta nuqta
S={}
for e in E:
    if e[2]:
        p=e[7][len(e[7])//2];S.setdefault((e[2],county(shapely.Point(p))),[]).append(p)
ST=[[names[k[0]-1],'kocha',round(float(v[len(v)//2][0]),5),round(float(v[len(v)//2][1]),5),k[1]] for k,v in S.items()]
json.dump(dict(names=names,refs=refs,places=P,poi=POI,streets=ST,counties=[[n,[[ [round(x,4),round(y,4)] for x,y in pg.simplify(.0005).exterior.coords] for pg in getattr(s,'geoms',[s])]] for n,s in cty]),open('web/data/info.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(P),'joy',len(POI),'poi',len(ST),'kocha');print([p for p in P if p[1]in('city','town')])
with open('data/poi.geojsonl','w') as f:
    for n,c,x,y,_ in POI:f.write(json.dumps(dict(type='Feature',geometry=dict(type='Point',coordinates=[x,y]),properties=dict(n=n,c=c)))+'\n')
