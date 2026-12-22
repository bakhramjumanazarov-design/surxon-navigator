# Rasmiy qarorlardagi ko'chalarni tuman/mahallaga bog'lash, xaritadagi nomlar bilan solishtirish
import json,re,sys,os,collections as C,pickle,gzip,math,difflib
sys.argv=['x'];exec(open('pack.py').read().split("def ci(P)")[0]+"def ci(P):"+open('pack.py').read().split("def ci(P):")[1].split("def radar")[0])
from names import strn,fix
R=json.load(open('lex/all.json'));A=json.load(open('lex/list.json'))
ap=lambda s:re.sub(r"([oOgG])'",'\\1ʻ',s).replace("'",'ʼ')
fo=lambda s:re.sub(r"[^a-z0-9]",'',re.sub(r"kʻ","q",s.lower()).replace('x','h').replace('q','k').replace('yo','io').replace('ye','e'))
TYP=re.compile(r"(koʻchasi|koʻcha|koʻshesi|kóshesi|kóshe|shoh|shox|berk|\btor\b|oʻtish|yoʻli|prospekti|daxasi|mavzesi)",re.I)
base=lambda n:fo(TYP.sub(' ',n))
cn={}
for i,(n,r,g) in enumerate(CT):
    k='s' if 'shah' in n else 't';cn.setdefault((fo(re.sub(r' (tumani|shahri|rayoni).*','',n)),k),[]).append(i)
def county(d):
    n,k=d;f=fo(n.replace('Translate ',''))
    for kk in(k,'t' if k=='s' else 's'):
        if (f,kk) in cn:return cn[(f,kk)]
    m=difflib.get_close_matches(f,[a for a,b in cn if b==k],1,.86);return cn[(m[0],k)] if m else []
B=C.defaultdict(list);bad=C.Counter();KD0=json.load(open('lex/koord.json'))
for i,(d,o) in R.items():
    if not isinstance(d,list) or not o:continue
    if not re.search('ikrohudud|mikroaymaq|biriktir',A.get(i,[''])[0]) and len(KD0.get(i,[]))>=3:continue      # nom berish qarorlari koord.py orqali o'qiladi
    c=next((county(tuple(x[0])) for x in d if county(tuple(x[0]))),[])
    if len(c)!=1:bad[str(d[:1])+str(len(c))]+=1;continue
    B[c[0]].append((int(i.lstrip('-')),i,o))
# nom berish qarorlari (koordinatasiz qatorlar ham): mahalla + yangi nom
import qoy
KD=json.load(open('lex/koord.json'));KB_=C.defaultdict(list);nk=0
def ttl(i):
    t=nz_(A.get(i,[''])[0]);h=''
    p=f'lex/txt/{i}.txt';q=f'lex/html/{i}.html'
    if os.path.exists(p):h=nz_(open(p).read(3000))
    elif os.path.exists(q):
        x=re.sub(r'<[^>]+>','\n',re.sub(r'<(script|style)[\s\S]*?</\1>',' ',open(q,errors='replace').read()));k=x.upper().find('KENGASH');h=nz_(x[max(0,k-1500):k+2500])
    cc=C.Counter()
    for tt,w in((t,3),(h,1)):
        for m in DR.finditer(tt):
            n=m.group(1).strip().split(' ')[-1].title();n=re.sub(r"'(\w)",lambda z:"'"+z.group(1).lower(),n);kk='s' if m.group(2).lower().startswith(('sh','qal')) else 't';z=county((n,kk))
            if len(z)==1:cc[z[0]]+=w
    return cc.most_common(1)[0][0] if cc else None
import os,sys as _s;_s.path.insert(0,'lex')
from prs import nz as nz_
DR=re.compile(r"([A-Z][A-Za-z']+(?:[ -][A-Z][A-Za-z']+)?)\s+(tuman|TUMAN|shahar|SHAHAR|shahr|SHAHR|rayon|RAYON|qala|QALA)")
for i,L in KD.items():
    if len(L)<3:continue
    P2=[o['p'][0] for o in L if o['n']>=2];c=None
    if len(P2)>=10 and i!='7967345':
        cx=C.Counter(x for x in ci(P2) if x>=0);c=cx.most_common(1)[0][0] if cx else None
    tc=ttl(i);c=tc if tc is not None else c
    if c is None:bad['nom:'+i]+=len(L);continue
    for o in L:
        n=qoy.offname(o)
        if n:KB_[c].append((int(i.lstrip('-')),i,re.sub(r"(?i)\s*(mahallasi|mahallalari|mfy)\b.*$",'',o['m'].split(',')[0]).strip(),n));nk+=1
print('nom berish qatorlari',nk,'tuman',len(KB_))
for c in KB_:B.setdefault(c,[])
OUT={}
for c,v in B.items():
    S={}
    for y,i,o in sorted(v):
        for q in o:
            m,n,k,u=q[:4];s=q[4] if len(q)>4 else 0
            nm=strn(fix(ap(n)));
            if len(nm)<3 or not re.search('[A-Za-z]{2}',nm):continue
            full=nm+(' '+{'tor':'tor koʻchasi','berk':'berk koʻchasi','shoh':'shoh koʻchasi',"yo'li":'yoʻli'}.get(k,'koʻchasi') if not re.search(r'koʻcha|yoʻli$|prospekti$',nm) else '')
            S[(fo(m or ''),fo(full))]=[ap(m or ''),full,u,s,i]
    for y,i,m,n in sorted(KB_.get(c,[])):S[(fo(m),fo(n))]=[ap(m),n,0,0,i]
    OUT[c]=list(S.values())
print('tumanlar',len(OUT),'koʻcha',sum(map(len,OUT.values())),'bogʻlanmagan',bad.most_common(12))
pickle.dump(OUT,open('rasmiy.pkl','wb'))
# xaritadagi nomlar bilan solishtirish
g=pickle.load(open('graf.pkl','rb'));K=pickle.load(open('kocha.pkl','rb'));P=[(k,x/1e6,y/1e6) for k,v in K.items() for x,y in v];cc=ci([(a,b) for _,a,b in P]);MAPN=C.defaultdict(set)
for (k,_,_),c in zip(P,cc):MAPN[c].add(base(g['names'][k-1]))
T=[0,0]
for c,v in sorted(OUT.items(),key=lambda x:-len(x[1])):
    b={base(x[1]) for x in v};h=len(b&MAPN[c]);T[0]+=len(b);T[1]+=h
    print(CT[c][0],CT[c][1],'rasmiy',len(v),'har xil nom',len(b),'xaritada bor',h,end=' | ')
print('\njami har xil nom',T[0],'xaritada bor',T[1],round(T[1]/T[0],3))
# ---- mahallalarni xaritaga joylash
J=[j for j in pickle.load(open('joy.pkl','rb')) if not j[4]];jc=ci([(j[2],j[3]) for j in J])
strip=lambda n:re.sub(r'(?i)\b(MFY|QFY|MPJ|mahallasi|mahalla|maxalla|fuqarolar|yigʻini|qishlogʻi|shaharchasi|posyolkasi|qoʻrgʻoni|aholi punkti|ovul|auılı|awıl)\b|["()]','',n)
ANC=C.defaultdict(dict)
def anc(c,n,p,w):
    f=fo(strip(n))
    if c>=0 and len(f)>2 and (f not in ANC[c] or ANC[c][f][2]<w):ANC[c][f]=(p[0],p[1],w)
for j,c in zip(J,jc):anc(c,j[0],(j[2],j[3]),{'mahalla':3,'hamlet':1,'village':2,'town':1}.get(j[1],0))
adm=[]
for l in open('adm.geojsonseq'):
    f=json.loads(l.strip('\x1e\n'));p=f['properties']
    if p.get('admin_level') in('8','9','10') and p.get('name'):
        from names import osm
        n=osm(p);q=shapely.geometry.shape(f['geometry']).representative_point()
        if n:adm.append((n,q.x,q.y))
for (n,x,y),c in zip(adm,ci([(a[1],a[2]) for a in adm])):anc(c,n,(x,y),4)
P=pickle.load(open('poi.pkl','rb'));pc=ci([(p[0],p[1]) for p in P]);SCH=C.defaultdict(dict);bad=set()
for p,c in zip(P,pc):
    if c<0:continue
    if re.search(r'MFY|mahalla',p[3],re.I) and p[2] in('gov','office','bld','estate'):anc(c,p[3],p,3.5)
    elif p[2]=='estate':anc(c,p[3],p,1.5)
    if p[2]=='school' and not re.search('sport|musiq|san.at|bogʻcha|litsey',p[3],re.I):
        m=re.search(r'(?:^|\D)(\d{1,3})(?!\d)',p[3])
        if m:
            k=int(m.group(1))
            if k in SCH[c] and math.hypot((SCH[c][k][0]-p[0])*85,(SCH[c][k][1]-p[1])*111)>.6:bad.add((c,k))
            SCH[c].setdefault(k,(p[0],p[1]))
D2=lambda a,b:math.hypot((a[0]-b[0])*85,(a[1]-b[1])*111)
SK=re.compile(r"(?:^|\b)(?:nomsiz|qonun|talablar|muvofiq|xulosa|taklif|geografik|obyekt|tasdiqlan|mavjud emas|toifa|nomlan|sonli|roʻyxat)|^(koʻcha|berk koʻcha|tor koʻcha|nomsiz|shoh koʻcha|yangi koʻcha|markaziy koʻcha)\b(?: koʻchasi)?$|qishlogʻi|xonadon|\b(yoki|jami|uylar|maktab|gacha|hudud|qaror|biriktir\w*|kvartal\w*|sektor)\b|^\d+[- ]?(?:uy|dom)",re.I)
ph2=lambda f:re.sub(r'(.)\1',r'\1',f.replace('o','a').replace('e','i').replace('u','i'))
ANP={c:{} for c in ANC}
for c,v in ANC.items():
    for f,a in v.items():
        k=ph2(f);ANP[c][k]=None if k in ANP[c] and ANP[c][k] and D2(ANP[c][k],a)>2 else a
F={};st=C.Counter();cmp=[]
for c,v in OUT.items():
    G=C.defaultdict(list)
    for m,n,u,s,i in v:
        if SK.search(n) or re.search(r',|\d\.\s*\D|M\.F\.Y|\btumani\b|[A-Z]{5}|^\W|(?:^| )[A-Za-z] [a-zʻʼ]{3}',re.sub(r'^\d+-','',n)):st['chala']+=1;continue
        m=re.sub(r'["()]|\b(?:MFY|QFY|MPJ)\b','',m).strip()
        G[m].append((n,u,s))
    for m,L in G.items():
        f=fo(strip(m));a=ANC[c].get(f) if f else None
        if not a and len(f)>3:a=ANP.get(c,{}).get(ph2(f))
        if not a and len(f)>4:
            q=difflib.get_close_matches(f,ANC[c],1,.88);a=ANC[c][q[0]] if q else None
        sc=[SCH[c][s] for s in {x[2] for x in L} if s in SCH[c] and (c,s) not in bad];s=None
        if sc:
            s=min(sc,key=lambda p:sum(D2(p,q) for q in sc))
            if max(D2(s,q) for q in sc)>4:s=None
        if a and s:cmp.append(D2(a,s))
        # nomi mos joy maktabidan 6 km dan uzoq bo'lsa, maktabga ishonamiz
        pos=(s if a and s and D2(a,s)>6 else a) or s;st['nom' if a else 'maktab' if s else 'yoʻq']+=len(L)
        F.setdefault(c,[]).append((m,[round(pos[0],5),round(pos[1],5)] if pos else None,L))
print(st);cmp=np.array(cmp);print('nom va maktab orasidagi masofa km: median',round(np.median(cmp),2),'75%',round(np.percentile(cmp,75),2),'90%',round(np.percentile(cmp,90),2),len(cmp))
# haqiqiy ko'chalar bilan tekshirish: rasmiy ko'cha xaritada bor bo'lsa, mahalla markazidan qancha uzoqda?
XY=C.defaultdict(list)
for (k,x,y),c in zip([(k,x/1e6,y/1e6) for k,v in K.items() for x,y in v],cc):XY[(c,base(g['names'][k-1]))].append((x,y))
E=[]
for c,v in F.items():
    for m,p,L in v:
        if p:
            for n,u,s in L:
                q=XY.get((c,base(n)))
                if q:E.append(min(D2(p,z) for z in q))
E=np.array(E);print('xaritadagi haqiqiy koʻcha mahalla nuqtasidan (km): median',round(np.median(E),2),'75%',round(np.percentile(E,75),2),'90%',round(np.percentile(E,90),2),len(E))
pickle.dump(F,open('rasmiy2.pkl','wb'));print('yakuniy koʻcha',sum(len(L) for v in F.values() for _,_,L in v),'joylashgan',sum(len(L) for v in F.values() for _,p,L in v if p))
