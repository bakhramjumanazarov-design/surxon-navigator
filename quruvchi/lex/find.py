import subprocess,re,html,json,sys,time,urllib.parse as U,urllib.request as RQ
from concurrent.futures import ThreadPoolExecutor
def get(u,data=None):
    for k in range(4):
        try:
            r=RQ.Request(u,data=U.urlencode(data).encode() if data else None,headers={'User-Agent':'Mozilla/5.0 (compatible; street-names)'});return RQ.urlopen(r,timeout=60).read().decode('utf8','replace')
        except Exception as e:err=e;time.sleep(2+2*k)
    print('xato',u[:90],err,flush=True);return ''
def parse(s):
    o={}
    for m in re.finditer(r'href="/uz/docs/(-?\d+)(?:\?query=[^"]*)?(?:#sr-\d+)?"[^>]*>([\s\S]{0,1200}?)</a>',s):
        t=re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',m.group(2)))).strip()
        if len(t)>12:o.setdefault(m.group(1),t)
    return o
def hid(s):return {n:html.unescape(v) for n,v in re.findall(r'<input type="hidden" name="([^"]+)"[^>]*?value="([^"]*)"',s)}
def crawl(q,key='query'):
    u=f'https://lex.uz/uz/search/loc?{key}={U.quote(q)}&lang=4';s=get(u);R=parse(s);n=1;first=len(R)
    while n<60:
        nx=re.search(r"__doPostBack\(&#39;(ucFoundActsControl\$LinkButton1)&#39;",s)
        if not nx:break
        d=hid(s);d.update(__EVENTTARGET=nx.group(1),__EVENTARGUMENT='');s2=get(u,d);p=parse(s2);new=[k for k in p if k not in R]
        if not new:break
        R.update(p);s=s2;n+=1;time.sleep(.3)
    print(q,'| sahifa',n,'hujjat',len(R),flush=True);return R
if __name__=='__main__':
    Q=[('mikrohudud','query'),('mikrohudud','searchtitle'),('umumtaʼlim muassasalariga biriktirilgan hududlar','query'),('koʻchalarga nom berish','searchtitle'),('koʻcha nomi','searchtitle'),('geografik obyektlarga nom','searchtitle'),('koʻchalarni nomlash','searchtitle'),('qayta nomlash','searchtitle'),('koʻchalar roʻyxati','searchtitle')]
    A={}
    with ThreadPoolExecutor(3) as p:
        for (q,k),r in zip(Q,p.map(lambda a:crawl(*a),Q)):
            for i,t in r.items():A.setdefault(i,[t,[]])[1].append(q)
    json.dump(A,open('list.json','w'),ensure_ascii=False);print('jami',len(A))
