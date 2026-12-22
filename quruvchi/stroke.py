# Ko'cha chizig'i (stroke): to'g'ri davom etadigan bo'laklarni birlashtirib, manzil ovozlarini butun ko'cha bo'yicha jamlash
import numpy as np,shapely,collections as C
class Strokes:
    def __init__(s,GP,R):
        c,ix=shapely.get_coordinates(GP,return_index=True);n=len(GP);a=np.searchsorted(ix,np.arange(n));b=np.searchsorted(ix,np.arange(n),side='right')-1
        def h(p,q):v=c[q]-c[p];return np.degrees(np.arctan2(v[:,0],v[:,1]))
        s.h0=h(a,np.minimum(a+2,b));s.h1=h(b,np.maximum(b-2,a));s.R=R
    def build(s,ids,turn=28):
        ids=[int(i) for i in ids];S=C.defaultdict(list);par={i:i for i in ids}
        for i in ids:
            cn=s.R[i]['cn']
            if len(cn)<2:continue
            S[cn[0][0]].append((i,s.h0[i]));S[cn[-1][0]].append((i,s.h1[i]))
        def f(x):
            while par[x]!=x:par[x]=par[par[x]];x=par[x]
            return x
        for c,L in S.items():
            if len(L)<2:continue
            P=sorted((abs(180-abs((L[i][1]-L[j][1]+540)%360-180)),L[i][0],L[j][0]) for i in range(len(L)) for j in range(i) if L[i][0]!=L[j][0]);u=set()
            for d,i,j in P:
                if d>turn:break
                if i in u or j in u:continue
                u|={i,j};par[f(i)]=f(j)
        G=C.defaultdict(list)
        for i in ids:G[f(i)].append(i)
        return list(G.values())
