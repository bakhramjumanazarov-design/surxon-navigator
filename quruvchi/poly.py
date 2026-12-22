import json,shapely,sys
sys.path.insert(0,'..')
import pyarrow.parquet as pq
d=pq.read_table('../data/division_area.parquet').to_pylist()
u=shapely.unary_union([shapely.from_wkb(r['geometry']) for r in d if r['subtype']=='country' and r['country']=='UZ'])
print(u.bounds)
b=u.buffer(.12).simplify(.02)
p=max(b.geoms,key=lambda g:g.area) if b.geom_type!='Polygon' else b
json.dump(dict(type='Feature',properties={},geometry=shapely.geometry.mapping(b)),open('uz.geojson','w'))
print(b.geom_type,len(p.exterior.coords))
open('uz.wkb','wb').write(u.wkb)
