import json,os,subprocess,re,html,time,sys
from concurrent.futures import ThreadPoolExecutor
A=json.load(open('list.json'));pr=lambda i:0 if re.search('ikrohudud|mikroaymaq|biriktir',A[i][0]) else 1 if re.search('[Kk]oʻcha',A[i][0]) else 2
def cu(u,o):
    if os.path.exists(o) and os.path.getsize(o)>500:return True
    for k in range(3):
        if subprocess.run(['curl','-s','-f','-m','80','-A','Mozilla/5.0 (compatible; street-names)','-o',o,'https://lex.uz'+u]).returncode==0:return True
        time.sleep(1+2*k)
    return False
def one(i):
    if i[0]!='-':
        ok=cu(f'/pdffile/{i}',f'pdf/{i}.pdf')
        if ok and open(f'pdf/{i}.pdf','rb').read(4)==b'%PDF':
            if not os.path.exists(f'txt/{i}.txt'):subprocess.run(['pdftotext','-layout',f'pdf/{i}.pdf',f'txt/{i}.txt'])
            return 'pdf'
    if not cu(f'/uz/docs/{i}',f'html/{i}.html'):return 'xato'
    s=open(f'html/{i}.html',errors='replace').read();F=sorted(set(re.findall(r'href="(/uz/files/[^"]+)"',s)));n=0
    for f in F[:6]:n+=cu(f,f'zip/{i}_'+os.path.basename(f))
    return f'html+{min(n,3)}'
import collections as C
c=C.Counter();t=time.time();L=[i for i in sorted(A,key=pr) if pr(i)<=int(sys.argv[1])];print(len(L),flush=True)
with ThreadPoolExecutor(3) as p:
    for n,r in enumerate(p.map(one,L)):
        c[r]+=1
        if n%20==0:print(n,round(time.time()-t),dict(c),flush=True)
print('TUGADI',dict(c),flush=True)
