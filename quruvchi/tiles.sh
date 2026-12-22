cd data
sed 's/"type": "Feature",/"type": "Feature", "tippecanoe": {"minzoom": 14},/' building.geojsonl > b14.geojsonl
python3 - <<'P'
import json
z=dict(city=11,place=13)
with open('p.geojsonl','w') as f:
    for l in open('poi.geojsonl'):
        d=json.loads(l);d['tippecanoe']=dict(minzoom=11 if d['properties']['c'] in('hospital','railway_station','airport','border_control','bus_station','university') else 13);f.write(json.dumps(d)+'\n')
P
L=""; for l in water landuse land peak border divs signals roads building:b14 poi:p; do n=${l%%:*}; f=${l##*:}; L="$L -L $n:$f.geojsonl"; done
tippecanoe -q -f -P -o ../web/data/map.pmtiles -Z5 -z14 --no-tile-size-limit --no-feature-limit -r1 --simplification=4 $L; ls -la ../web/data
