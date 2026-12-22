import json,shapely,pyarrow.parquet as pq,re
from common import *
from shapely.geometry import mapping
shapely.prepare(BUF)
LAT=re.compile('[A-Za-z]');CYR=re.compile('[\u0400-\u04FF]')
TR=dict(zip('абвгдезийклмнопрстуфхъыэқғҳўж',['a','b','v','g','d','e','z','i','y','k','l','m','n','o','p','r','s','t','u','f','x',"'",'i','e','q',"g'",'h',"o'",'j']));TR.update({'ё':'yo','ц':'ts','ч':'ch','ш':'sh','щ':'sh','ь':'','ю':'yu','я':'ya'})
def lat(s):
    s=re.sub(r'\bулица\s+(.+)',r"\1 ko'chasi",s,flags=re.I);o=''
    for i,c in enumerate(s):
        l=TR.get(c.lower())
        if c.lower()=='е' and (i==0 or not s[i-1].isalpha() or s[i-1].lower() in 'аеиоуэюяёў'):l='ye'
        o+=c if l is None else (l.capitalize() if c.isupper() else l)
    return o
def fix(s):
    s=lat(s)
    s=re.sub("[`‘’ʻʼ´′]","'",s).strip();s=re.sub("([oOgG])'",'\\1ʻ',s);s=s.replace("'",'ʼ');return re.sub(r'\s+',' ',s.replace('“','').replace('”',''))
def name(n):
    if not n:return None
    c=dict(n['common'] or []);p=n['primary']
    for k in('uz','uz-Latn'):
        if k in c and not CYR.search(c[k]):return fix(c[k])
    if p and CYR.search(p):
        for r in n['rules'] or []:
            if r['value'] and not CYR.search(r['value']) and LAT.search(r['value']) and r['language'] in(None,'uz'):return fix(r['value'])
    if p and re.search('[\u0600-\u06FF]',p): p=c.get('en')
    return fix(p) if p else None
def rd(k):
    t=pq.read_table(f'data/{k}.parquet');g=shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False))
    m=shapely.intersects(BUF,g);r=t.drop(['geometry']).filter(m).to_pylist();return r,g[m]
def w(n,it):
    k=0
    with open(f'data/{n}.geojsonl','w') as f:
        for g,p in it:
            f.write(json.dumps(dict(type='Feature',geometry=mapping(g),properties={a:b for a,b in p.items() if b is not None}))+'\n');k+=1
    print(n,k,flush=True)
if __name__=='__main__':
    MZ=dict(motorway=5,trunk=5,primary=7,secondary=9,tertiary=10,unclassified=11,residential=12,living_street=12,service=13,standard_gauge=8,track=12)
    def seg():
        r,g=rd('segment')
        for a,q in zip(r,g):
            c=a['class'] or 'unknown';
            if a['subtype']=='water':continue
            ref=next((x['ref'] for x in a['routes'] or [] if x['ref'] and re.match('^(M|A|R|4R)',x['ref']) and not x['ref'].startswith('AH')),None)
            br=int(any('is_bridge' in (f['values'] or []) for f in a['road_flags'] or []))
            c='rail' if a['subtype']=='rail' else c
            yield q,dict(c=c,n=name(a['names']),r=ref,b=br or None,l=int(a['subclass']=='link') or None)
    # per-feature minzoom via tippecanoe ext
    def segz():
        for q,p in seg():yield q,p
    with open('data/roads.geojsonl','w') as f:
        k=0
        for q,p in seg():
            z=8 if p['c']=='rail' else MZ.get(p['c'],13)
            f.write(json.dumps(dict(type='Feature',tippecanoe=dict(minzoom=z),geometry=mapping(q),properties={a:b for a,b in p.items() if b is not None}))+'\n');k+=1
        print('roads',k)
    r,g=rd('water');w('water',((q,dict(c=a['class'],n=name(a['names']))) for a,q in zip(r,g) if q.geom_type!='Point'))
    r,g=rd('land_use');w('landuse',((q,dict(c={'agriculture':'farm','horticulture':'orchard'}.get(a['subtype'],a['subtype']),k=a['class'])) for a,q in zip(r,g) if 'Polygon' in q.geom_type))
    r2,g2=rd('land');w('land',((q,dict(c=a['subtype'])) for a,q in zip(r2,g2) if 'Polygon' in q.geom_type and a['subtype'] in('forest','wetland','glacier','grass','shrub','sand','rock')))
    w('peak',((q,dict(n=name(a['names']),e=a['elevation'])) for a,q in zip(r2,g2) if q.geom_type=='Point' and a['class']=='peak' and a['names']))
    t=[(REG,dict(k='region'))]+[(W(a['geometry']),dict(k='county')) for a in d if a['subtype']=='county' and a['region']=='UZ-SU']
    w('border',((x.boundary,p) for x,p in t))
    pr=dict(city=3,town=8,village=10,hamlet=12);P=[]
    P0,gp=rd('division')
    w('divs',((q,dict(n=name(a['names']),k=a['class'] or a['subtype'],pop=a['population'])) for a,q in zip(P0,gp) if a['subtype'] in('locality','neighborhood') and a['country']!='AF'))
    POI=[]
    a0,g0=rd('place')
    for a,q in zip(a0,g0):
        if a['confidence']>=.45 and a['operating_status']!='permanently_closed':POI.append((q,name(a['names']),a['basic_category'] or 'place',(a['taxonomy'] or {}).get('hierarchy') or []))
    for a,q in zip(r,g):
        if a['names'] and a['subtype'] in('education','medical','religious','recreation','park','entertainment','developed','protected') :POI.append((q.representative_point(),name(a['names']),a['class'],[a['subtype']]))
    a1,g1=rd('infrastructure')
    for a,q in zip(a1,g1):
        if a['class'] in('railway_station','railway_halt','bus_station','border_control','airport','international_airport','charging_station','atm','dam','bus_stop','fuel') and (a['names'] or a['class'] in('charging_station','atm','border_control')):POI.append((q.representative_point(),name(a['names']) or {'charging_station':'Elektr quvvatlash','atm':'Bankomat','border_control':'Chegara posti'}[a['class']],a['class'],[a['subtype']]))
    import collections;print(collections.Counter((p[2],p[3][0] if p[3] else None) for p in POI).most_common(70))
    TS=[(q.representative_point(),) for a,q in zip(a1,g1) if a['class']=='traffic_signals'];w('signals',((q[0],{}) for q in TS))
    import pickle;pickle.dump([p for p in POI if p[1]],open('data/poi.pkl','wb'))
    b,gb=rd('building')
    for a,q in zip(b,gb):
        if a['names']:POI.append((q.representative_point(),name(a['names']),a['class'] or 'building',['b']))
    pickle.dump([p for p in POI if p[1]],open('data/poi.pkl','wb'));print('poi',len(POI),[p[1] for p in POI[-30:]])
    w('building',((q,dict(h=round(a['height'] or (a['num_floors'] or 0)*3.2) or None)) for a,q in zip(b,gb)))
