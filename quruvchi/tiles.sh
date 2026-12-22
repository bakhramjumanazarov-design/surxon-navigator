L=""; for l in water landuse land nature border divs signals infra wlabel house roads stn poi; do L="$L -L $l:g_$l.geojsonl"; done
tippecanoe -q -f -P -o uz.pmtiles -Z5 -z14 --no-tile-size-limit --no-feature-limit -r1 --simplification=5 --drop-smallest-as-needed -t . $L 2>&1 | tail -3; ls -la uz.pmtiles
