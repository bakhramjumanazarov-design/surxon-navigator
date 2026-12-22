import pyarrow.parquet as pq,shapely
d=pq.read_table('data/division_area.parquet').to_pylist()
W=shapely.from_wkb
REG=shapely.unary_union([W(r['geometry']) for r in d if r['subtype']=='region' and r['region']=='UZ-SU' and r['class']=='land'])
UZ=shapely.unary_union([W(r['geometry']) for r in d if r['subtype']=='country' and r['country']=='UZ'])
BUF=REG.buffer(0.06).simplify(0.003)
