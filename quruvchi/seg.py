# Segmentlarni ixcham ko'rinishga o'tkazish (xotira tejash)
import pyarrow.parquet as pq,pickle,re,sys
from names import ov
CI={}
def cid(c):
    i=CI.get(c)
    if i is None:i=CI[c]=len(CI)
    return i
def refs(a):return [x['ref'] for x in a['routes'] or [] if x['ref']]
out=[]
for b in pq.ParquetFile('ov_segment.parquet').iter_batches(40000,columns=['id','names','subtype','class','subclass','connectors','road_surface','road_flags','level_rules','access_restrictions','speed_limits','prohibited_transitions','routes','sources']):
    for a in b.to_pylist():
        w=None
        for s in a['sources']:
            if s['record_id'] and s['record_id'][0]=='w':w=int(s['record_id'][1:].split('@')[0]);break
        n=a['names'];pr=[tuple(x['between']) for x in (n or {}).get('rules') or [] if x['value']==n.get('primary') and x['between']] if n else []
        F=frozenset(v for f in a['road_flags'] or [] for v in f['values'])
        sf=frozenset(s['value'] for s in a['road_surface'] or [])
        cn={}
        for x in a['connectors']:cn[cid(x['connector_id'])]=x['at']
        sp=[(s['max_speed']['value'],s['between']) for s in a['speed_limits'] or [] if s['max_speed'] and not s['when']]
        tr=[(cid(t['sequence'][0]['connector_id']),t['sequence'][0]['segment_id'],t['final_heading'],t['when'] or {}) for t in a['prohibited_transitions'] or [] if len(t['sequence'] or [])==1]
        out.append((a['id'] if tr or True else None,sys.intern(a['subtype']),sys.intern(a['class'] or 'unknown'),sys.intern(a['subclass'] or ''),w,ov(n) if n else None,pr or None,sorted(cn.items(),key=lambda x:x[1]),F or None,sf or None,a['access_restrictions'] or None,sp or None,tr or None,refs(a) or None))
pickle.dump((out,len(CI)),open('seg.pkl','wb'),protocol=5);print(len(out),len(CI))
