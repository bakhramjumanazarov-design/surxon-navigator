# Yakuniy yig'ish: ma'lumot fayllari, viloyat paketlari, paket.json
import pickle,json,gzip,shapely,pyarrow.parquet as pq,re,os,sys,hashlib,collections as C,mercantile,shutil,numpy as np
from names import ov
from pmtiles.reader import Reader,MmapSource,all_tiles
from pmtiles.writer import Writer
from pmtiles.tile import zxy_to_tileid,TileType,Compression
D='out/d';os.makedirs(D,exist_ok=True)
d=pq.read_table('ov_division_area.parquet').to_pylist();W=shapely.from_wkb
NOM={'UZ-QA':'Qashqadaryo','UZ-SU':'Surxondaryo','UZ-BU':'Buxoro','UZ-XO':'Xorazm','UZ-NW':'Navoiy','UZ-SI':'Sirdaryo','UZ-JI':'Jizzax','UZ-SA':'Samarqand','UZ-QR':'Qoraqalpogʻiston','UZ-FA':'Fargʻona','UZ-AN':'Andijon','UZ-TK':'Toshkent shahri','UZ-TO':'Toshkent viloyati','UZ-NG':'Namangan'}
RG={r['region']:W(r['geometry']) for r in d if r['country']=='UZ' and r['subtype']=='region'}
CT=[(re.sub(' Tumani$',' tumani',ov(r['names'])),r['region'],W(r['geometry'])) for r in d if r['country']=='UZ' and r['subtype']=='county']
CT=[(re.sub(r' hokimiyati$','',n),k,g) for n,k,g in CT]
# viloyat bor-u, tumani belgilanmagan joylar uchun viloyat o'zi
for k,g in RG.items():
    u=shapely.unary_union([c[2] for c in CT if c[1]==k]);r=g.difference(u.buffer(1e-4))
    if r.area>.002:0 and print('tumansiz hudud',k,round(r.area,3));CT.append((NOM[k]+' shahri',k,r))
ct=shapely.STRtree([c[2] for c in CT])
def ci(P):
    o=np.full(len(P),-1);q=ct.query(shapely.points(P),predicate='within')
    o[q[0]]=q[1];return o.tolist()
