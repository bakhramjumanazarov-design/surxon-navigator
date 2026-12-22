# Nom berish qarorlari: tur | boshi | oxiri | mahalla | amaldagi nom | yangi nom | xulosa  ->  aniq koordinatali ko'chalar
import re,json,os,glob,sys,zipfile,io,html
from multiprocessing import Pool
from prs import nz,rows_html,rows_docx,rows_pdf
DMS=re.compile(r"(\d{2})\s*[°ºo˚]\s*(\d{1,2})\s*['´`]\s*(\d{1,2}(?:\s*[.,]\s*\d+)?)\s*(?:\"|''|')?\s*([NESWСВ])?")
DEC=re.compile(r"(?<![\d.,])(3[7-9]|4[0-5]|5[5-9]|6\d|7[0-3])\s*[.,]\s*(\d{3,})")
def vals(s):
    o=[int(a)+int(b)/60+float(re.sub(r'\s','',c).replace(',','.'))/3600 for a,b,c,_ in DMS.findall(s)]
    return o or [float(a+'.'+b) for a,b in DEC.findall(s)]
def pts(v):
    """ketma-ket qiymatlardan (lon,lat) juftlar"""
    o=[];i=0
    while i+1<len(v):
        a,b=v[i],v[i+1]
        if 37<=a<=45.7 and 55.9<=b<=73.3:o.append((b,a));i+=2
        elif 37<=b<=45.7 and 55.9<=a<=73.3:o.append((a,b));i+=2
        else:i+=1
    return o
TYPE=re.compile(r"^\W*\d*\s*(?:(tor|berk|shoh|shox|боши\w*)\s*(?:\d\s*)?)?\d*\s*(ko'?cha\w*|guzar\w*|xiyobon\w*|maydon\w*|yo'l\w*|mavze\w*|dahasi|kóshe\w*)\W*\d*$",re.I)
def rows(i):
    if os.path.exists(f'pdf/{i}.pdf'):yield from rows_pdf(f'pdf/{i}.pdf')
    if os.path.exists(f'html/{i}.html'):yield from rows_html(open(f'html/{i}.html',errors='replace').read())
    for z in glob.glob(f'zip/{i}_*'):
        b=open(z,'rb').read()
        if b[:4]==b'%PDF':yield from rows_pdf(z);continue
        try:Z=zipfile.ZipFile(io.BytesIO(b))
        except Exception:continue
        if 'word/document.xml' in Z.namelist():yield from rows_docx(b);continue
        for n in Z.namelist():
            y=Z.read(n)
            if n.lower().endswith('.docx'):yield from rows_docx(y)
            elif n.lower().endswith('.pdf'):p=f'/tmp/k{os.getpid()}.pdf';open(p,'wb').write(y);yield from rows_pdf(p)
def doc(i):
    H=None;B=[]
    for r in rows(i):
        c=[nz(x) for x in r]
        if len(c)<4:continue
        s=' '.join(c).lower()
        if 'nomi' in s and re.search('turi|joylashuv|amaldagi',s) and not DEC.search(s) and '°' not in s:
            h={}
            for k,x in enumerate(c):
                l=re.sub(r'\s','',x.lower())
                if 'amaldagi' in l or 'eskinom' in l:h.setdefault('old',k)
                elif re.search("taklif|yanginom|berilganno",l) and 'xarita' not in l:h.setdefault('new',k)
                elif 'ekspert' in l or ('xulosa' in l and 'xarita' not in l):h.setdefault('exp',k)
                elif re.search("bog'lanish|mahalla|mfy",l):h.setdefault('mah',k)
                elif 'turi' in l:h.setdefault('typ',k)
            if 'new' in h:H=h
            continue
        if B and not re.match(r'^\d+\s*\.?$',c[0]) and len(c)==len(B[-1][1]) and not any(TYPE.match(x) for x in c[:3]):   # sahifa bo'linishi: davomi
            B[-1]=(B[-1][0],[(a+' '+b).strip() for a,b in zip(B[-1][1],c)]);continue
        if any(TYPE.match(x) for x in c[:4]):B.append((H,c))
    O=[]
    for H,c in B:
        t=next((TYPE.match(x) for x in c[:4] if TYPE.match(x)),None);V=[]
        for x in c:V+=vals(x)
        P=pts(V)
        g=lambda k:c[H[k]] if H and k in H and H[k]<len(c) else ''
        new=g('new')
        if not H:
            ci=[k for k,x in enumerate(c) if vals(x)];R=[x for x in c[(max(ci)+1 if ci else 3):] if x];new=R[2] if len(R)>2 else ''
        k=(t.group(1) or '').lower();k={'shox':'shoh'}.get(k,k)
        O.append(dict(k=k,g=t.group(2).lower(),p=[[round(a,6),round(b,6)] for a,b in P[:2]],n=len(P),m=g('mah'),old=g('old'),new=new,exp=g('exp')[:120]))
    return O
def job(i):
    try:return i,doc(i),''
    except Exception as e:return i,[],repr(e)
if __name__=='__main__':
    F='koord.json';D=json.load(open(F)) if os.path.exists(F) else {}
    L=sys.argv[1:]
    if not L:
        CO=re.compile(r'\d{2}\s*[°º˚]\s*\d{1,2}|(?<!\d)(?:3[7-9]|4[0-5]|5[6-9]|6\d|7[0-3])[.,]\d{4,}')
        for f in glob.glob('txt/*.txt'):
            i=os.path.basename(f)[:-4]
            if i not in D and len(CO.findall(open(f).read()))>=20:L.append(i)
        for z in glob.glob('zip/*'):
            i=os.path.basename(z).split('_')[0]
            if i not in D and i not in L and re.search("[Kk]oʻcha|geografik|nomla",json.load(open('list.json')).get(i,[''])[0]):L.append(i)
    print(len(L),flush=True)
    with Pool(4) as p:
        for n,(i,o,e) in enumerate(p.imap_unordered(job,sorted(L,key=lambda i:-os.path.getsize(f'pdf/{i}.pdf') if os.path.exists(f'pdf/{i}.pdf') else 0))):
            D[i]=o;json.dump(D,open(F,'w'),ensure_ascii=False);print(n,i,len(o),sum(x['n']>=2 for x in o),e,flush=True)
    print('TUGADI')
