# OSM + Overture'dan barcha nomli va foydali obyektlar
import osmium,json,re,pickle,collections as C,math,shapely,sys,pyarrow.parquet as pq
from names import osm,ov,fix
UZ=shapely.from_wkb(open('uz.wkb','rb').read());shapely.prepare(UZ)
A={}  # (kalit,qiymat) -> tur
def m(c,*kv):
    for x in kv:A[tuple(x.split('='))]=c
m('fuel','amenity=fuel');m('charge','amenity=charging_station');m('auto','shop=car_repair','shop=tyres','shop=car_parts','shop=car','craft=car_repair');m('wash','amenity=car_wash')
m('hospital','amenity=hospital','healthcare=hospital','landuse=hospital');m('clinic','amenity=clinic','amenity=doctors','healthcare=clinic','healthcare=doctor','healthcare=laboratory','healthcare=centre');m('pharm','amenity=pharmacy','healthcare=pharmacy','shop=chemist');m('dent','amenity=dentist','healthcare=dentist')
m('bank','amenity=bank');m('atm','amenity=atm','amenity=payment_terminal');m('money','amenity=bureau_de_change')
m('food','amenity=restaurant','amenity=food_court');m('cafe','amenity=cafe','amenity=ice_cream','amenity=teahouse','shop=coffee');m('fast','amenity=fast_food');m('bar','amenity=bar','amenity=pub','amenity=nightclub')
m('hotel','tourism=hotel','tourism=guest_house','tourism=hostel','tourism=motel','tourism=apartment','tourism=chalet','leisure=resort','tourism=camp_site')
m('market','amenity=marketplace','landuse=retail');m('mall','shop=mall','shop=department_store','shop=wholesale');m('super','shop=supermarket');m('shop','shop=*','landuse=commercial')
m('school','amenity=school','landuse=education','amenity=language_school','amenity=music_school','amenity=driving_school','amenity=training');m('kinder','amenity=kindergarten','amenity=childcare');m('uni','amenity=university','amenity=college','amenity=research_institute')
m('mosque','amenity=place_of_worship');m('police','amenity=police');m('fire','amenity=fire_station');m('post','amenity=post_office','amenity=post_depot')
m('gov','amenity=townhall','amenity=courthouse','office=government','amenity=public_building','office=administrative','amenity=community_centre','amenity=social_facility','amenity=prison');m('embassy','amenity=embassy','office=diplomatic')
m('bus','amenity=bus_station');m('stop','highway=bus_stop','railway=tram_stop');m('taxi','amenity=taxi');m('metro','railway=subway_entrance');m('rail','railway=station','railway=halt');m('air','aeroway=aerodrome','aeroway=terminal');m('border','barrier=border_control');m('toll','barrier=toll_booth')
m('museum','tourism=museum','tourism=gallery');m('theatre','amenity=theatre','amenity=arts_centre','amenity=events_venue');m('cinema','amenity=cinema');m('lib','amenity=library')
m('sight','tourism=attraction','historic=*','tourism=artwork','tourism=information','man_made=tower','man_made=minaret');m('view','tourism=viewpoint');m('zoo','tourism=zoo','tourism=aquarium');m('fun','tourism=theme_park','leisure=water_park','leisure=amusement_arcade')
m('park','leisure=park','leisure=garden','leisure=nature_reserve','boundary=protected_area','boundary=national_park');m('stadium','leisure=stadium');m('sport','leisure=sports_centre','leisure=fitness_centre','leisure=pitch','leisure=sports_hall','leisure=track');m('pool','leisure=swimming_pool')
m('grave','amenity=grave_yard','landuse=cemetery');m('park_car','amenity=parking');m('wc','amenity=toilets');m('water','amenity=drinking_water')
m('plant','man_made=works','landuse=industrial','power=plant','industrial=*','building=industrial','landuse=quarry','landuse=farmyard','man_made=water_works');m('dam','waterway=dam','man_made=dam')
m('peak','natural=peak','natural=volcano');m('spring','natural=spring','natural=hot_spring');m('fall','waterway=waterfall');m('cave','natural=cave_entrance');m('pass','natural=saddle','mountain_pass=yes')
m('office','office=*','craft=*');m('estate','landuse=residential','residential=*')
KEYS=['aeroway','railway','amenity','healthcare','shop','tourism','leisure','historic','office','craft','barrier','natural','waterway','man_made','power','mountain_pass','boundary','landuse','industrial','highway','residential']
SKIPH={'yes','no'};SKIPSHOP={'vacant','no'}
NONAME={'fuel':'Yoqilgʻi shoxobchasi','charge':'Elektr quvvatlash','atm':'Bankomat','pharm':'Dorixona','wc':'Hojatxona','park_car':'Avtoturargoh','hospital':'Shifoxona','bus':'Avtostansiya','police':'Ichki ishlar boʻlimi','wash':'Avtomoyka','auto':'Avtoservis','mosque':'Masjid','border':'Chegara posti','school':'Maktab','kinder':'Bogʻcha','post':'Pochta','fire':'Oʻt oʻchirish boʻlimi','market':'Bozor','toll':'Toʻlov punkti','spring':'Buloq','clinic':'Klinika','bank':'Bank','food':'Restoran','cafe':'Kafe','fast':'Tez ovqat','water':'Ichimlik suvi','view':'Manzarali joy','money':'Valyuta ayirboshlash','super':'Supermarket','stop':'Bekat','dam':'Toʻgʻon','cave':'Gʻor','fall':'Sharshara'}
def cat(t):
    for k in KEYS:
        v=t.get(k)
        if not v:continue
        if k=='shop' and v in SKIPSHOP or k in('historic','man_made') and v=='no':continue
        c=A.get((k,v)) or (A.get((k,'*')) if k!='shop' or v not in SKIPSHOP else None)
        if c:
            if c=='mosque' and t.get('religion') not in(None,'muslim'):c='church'
            if c=='rail' and (t.get('station')=='subway' or t.get('subway')=='yes'):c='metro'
            if c in('cafe','food') and re.search('choyxona|чойхона|чайхана',(t.get('name') or ''),re.I):c='tea'
            return c
def main():
    P=[];ADR=[];CAM=[];SIG=[];BUMP=[];RX=[];REL=[];WT={};seenw=set()
    def add(x,y,t,area):
        if t.get('disused')=='yes' or t.get('abandoned')=='yes':return
        c=cat(t);n=osm(t)
        if not c and n and ('building' in t):c='bld'
        if not c:return
        if c in('stop','sight','office','estate','plant','sport','pool','park','grave','shop','bar','taxi','lib','gov','hotel','museum','theatre','pass','peak','uni','stadium','mall','metro','rail','air','dent','church','bld','zoo','fun','cinema','embassy') and not n:return
        if c=='plant' and not n:return
        if not n:
            n=NONAME.get(c)
            if c=='spring' or not n:
                return
        s=[]
        if c=='fuel':
            for k,l in(('fuel:cng','Metan'),('fuel:lpg','Propan'),('fuel:diesel','Dizel'),('fuel:octane_80','AI-80'),('fuel:octane_91','AI-91'),('fuel:octane_92','AI-92'),('fuel:octane_95','AI-95'),('fuel:octane_98','AI-98'),('fuel:octane_100','AI-100')):
                if t.get(k)=='yes':s.append(l)
        if c in('peak','pass') and t.get('ele'):s.append(re.sub(r'\..*','',t['ele'])+' m')
        if c=='atm' and (t.get('operator') or t.get('network')):n='Bankomat '+fix(t.get('operator') or t['network'])
        if t.get('operator') and c in('fuel','charge') and n==NONAME[c]:n=fix(t['operator'])
        if t.get('brand') and c in('fuel','charge') and n==NONAME[c]:n=fix(t['brand'])
        ad=' '.join(filter(None,[fix(t['addr:street']) if t.get('addr:street') else None,t.get('addr:housenumber')]))
        P.append([round(x,6),round(y,6),c,n,', '.join(s),(t.get('phone') or t.get('contact:phone') or '').split(';')[0][:24],(t.get('opening_hours') or '')[:60],ad,area])
    for o in osmium.FileProcessor('uz.osm.pbf').with_locations().with_areas().with_filter(osmium.filter.EmptyTagFilter()):
        t=dict(o.tags)
        if o.is_node():
            x,y=o.lon,o.lat;h=t.get('highway')
            if h=='speed_camera':CAM.append((x,y,t,str(o.timestamp)[:10],o.id))
            elif h=='traffic_signals':SIG.append((x,y))
            elif t.get('traffic_calming') in('bump','hump','table','yes','cushion','rumble_strip'):BUMP.append((x,y))
            elif t.get('railway')=='level_crossing':RX.append((x,y))
            area=0
        elif o.is_way():
            if o.id and ('highway' in t or 'railway' in t):
                k={a:t[a] for a in('name','name:uz','name:ru','ref','maxspeed','surface','lanes','toll','old_name','alt_name','loc_name','official_name','name:en','smoothness','junction') if a in t}
                if k and 'highway' in t:WT[o.id]=k
                if t.get('area')!='yes':continue
            if o.is_closed():continue
            L=[(n.location.lon,n.location.lat) for n in o.nodes if n.location.valid()]
            if not L:continue
            x,y=L[len(L)//2];area=0
        elif o.is_area():
            try:R=max(o.outer_rings(),key=len)
            except ValueError:continue
            L=[(n.lon,n.lat) for n in R]
            if len(L)<4:continue
            X=[p[0] for p in L];Y=[p[1] for p in L]
            try:g=shapely.Polygon(L);q=g.centroid if g.is_valid and g.contains(g.centroid) else g.buffer(0).representative_point();x,y=q.x,q.y;area=round(abs(g.area)*111000*85000)
            except Exception:x=sum(X)/len(X);y=sum(Y)/len(Y);area=0
        else:
            if t.get('type')=='enforcement':REL.append((t,[(r.type,r.ref,r.role) for r in o.members]))
            continue
        if t.get('addr:street') or t.get('addr:place'):ADR.append((x,y,t.get('addr:street') or t['addr:place'],t.get('addr:housenumber')))
        add(x,y,t,area)
    return dict(P=P,ADR=ADR,CAM=CAM,SIG=SIG,BUMP=BUMP,RX=RX,REL=REL,WT=WT)
if __name__=='__main__':
    D=main();pickle.dump(D,open('osm.pkl','wb'))
    print({k:len(v) for k,v in D.items()});print(C.Counter(p[2] for p in D['P']).most_common())
    print(D['CAM'][:5],D['REL'][:3])
