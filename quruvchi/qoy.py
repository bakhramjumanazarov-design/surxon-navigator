# Rasmiy (boshi-oxiri koordinatali) ko'cha nomlarini yo'l tarmog'iga aniq joylash
import json,re,heapq,collections as C,numpy as np,shapely,difflib
from names import strn,fix
ap=lambda s:re.sub(r"([oOgG])'",'\\1ʻ',s).replace("'",'ʼ')
KIND={'tor':'tor','berk':'berk','shoh':'shoh'}
def offname(o):
    n=o['new'].strip();x=o['exp']
    m=re.match(r'^"?([A-Z0-9][^"]{2,42}?)"?\s*"\s*(?:Geografik|O\'zbek|Imlo|Qonun)',x)      # ekspert tuzatgan yozuv
    if m and not re.match('Qonun|Xarita|Geograf',m.group(1)):n=m.group(1).strip()
    n=re.sub(r"\b(?:ko'?cha(?:si)?|nomli|nomi)\b",' ',n,flags=re.I);k=o['k'] if o['k'] in KIND else ''
    t=re.search(r'(?:(\d+)\s*-?\s*)?\b(tor|berk|shoh)\b\s*-?\s*(\d+)?',re.sub(r'(\d)(tor|berk)',r'\1 \2',n),re.I);num=None
    n=re.sub(r'(\d)(tor|berk)',r'\1 \2',n)
    if t:
        k=k or t.group(2).lower();num=t.group(1) or t.group(3);n=(n[:t.start()]+' '+n[t.end():])
    n=re.sub(r'\s+',' ',n).strip(' -.,;:"()')
    if not num and k in('tor','berk'):
        q=re.match(r"^(.*?[A-Za-z'\.])\s*-?\s*(\d{1,3})$",n)
        if q:n,num=q.group(1).strip(' -'),q.group(2)
    if len(n)<2 or len(n)>42 or not re.search('[A-Za-z]{2}',n) or re.search(r"nomsiz|qonun|xarita|geografik|mahalla|taklif",n,re.I):return None
    n=strn(fix(ap(n)));n=re.sub(r'\b(Al|At|Az|Ar|Ash|An|As|Ad)-([a-z])',lambda m:m.group(1)+'-'+m.group(2).upper(),n)
    if o['g'].startswith(('xiyobon','maydon')):return n+(' xiyoboni' if o['g'][0]=='x' else ' maydoni')
    if o['g'].startswith("yo'l") and not k:return n+' yoʻli'
    return n+(f' {num}-{k}' if num and k in('tor','berk') else f' {k}' if k else '')+' koʻchasi'
K=np.array([84000.,111200.])
fo=lambda s:re.sub(r"[^a-z0-9]",'',s.lower().replace('x','h').replace('q','k'))
def ph(n):
    n=re.sub(r"(koʻchasi|koʻcha|koʻshesi|\btor|oʻtish|berk|prospekti?|\bshoh|\bshox|daxasi|street|ulitsa|proyezd|tupik)",' ',n.lower()).translate(str.maketrans({'ʻ':'','ʼ':'',"'":'','x':'h','q':'k','w':'v','y':'i','o':'a','u':'a','e':'a'}));return re.sub(r'(.)\1',r'\1',re.sub('[^a-z0-9]','',n))
def same(a,b):
    if fo(a)==fo(b):return True
    x,y=ph(a),ph(b);return bool(x and y) and (x in y or y in x or difflib.SequenceMatcher(None,x,y).ratio()>=.72)
def official(E,names,CLS,nn,log=print,stat=False):
    D=json.load(open('lex/koord.json'));from pack_ct import CT,ci
    ne=len(E);bad={CLS.index(c) for c in('motorway',) if c in CLS};cls=np.array([e[4] for e in E]);ok=~np.isin(cls,list(bad))
    LN=[shapely.linestrings(e[7]*1e-6*K) if len(e[7])>1 else None for e in E];G=np.array(LN,dtype=object);LEN=shapely.length(G)
    ix=np.where(ok)[0];tr=shapely.STRtree(G[ix]);AD=C.defaultdict(list)
    for e in ix:AD[E[e][0]].append((E[e][1],int(e)));AD[E[e][1]].append((E[e][0],int(e)))
    log('graf tayyor',ne)
    # 1) yozuvlarni yig'ish va hujjat bo'yicha tekshirish
    REC=[];st=C.Counter()
    for i,L in D.items():
        L=[o for o in L if o['n']>=2]
        if len(L)<3:continue
        P=[tuple(o['p'][0]) for o in L];cc=C.Counter(x for x in ci(P) if x>=0)
        if not cc:continue
        main,_=cc.most_common(1)[0];cp=ci(P);cnt=C.Counter((tuple(o['p'][0]),tuple(o['p'][1])) for o in L)
        # hujjat koordinatalarining sistemali siljishi bormi?
        T=np.array(P[::max(1,len(P)//150)])*K;best=None
        for dx in range(-120,121,20):
            for dy in range(-120,121,20):
                q=tr.query_nearest(shapely.points(T+[dx,dy]),max_distance=60,return_distance=True,all_matches=False);s=(q[1]<9).sum()-(abs(dx)+abs(dy))*.02
                if best is None or s>best[0]:best=(s,dx,dy,(q[1]<9).mean() if len(q[1]) else 0,len(q[1])/len(T))
        sh=np.array([best[1],best[2]]) if best[0]>1.25*(lambda q:(q[1]<9).sum())(tr.query_nearest(shapely.points(T),max_distance=60,return_distance=True,all_matches=False))+5 else np.array([0,0])
        st['hujjat']+=1;Q=[]
        for o,c in zip(L,cp):
            n=offname(o)
            if not n:st['nom yaroqsiz']+=1;continue
            if c<0 or c!=main and cc[c]<max(5,.03*len(L)):st['boshqa tumanda']+=1;continue
            if cnt[(tuple(o['p'][0]),tuple(o['p'][1]))]>1:st['bir xil koordinata']+=1;continue
            Q.append((i,c,n,np.array(o['p'][0])*K+sh,np.array(o['p'][1])*K+sh,o))
        # ishonchlilik: bir mahalla ko'chalari yonma-yon turishi kerak (aralashtirilgan holatga nisbatan)
        mk=lambda o:fo(re.sub(r"(?i)mahalla\w*|mfy|m\.f\.y\.?|'",'',o['m'].split(',')[0]))[:14];M=C.defaultdict(list)
        for r in Q:M[mk(r[5])].append((r[3]+r[4])/2)
        spread=lambda M:float(np.median([np.hypot(*(p-np.median(np.array(v),axis=0))) for v in M.values() if len(v)>3 for p in v] or [0]))
        X=[p for v in M.values() for p in v];rg=np.random.default_rng(1);rg.shuffle(X);N={};k=0
        for m,v in M.items():N[m]=X[k:k+len(v)];k+=len(v)
        a,b=spread(M),spread(N);ratio=a/b if b else 1
        if len(Q)>=40 and ratio>.42:st['ishonchsiz hujjat']+=1;st['ishonchsiz qator']+=len(Q);log('ISHONCHSIZ',i,len(Q),round(ratio,2));continue
        cen={m:(np.median(np.array(v),axis=0),float(np.median([np.hypot(*(p-np.median(np.array(v),axis=0))) for p in v]))) for m,v in M.items() if len(v)>3}
        for r in Q:
            m=mk(r[5]);z=cen.get(m)
            if z:
                if z[1]>2200:st['tarqoq mahalla']+=1;continue
                if np.hypot(*((r[3]+r[4])/2-z[0]))>max(2200,4*z[1]):st['mahallasidan uzoq']+=1;continue
                REC.append(r+(1 if len(Q)>=40 else 0,))
            else:REC.append(r+(1 if ratio<.2 and len(Q)>=40 else 0,))
    docs=C.defaultdict(set)
    for r in REC:docs[(round(r[3][0]),round(r[3][1]),round(r[4][0]),round(r[4][1]))].add(fo(r[2]))
    n0=len(REC);REC=[r for r in REC if len(docs[(round(r[3][0]),round(r[3][1]),round(r[4][0]),round(r[4][1]))])==1];st['hujjatlararo takror']+=n0-len(REC);log('yozuv',len(REC),dict(st))
    # 2) har bir yozuv uchun yo'l
    RS=[];TS=[];OKR=set();FAR=C.Counter();TOT=C.Counter(r[0] for r in REC);W={};BK=C.defaultdict(lambda:[0,0,0,0]);PEND=[];S2=C.Counter();dist0=[];agree={0:[0,0],1:[0,0]};ex=[]
    PA=shapely.points(np.array([r[3] for r in REC]));PB=shapely.points(np.array([r[4] for r in REC]))
    def cand(PT):
        q=tr.query(PT,predicate='dwithin',distance=40);o=C.defaultdict(list)
        if len(q[0]):
            e=ix[q[1]];d=shapely.distance(PT[q[0]],G[e]);u=shapely.line_locate_point(G[e],PT[q[0]])
            for a,b,c,f in zip(q[0],e,d,u):o[int(a)].append((float(c),int(b),float(f)))
        return o
    CA,CB=cand(PA),cand(PB)
    for r,(i,c,n,a,b,o,tr_) in enumerate(REC):
        st_=float(np.hypot(*(b-a)))
        if r not in CA or r not in CB:S2['yoʻl yaqinida emas']+=1;FAR[i]+=1;continue
        if st_<12:S2['uzunligi 0']+=1;continue
        if st_>9000:S2['juda uzun']+=1;continue
        A=sorted(CA[r])[:5];B=sorted(CB[r])[:5];lim=st_*1.45+90;best=None
        tgt=C.defaultdict(list)
        for d,e,u in B:
            tgt[E[e][0]].append((u,d,e,u,0));tgt[E[e][1]].append((LEN[e]-u,d,e,u,1))
        # bir qirra ichida
        for da,e,u in A:
            for db,e2,v in B:
                if e==e2:
                    L=abs(u-v);s=L+4*(da+db)
                    if best is None or s<best[0]:best=(s,L,da,db,[(e,L/max(LEN[e],1))])
        # Dijkstra (kichik radius)
        for da,e,u in A:
            h=[(u,E[e][0],()),(LEN[e]-u,E[e][1],())];heapq.heapify(h);dn={};pv={}
            while h:
                d,x,p=heapq.heappop(h)
                if x in dn:continue
                dn[x]=d;pv[x]=p
                if best and d+4*da>=best[0]:break
                for rest,db,e2,v,side in tgt.get(x,()):
                    if e2==e:continue
                    s=d+rest+4*(da+db)
                    if best is None or s<best[0]:
                        path=[];y=x
                        while pv[y]:path.append((pv[y][1],1.));y=pv[y][0]
                        fa=(u if y==E[e][0] else LEN[e]-u)/max(LEN[e],1);fb=rest/max(LEN[e2],1)
                        best=(s,d+rest,da,db,[(e,fa)]+path[::-1]+[(e2,fb)])
                for z,e3 in AD[x]:
                    nd=d+LEN[e3]
                    if nd<lim and z not in dn:heapq.heappush(h,(nd,z,(x,e3)))
        if not best:S2['yoʻl topilmadi']+=1;continue
        _,L,da,db,path=best
        if L>st_*1.3+45:S2['aylanma, rad etildi']+=1;continue
        es=[e for e,f in path if f>=.5] or [max(path,key=lambda x:x[1])[0]]
        w=1 if tr_ and L<=st_*1.12+12 and da<=16 and db<=16 else 0
        if not w and L>st_*1.22+30:S2['egri, rad etildi']+=1;continue
        OKR.add(r);S2['aniq' if w else 'taxminiy']+=1;dist0.append((da+db)/2)
        nd=[AD[E[e][q]] for e in es for q in(0,1) if min(np.hypot(*(np.array(E[e][7][-q])*1e-6*K-a)),np.hypot(*(np.array(E[e][7][-q])*1e-6*K-b)))<25];dead=any(len(x)==1 for x in nd)
        if w:z=BK[i];q=0 if o['k']=='berk' else 2;z[q]+=dead;z[q+1]+=1
        if stat:
            ends=lambda pt:min(((float(np.hypot(*(np.array(E[e][7][0 if k==0 else -1])*1e-6*K-pt))),len(AD[E[e][k]])) for e in es for k in(0,1)),default=(99,9))
            TS.append((i,c,o['k'],o['m'],((a+b)/2/K).tolist(),w,ends(a),ends(b),n,[int(x) for x in es],round(st_)))
            cu={names[E[e][2]-1] for e in es if E[e][2] and not E[e][6]&32 and E[e][4]>2}
            if cu:RS.append((w,any(same(q,n) for q in cu),bool(o['old']) and 'omsiz' not in o['old'] and any(same(q,ap(o['old'])) for q in cu),'omsiz' in o['old'] or not o['old'],sorted(cu)[:2],n,o['old'][:24],i,round(st_)))
        for e in es:
            x=E[e];cur=names[x[2]-1] if x[2] and not x[6]&32 else ''
            if cur:
                t=same(cur,n) or bool(o['old']) and same(cur,ap(o['old']));agree[w][1]+=1;agree[w][0]+=t
                if not t and len(ex)<25:ex.append((cur,n,o['old'][:25],i))
                if not(same(cur,ap(o['old'])) if o['old'] and 'omsiz' not in o['old'] else False):continue       # mavjud nomga tegmaymiz, faqat rasman qayta nomlangan bo'lsa
            if x[4]<=2 and L<LEN[e]*.8:continue
            PEND.append((e,i,w,-(da+db),L,n))
    low={i for i,z in BK.items() if z[1]>=25 and z[0]/z[1]-(z[2]/max(1,z[3]))<.25};log('past ishonch (taxminiy deb belgilanadi):',{i:[round(z[0]/z[1],2),round(z[2]/max(1,z[3]),2)] for i,z in BK.items() if i in low})
    for e,i,w,d,L,n in PEND:
        w=0 if i in low else w;q=(w,d,L)
        if e not in W or q>W[e][0]:W[e]=(q,n,w)
    log('natija',dict(S2),'nuqtadan yoʻlgacha median m',round(float(np.median(dist0)),1) if dist0 else None);log('maʼlum koʻchalarda moslik: aniq',agree[1],'taxminiy',agree[0])
    global MISS,HIT;HIT={(r[0],r[2],tuple(((r[3]+r[4])/2/K).round(5).tolist())) for r in REC};MISS=[(r[2],((r[3]+r[4])/2/K).round(5).tolist(),r[1]) for k,r in enumerate(REC) if k not in OKR and r[6]]
    if stat:
        global RSS,TSS;RSS=RS;TSS=TS
        A_=json.load(open('lex/list.json'));[log(i,TOT[i],'uzoq',FAR[i],CT[C.Counter(r[1] for r in REC if r[0]==i).most_common(1)[0][0]][0],'|',A_[i][0][:60]) for i in TOT]
    return {e:(n,w) for e,(q,n,w) in W.items()}
def kadastr(E,names,CLS,files,log=print):
    """telefonda kadastr portalidan olingan nomlar (kocha-nomlari.json): bo'lak o'rtasi -> eng yaqin qirra. Mavjud ishonchli nomga tegmaydi"""
    L={}
    for f in files:
        for r in json.load(open(f)).get('kadastr',[]):
            n,x,y=r[:3];w=r[3] if len(r)>3 else 0
            if isinstance(n,str) and 3<len(n)<60 and re.search('[A-Za-z]{2}',n) and 55<x<74 and 37<y<46:L[(round(x,5),round(y,5))]=(n.strip(),w)
    if not L:return {}
    ix=np.array([i for i,e in enumerate(E) if CLS[e[4]] not in('service','track','motorway') and len(e[7])>1]);G=np.array([shapely.linestrings(E[i][7]*1e-6*K) for i in ix],dtype=object);t=shapely.STRtree(G)
    P=list(L);q,d=t.query_nearest(shapely.points(np.array(P)*K),max_distance=6,return_distance=True,all_matches=False);O={};b=0
    for a,g in zip(*q):
        e=int(ix[g]);n,w=L[P[a]]
        if E[e][2] and not E[e][6]&32:b+=1;continue
        if e not in O or w>O[e][1]:O[e]=(n,w)
    log('kadastr yozuvi',len(L),'joylandi',len(O),'nomi bor edi',b);return O
if __name__=='__main__':
    import pickle,time
    t=time.time();lg=lambda *a:print(round(time.time()-t),*a,flush=True)
    E,ES,names,refs,nn,CLS=pickle.load(open('edges.pkl','rb'));O=official(E,names,CLS,nn,lg,True)
    print('nomlangan qirra',len(O),'aniq',sum(w for n,w in O.values()),'har xil nom',len({n for n,w in O.values()}));import random;random.seed(1);print(random.sample([n for n,w in O.values()],40))
