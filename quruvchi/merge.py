# OSM va Overture obyektlarini birlashtirish, takrorlarni olib tashlash
import pickle,re,collections as C,pyarrow.parquet as pq,shapely
from names import ov,fix
O=pickle.load(open('osm.pkl','rb'));P=O['P']
Z=dict(air=8,border=9,rail=11,metro=12,bus=12,hospital=12.5,uni=13,market=12.5,mall=13,stadium=13,museum=13,park=13,fun=13,zoo=12.5,dam=11.5,fuel=13.5,charge=14,hotel=14,police=14,gov=14,mosque=14,church=14,clinic=14.3,pharm=15,food=15,cafe=15,tea=15,fast=15,bar=15.5,shop=15.7,super=15,school=14.5,kinder=15,bank=14.7,atm=15.7,money=15.5,stop=16.3,office=16.3,bld=15.7,estate=15,plant=14.3,sport=14.7,pool=15,grave=14,park_car=15.7,wc=16,water=16,theatre=13.7,cinema=13.7,lib=14.5,sight=14,view=14,embassy=14.5,fire=14.7,post=15,taxi=15.5,toll=14,auto=15,wash=15.5,dent=15.5,spring=13.5,fall=13,cave=13,peak=99)
Z['pass']=99
M={}
def m(c,s):
    for x in s.split():M[x]=c
m('food','restaurant food_and_drink bbq pizza_restaurant casual_eatery');m('cafe','cafe coffee_shop bakery dessert_shop ice_cream_shop');m('fast','fast_food_restaurant');m('bar','bar pub nightclub');m('hotel','hotel lodging hostel resort guest_house bed_and_breakfast');m('hospital','hospital');m('clinic','clinic medical_service doctor health_care healthcare');m('pharm','pharmacy drugstore');m('dent','dental_clinic dentist')
m('bank','bank_or_credit_union');m('pharm','pharmacy_and_drug_store');m('clinic','outpatient_care_facility diagnostics_imaging_or_lab_service');m('office','personal_or_beauty_service wellness_service b2b_service technical_service rental_service travel_and_transportation');m('shop','flowers_and_gifts_store personal_care_and_beauty_store sporting_goods_store');m('stadium','stadium_arena');m('school','educational_service')
m('school','school elementary_school middle_school high_school specialty_school language_school education tutoring_center place_of_learning');m('kinder','preschool kindergarten child_care');m('uni','university college_university college');m('bank','bank financial_service credit_union');m('atm','atm');m('gov','government_office community_and_government public_service town_hall courthouse');m('embassy','embassy');m('police','police_station law_enforcement');m('post','post_office');m('mosque','muslim_place_of_worship mosque');m('church','christian_place_of_worship');m('museum','museum');m('theatre','theatre performing_arts_venue music_venue event_or_party_service');m('cinema','movie_theater');m('sight','historic_site monument attraction landmark cultural_center');m('park','park');m('fun','amusement_park water_park');m('stadium','stadium');m('sport','gym fitness_center sports_and_recreation sport_or_fitness_facility');m('fuel','gas_station fuel');m('charge','ev_charging_station');m('auto','auto_repair vehicle_service auto_parts_store auto_dealer vehicle_dealer automotive_service tire_shop');m('wash','car_wash');m('air','airport');m('super','supermarket grocery_store food_and_beverage_store');m('mall','shopping_mall department_store market');m('shop','shopping store specialty_store retail clothing_store fashion_and_apparel_store hardware_home_and_garden_store electronics_store furniture_store books_music_and_video_store second_hand_store beauty_supply_store');m('office','corporate_or_business_office services_and_business professional_service media_service travel_service real_estate_service home_service beauty_salon hair_salon manufacturer')
fold=lambda s:re.sub('[^a-z0-9]','',s.lower().replace('x','h'))
G=C.defaultdict(list);out=[]
def dup(x,y,c,n):
    f=fold(n);gx,gy=int(x*300),int(y*400)
    for i in range(-1,2):
        for j in range(-1,2):
            for q in G[(gx+i,gy+j)]:
                d=((q[0]-x)*84000)**2+((q[1]-y)*111000)**2
                g=q[7]
                if d<250**2 and (g==f or (len(f)>5 and len(g)>5 and (f in g or g in f))) and (c==q[2] or d<120**2):return q
                if c==q[2] and c in('fuel','atm','metro','rail','market','hospital','air') and d<40**2 and c!='atm':return q
def put(x,y,c,n,s,t,h,a,ar,src):
    if n.isupper() and len(n)>9 and ' ' in n:n=re.sub(r'[^\W\d_]{4,}',lambda m:m.group()[0]+m.group()[1:].lower(),n)
    n=n[:70];q=dup(x,y,c,n)
    if q:
        for k,v in((4,s),(5,t),(6,h),(8,a)):
            if v and not q[k]:q[k]=v
        return
    z=Z.get(c,15.5)-(1.2 if ar>250000 else .6 if ar>60000 else 0) if c not in('peak','pass') else 99
    r=[x,y,c,n,s,t,h,fold(n),a,z,src];out.append(r);G[(int(x*300),int(y*400))].append(r)
# kattalari oldin
for p in sorted(P,key=lambda p:-p[8]):put(p[0],p[1],p[2],p[3],p[4],p[5],p[6],p[7],p[8],'osm')
n0=len(out);UZ=shapely.from_wkb(open('uz.wkb','rb').read());shapely.prepare(UZ)
r=pq.read_table('ov_place.parquet').to_pylist();cc=C.Counter();pt=[shapely.from_wkb(a['geometry']) for a in r]
for q in pt:cc[(round(q.x,4),round(q.y,4))]+=1
miss=C.Counter()
for a,q in zip(r,pt):
    if a['operating_status'] in('permanently_closed','closed') or cc[(round(q.x,4),round(q.y,4))]>=4 or a['confidence']<(.62 if a['phones'] or a['websites'] else .75):continue
    c=M.get(a['basic_category'])
    if not c:
        miss[a['basic_category']]+=1
        h=(a['taxonomy'] or {}).get('hierarchy') or ['']
        c={'food_and_drink':'food','shopping':'shop','health_care':'clinic','education':'school','lodging':'hotel','cultural_and_historic':'sight','arts_and_entertainment':'theatre','sports_and_recreation':'sport','services_and_business':'office','community_and_government':'gov'}.get(h[0])
        if not c:continue
    n=ov(a['names'])
    if not n or len(n)<2 or re.search(r'https?:|www\.|\.uz$|\.com$|@|_|#',n,re.I) or len(n)>60:continue
    ad=(a['addresses'] or [{}])[0].get('freeform') or '';ad=fix(ad) if 5<len(ad)<60 and re.search(r'\d',ad) else ''
    put(round(q.x,6),round(q.y,6),c,n,'',(a['phones'] or [''])[0],'',ad,0,'ov')
print('OSM',n0,'+ Overture',len(out)-n0,miss.most_common(25));print(C.Counter(p[2] for p in out).most_common())
pickle.dump([p[:7]+[p[8],p[10],p[9]] for p in out],open('poi.pkl','wb'))
