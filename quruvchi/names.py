import re
LAT=re.compile('[A-Za-z]');CYR=re.compile('[\u0400-\u04FF]');ARB=re.compile('[\u0600-\u06FF]')
TR=dict(zip('абвгдезийклмнопрстуфхъыэқғҳўж',['a','b','v','g','d','e','z','i','y','k','l','m','n','o','p','r','s','t','u','f','x',"'",'i','e','q',"g'",'h',"o'",'j']))
TR.update({'ё':'yo','ц':'ts','ч':'ch','ш':'sh','щ':'sh','ь':'','ю':'yu','я':'ya','ә':"a'",'ө':"o'",'ү':"u'",'ң':'n','і':'i','ҷ':'j','ӣ':'i','ӯ':"o'",'һ':'h','ұ':'u'})
RU=[(r'^улица\s+(.+)$',r"\1 ko'chasi"),(r'^ул\.?\s+(.+)$',r"\1 ko'chasi"),(r'^(.+)\s+улица$',r"\1 ko'chasi"),(r'^(.+)\s+(?:street|st\.?)$',r"\1 ko'chasi"),(r'^проспект\s+(.+)$',r"\1 shoh ko'chasi"),(r'^(.+)\s+проспект$',r"\1 shoh ko'chasi"),(r'^массив\s+(.+)$',r'\1 massivi'),(r'^(\d+)-й проезд\s+(.+)$',r"\2 \1-tor ko'chasi"),(r'^проезд\s+(.+)$',r"\1 o'tish yo'li"),(r'^переулок\s+(.+)$',r"\1 tor ko'chasi"),
 (r'(.+?)(?:ское|скее)\s+водохранилище$',r'\1 suv ombori'),(r'^(?:водохранилище|вдхр\.?)\s+(.+)$',r'\1 suv ombori'),(r'^(.+)\s+reservoir$',r'\1 suv ombori'),(r'^озеро\s+(.+)$',r"\1 ko'li"),(r'^(.+)\s+lake$',r"\1 ko'li"),(r'^lake\s+(.+)$',r"\1 ko'li"),(r'^(.+)\s+river$',r"\1 daryosi"),(r'^река\s+(.+)$',r'\1 daryosi'),(r'^перевал\s+(.+)$',r'\1 dovoni'),(r'^гора\s+(.+)$',r"\1 tog'i"),(r'^(.+)\s+road$',r"\1 yo'li"),
 (r'^канал\s+(.+)$',r'\1 kanali'),(r'^(.+)\s+canal$',r'\1 kanali'),(r'^мечеть\s+(.+)$',r'\1 masjidi'),(r'^(.+)\s+mosque$',r'\1 masjidi'),(r'^махалля\s+(.+)$',r'\1 mahallasi'),(r'^аптека$','Dorixona'),(r'^школа\s*№?\s*(\d+)$',r'\1-maktab'),(r'^school\s*(?:no\.?|№)?\s*(\d+)$',r'\1-maktab'),(r'^детский сад\s*№?\s*(\d+)$',r"\1-bog'cha"),(r'^(\d+)-й микрорайон$',r'\1-mikrorayon'),(r'^микрорайон\s+(.+)$',r'\1-mikrorayon')]
RU=[(re.compile(a,re.I),b) for a,b in RU]
def lat(s):
    o=''
    for i,c in enumerate(s):
        l=TR.get(c.lower())
        if c.lower()=='е' and (i==0 or not s[i-1].isalpha() or s[i-1].lower() in 'аеиоуэюяёўъь'):l='ye'
        if l is None:o+=c
        elif c.isupper():o+=l.upper() if len(l)>1 and ((i+1<len(s) and s[i+1].isupper()) or (i and s[i-1].isupper() and i+1==len(s))) else l[:1].upper()+l[1:]
        else:o+=l
    return o
GEN=[('Узбекистана',"O'zbekiston"),('Амира Темура','Amir Temur'),('Амира Тимура','Amir Temur'),('Алишера Навои','Alisher Navoiy'),('Мирзо Улугбека',"Mirzo Ulug'bek"),('Улугбека',"Ulug'bek"),('Независимости','Mustaqillik'),('Беруни','Beruniy'),('Бабура','Bobur'),('Ибн Сины','Ibn Sino'),('Ибн Сино','Ibn Sino'),('Навои','Navoiy'),('Шота Руставели','Shota Rustaveli'),('Дружбы народов',"Xalqlar do'stligi"),('Дружбы',"Do'stlik"),('Истикбол','Istiqbol'),('Мустакиллик','Mustaqillik'),('Навруз',"Navro'z"),('Ташкентская','Toshkent'),('Самаркандская','Samarqand'),('Бухарская','Buxoro')]
def fix(s):
    for a,b in GEN:s=s.replace(a,b)
    s=re.sub(r'\s+',' ',s).strip()
    for a,b in RU:
        if a.search(s):s=a.sub(b,s);break
    s=lat(s)
    s=re.sub("[`‘’ʻʼ´′]","'",s);s=re.sub("([oOgG])'",'\\1ʻ',s).replace("'",'ʼ')
    s=re.sub(r"ko[ʻʼ]?cha(?:si)?\b",lambda m:'koʻchasi' if m.group().endswith('si') else 'koʻcha',s,flags=0)
    s=s.replace('Janubuy','Janubiy').replace('kʼol','koʻl')
    s=re.sub('[“”«»"]','',s).strip(' ,;-')
    return s[:1].upper()+s[1:] if s else s
STR=[(r'\bTashkent\b','Toshkent'),(r'\bTermez\b','Termiz'),(r'\bSamarkand','Samarqand'),(r'\b(?:Bukhara|Buhara|Buxara)\b','Buxoro'),(r'\bFerg?h?ana\b','Fargʻona'),(r'\bAndijan\b','Andijon'),(r'\bKokand\b','Qoʻqon'),(r'\bNavoi\b','Navoiy'),(r'\bGulistan\b','Guliston'),(r'\bDjizak\b','Jizzax'),(r'\bUrgench\b','Urganch'),(r'\bMustakillik\b','Mustaqillik'),(r'\bUlugbek\b','Ulugʻbek'),(r'\bUzbekistan\b','Oʻzbekiston'),(r'\bXorezm\b','Xorazm'),(r'\bBuyuk Ipak Yuli\b','Buyuk Ipak Yoʻli'),
 (r'^(\d+)-?(?:ya|y|iy|oy)? (?:ulitsa|street) (.+)$',r'\2 \1-koʻchasi'),(r'^(?:ulitsa|ul\.) (.+)$',r'\1 koʻchasi'),(r'^(.+) (?:ulitsa|ul\.?|street|st\.)$',r'\1 koʻchasi'),(r'^(.+) avenue$',r'\1 shoh koʻchasi'),(r'\bshosse$','shossesi'),(r'^(.+) (\d+)-?y? proyezd$',r'\1 \2-oʻtish koʻchasi'),(r'^(.+) (\d+)-?y? tupik$',r'\1 \2-berk koʻchasi'),(r'^(\d+)-?y? (?:proyezd|pereulok) (.+)$',r'\2 \1-oʻtish koʻchasi'),(r'^(.+) tupik$',r'\1 berk koʻchasi'),(r'^(.+) proyezd$',r'\1 oʻtish koʻchasi')]
STR=[(re.compile(a,re.I if b[0]=='\\' or 'sh' in b[:3] else 0),b) for a,b in STR]
def strn(n):
    """ko'cha nomlaridagi ruscha/inglizcha shakllarni o'zbekchaga keltirish"""
    if not n:return n
    for a,b in STR:n=a.sub(b,n)
    return n
def pick(primary,common):
    """common: {til: nom}. O'zbek lotin > mahalliy lotin > o'zbek kirill > boshqa (transliteratsiya)"""
    c=common
    for k in('uz','uz-Latn','name:uz','uz_Latn'):
        v=c.get(k)
        if v and not CYR.search(v) and not ARB.search(v):return fix(v)
    if primary and LAT.search(primary) and not CYR.search(primary):return fix(primary)
    for k in('uz-Cyrl','uz'):
        if c.get(k):return fix(c[k])
    if primary and CYR.search(primary):
        # aralash "Lotin / Кирилл" bo'lsa lotinini olamiz
        for p in re.split(r'\s*[/(|]\s*',primary):
            if p and not CYR.search(p) and len(p)>2 and LAT.search(p):return fix(p.rstrip(') '))
        if re.search('[ўқғҳЎҚҒҲ]',primary):return fix(primary)
        if c.get('en') and re.search(r'(?:ск|ая|ий|ый|ое)\b|водохр|озеро|река',primary,re.I) and not c['en'].lower().startswith('the'):return fix(c['en'])
        return fix(primary)
    if primary and not ARB.search(primary) and re.search(r'\w',primary):return fix(primary)
    v=c.get('en');return fix(v) if v else None
def ov(n):
    if not n:return None
    c=dict(n['common'] or []);p=n['primary']
    if p and CYR.search(p):
        for r in n['rules'] or []:
            if r['value'] and not CYR.search(r['value']) and LAT.search(r['value']) and r['language'] in(None,'uz'):c.setdefault('uz-Latn',r['value'])
    return pick(p,c)
def osm(t):
    return pick(t.get('name'),{k[5:]:v for k,v in t.items() if k.startswith('name:')}) if t.get('name') or t.get('name:uz') else None
if __name__=='__main__':
    for x in['Ташлаксайское водохранилище','улица Узбекистана','Jarkul Lake','Janubuy-Surxon suv ombori','ЦУМ','Юнусобод тумани','Тюямуюнское водохранилище','аптека','проспект Амира Темура','Ўзбекистон кўчаси',"Navro'z ko`chasi",'Ерёмино','МЧЖ Барака']:print(x,'->',pick(x,{}))
