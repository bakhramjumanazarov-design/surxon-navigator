# Rasmiy qaror ilovalaridan (mahalla, ko'cha, uylar soni) ajratish: PDF jadval, HTML jadval, docx/xlsx (zip) yoki oddiy matn
import pdfplumber,re,sys,json,os,html,zipfile,io,logging
logging.disable(50)
AP=str.maketrans({'‘':"'",'’':"'",'`':"'",'ʻ':"'",'ʼ':"'",'´':"'",'ʹ':"'",'“':'"','”':'"','«':'"','»':'"','„':'"','\xa0':' ','–':'-','—':'-','\xad':''})
CYR=dict(zip('абвгдеёжзийклмнопрстуфхцчшъьэюяўқғҳы',"a b v g d e yo j z i y k l m n o p r s t u f x s ch sh ' _ e yu ya o' q g' h i".split()))
def lat(s):
    if not re.search('[а-яўқғҳё]',s,re.I):return s
    o=[]
    for i,c in enumerate(s):
        l=c.lower()
        if l in CYR:
            r=CYR[l].replace('_','');
            if l=='е' and (i==0 or not s[i-1].isalpha() or s[i-1].lower() in 'аеёиоуэюяўъь'):r='ye'
            if c!=l:r=r[:1].upper()+r[1:]
            o.append(r)
        else:o.append(c)
    return ''.join(o)
nz=lambda s:re.sub(r'\s+',' ',lat((s or '').translate(AP).replace('-\n','').replace('\n',' '))).strip()
KO=r"(?:(?:berk|tor|shoh|shox|katta|kichik)[ -]*)*k[o0u]['ó]?\s?ch(?:a|asi|asidagi|asining|adagi|alari|ada|asida|\.)(?![a-z'])|k[óo]she(?:si|sindegi|lerin?|leri)?|(?:tor|berk|shoh)k[o']+cha(?:si)?|guzari|yo'li|prospekti|mavzesi|daxasi|massivi"
STOP=re.compile(r"^(?:va|hamda|xudud|hudud|barcha|qolgan|joylashgan|mahalla|maxalla|mfy|uy|uylar|xonadon|maktab|nomi|biriktirilgan|raqami|jami|izoh|t/r|\W*|\d+)$",re.I)
def clean(n):
    n=re.sub(r'^[\s\d]*[\.\)]+\s*','',n);n=re.sub(r"^\s*(?:\d+\s+)(?=[A-Z])",'',n)
    n=re.sub(r'^.*?(?:mfy|мфй|mahallasi?|maxallasi?|qishlog\'i|qishlogi|hududidagi|xududidagi|hududi|uylar|xonadonlar|gacha|uygacha|dan iborat)\W+','',n,flags=re.I)
    n=re.sub(r"(?<=[a-z'])(?=[A-Z])",' ',n) if re.search(r"[a-z'][A-Z]",n) else n
    n=re.sub(r"(?<=[a-z'])(?=\d)|(?<=\d)(?=[A-Z])",' ',n)
    n=re.sub(r'\s+',' ',n).strip(' ,;:.-"()*_');n=re.sub(r"^(?:\d+\s+(?=[A-Z])|(?:h|x)ududidagi\s+|joylashgan\s+|va\s+)",'',n);n=re.sub(r"\s*(?:O'?\s*)+BO$",'',n);return re.sub(r"\s+(?:l|k|q)[o']+'?chasi?$",'',n)
def streets(c,plain):
    """yacheykadan ko'cha nomlari; plain=True: ustun sarlavhasi 'ko'cha' bo'lgani uchun so'zsiz nom ham ko'cha"""
    c=nz(c);O=[];pos=0
    for m in re.finditer(KO,c,re.I):
        a=re.split(r"[,;:]|\d+\s*[\.\)]|\.\s+(?=[A-Z])",c[pos:m.start()])[-1];pre=c[pos:m.start()]
        a=pre[-70:] if len(a.strip())<2 else a;n=clean(a);w=m.group().lower()
        k='tor' if re.search('tor',w) else 'berk' if re.search('berk',w) else 'shoh' if re.search('sho[hx]',w) else 'yo\'li' if w.startswith("yo'") else ''
        t=c[m.end():m.end()+60];h=re.match(r"\W*(\d+)(?:\.\d+)?\s*(?:-|dan)\s*(\d+)",t);u=int(h.group(2)) if h else 0
        if n and not STOP.match(n) and 2<len(n)<46 and re.search('[A-Za-z]{2}',n):O.append((n,k,min(u,999)))
        pos=m.end()
    if not O and plain:
        for x in re.split(r"[,;\n]|\d+\s*[\.\)]\s*",c):
            x=clean(x)
            if x and not STOP.match(x) and 2<len(x)<40 and re.search('[A-Za-z]{3}',x) and not re.search(r"tuman|maktab|qaror|hokim|shahar |viloyat|mfy|mahalla",x,re.I):O.append((x,'',0))
    return O
def mah(c):
    c=nz(c);o=[]
    for m in re.finditer(r'"?([A-Z][^",;\d]{2,38}?)"?\s*(?:MFY|M\.F\.Y|mfy|Mfy|MPJ|MPJi|mahallasi|maxallasi|mahalla\b|maxalla\b|máhálle)',c):
        n=clean(m.group(1)).split('"')[-1].strip()
        if len(n)>2 and not re.search(r'tuman|maktab|hokim',n,re.I):o.append(n)
    return o
def rows_pdf(p):
    with pdfplumber.open(p) as d:
        for pg in d.pages:
            for t in pg.extract_tables({'text_x_tolerance':1.6}):yield from t
            pg.close()
def rows_html(s):
    s=re.sub(r'<(script|style)[\s\S]*?</\1>',' ',s)
    for tr in re.findall(r'<tr[\s\S]*?</tr>',s,re.I):
        c=[re.sub(r'<[^>]+>',' ',html.unescape(x)) for x in re.findall(r'<t[dh][^>]*>([\s\S]*?)</t[dh]>',tr,re.I)]
        if len(c)>1:yield c
def rows_docx(b):
    x=zipfile.ZipFile(io.BytesIO(b)).read('word/document.xml').decode('utf8','replace')
    for tr in re.findall(r'<w:tr[ >][\s\S]*?</w:tr>',x):
        yield [html.unescape(' '.join(''.join(re.findall(r'<w:t[^>]*>([^<]*)</w:t>',q)) for q in re.findall(r'<w:p[ >][\s\S]*?</w:p>',c))) for c in re.findall(r'<w:tc>[\s\S]*?</w:tc>|<w:tc [\s\S]*?</w:tc>',tr)]
def parse(rows):
    H=None;M=None;S=0;O=[]
    for r in rows:
        c=[nz(x) for x in r];low=[x.lower() for x in c]
        h={}
        for i,x in enumerate(low):
            if len(x)<95 and not re.search(r'\d{2}',x):
                if re.search(r"k[o']+cha|kóshe",x) and not re.search(r"\d\.",x):h.setdefault('k',i)
                if re.search(r"ma[hx]alla|mfy|máhálle|hudud",x):h.setdefault('m',i)
        gen=lambda x:len(re.sub(r"biriktir\w*|mikro\w*|hudud\w*|xudud\w*|mfy\w*|ma[hx]alla\w*|k[o']+cha\w*|kóshe\w*|nom\w*|uy\w*|raqam\w*|bo'yicha|joylash\w*|aholi\w*|yashash|punkt\w*|maktab\w*|muassas\w*|umum\w*|ta'lim\w*|fuqaro\w*|yig'in\w*|\bva\b|\bga\b|ro'yxat\w*|tuman\w*|shahar\w*|xonadon\w*|manzil\w*|\W|\d|_",'',x))<=4
        if 'k' in h and gen(low[h['k']]) and sum(bool(x) for x in c)>=2 and ('m' not in h or gen(low[h['m']]) or h['m']==h['k']):H=h;continue
        kc=H['k'] if H and H['k']<len(c) else None
        for x in c[:4]:
            q=re.search(r"(?:^|\D)(\d{1,3})\s*-?\s*(?:son|sonli|sоnli)?\s*-?\s*(?:umum|maktab|o'rta|IDUM|DIUM|ixtisos|sh\.|tayanch)",x,re.I)
            if q and len(x)<120:S=int(q.group(1));break
        for i,x in enumerate(c):
            if not x:continue
            m=mah(x)
            if m and (i!=kc or len(m)==1):M=m[-1] if len(m)==1 else M if i==kc else m[0]
            elif H and i==H.get('m') and i!=kc and re.search('[A-Za-z]{3}',x) and len(x)<45 and not re.search('maktab',x,re.I):M=clean(re.sub(r'"','',x)) or M
            # yacheyka ichida bir nechta mahalla bo'lsa, qismlarga bo'lamiz
            if i==kc or re.search(KO,x,re.I):
                parts=re.split(r'(?=(?:"[^"]{3,40}"|\b[A-Z][A-Za-z\' -]{2,30})\s*(?:MFY|mahallasi|maxallasi))',x) if len(m)>1 else [x]
                for q in parts:
                    mm=mah(q);cm=mm[0] if len(parts)>1 and mm else M
                    if len(parts)>1 and mm:M=mm[0]
                    for n,k,u in streets(q,i==kc):O.append((cm,n,k,u,S))
    f=next((o[0] for o in O if o[0]),None)
    return [(o[0] or f,)+o[1:] for o in O]
TY=re.compile(r"^(?:(berk|tor|shoh|shox)\s*)?ko'?cha(?:si|lar)?$",re.I)
NOTE=re.compile(r"nomsiz|mavjud|tasdiq|qaror|izoh|nomlan|taklif|asos|yangi\s*$|^\W*$|^\d+[\.\)]?$|metr|uzunlig",re.I)
def parse_nom(rows):
    """nom berish jadvallari: tur | mahalla | eski nom | yangi nom"""
    O=[];M=None
    for r in rows:
        c=[nz(x) for x in r];t=next((TY.match(x) for x in c if TY.match(x)),None)
        for x in c:
            m=mah(x) if len(x)<90 else []
            if m:M=m[0]
        if not t:continue
        N=[clean(re.sub(r"\s*(?:(?:tor|berk|shoh)\s*)?ko'?cha(?:si)?$",'',x,flags=re.I)) for x in c if x and not TY.match(x) and not mah(x) and not NOTE.search(x) and 2<len(x)<42 and re.search('[A-Za-z]{3}',x)]
        N=[n for n in N if n and not STOP.match(n) and not re.search(r"tuman|viloyat|shahr|mfy|mahalla",n,re.I)]
        if N:O.append((M,N[-1],{'berk':'berk','tor':'tor','shoh':'shoh','shox':'shoh'}.get((t.group(1) or '').lower(),''),0,0))
    return O
def prose(t):
    """jadvalsiz: matndan ketma-ket"""
    t=nz(t);O=[];M=None
    for q in re.split(r'(?=(?:"[^"]{3,40}"|\b[A-Z][A-Za-z\' -]{2,30})\s*(?:MFY|mahallasi|maxallasi))',t):
        m=mah(q[:80]);M=m[0] if m else M
        if M:O+=[(M,n,k,u) for n,k,u in streets(q,False)]
    return O
def doc(i):
    O=[]
    if os.path.exists(f'pdf/{i}.pdf'):
        try:
            Q=list(rows_pdf(f'pdf/{i}.pdf'));O=parse(Q);N=parse_nom(Q);O=O+N if len(N)>2 else O
        except Exception as e:print(i,'pdf',e)
        if len(O)<30 and os.path.exists(f'txt/{i}.txt'):
            P=prose(open(f'txt/{i}.txt').read());O=P if len(P)>len(O)*1.5 else O
    if os.path.exists(f'html/{i}.html'):
        s=open(f'html/{i}.html',errors='replace').read();O=O or parse(rows_html(s));import glob
        for z in glob.glob(f'zip/{i}_*'):
            try:
                b=open(z,'rb').read()
                if b[:4]==b'%PDF':Q=list(rows_pdf(z));O+=parse(Q)+parse_nom(Q);continue
                Z=zipfile.ZipFile(io.BytesIO(b));N=Z.namelist()
                if 'word/document.xml' in N:O+=parse(rows_docx(b));continue
                for n in N:
                    y=Z.read(n)
                    if n.lower().endswith('.docx'):O+=parse(rows_docx(y))
                    elif n.lower().endswith('.pdf'):open('/tmp/_%s.pdf'%i,'wb').write(y);Q=list(rows_pdf('/tmp/_%s.pdf'%i));O+=parse(Q)+parse_nom(Q)
                    else:print(i,'boshqa',n,len(y))
            except Exception as e:print(i,z,e)
    return O
if __name__=='__main__':
    for i in sys.argv[1:]:
        O=doc(i);print('==',i,len(O),len({o[:2] for o in O}),'mahalla',len({o[0] for o in O}));print(O[:7],O[len(O)//2:len(O)//2+5])
