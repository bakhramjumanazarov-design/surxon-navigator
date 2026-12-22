// Xarita ko'rinishi: kunduzgi, tungi va sun'iy yo'ldosh
function mapStyle({ night, sat, online, relief, data }) {
  const P = night
    ? { bg: '#1b2026', farm: '#1e2520', orch: '#1d2a21', res: '#242a31', forest: '#1b2c22', park: '#1d3125', edu: '#2a2b38', med: '#38292d', ind: '#2a2930', sand: '#24241f', water: '#17344a', wl: '#1f4a68', bld: '#2f363f', bldl: '#3a424c', tx: '#d5dbe1', th: '#14181d', wt: '#7fb8db', maj: '#c08a2a', mc: '#5c4315', pri: '#9a7a3c', sec: '#6f6a52', min: '#434c57', cas: '#12161a', rail: '#59636e', brd: '#a58bd0', poi: '#b3bfca', nat: '#b9a88c' }
    : { bg: '#f3f1ea', farm: '#e9eed6', orch: '#dbe9c4', res: '#ebe7df', forest: '#c5dfb3', park: '#bfe3b0', edu: '#e6e3f2', med: '#f8dfe0', ind: '#e4e0e2', sand: '#f2ead3', water: '#9fd0ec', wl: '#86c1e4', bld: '#dcd5c9', bldl: '#c6bdae', tx: '#26323b', th: '#ffffff', wt: '#1f6390', maj: '#ffc04a', mc: '#d18f1d', pri: '#ffd980', sec: '#fff0ae', min: '#ffffff', cas: '#c9c2b4', rail: '#8b8f94', brd: '#8a63c4', poi: '#4b5762', nat: '#75572f' };
  const R = ['system-ui'], B = ['Sans Bold'], I = ['Sans Italic'];
  const cls = (...c) => ['in', ['get', 'c'], ['literal', c]], w = (...s) => ['interpolate', ['exponential', 1.5], ['zoom'], ...s];
  const txt = sat ? '#ffffff' : P.tx, halo = sat ? 'rgba(0,0,0,.8)' : P.th, wtx = sat ? '#bfe6ff' : P.wt;
  const L = [{ id: 'bg', type: 'background', paint: { 'background-color': sat ? '#26302a' : P.bg } }];
  const v = (id, type, sl, filter, paint, layout = {}, x = {}) => L.push({ id, type, source: 'm', 'source-layer': sl, ...(filter ? { filter } : {}), paint, layout, ...x });
  if (sat) {
    L.push({ id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 100 } });
    if (online) L.push({ id: 'hd', type: 'raster', source: 'hd', minzoom: 9, paint: { 'raster-fade-duration': 150 } });
  } else {
    v('land', 'fill', 'land', null, { 'fill-color': ['match', ['get', 'c'], 'forest', P.forest, 'glacier', night ? '#33404a' : '#eef6fa', 'wetland', P.orch, 'grass', P.orch, 'shrub', P.orch, 'sand', P.sand, P.bg] });
    v('landuse', 'fill', 'landuse', null, { 'fill-color': ['match', ['get', 'c'], 'farm', P.farm, 'orchard', P.orch, 'residential', P.res, 'park', P.park, 'recreation', P.park, 'managed', P.park, 'education', P.edu, 'medical', P.med, ['developed', 'construction'], P.ind, 'cemetery', P.orch, 'rgba(0,0,0,0)'] });
    if (online) L.push({ id: 'shade', type: 'hillshade', source: 'dem', maxzoom: 15, paint: { 'hillshade-exaggeration': night ? .3 : .38, 'hillshade-shadow-color': night ? '#000' : '#5b4a33', 'hillshade-highlight-color': night ? '#39434d' : '#fff', 'hillshade-accent-color': night ? '#111' : '#8a7a60' } });
    v('water', 'fill', 'water', ['==', ['geometry-type'], 'Polygon'], { 'fill-color': P.water });
    v('wl', 'line', 'water', ['all', ['==', ['geometry-type'], 'LineString'], ['any', cls('river', 'canal'), ['>=', ['zoom'], 12]]], { 'line-color': P.wl, 'line-width': w(6, ['match', ['get', 'c'], 'river', .7, .3], 10, ['match', ['get', 'c'], 'river', 1.6, 'canal', .9, .2], 16, ['match', ['get', 'c'], 'river', 9, 'canal', 6, 2]) });
    v('apron', 'fill', 'infra', cls('apron', 'pier'), { 'fill-color': P.ind });
    v('runway', 'line', 'infra', cls('runway', 'taxiway'), { 'line-color': night ? '#4a525c' : '#c9c9d2', 'line-width': w(10, ['match', ['get', 'c'], 'runway', 2, .5], 16, ['match', ['get', 'c'], 'runway', 45, 14]) });
    v('damm', 'line', 'infra', cls('dam'), { 'line-color': night ? '#8a94a0' : '#8f8a80', 'line-width': w(10, 1.2, 16, 7) });
    v('bld', 'fill', 'building', null, { 'fill-color': P.bld, 'fill-outline-color': P.bldl, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.6, 1] }, {}, { minzoom: 14 });
    v('bld3', 'fill-extrusion', 'building', ['has', 'h'], { 'fill-extrusion-color': P.bld, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': .8 }, {}, { minzoom: 15 });
  }
  const line = { 'line-cap': 'round', 'line-join': 'round' }, so = sat ? .8 : 1, nx = ['!', ['has', 'x']];
  const W = { mini: w(12, .5, 14, 1.6, 16, 6, 18, 18, 20, 60), mid: w(10, .6, 13, 2.4, 16, 9, 18, 26, 20, 80), sec: w(8, .6, 12, 2.6, 16, 12, 18, 32, 20, 96), maj: w(5, 1, 9, 2.4, 13, 5, 16, 15, 18, 38, 20, 110) };
  const G = [['track', ['track'], W.mini, P.cas], ['mini', ['residential', 'living_street', 'service', 'pedestrian', 'unknown'], W.mini, P.min], ['mid', ['tertiary', 'unclassified'], W.mid, P.min], ['sec', ['secondary'], W.sec, P.sec], ['pri', ['primary'], W.maj, P.pri], ['maj', ['trunk', 'motorway'], W.maj, P.maj]];
  const wide = (x, k) => x.map((a, i) => i > 3 && i % 2 === 0 ? a + k : a);
  if (!sat) for (const [id, c, wd] of G) if (id !== 'track') v('c-' + id, 'line', 'roads', ['all', cls(...c), nx], { 'line-color': id === 'maj' || id === 'pri' ? P.mc : P.cas, 'line-width': wide(wd, 1.6), 'line-opacity': ['case', ['has', 't'], .4, 1] }, line, { minzoom: id === 'mini' ? 13 : 5 });
  v('foot', 'line', 'roads', cls('footway', 'path', 'steps', 'bridleway', 'cycleway'), { 'line-color': P.rail, 'line-width': 1.2, 'line-dasharray': [2, 2], 'line-opacity': so }, {}, { minzoom: 15 });
  for (const [id, c, wd, col] of G) v('r-' + id, 'line', 'roads', ['all', cls(...c), nx], { 'line-color': sat && (id === 'mini' || id === 'mid') ? '#fff' : col, 'line-width': wd, 'line-opacity': sat ? ['interpolate', ['linear'], ['zoom'], 14, id === 'mini' ? .35 : id === 'mid' ? .5 : .75, 16.5, .16] : ['case', ['has', 't'], .55, 1], ...(id === 'track' ? { 'line-dasharray': [2, 1.5] } : {}) }, id === 'track' ? {} : line);
  v('qurilish', 'line', 'roads', ['has', 'x'], { 'line-color': '#c98a2b', 'line-width': 2.5, 'line-dasharray': [2, 2] }, {}, { minzoom: 11 });
  v('rail', 'line', 'roads', cls('rail'), { 'line-color': P.rail, 'line-width': w(8, .8, 16, 3) });
  v('rail2', 'line', 'roads', cls('rail'), { 'line-color': night ? '#1b2026' : '#fff', 'line-width': w(12, .8, 16, 1.8), 'line-dasharray': [5, 5] }, {}, { minzoom: 12 });
  v('metro', 'line', 'roads', cls('metro'), { 'line-color': '#d8342b', 'line-width': 2, 'line-opacity': .45, 'line-dasharray': [3, 1.5] }, {}, { minzoom: 12 });
  const k = x => ['==', ['get', 'k'], x];
  v('brd', 'line', 'border', k('county'), { 'line-color': P.brd, 'line-width': 1.1, 'line-dasharray': [4, 3], 'line-opacity': .5 });
  v('brd2', 'line', 'border', k('region'), { 'line-color': P.brd, 'line-width': w(5, 1, 14, 3), 'line-opacity': .65 });
  v('brd3', 'line', 'border', k('country'), { 'line-color': P.brd, 'line-width': w(5, 2, 14, 5), 'line-opacity': .85 });
  L.push({ id: 'acc', type: 'fill', source: 'acc', paint: { 'fill-color': '#2f7de1', 'fill-opacity': .13 } });
  L.push({ id: 'alt', type: 'line', source: 'alt', layout: line, paint: { 'line-color': night ? '#8291a3' : '#8a97a8', 'line-width': w(8, 3.5, 14, 6, 17, 13), 'line-opacity': .85 } });
  L.push({ id: 'rt-c', type: 'line', source: 'route', layout: line, paint: { 'line-color': '#0f3f8c', 'line-width': w(8, 5, 14, 9, 17, 18, 19, 40) } });
  L.push({ id: 'rt', type: 'line', source: 'route', layout: line, paint: { 'line-color': '#3d8bff', 'line-width': w(8, 3, 14, 6, 17, 13, 19, 32) } });
  // yozuvlar
  const T = (f, size, x = {}) => ({ 'text-field': f, 'text-font': R, 'text-size': size, 'text-max-width': 8, ...x });
  const pt = (c = txt) => ({ 'text-color': c, 'text-halo-color': halo, 'text-halo-width': 1.6 });
  const z = ['<=', ['coalesce', ['get', 'z'], 14], ['zoom']];
  v('ow', 'symbol', 'roads', ['has', 'o'], { 'icon-opacity': .65 }, { 'symbol-placement': 'line', 'symbol-spacing': 130, 'icon-image': 'ow', 'icon-rotate': ['case', ['==', ['get', 'o'], -1], 180, 0], 'icon-size': w(15, .5, 18, 1), 'icon-rotation-alignment': 'map' }, { minzoom: 15.5 });
  v('uy', 'symbol', 'house', null, pt(sat ? '#fff' : night ? '#8d98a3' : '#8a7f70'), T(['get', 'n'], 11), { minzoom: 16.5 });
  v('n-stream', 'symbol', 'water', ['all', ['has', 'n'], ['==', ['geometry-type'], 'LineString'], ['any', cls('river', 'canal'), ['>=', ['zoom'], 13]]], pt(wtx), T(['get', 'n'], w(8, 11, 15, 15), { 'text-font': I, 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-max-angle': 35 }), { minzoom: 9 });
  v('n-ridge', 'symbol', 'nature', ['==', ['geometry-type'], 'LineString'], pt(sat ? '#ffe9c9' : P.nat), T(['get', 'n'], 12, { 'text-font': I, 'symbol-placement': 'line-center', 'text-letter-spacing': .12 }), { minzoom: 9 });
  v('n-nat', 'symbol', 'nature', ['==', ['geometry-type'], 'Point'], pt(sat ? '#ffe9c9' : P.nat), T(['concat', ['match', ['get', 'c'], 'peak', '▲ ', 'pass', ')( ', ''], ['get', 'n'], ['case', ['has', 'e'], ['concat', '\n', ['to-string', ['round', ['get', 'e']]], ' m'], '']], w(8, 11, 14, 14), { 'text-font': I }), { minzoom: 8 });
  v('sig', 'circle', 'signals', null, { 'circle-radius': w(14, 2, 18, 6), 'circle-color': '#e0453a', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 }, {}, { minzoom: 14.5 });
  v('n-road', 'symbol', 'roads', ['all', ['has', 'n'], ['!', cls('rail', 'metro')]], pt(), T(['get', 'n'], w(12, 11.5, 16, 14, 19, 20), { 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-max-angle': 35 }), { minzoom: 12 });
  v('n-ref', 'symbol', 'roads', ['has', 'r'], { 'text-color': '#fff' }, T(['get', 'r'], 11.5, { 'text-font': B, 'icon-image': 'ref', 'icon-text-fit': 'both', 'icon-text-fit-padding': [2, 5, 2, 5], 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-rotation-alignment': 'viewport', 'icon-rotation-alignment': 'viewport', 'text-pitch-alignment': 'viewport' }), { minzoom: 7 });
  v('poi', 'symbol', 'poi', z, { ...pt(sat ? '#fff' : P.poi) }, T(['step', ['zoom'], '', 13.5, ['get', 'n']], w(13, 11.5, 18, 14), { 'icon-image': ['concat', 'i-', ['get', 'c']], 'icon-size': w(9, .62, 14, .8, 18, 1.05), 'text-anchor': 'top', 'text-offset': [0, .85], 'text-optional': true, 'symbol-sort-key': ['coalesce', ['get', 'z'], 15], 'icon-padding': 1 }), { minzoom: 8 });
  L.push({ id: 'n-my', type: 'symbol', source: 'my', layout: T(['get', 'n'], 14, { 'text-font': B, 'symbol-placement': 'line', 'symbol-spacing': 250 }), paint: pt(sat ? '#ffe9a8' : night ? '#8fe0c0' : '#1f6f54') });
  L.push({ id: 'cams', type: 'circle', source: 'cams', minzoom: 9, paint: { 'circle-radius': w(9, 3.5, 15, 12), 'circle-color': ['match', ['get', 'k'], 'xavf', '#e07b1f', 'post', '#2a5d9c', '#d8342b'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
  L.push({ id: 'n-cams', type: 'symbol', source: 'cams', minzoom: 12.5, layout: T(['get', 't'], 11, { 'text-font': B, 'text-allow-overlap': true }), paint: { 'text-color': '#fff' } });
  v('n-lake', 'symbol', 'wlabel', ['all', z, ['>', ['get', 'z'], 9]], pt(wtx), T(['get', 'n'], w(6, 11.5, 12, 15), { 'text-font': I, 'symbol-sort-key': ['get', 'z'], 'text-padding': 1 }), { minzoom: 5 });
  const kind = (...q) => ['in', ['get', 'k'], ['literal', q]];
  v('n-stn', 'symbol', 'stn', null, pt(), T(['get', 'n'], w(15, 10.5, 18, 13), { 'text-font': R, 'text-padding': 6 }), { minzoom: 15.2 });
  v('n-ham', 'symbol', 'divs', kind('hamlet', 'mahalla'), pt(['case', ['==', ['get', 'k'], 'mahalla'], sat ? '#e6dcff' : night ? '#a99bc9' : '#6d5b95', txt]), T(['get', 'n'], 12.5), { minzoom: 12 });
  v('n-vil', 'symbol', 'divs', kind('village'), pt(), T(['get', 'n'], w(10, 11.5, 15, 17)), { minzoom: 10 });
  v('n-lakeb', 'symbol', 'wlabel', ['all', z, ['<=', ['get', 'z'], 9]], pt(wtx), T(['get', 'n'], w(6, 12, 9, 14, 13, 19), { 'text-font': I, 'symbol-sort-key': ['get', 'z'], 'text-padding': 0, 'text-max-width': 7 }), { minzoom: 5 });
  v('n-town', 'symbol', 'divs', kind('town'), pt(), T(['get', 'n'], w(8, 12, 14, 20), { 'text-font': B }), { minzoom: 8 });
  v('n-city', 'symbol', 'divs', kind('city'), pt(), T(['get', 'n'], w(6, 12, 13, 24), { 'text-font': B }), { minzoom: 6, maxzoom: 15 });
  v('n-cap', 'symbol', 'divs', kind('cap'), pt(), T(['get', 'n'], w(5, 14, 12, 28), { 'text-font': B, 'text-allow-overlap': ['step', ['zoom'], true, 9, false] }), { maxzoom: 15 });
  const gj = d => ({ type: 'geojson', data: d || { type: 'FeatureCollection', features: [] } });
  return {
    version: 8, layers: L, ...(relief && online ? { terrain: { source: 'dem3', exaggeration: 1.2 } } : {}),
    sources: {
      m: { type: 'vector', tiles: ['uz://xarita/{z}/{x}/{y}'], minzoom: 5, maxzoom: 14, bounds: [55.8, 37, 73.4, 45.8], attribution: '© OpenStreetMap, Overture Maps' },
      ...(sat ? { sat: { type: 'raster', tiles: ['uz://surat/{z}/{x}/{y}'], tileSize: 256, minzoom: 6, maxzoom: 13, bounds: [55.8, 37, 73.4, 45.8] } } : {}),
      ...(sat && online ? { hd: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false'], tileSize: devicePixelRatio > 1.5 ? 128 : 256, maxzoom: 19, attribution: 'Esri, Maxar, Earthstar Geographics' } } : {}),
      ...(online ? { dem: { type: 'raster-dem', encoding: 'terrarium', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 13 }, dem3: { type: 'raster-dem', encoding: 'terrarium', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 13 } } : {}),
      my: gj(data.my), cams: gj(data.cams), acc: gj(data.acc), alt: gj(data.alt), route: gj(data.route)
    }
  };
}
/** Belgi rasmlarini xaritaga qo'shadi */
function addIcons(map) {
  const px = 2.5, cv = (w, h) => { const c = document.createElement('canvas'); c.width = w * px; c.height = h * px; const x = c.getContext('2d'); x.scale(px, px); return [c, x]; };
  const put = (n, [c, x], o = {}) => { if (!map.hasImage(n)) map.addImage(n, x.getImageData(0, 0, c.width, c.height), { pixelRatio: px, ...o }); };
  for (const [k, [col, d]] of Object.entries(ICONS)) { const q = cv(24, 24), x = q[1]; x.beginPath(); x.arc(12, 12, 10.8, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#fff'; x.stroke(); x.translate(5.2, 5.2); x.scale(.907, .907); x.fillStyle = '#fff'; x.fill(new Path2D(d)); put('i-' + k, q); }
  { const q = cv(18, 10), x = q[1]; x.strokeStyle = '#7a8794'; x.lineWidth = 1.8; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(2, 5); x.lineTo(16, 5); x.moveTo(12, 1.5); x.lineTo(16, 5); x.lineTo(12, 8.5); x.stroke(); put('ow', q); }
  { const q = cv(22, 16), x = q[1]; x.fillStyle = '#1d7a46'; x.strokeStyle = '#fff'; x.lineWidth = 1.2; x.beginPath(); x.roundRect(.8, .8, 20.4, 14.4, 3.5); x.fill(); x.stroke(); put('ref', q, { stretchX: [[5 * px, 17 * px]], stretchY: [[5 * px, 11 * px]], content: [3 * px, 2 * px, 19 * px, 14 * px] }); }
}
