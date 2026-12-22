import pickle,gzip,json,re,collections as C
F=pickle.load(open('rasmiy2.pkl','rb'));O=[]
suf=re.compile(r' koʻchasi$')
for c,v in sorted(F.items()):
    for m,p,L in v:
        s=sorted({suf.sub('',n) for n,u,_ in L if len(suf.sub('',n))>1})
        O.append([c,m,p[0] if p else 0,p[1] if p else 0,s])
b=json.dumps(O,ensure_ascii=False,separators=(',',':')).encode();open('out/d/baza.rasmiy.bin','wb').write(gzip.compress(b,9,mtime=0))
print(len(O),sum(len(o[4]) for o in O),len(b),len(gzip.compress(b,9)))
