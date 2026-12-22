import os,json
from pmtiles.writer import write
from pmtiles.tile import zxy_to_tileid,TileType,Compression
L=[]
for z in os.listdir('data/sat'):
    for x in os.listdir(f'data/sat/{z}'):
        for y in os.listdir(f'data/sat/{z}/{x}'):L.append((zxy_to_tileid(int(z),int(x),int(y[:-5])),f'data/sat/{z}/{x}/{y}'))
L.sort()
with write('web/data/sat.pmtiles') as w:
    for i,p in L:w.write_tile(i,open(p,'rb').read())
    w.finalize(dict(tile_type=TileType.WEBP,tile_compression=Compression.NONE,min_zoom=7,max_zoom=13,min_lon_e7=665000000,min_lat_e7=371000000,max_lon_e7=685000000,max_lat_e7=391000000,center_zoom=9,center_lon_e7=674000000,center_lat_e7=380000000),{'attribution':'Contains modified Copernicus Sentinel data 2026'})
print(len(L),os.path.getsize('web/data/sat.pmtiles')/1e6)
