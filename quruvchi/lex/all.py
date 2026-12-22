import json,re,os,sys,collections as C
from multiprocessing import Pool
from prs import *
A=json.load(open('list.json'));pr=lambda i:0 if re.search('ikrohudud|mikroaymaq|biriktir',A[i][0]) else 1 if re.search('[Kk]oʻcha',A[i][0]) else 2
def head(i):
    t=''
    if os.path.exists(f'txt/{i}.txt'):t=open(f'txt/{i}.txt').read(2500)
    elif os.path.exists(f'html/{i}.html'):
        s=open(f'html/{i}.html',errors='replace').read();t=re.sub(r'<[^>]+>','\n',re.sub(r'<(script|style)[\s\S]*?</\1>',' ',s));k=t.upper().find('HOKIM');t=t[max(0,k-3000):k+3000]
    return nz(t)
D=re.compile(r"([A-Z][A-Za-z']+(?:[ -][A-Z][A-Za-z']+)?)\s+(tuman|TUMAN|shahar|SHAHAR|shahr|SHAHR|rayon|RAYON|qala|QALA)",re.U)
def dist(i):
    c=C.Counter()
    for t,w in((nz(A[i][0]),3),(head(i),1)):
        for m in D.finditer(t):
            n=m.group(1).strip().title().replace("'S","'s");n=re.sub(r"'(\w)",lambda q:"'"+q.group(1).lower(),n)
            if re.search('Hokim|Kengash|Deputat|Vazir|Respub|Mazkur|Ushbu|Bo\'yicha',n):continue
            k='s' if m.group(2).lower()[0] in 'sq' and m.group(2).lower()!='r' else 't';c[(n.split(' ')[-1] if n.split(' ')[0] in('Viloyati','Xalq','Mazkur','Translate') else n,k)]+=w
    return c.most_common(2)
def job(i):
    try:return i,dist(i),doc(i)
    except Exception as e:return i,str(e),[]
if __name__=='__main__':
    L=[i for i in A if pr(i)<=int(sys.argv[1]) and (os.path.exists(f'pdf/{i}.pdf') or os.path.exists(f'html/{i}.html'))]
    if os.path.exists('all.json'):R=json.load(open('all.json'))
    else:R={}
    L=[i for i in L if i not in R]
    with Pool(4) as p:
        for n,(i,d,o) in enumerate(p.imap_unordered(job,L)):
            R[i]=[d,o]
            if n%25==0:print(n,len(L),flush=True);json.dump(R,open('all.json','w'),ensure_ascii=False)
    json.dump(R,open('all.json','w'),ensure_ascii=False);print('TUGADI',len(R))
