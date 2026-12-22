// Xarita ko'rinishi: kunduzgi, tungi va sun'iy yo'ldosh
function mapStyle({ night, sat, online, data }) {
  const P = night
    ? { bg: '#1b2026', farm: '#1e2520', orch: '#1d2a21', res: '#242a31', forest: '#1b2c22', park: '#1d3125', edu: '#2a2b38', med: '#38292d', ind: '#2a2930', water: '#17344a', wl: '#1f4a68', bld: '#2f363f', bldl: '#3a424c', tx: '#d5dbe1', th: '#14181d', wt: '#6fa8cc', maj: '#c08a2a', mc: '#5c4315', pri: '#9a7a3c', sec: '#6f6a52', min: '#434c57', cas: '#12161a', rail: '#59636e', brd: '#a58bd0', poi: '#a9b6c2' }
    : { bg: '#f3f1ea', farm: '#e9eed6', orch: '#dbe9c4', res: '#ebe7df', forest: '#c5dfb3', park: '#bfe3b0', edu: '#e6e3f2', med: '#f8dfe0', ind: '#e4e0e2', water: '#9fd0ec', wl: '#86c1e4', bld: '#dcd5c9', bldl: '#c6bdae', tx: '#26323b', th: '#ffffff', wt: '#2a6d97', maj: '#ffc04a', mc: '#d18f1d', pri: '#ffd980', sec: '#fff0ae', min: '#ffffff', cas: '#c9c2b4', rail: '#8b8f94', brd: '#8a63c4', poi: '#5a6671' };
  const R = ['system-ui'], B = ['Sans Bold'];
  const cls = (...c) => ['in', ['get', 'c'], ['literal', c]];
  const w = (...s) => ['interpolate', ['exponential', 1.5], ['zoom'], ...s];
  const txt = sat ? '#ffffff' : P.tx, halo = sat ? 'rgba(0,0,0,.8)' : P.th;
  const L = [{ id: 'bg', type: 'background', paint: { 'background-color': sat ? '#26302a' : P.bg } }];
  const v = (id, type, sl, filter, paint, layout = {}, x = {}) => L.push({ id, type, source: 'm', 'source-layer': sl, ...(filter ? { filter } : {}), paint, layout, ...x });
  if (sat) {
    L.push({ id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 100 } });
    if (online) L.push({ id: 'hd', type: 'raster', source: 'hd', minzoom: 9, paint: { 'raster-fade-duration': 150 } });
  } else {
    v('land', 'fill', 'land', null, { 'fill-color': ['match', ['get', 'c'], 'forest', P.forest, 'glacier', night ? '#33404a' : '#eef6fa', 'wetland', P.orch, 'grass', P.orch, 'shrub', P.orch, P.bg] });
    v('landuse', 'fill', 'landuse', null, { 'fill-color': ['match', ['get', 'c'], 'farm', P.farm, 'orchard', P.orch, 'residential', P.res, 'park', P.park, 'recreation', P.park, 'managed', P.park, 'education', P.edu, 'medical', P.med, ['developed', 'construction'], P.ind, 'cemetery', P.orch, 'rgba(0,0,0,0)'] });
    v('water', 'fill', 'water', ['==', ['geometry-type'], 'Polygon'], { 'fill-color': P.water });
    v('wl', 'line', 'water', ['all', ['==', ['geometry-type'], 'LineString'], ['any', cls('river', 'canal'), ['>=', ['zoom'], 12]]], { 'line-color': P.wl, 'line-width': w(8, ['match', ['get', 'c'], 'river', .8, 'canal', .5, .2], 16, ['match', ['get', 'c'], 'river', 9, 'canal', 6, 2]) });
    v('bld', 'fill', 'building', null, { 'fill-color': P.bld, 'fill-outline-color': P.bldl, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.6, 1] }, {}, { minzoom: 14 });
    v('bld3', 'fill-extrusion', 'building', ['has', 'h'], { 'fill-extrusion-color': P.bld, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': .8 }, {}, { minzoom: 15 });
  }
  const line = { 'line-cap': 'round', 'line-join': 'round' }, so = sat ? .8 : 1;
  const W = {
    mini: w(12, .5, 14, 1.6, 16, 6, 18, 18, 20, 60), mid: w(10, .6, 13, 2.4, 16, 9, 18, 26, 20, 80),
    sec: w(8, .6, 12, 2.6, 16, 12, 18, 32, 20, 96), maj: w(5, 1, 9, 2.4, 13, 5, 16, 15, 18, 38, 20, 110)
  };
  const G = [['track', ['track'], W.mini, P.cas, .5], ['mini', ['residential', 'living_street', 'service', 'pedestrian', 'unknown'], W.mini, P.min], ['mid', ['tertiary', 'unclassified'], W.mid, P.min], ['sec', ['secondary'], W.sec, P.sec], ['pri', ['primary'], W.maj, P.pri], ['maj', ['trunk', 'motorway'], W.maj, P.maj]];
  const wide = (x, k) => x.map((a, i) => i > 3 && i % 2 === 0 ? a + k : a);
  if (!sat) for (const [id, c, wd] of G) if (id !== 'track') v('c-' + id, 'line', 'roads', cls(...c), { 'line-color': id === 'maj' || id === 'pri' ? P.mc : P.cas, 'line-width': wide(wd, 1.6) }, line, { minzoom: id === 'mini' ? 13 : 5 });
  v('foot', 'line', 'roads', cls('footway', 'path', 'steps', 'bridleway'), { 'line-color': P.rail, 'line-width': 1.2, 'line-dasharray': [2, 2], 'line-opacity': so }, {}, { minzoom: 15 });
  for (const [id, c, wd, col] of G) v('r-' + id, 'line', 'roads', cls(...c), { 'line-color': sat && (id === 'mini' || id === 'mid') ? '#fff' : col, 'line-width': wd, 'line-opacity': sat ? ['interpolate', ['linear'], ['zoom'], 14, id === 'mini' ? .35 : id === 'mid' ? .5 : .75, 16.5, .16] : 1, ...(id === 'track' ? { 'line-dasharray': [2, 1.5] } : {}) }, id === 'track' ? {} : line);
  v('rail', 'line', 'roads', cls('rail'), { 'line-color': P.rail, 'line-width': w(8, .8, 16, 3) });
  v('rail2', 'line', 'roads', cls('rail'), { 'line-color': night ? '#1b2026' : '#fff', 'line-width': w(12, .8, 16, 1.8), 'line-dasharray': [5, 5] }, {}, { minzoom: 12 });
  v('brd', 'line', 'border', ['==', ['get', 'k'], 'county'], { 'line-color': P.brd, 'line-width': 1.2, 'line-dasharray': [4, 3], 'line-opacity': .6 });
  v('brd2', 'line', 'border', ['==', ['get', 'k'], 'region'], { 'line-color': P.brd, 'line-width': w(6, 1.6, 14, 4), 'line-opacity': .8 });
  L.push({ id: 'acc', type: 'fill', source: 'acc', paint: { 'fill-color': '#2f7de1', 'fill-opacity': .13 } });
  L.push({ id: 'rt-c', type: 'line', source: 'route', layout: line, paint: { 'line-color': '#0f3f8c', 'line-width': w(8, 5, 14, 9, 17, 18, 19, 40) } });
  L.push({ id: 'rt', type: 'line', source: 'route', layout: line, paint: { 'line-color': '#3d8bff', 'line-width': w(8, 3, 14, 6, 17, 13, 19, 32) } });
  // yozuvlar
  const T = (f, size, x = {}) => ({ 'text-field': f, 'text-font': R, 'text-size': size, 'text-max-width': 8, ...x });
  const pt = (c = txt) => ({ 'text-color': c, 'text-halo-color': halo, 'text-halo-width': 1.6 });
  v('n-water', 'symbol', 'water', ['all', ['has', 'n'], ['==', ['geometry-type'], 'LineString']], pt(sat ? '#bfe6ff' : P.wt), T(['get', 'n'], 13, { 'symbol-placement': 'line', 'symbol-spacing': 500 }), { minzoom: 11 });
  v('n-peak', 'symbol', 'peak', null, pt(), T(['concat', '▲\n', ['get', 'n'], ['case', ['has', 'e'], ['concat', '\n', ['to-string', ['get', 'e']], ' m'], '']], 12), { minzoom: 10 });
  v('sig', 'circle', 'signals', null, { 'circle-radius': w(14, 2.5, 18, 6), 'circle-color': '#e0453a', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 }, {}, { minzoom: 14 });
  v('poi', 'circle', 'poi', null, { 'circle-radius': w(12, 2.5, 17, 5), 'circle-color': ['match', ['get', 'c'], ['hospital', 'clinic', 'medical_service'], '#d8433a', ['school', 'kindergarten', 'university', 'college', 'college_university'], '#7a63c9', ['railway_station', 'railway_halt', 'bus_station', 'airport'], '#2b72c4', ['charging_station', 'fuel', 'gas_station'], '#1e8f5a', '#c77a22'], 'circle-stroke-color': halo, 'circle-stroke-width': 1.2 }, {}, { minzoom: 12 });
  v('n-poi', 'symbol', 'poi', null, pt(sat ? '#fff' : P.poi), T(['get', 'n'], 12, { 'text-anchor': 'top', 'text-offset': [0, .6] }), { minzoom: 14 });
  v('n-road', 'symbol', 'roads', ['all', ['has', 'n'], ['!=', ['get', 'c'], 'rail']], pt(), T(['get', 'n'], w(12, 11.5, 16, 14, 19, 20), { 'symbol-placement': 'line', 'symbol-spacing': 350, 'text-max-angle': 35 }), { minzoom: 12 });
  v('n-ref', 'symbol', 'roads', ['has', 'r'], { 'text-color': '#fff', 'text-halo-color': '#1d7a46', 'text-halo-width': 4 }, T(['get', 'r'], 12, { 'text-font': B, 'symbol-placement': 'line', 'symbol-spacing': 450, 'text-rotation-alignment': 'viewport', 'text-pitch-alignment': 'viewport' }), { minzoom: 7 });
  L.push({ id: 'n-my', type: 'symbol', source: 'my', layout: T(['get', 'n'], 14, { 'text-font': B, 'symbol-placement': 'line', 'symbol-spacing': 250 }), paint: pt(sat ? '#ffe9a8' : '#1f6f54') });
  L.push({ id: 'cams', type: 'circle', source: 'cams', minzoom: 9, paint: { 'circle-radius': w(9, 4, 15, 12), 'circle-color': ['match', ['get', 'k'], 'xavf', '#e07b1f', 'post', '#2a5d9c', '#d8342b'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 } });
  L.push({ id: 'n-cams', type: 'symbol', source: 'cams', minzoom: 12, layout: T(['get', 't'], 11, { 'text-font': B, 'text-allow-overlap': true }), paint: { 'text-color': '#fff' } });
  const kind = (...k) => ['in', ['get', 'k'], ['literal', k]];
  v('n-ham', 'symbol', 'divs', kind('hamlet', 'neighborhood'), pt(), T(['get', 'n'], 13), { minzoom: 12 });
  v('n-vil', 'symbol', 'divs', kind('village'), pt(), T(['get', 'n'], w(10, 12, 15, 17)), { minzoom: 10 });
  v('n-town', 'symbol', 'divs', kind('town'), pt(), T(['get', 'n'], w(8, 13, 14, 20), { 'text-font': B }), { minzoom: 7.5 });
  v('n-city', 'symbol', 'divs', kind('city'), pt(), T(['get', 'n'], w(6, 15, 13, 26), { 'text-font': B }));
  const gj = d => ({ type: 'geojson', data: d || { type: 'FeatureCollection', features: [] } });
  return {
    version: 8, layers: L,
    sources: {
      m: { type: 'vector', url: 'pmtiles://map', attribution: '© OpenStreetMap, Overture Maps' },
      ...(sat ? { sat: { type: 'raster', url: 'pmtiles://sat', tileSize: 256, attribution: 'Copernicus Sentinel-2, 2026-yil oktabr' } } : {}),
      ...(sat && online ? { hd: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false'], tileSize: devicePixelRatio > 1.5 ? 128 : 256, maxzoom: 18, attribution: 'Esri, Maxar, Earthstar Geographics' } } : {}),
      my: gj(data.my), cams: gj(data.cams), acc: gj(data.acc), route: gj(data.route)
    }
  };
}
