# Telefondan kelgan nomlarni o'qish: OZNAV3 matni (bo'laklari ketma-ket) yoki eski JSON -> kadastr/<nom>.json (v2)
import sys,re,base64,gzip,json,os
def oqi(t):
    t=t.strip()
    if 'OZNAV3:' in t:
        b=re.sub(r'[^A-Za-z0-9+/=]','',t.split('OZNAV3:',1)[1].split(':OXIR')[0]);j=json.loads(gzip.decompress(base64.b64decode(b)))
        L=[[n,v[i]/1e5,v[i+1]/1e5,v[i+2]] for n,v in j['k'].items() for i in range(0,len(v),3)]
        return dict(v=2,sana=j.get('sana'),men=j.get('men',[]),kadastr=L,hisobot=j.get('h'))
    return json.loads(t[t.index('{'):])
if __name__=='__main__':
    D=oqi(''.join(open(f,encoding='utf8').read() for f in sys.argv[2:]));os.makedirs('kadastr',exist_ok=True)
    json.dump(D,open(f'kadastr/{sys.argv[1]}.json','w'),ensure_ascii=False);print('nom',len({r[0] for r in D['kadastr']}),'boʻlak',len(D['kadastr']),'siz qoʻygan',len(D['men']));print(json.dumps(D.get('hisobot'),ensure_ascii=False)[:1500])
