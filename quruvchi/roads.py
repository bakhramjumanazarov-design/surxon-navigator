import os,sys
# Yo'llar: nomlarni to'ldirish + marshrut grafi (bazaviy tarmoq + viloyat bo'laklari)
import pyarrow.parquet as pq,shapely,numpy as np,pickle,re,collections as C,json,gzip,struct,sys,time
from names import ov,osm,fix,pick,strn
t0=time.time();log=lambda *a:print(round(time.time()-t0),*a,flush=True)
CLS=['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','track','unknown']
O=pickle.load(open('osm.pkl','rb'));WT=O['WT']
UZ=shapely.from_wkb(open('uz.wkb','rb').read());shapely.prepare(UZ)
fold=lambda s:re.sub(r'(kochasi|kocha|shohkochasi|shoh|torkochasi|tor|berk|koch|st|street)$','',re.sub('[^a-z0-9]','',s.lower().replace('x','h'))).strip()
G=shapely.from_wkb(pq.read_table('ov_segment.parquet',columns=['geometry'])['geometry'].to_numpy(zero_copy_only=False));inuz=shapely.intersects(UZ,G);log('o‘qildi',len(G))
KEY=('id','subtype','class','subclass','w','nm','pr','cn','F','sf','acc','sp','tr','ref')
class Rec:
    __slots__=('t',)
    def __init__(s,t):s.t=t
    def __getitem__(s,k):return s.t[KX_[k]]
KX_={k:i for i,k in enumerate(KEY)}
L_,NC=pickle.load(open('seg.pkl','rb'));R=[Rec(t) for t in L_];del L_;log('ro‘yxat')
def lat_ref(p):return p.translate(str.maketrans('МАРКНД','MARKND')).replace(' ','').replace('-','').replace('4P','4R') if p else ''
def refof(a,t):
    for r in (a['ref'] or [])+[t.get('ref','')]:
        for p in re.split('[;,]',r):
            p=lat_ref(p.strip())
            if re.match(r'^(M\d|A\d|R\d|D\d|4[RKNP]\d|P\d)',p):return p
    return None
NM=[None]*len(R);REF=[None]*len(R)
for i,a in enumerate(R):
    if a['subtype']=='water':continue
    t=WT.get(a['w'],{});NM[i]=a['nm'] or osm(t) or next((fix(t[k]) for k in('alt_name','official_name','loc_name','old_name') if t.get(k)),None)
    REF[i]=refof(a,t)
    if NM[i] and re.match(r'^[MADR4][RKN]?\d+$',NM[i].replace('-','').replace(' ','')):REF[i]=REF[i] or NM[i].replace('-','').replace(' ','');NM[i]=None
road=np.array([a['subtype']=='road' and a['class'] in CLS for a in R]);minor=np.array([a['class'] in('unclassified','residential','living_street','tertiary','secondary','service') for a in R])
NM=[strn(n) for n in NM]
src=np.zeros(len(R),np.uint8)  # 1=manzildan, 2=davomidan
log('nomli',sum(bool(x) for x,k in zip(NM,road&inuz) if k),'/',(road&inuz).sum())
# --- manzillar bo'yicha ovoz berish
K=np.array([85000.,111000.]);proj=lambda g:shapely.transform(g,lambda c:c*K)
ix=np.where(road&minor)[0];GP=proj(G);tree=shapely.STRtree(GP[ix])
AD=[]
for x,y,s,h in O['ADR']:
    n=strn(fix(s))
    if not n or re.fullmatch(r'[\d\W]+',n) or len(fold(n))<3 or re.search(r'mahalla|MFY|mikrorayon|mavze|massiv|daha|kvartal|qishlo|tuman|shahri|^\d+-?(?:uy|mkr)|dom\b',n,re.I):continue
    AD.append((x,y,n))
pts=shapely.points(np.array([(a[0]*K[0],a[1]*K[1]) for a in AD]));log('manzil',len(AD))
def votes(truth):
    """truth=True: nomli ko'chalarda aniqlikni o'lchash (nomni ko'rmagandek)"""
    V=C.defaultdict(C.Counter);q=tree.query(pts,predicate='dwithin',distance=60);
    by=C.defaultdict(list)
    for p,e in zip(*q):by[p].append(ix[e])
    for p,es in by.items():
        n=AD[p][2];f=fold(n);d=shapely.distance(GP[es],pts[p]);o=np.argsort(d)
        if not truth and any(NM[e] and fold(NM[e])==f for e in es):continue
        c=[(d[j],es[j]) for j in o if (R[es[j]]['class']!='service') and (truth or not NM[es[j]])]
        near=min((d[j] for j in o if R[es[j]]['class']!='service'),default=99)
        for k,(dd,e) in enumerate(c[:2]):
            if dd<=near+12:V[e][n]+=1 if k==0 else .4
    return V
from stroke import Strokes
cl_=np.array([a['class'] for a in R]);base=road&minor&(cl_!='service')&(cl_!='track');ST=Strokes(GP,R)
def top(v):
    g=C.Counter()
    for n,x in v.items():g[fold(n)]+=x
    (f,x),tot=g.most_common(1)[0],sum(g.values());return max((n for n in v if fold(n)==f),key=lambda n:v[n]),x,x/tot
def assign(truth):
    """bo'lak: >=3 ovoz va >=70%; butun chiziq: >=5 ovoz, >=85% va bo'laklarning uchdan birida shu nom"""
    V=votes(truth);out={}
    for L in ST.build(np.where(base if truth else base&np.array([not n for n in NM]))[0]):
        t=C.Counter()
        for e in L:t.update(V.get(e,{}))
        if t:
            n,x,r=top(t)
            if x>=5 and r>=.85 and sum(1 for e in L if fold(n) in {fold(m) for m in V.get(e,{})})>=.34*len(L):
                for e in L:out[e]=n
    for e,v in V.items():
        n,x,r=top(v)
        if x>=3 and r>=.7:out[e]=n
    return out
import difflib
def ph(n):
    n=re.sub(r"(koʻchasi|koʻcha|koʻshesi|\btor|oʻtish|berk|prospekti?|\bshoh|\bshox|daxasi|street|ulitsa|proyezd|tupik|dublyor)",' ',n.lower()).translate(str.maketrans({'ʻ':'','ʼ':'',"'":'','x':'h','q':'k','w':'v','y':'i','o':'a','u':'a','e':'a'}));return re.sub(r'(.)\1',r'\1',re.sub('[^a-z0-9]','',n))
def same(a,b):
    if fold(a)==fold(b):return True
    x,y=ph(a),ph(b);return bool(x and y) and re.findall(r'\d+',a)==re.findall(r'\d+',b) and (x in y or y in x or difflib.SequenceMatcher(None,x,y).ratio()>=.72)
chk=assign(True);tst=[(e,n) for e,n in chk.items() if NM[e]];ok=sum(same(n,NM[e]) for e,n in tst);log('tekshiruv: nomi maʼlum koʻchalarda toʻgʻri',ok,'/',len(tst),round(ok/max(1,len(tst)),3))
new=assign(False)
for e,n in new.items():
    if not NM[e]:NM[e]=n;src[e]=1
log('manzildan nomlandi',int((src==1).sum()),'boʻlak,',len({(NM[e],int(shapely.get_coordinates(G[e])[0][0]*50),int(shapely.get_coordinates(G[e])[0][1]*50)) for e in np.where(src==1)[0]}),'koʻcha')
# --- davomiylik: nomsiz bo'lak ikki uchidan bir xil nomli ko'chaga ulangan bo'lsa
CN=C.defaultdict(list)
for i,a in enumerate(R):
    if road[i]:
        for c,_ in a['cn']:CN[c].append(i)
def ends(i):
    c=R[i]['cn'];return c[0][0],c[-1][0]
def hd(i,c):
    p=shapely.get_coordinates(GP[i]);a,b=(p[0],p[min(2,len(p)-1)]) if ends(i)[0]==c else (p[-1],p[max(-3,-len(p))]);v=b-a;return np.degrees(np.arctan2(v[0],v[1]))
fill=0
for rnd in range(4):
    ch=[]
    for i in np.where(road&minor)[0]:
        if NM[i] or R[i]['class']=='service':continue
        a,b=ends(i)
        def names(c):
            o={}
            for j in CN[c]:
                if j!=i and NM[j] and c in ends(j):
                    t=abs((hd(i,c)-hd(j,c)+540)%360-180)
                    if t>140:o[fold(NM[j])]=NM[j]
            return o
        A,B=names(a),names(b);k=set(A)&set(B)
        L=shapely.length(GP[i])
        if k:ch.append((i,A[next(iter(k))]))
        elif L<120 and len(A)==1 and not B and len(CN[b])>1:pass
    for i,n in ch:NM[i]=n;src[i]=2
    fill+=len(ch)
    if not ch:break
log('davomidan nomlandi',fill,'jami nomli',sum(bool(x) for x,k in zip(NM,road&inuz) if k))
pickle.dump((NM,REF,src),open('roadnames.pkl','wb'))
# --- graf
RG={r['region']:shapely.from_wkb(r['geometry']) for r in pq.read_table('ov_division_area.parquet').to_pylist() if r['country']=='UZ' and r['subtype']=='region'}
rk=list(RG);rt=shapely.STRtree([RG[k] for k in rk]);cen=shapely.line_interpolate_point(G,.5,normalized=True)
reg=np.full(len(R),-1);q=rt.query(cen,predicate='intersects');reg[q[0]]=q[1]
un=np.where((reg<0)&inuz&road)[0]
if len(un):reg[un]=rt.nearest(cen[un])
names=[];ni={}
def nidx(s):
    if not s:return 0
    if s not in ni:names.append(s);ni[s]=len(names)
    return ni[s]
refs=[];ri={}
def ridx(s):
    if not s:return 0
    if s not in ri:refs.append(s);ri[s]=len(refs)
    return ri[s]
CAR={'motor_vehicle','car','vehicle'}
cov=lambda b,f:not b or (b[0] or 0)<=f<=(b[1] if b[1] is not None else 1)
def denied(a,f,h):
    d=False
    for x in a['acc'] or []:
        w=x['when'] or {}
        if not cov(x['between'],f) or w.get('during') or w.get('vehicle') or w.get('recognized') or w.get('using'):continue
        md=w.get('mode')
        if md and not CAR&set(md) or (w.get('heading') and w['heading']!=h):continue
        d=x['access_type']=='denied'
    return d
nodes={};parts=C.defaultdict(list);segE={}
def nid(c):
    if c not in nodes:nodes[c]=len(nodes)
    return nodes[c]
BASE={'motorway','trunk','primary','secondary','tertiary'}
order=sorted(np.where(road&inuz)[0],key=lambda i:(0,0) if R[i]['class'] in BASE else (1,reg[i]))
E=[];ES=[];ps=[];pe=0;cur=None
for i in order:
    a=R[i];key='baza' if a['class'] in BASE else rk[reg[i]]
    if key!=cur:ps.append((key,len(E)));cur=key
    fl0=0
    F=a['F'] or frozenset()
    if F&{'is_under_construction','is_abandoned'}:continue
    c=shapely.get_coordinates(G[i])[:,:2];dm=np.hypot(np.diff(c[:,0])*K[0],np.diff(c[:,1])*K[1]);cum=np.concatenate([[0],np.cumsum(dm)]);L=cum[-1]
    if L==0:continue
    cs=a['cn']
    if a['subclass']=='link' or 'is_link' in F:fl0|=8
    sf=a['sf'] or set()
    if sf and sf<={'unpaved','gravel','dirt'} or a['class']=='track' and not sf:fl0|=16
    rb='roundabout' in str(a['subclass'] or '') or WT.get(a['w'],{}).get('junction')=='roundabout'
    pr=a['pr'] or []
    seen=[]
    for (c0,t0_),(c1,t1_) in zip(cs,cs[1:]):
        if t1_<=t0_:continue
        f=(t0_+t1_)/2;d0,d1=t0_*L,t1_*L
        def at(d):
            j=min(max(int(np.searchsorted(cum,d,'right'))-1,0),len(c)-2);u=(d-cum[j])/(dm[j] or 1);return c[j]+(c[j+1]-c[j])*min(u,1)
        j0,j1=np.searchsorted(cum,d0+1e-6,'right'),np.searchsorted(cum,d1-1e-6,'left')
        P=np.vstack([at(d0),c[j0:j1],at(d1)]) if j1>j0 else np.vstack([at(d0),at(d1)])
        n=NM[i] if not pr or any(cov(x,f) for x in pr) else None
        sp=0
        for v,bt in a['sp'] or []:
            if cov(bt,f):sp=v
        fl=fl0|(0 if denied(a,f,'forward') else 1)|(0 if denied(a,f,'backward') else 2)|(4 if rb else 0)
        A,B=nid(c0),nid(c1);seen.append((c0,c1,len(E)))
        ES.append(i);E.append((A,B,nidx(n),ridx(REF[i]),CLS.index(a['class']),min(int(sp),255),fl|(32 if src[i]==1 else 0),np.round(P*1e6).astype(np.int32)))
    segE[a['id']]=seen
if '--dev' in sys.argv:pickle.dump((E,ES,names,refs,len(nodes),CLS),open('edges.pkl','wb'),protocol=5);log('edges.pkl');sys.exit()
if os.path.exists('lex/koord.json'):   # rasmiy, koordinatali nomlar (2025-2026-yilgi qarorlar)
    from qoy import official
    OF=official(E,names,CLS,len(nodes))
    for e,(n,w) in OF.items():x=E[e];E[e]=x[:2]+(nidx(n),)+x[3:6]+((x[6]&~32)|(0 if w else 32),)+x[7:]
    import glob;from qoy import kadastr
    KF=kadastr(E,names,CLS,sorted(glob.glob('kadastr/*.json')));OF={**OF,**KF}
    for e,(n,w) in KF.items():x=E[e];E[e]=x[:2]+(nidx(n),)+x[3:6]+((x[6]&~32)|(0 if w else 32),)+x[7:]
    # xarita plitkalari uchun: qaysi segmentning qaysi bo'lagi qanday nomlandi
    SP=C.defaultdict(list)
    for e in OF:SP[ES[e]]
    for e,i in enumerate(ES):
        if i in SP:SP[i].append((E[e][2],E[e][7]))
    pickle.dump({i:[(names[n-1] if n else None,p) for n,p in v] for i,v in SP.items()},open('bolak.pkl','wb'));log('rasmiy nom qoʻyilgan qirra',len(OF),'aniq',sum(w for n,w in OF.values()));import qoy;pickle.dump(qoy.MISS,open('chiziqsiz.pkl','wb'))
log('qirra',len(E),'tugun',len(nodes),'nom',len(names),'ref',len(refs),refs[:40])
assert len(names)<65535
TR=[]
for i in order:
    a=R[i]
    if a['id'] not in segE:continue
    for via,sid,fh,w in a['tr'] or []:
        if w.get('mode') and not CAR&set(w['mode']) or w.get('during'):continue
        for c0,c1,e in segE[a['id']]:
            for h,end in((0,c1),(1,c0)):
                if end!=via or (w.get('heading') and w['heading']!=('forward','backward')[h]):continue
                for d0_,d1_,e2 in segE.get(sid,[]):
                    h2=0 if fh=='forward' else 1
                    if (d0_,d1_)[h2]==via:TR+=[e*2+h,e2*2+h2]
import os;os.makedirs('out',exist_ok=True);meta={}
ps.append((None,len(E)))
for (k,s),(_,e) in zip(ps,ps[1:]):
    X=E[s:e];gi=np.cumsum([0]+[len(x[7]) for x in X]).astype('<i4')
    b=struct.pack('<4i',0x555A4E32,len(X),int(gi[-1]),s)+np.array([(x[0],x[1]) for x in X],'<i4').tobytes()+gi.tobytes()+np.vstack([x[7] for x in X]).astype('<i4').tobytes()+np.array([x[2] for x in X],'<u2').tobytes()+np.array([x[3] for x in X],'<u2').tobytes()+b''.join(np.array([x[j] for x in X],'u1').tobytes() for j in(4,5,6))
    z=gzip.compress(b,8);open(f'out/yol_{k}.bin','wb').write(z);meta[k]=dict(e=len(X),b=len(z));log(k,len(X),round(len(b)/1e6,1),'->',round(len(z)/1e6,1),'MB')
pickle.dump(dict(names=names,refs=refs,ban=TR,meta=meta,nn=len(nodes),reg=rk),open('graf.pkl','wb'))
S={}
for e in E:
    if e[2]:S.setdefault(e[2],[]).append(e[7][len(e[7])//2])
pickle.dump(S,open('kocha.pkl','wb'))
