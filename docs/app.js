'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sx-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sx-' + k, JSON.stringify(v)); } catch {} } };
const empty = () => ({ type: 'FeatureCollection', features: [] });

const S = {
  roads: null, info: null, map: null, fix: null, snap: null, lastFixAt: 0,
  follow: true, headUp: true, sat: store.get('sat', false), theme: store.get('theme', 'auto'), voice: store.get('voice', true),
  route: null, dest: null, sim: null, compass: null, data: { route: empty(), acc: empty(), my: empty(), cams: empty() }
};

/* ---------- oflayn ma'lumot ---------- */
let V = '0';
const url = f => `data/${f}?v=${V}`;
const cacheName = () => 'xarita-' + V;
async function openData() { try { return await caches.open(cacheName()); } catch { return null; } }
async function getFile(f, onProg) {          // keshdan, bo'lmasa tarmoqdan (va saqlab qo'yadi)
  const c = await openData(), hit = c && await c.match(url(f));
  if (hit) return hit.arrayBuffer();
  const r = await fetch(url(f)); if (!r.ok) throw new Error(f + ' ' + r.status);
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onProg && onProg(n); }
  const blob = new Blob(parts);
  if (c) try { await c.put(url(f), new Response(blob, { headers: { 'Content-Type': 'application/octet-stream' } })); } catch (e) { console.warn('saqlanmadi', e); }
  return blob.arrayBuffer();
}
class TileFile {                             // to'liq yuklanguncha kerakli bo'laklarni tarmoqdan oladi
  constructor(key, file) { this.key = key; this.file = file; this.buf = null; }
  getKey() { return this.key; }
  async getBytes(o, n, signal) {
    if (this.buf) return { data: this.buf.slice(o, o + n) };
    const r = await fetch(url(this.file), { headers: { Range: `bytes=${o}-${o + n - 1}` }, signal });
    if (!r.ok) throw new Error('bo‘lak ' + r.status);
    const d = await r.arrayBuffer(); return { data: r.status === 206 ? d : d.slice(o, o + n) };
  }
}
const files = { map: new TileFile('map', 'map.pmtiles'), sat: new TileFile('sat', 'sat.pmtiles') };
const MB = { 'map.pmtiles': 22, 'sat.pmtiles': 30 };
async function downloadAll() {
  try {
    for (const k of ['map', 'sat']) {
      const f = files[k]; if (f.buf) continue;
      const c = await openData(), had = c && await c.match(url(f.file));
      f.buf = await getFile(f.file, n => note(`Oflayn xarita yuklanmoqda (${k === 'map' ? 1 : 2}/2): ${(n / 1e6).toFixed(0)} / ${MB[f.file]} MB`, 'info'));
      if (!had && k === 'sat') note('Xarita telefonga saqlandi. Endi internetsiz ham ishlaydi.', 'info', 5000);
    }
    for (const n of await caches.keys()) if (n.startsWith('xarita-') && n !== cacheName()) caches.delete(n);
    navigator.storage?.persist?.();
  } catch (e) { console.warn(e); note('Oflayn yuklash uzildi. Internet qaytganda davom etadi.', 'info', 5000); addEventListener('online', downloadAll, { once: true }); }
}
let noteT;
function note(t, cls = '', ms) { const w = $('warn'); clearTimeout(noteT); w.className = cls; w.textContent = t || ''; w.hidden = !t; if (ms) noteT = setTimeout(() => w.hidden = true, ms); }

/* ---------- tun / kun ---------- */
function sunAlt(lat, lon, d = new Date()) {
  const n = d / 864e5 + 2440587.5 - 2451545, r = Math.PI / 180, L = 280.46 + .9856474 * n, g = (357.528 + .9856003 * n) * r;
  const l = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, e = 23.439 * r, ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l));
  const H = ((18.697374558 + 24.06570982441908 * n) * 15 + lon) * r - ra; return Math.asin(Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(H)) / r;
}
const isNight = () => S.theme === 'auto' ? sunAlt(37.8, 67.4) < -3 : S.theme === 'night';
let styleKey = '';
function applyStyle(force) {
  const night = isNight(), online = navigator.onLine, k = [night, S.sat, S.sat && online].join();
  document.documentElement.classList.toggle('night', night);
  if (k === styleKey && !force) return; styleKey = k;
  const st = mapStyle({ night, sat: S.sat, online, data: S.data });
  S.map ? S.map.setStyle(st) : 0; return st;
}

/* ---------- ovoz ---------- */
let voice = null, vTr = false;
function pickVoice() {
  const L = window.speechSynthesis?.getVoices?.() || []; voice = L.find(v => /^uz/i.test(v.lang));
  vTr = !voice; if (!voice) voice = L.find(v => /^tr/i.test(v.lang) && /enhanced|premium|yelda/i.test(v.name)) || L.find(v => /^tr/i.test(v.lang));
}
window.speechSynthesis?.addEventListener?.('voiceschanged', pickVoice);
// iPhone'da o'zbekcha ovoz bo'lmasa, matn turkcha imloga o'girilib o'qiladi: talaffuzi eng yaqini shu
const forTr = s => s.toLowerCase().replace(/[ʻ`‘]/g, "'").replace(/[ʼ’]/g, '').replace(/o'/g, 'ö').replace(/g'/g, 'ğ').replace(/sh/g, 'ş').replace(/ch/g, 'ç').replace(/ng\b/g, 'ng').replace(/j/g, 'c').replace(/x/g, 'h').replace(/q/g, 'k').replace(/w/g, 'v').replace(/'/g, '');
function say(t) {
  if (!S.voice || !window.speechSynthesis) return; pickVoice();
  const u = new SpeechSynthesisUtterance(vTr ? forTr(t) : t); u.lang = vTr ? 'tr-TR' : 'uz-UZ'; if (voice) u.voice = voice; u.rate = 1;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
const ONES = ['', 'bir', 'ikki', 'uch', 'toʻrt', 'besh', 'olti', 'yetti', 'sakkiz', 'toʻqqiz'], TENS = ['', 'oʻn', 'yigirma', 'oʻttiz', 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', 'toʻqson'];
const num = n => n >= 1000 ? num(n / 1000 | 0) + ' ming ' + num(n % 1000) : [n >= 100 ? ONES[n / 100 | 0] + ' yuz' : '', TENS[(n % 100) / 10 | 0], ONES[n % 10]].filter(Boolean).join(' ');
const sayDist = m => m >= 950 ? num(Math.round(m / 1000)) + ' kilometrdan' : num(Math.max(50, Math.round(m / 50) * 50)) + ' metrdan';
const fmtDist = m => m >= 10000 ? Math.round(m / 1000) + ' km' : m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.max(0, Math.round(m / 10) * 10) + ' m';
const fmtTime = s => { const m = Math.max(1, Math.round(s / 60)); return m >= 60 ? `${m / 60 | 0} soat ${m % 60} daq` : m + ' daq'; };

const TURN = {
  right: 'Oʻngga buriling', left: 'Chapga buriling', 'slight-right': 'Biroz oʻngga buriling', 'slight-left': 'Biroz chapga buriling', 'sharp-right': 'Keskin oʻngga buriling', 'sharp-left': 'Keskin chapga buriling',
  'keep-right': 'Oʻng tomondan yuring', 'keep-left': 'Chap tomondan yuring', uturn: 'Orqaga qayriling', end: 'Manzil'
};
const turnText = s => s.type === 'round' ? `Aylanma yoʻldan ${s.exit}-chiqish` : TURN[s.type];
const turnSay = s => s.type === 'round' ? `aylanma yoʻldan ${num(s.exit)}nchi chiqishdan chiqing` : s.type === 'end' ? 'manzilga yetib borasiz' : TURN[s.type].toLowerCase();
function turnIcon(s) {
  const f = /left/.test(s.type) ? ' style="transform:scaleX(-1)"' : '', k = s.type.replace(/-?(left|right)/, '');
  const p = { '': 'M7 21v-9q0-3 3-3h9M15 5l4 4-4 4', slight: 'M8 21v-7l8-9M10 4.500h6.500V11', sharp: 'M7 21V5l10 11M17 9.500V16h-6.500', keep: 'M12 21v-6l5-6V4M13.500 7 17 3.500 20.500 7M12 15 7 10', uturn: 'M7 21V9q0-5 5-5t5 5v9M13 14l4 4 4-4', round: 'M12 21v-4M12 17a5.500 5.500 0 1 1 5.500-5.500H22M19 8.500l3 3-3 3', end: 'M6 21V4h12l-3 4 3 4H6' }[k];
  return `<svg viewBox="0 0 24 24"${f}><path d="${p}"/></svg>`;
}

/* ---------- qayerdaman ---------- */
const KIND = { city: 'shahar', town: 'shaharcha', village: 'qishloq', hamlet: 'qishloq', mahalla: 'mahalla', kocha: 'koʻcha' };
const POIK = { school: 'maktab', middle_school: 'maktab', kindergarten: 'bogʻcha', preschool: 'bogʻcha', college: 'kollej', university: 'universitet', college_university: 'universitet', hospital: 'shifoxona', clinic: 'klinika', medical_service: 'klinika', railway_station: 'temir yoʻl stansiyasi', railway_halt: 'temir yoʻl bekati', bus_station: 'avtostansiya', bus_stop: 'bekat', airport: 'aeroport', atm: 'bankomat', charging_station: 'elektr quvvatlash', restaurant: 'restoran', fast_food_restaurant: 'tez ovqat', hotel: 'mehmonxona', historic_site: 'tarixiy joy', museum: 'muzey', stadium: 'stadion', park: 'bogʻ', border_control: 'chegara posti', muslim_place_of_worship: 'masjid', religious: 'ziyoratgoh yoki masjid', industrial: 'korxona', government_office: 'davlat idorasi', gas_station: 'yoqilgʻi shoxobchasi', dam: 'toʻgʻon' };
const ROADK = { motorway: 'Avtomagistral', trunk: 'Magistral yoʻl', primary: 'Asosiy yoʻl', secondary: 'Viloyat yoʻli', tertiary: 'Mahalliy yoʻl', unclassified: 'Qishloq yoʻli', residential: 'Nomsiz koʻcha', living_street: 'Nomsiz mahalla koʻchasi', service: 'Ichki yoʻl', track: 'Dala yoʻli', unknown: 'Yoʻl' };
const inRing = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const county = p => S.info.counties.find(c => c[1].some(r => inRing(p, r)))?.[0] || '';
const REACH = { city: 4000, town: 2000, village: 1200, hamlet: 700, mahalla: 700 };
function locality(p) { let b = null, s = 1e9; for (const l of S.info.places) { const d = dist(p, [l[2], l[3]]), k = d - (REACH[l[1]] || 500) * .5; if (d < 9000 && k < s) { s = k; b = l; } } return b ? { n: b[0], k: b[1], d: dist(p, [b[2], b[3]]) } : null; }
function describe(p, e) {
  const r = e == null ? null : S.roads.nameOf(e), l = locality(p), c = county(p);
  const road = r ? (r.name || (r.ref ? r.ref + ' yoʻli' : ROADK[r.cls])) : 'Yoʻldan chetda';
  const near = l ? (l.d < (REACH[l.k] || 700) ? l.n : `${l.n} yaqinida`) : '';
  return { road, ref: r?.ref && r.name ? r.ref : '', sub: [near, c || 'Surxondaryodan tashqarida'].filter(Boolean).join(', ') };
}

/* ---------- GPS ---------- */
function onFix(f) {                          // f: {p:[lon,lat], acc, speed(m/s), head, alt}
  const now = performance.now(), prev = S.fix; S.lastFixAt = now;
  if (f.speed == null || f.speed < 0) f.speed = prev ? Math.min(60, dist(prev.p, f.p) / Math.max(.5, (now - prev.t) / 1000)) : 0;
  if (f.speed < .6) f.speed = 0;
  if ((f.head == null || isNaN(f.head) || f.head < 0) && f.speed > 1.5 && prev && dist(prev.p, f.p) > 3) f.head = bearing(prev.p, f.p);
  if (f.head == null || isNaN(f.head) || f.head < 0) f.head = f.speed > 1.5 ? prev?.head : null;
  if (f.head == null) f.head = S.compass ?? prev?.head ?? null;
  f.t = now; S.fix = f; marker?.getElement().classList.remove('lost');
  const mv = f.speed > 2 ? f.head : null;
  S.snap = S.roads.snap(f.p, { head: mv, speed: f.speed, prev: S.snap?.e, max: Math.min(60, Math.max(28, f.acc * 1.3)) });
  let tgt = f.p, br = f.head ?? 0;
  if (S.route) { const r = navStep(f, mv); if (r) { tgt = r.q; br = r.br; } }
  else if (S.snap && f.speed > 1.5 && S.snap.d < Math.max(18, f.acc)) { tgt = S.snap.q; if (f.head == null || Math.abs(angDiff(f.head, S.snap.br)) < 50) br = S.snap.br; }
  camCheck(f, mv); liveMove(f);
  if (!S.route && f.speed > 2) { const m = f.speed * .7, a = br * Math.PI / 180; tgt = [tgt[0] + Math.sin(a) * m / KX, tgt[1] + Math.cos(a) * m / KY]; }
  glide(tgt, br); showWhere(f);
}
function showWhere(f) {
  S.here = f.p; const d = describe(f.p, S.snap?.e), kmh = Math.round(f.speed * 3.6);
  $('w-road').textContent = (d.ref ? d.ref + ' · ' : '') + d.road;
  $('w-sub').textContent = `${d.sub} · aniqlik ${Math.round(f.acc)} m` + (f.alt != null ? ` · ${Math.round(f.alt)} m balandlik` : '');
  $('speed').firstChild.textContent = kmh;
  const lim = S.snap ? S.roads.spd[S.snap.e] : 0, over = lim && kmh > lim + 4;
  $('limit').hidden = !lim; $('limit').textContent = lim || ''; $('speed').classList.toggle('over', !!over);
  if (over && performance.now() - (S.overAt || -1e6) > 40000) { S.overAt = performance.now(); say(`Tezlik chegarasi ${num(lim)}`); }
  const R = Math.min(f.acc, 500), ring = []; for (let i = 0; i <= 36; i++) { const a = i * Math.PI / 18; ring.push([f.p[0] + Math.cos(a) * R / KX, f.p[1] + Math.sin(a) * R / KY]); }
  setData('acc', R > 12 ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } } : empty());
}
function setData(k, d) { S.data[k] = d; S.map.getSource(k)?.setData(d); }

let watchId;
function startGps() {
  if (!navigator.geolocation) return note('Bu brauzerda GPS yoʻq.');
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = navigator.geolocation.watchPosition(g => {
    if (S.sim) return; const c = g.coords; if ($('warn').dataset.gps) { note(''); delete $('warn').dataset.gps; } S.denied = false;
    onFix({ p: [c.longitude, c.latitude], acc: c.accuracy, speed: c.speed, head: c.heading, alt: c.altitude });
  }, e => {
    if (e.code === 1) { S.denied = true; note('Joylashuvga ruxsat yoʻq. iPhone: Sozlamalar → Maxfiylik va xavfsizlik → Geolokatsiya xizmatlari → Safari saytlari → Ruxsat berish, “Aniq joylashuv” yoqilsin.'); $('warn').dataset.gps = 1; }
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
}
setInterval(() => {
  if (!S.started || S.sim || S.denied) return;
  const lost = performance.now() - S.lastFixAt > 8000 && (!S.fix || S.fix.speed > 2); marker?.getElement().classList.toggle('lost', lost);
  // tik turganda iPhone yangi nuqta yubormasligi mumkin, shuning uchun faqat harakat paytida ogohlantiramiz
  if (lost) $('speed').firstChild.textContent = '–';
  if (lost) { if ($('warn').hidden) { note('GPS signali kutilmoqda…'); $('warn').dataset.gps = 1; } }
}, 2000);
setInterval(() => S.map && applyStyle(), 60000);

let wake; async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.started) { keepAwake(); startGps(); } });
function onCompass(e) {
  let h = e.webkitCompassHeading; if (h == null || h < 0) { if (!e.absolute || e.alpha == null) return; h = 360 - e.alpha; }
  h = (h + (screen.orientation?.angle ?? window.orientation ?? 0) + 360) % 360; S.compass = h;
  if (S.fix && S.fix.speed < 1 && !S.sim && !S.route && Math.abs(angDiff(h, V1.br)) > 4) { S.fix.head = h; glide(V1.to, h, 250); }
}

/* ---------- silliq harakat va kamera ---------- */
let marker; const V1 = { p: null, br: 0, from: null, to: null, b0: 0, b1: 0, t0: 0, ms: 1000, z: 16 };
let raf = 0;
function glide(p, br, ms = 1000) {
  if (!V1.p || dist(V1.p, p) > 400) { V1.p = p; V1.br = br; }
  Object.assign(V1, { from: V1.p, to: p, b0: V1.br, b1: br, t0: performance.now(), ms });
  if (!marker) { const el = document.createElement('div'); el.className = 'me'; el.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2.500 4.500 20.500 12 16.500l7.500 4z"/></svg>'; marker = new maplibregl.Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(p).addTo(S.map); }
  if (!raf) raf = requestAnimationFrame(frame);
}
function frame(t) {
  const u = Math.min(1, (t - V1.t0) / V1.ms), k = Math.max(0, u);
  V1.p = [V1.from[0] + (V1.to[0] - V1.from[0]) * k, V1.from[1] + (V1.to[1] - V1.from[1]) * k];
  V1.br = (V1.b0 + angDiff(V1.b1, V1.b0) * Math.min(1, k * 1.6) + 360) % 360;
  marker.setLngLat(V1.p).setRotation(V1.br);
  if (S.follow && !S.easing && !S.live) camera();
  raf = u < 1 ? requestAnimationFrame(frame) : 0;
}
function zoomFor() { const k = (S.fix?.speed || 0) * 3.6; let z = 17.2 - Math.min(110, k) * .023; if (S.route && S.route.next && S.route.toNext < 250) z = Math.max(z, 16.9); return z; }
function pad() { const h = innerHeight, land = innerWidth > innerHeight; return S.headUp ? { top: h * (land ? .35 : .42), bottom: land ? 0 : 60, left: land ? 380 : 0, right: 0 } : { top: 60, bottom: 100, left: land ? 380 : 0, right: 0 }; }
function camera() {
  const m = S.map, z = S.userZoom ?? zoomFor(); V1.z += (z - V1.z) * .04;
  m.jumpTo({ center: V1.p, zoom: V1.z, bearing: S.headUp ? V1.br : 0, pitch: S.headUp ? 52 : 0, padding: pad() });
}
function setFollow(on, ease) {
  S.follow = on; $('b-me').classList.toggle('on', on);
  if (!on || !V1.p) return; S.userZoom = null; V1.z = zoomFor();
  if (ease) { S.easing = true; S.map.easeTo({ center: V1.p, zoom: V1.z, bearing: S.headUp ? V1.br : 0, pitch: S.headUp ? 52 : 0, padding: pad(), duration: 600 }); setTimeout(() => { S.easing = false; if (S.follow) camera(); }, 650); }
  else camera();
}

/* ---------- navigatsiya ---------- */
function drawRoute(from = 0) {
  const R = S.route; if (!R) return setData('route', empty());
  const a = atRoute(R, from); setData('route', { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [a.q, ...R.pts.slice(a.i)] } });
}
function remaining(R, d) { let i = R.pi || 0; while (i < R.parts.length - 1 && R.parts[i].d1 < d) i++; R.pi = i; const p = R.parts[i], u = p.d1 > p.d0 ? (d - p.d0) / (p.d1 - p.d0) : 1; return R.time - (p.t0 + (p.t1 - p.t0) * Math.max(0, Math.min(1, u))); }
function navStep(f, mv) {
  const R = S.route, m = onRoute(R, f.p, R.d, mv) || onRoute(R, f.p, null, mv);
  const bad = !m || m.d > Math.max(40, f.acc * 1.2) || (mv != null && f.speed > 4 && Math.abs(angDiff(mv, m.br)) > 110);
  R.off = bad ? (R.off || 0) + 1 : 0;
  if (R.off >= 4) { reroute(f); return null; }
  if (bad) return null;
  R.d = m.at; const left = R.length - R.d;
  if (left < 30) { say('Manzilga yetib keldingiz'); note('Manzilga yetib keldingiz', 'info', 8000); stopNav(); return null; }
  const i = R.steps.findIndex(s => s.at > R.d + 4), s = R.steps[i], to = s.at - R.d; R.next = s; R.toNext = to;
  $('t-ic').innerHTML = turnIcon(s) + (s.type === 'round' ? `<i>${s.exit}</i>` : '');
  $('t-d').textContent = fmtDist(to); $('t-n').textContent = turnText(s) + (s.name ? ` · ${s.name}` : '');
  const nx = R.steps[i + 1]; $('then').hidden = !(nx && nx.at - s.at < 250 && to < 600); if (nx) $('then').innerHTML = 'Keyin ' + turnIcon(nx);
  const tl = remaining(R, R.d);
  $('n-km').textContent = fmtDist(left); $('n-time').textContent = fmtTime(tl); $('n-eta').textContent = new Date(Date.now() + tl * 1000).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
  // ovoz: uzoqdan, yaqindan va burilish oldida
  const v = Math.max(f.speed, 5), lv = to < Math.max(35, v * 4) ? 3 : to < Math.max(180, v * 14) ? 2 : to < 1100 && to > 700 && v > 14 ? 1 : 0;
  s.said ??= 0;
  if (lv > s.said) { s.said = lv; if (!(s.type === 'end' && lv === 3)) say(lv === 3 ? (s.type === 'round' ? 'Hozir ' + turnSay(s) : 'Hozir ' + turnSay(s)) : `${sayDist(to)} soʻng ${turnSay(s)}`); }
  drawRoute(R.d);
  return atRoute(R, R.d + Math.min(f.speed * .9, 35));
}
function reroute(f) {
  const R = S.roads.route(f.p, S.dest.p, { head: f.speed > 2 ? f.head : null, speed: f.speed });
  if (!R) { S.route.off = 0; return; }
  S.route = R; say('Marshrut qayta tuzildi'); drawRoute(); if (S.sim) S.sim.d = 0;
}
function startNav(sim) {
  S.route = S.plan; S.plan = null; $('sheet').hidden = true; $('find').hidden = true; $('turn').hidden = false; $('nav').hidden = false;
  S.headUp = true; S.follow = true; const R = S.route;
  if (sim) { S.sim = { d: 0, v: 0 }; $('warn').hidden = true; simTick(); }
  else if (S.fix) onFix({ ...S.fix });
  setFollow(true); say(`Yoʻlga chiqdik. Masofa ${R.length > 950 ? num(Math.round(R.length / 1000)) + ' kilometr' : num(Math.round(R.length / 50) * 50) + ' metr'}`);
  const r = store.get('recent', []).filter(x => x.n !== S.dest.n); r.unshift(S.dest); store.set('recent', r.slice(0, 12));
}
function simTick() {
  if (!S.sim || !S.route) return; const R = S.route, i = R.parts.findIndex(p => p.d1 > S.sim.d), lim = S.roads.speed(R.parts[Math.max(0, i)].e);
  const nx = R.steps.find(s => s.at > S.sim.d + 1), goal = nx && nx.at - S.sim.d < 70 && nx.type !== 'end' ? Math.min(lim, 8) : lim;
  S.sim.v += Math.max(-5, Math.min(3, goal - S.sim.v)); S.sim.d += S.sim.v; const q = atRoute(R, S.sim.d);
  note('Sinov yurishi: haqiqiy GPS emas', 'info');
  onFix({ p: q.q, acc: 5, speed: S.sim.v, head: q.br, alt: null }); S.simT = setTimeout(simTick, 1000);
}
function stopNav() {
  if (S.sim) { clearTimeout(S.simT); S.sim = null; if ($('warn').textContent.startsWith('Sinov')) note(''); }
  S.route = null; S.plan = null; destM?.remove(); destM = null; drawRoute(); $('turn').hidden = $('nav').hidden = $('then').hidden = true; $('find').hidden = false; $('where').hidden = false;
}

/* ---------- manzil tanlash ---------- */
let destM;
function choose(d) {                         // d: {n, sub, p}
  S.dest = d; destM?.remove(); destM = new maplibregl.Marker({ color: '#d8342b' }).setLngLat(d.p).addTo(S.map);
  const from = S.fix?.p || [67.28315, 37.24425], R = S.roads.route(from, d.p, { head: S.fix?.speed > 2 ? S.fix.head : null, speed: S.fix?.speed });
  S.plan = R; S.follow = false; $('b-me').classList.remove('on');
  const [x, y] = d.p, sh = $('sheet');
  sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>${esc(d.n)}</h2><p>${esc(d.sub || '')}</p>` +
    (R ? `<p class="big">${fmtTime(R.time)} · ${fmtDist(R.length)}</p>${S.fix ? '' : '<p>GPS hali yoʻq, hisob Termiz markazidan.</p>'}${R.gap > 60 ? `<p>Yoʻl manzildan ${fmtDist(R.gap)} narida tugaydi.</p>` : ''}` : '<p class="big">Bu joyga avtomobil yoʻli topilmadi</p>') +
    `<div class="acts">${R ? `<button class="p" ${S.fix ? '' : 'disabled style="opacity:.5"'}>Yoʻlga chiqish</button><button class="s">Sinab koʻrish</button>` : ''}<button class="h">Joyni yuborish</button><a href="https://yandex.com/maps/?rtext=${S.fix ? from[1] + ',' + from[0] : ''}~${y},${x}&rtt=auto" target="_blank" rel="noopener">Yandex marshruti</a><a href="yandexnavi://build_route_on_map?lat_to=${y}&lon_to=${x}">Yandex Navigator</a></div>`;
  sh.hidden = false; $('where').hidden = true;
  sh.querySelector('.x').onclick = () => { sh.hidden = true; stopNav(); if (V1.p) setFollow(true, true); };
  if (R) { sh.querySelector('.p').onclick = () => { $('where').hidden = false; startNav(false); }; sh.querySelector('.s').onclick = () => { $('where').hidden = false; startNav(true); }; }
  sh.querySelector('.h').onclick = () => share(d.n, d.p);
  if (R) { setData('route', { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: R.pts } }); const b = new maplibregl.LngLatBounds(); R.pts.forEach(p => b.extend(p)); S.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); const land = innerWidth > innerHeight; S.map.fitBounds(b, { padding: land ? { left: 420, right: 90, top: 40, bottom: 40 } : { top: 130, bottom: 330, left: 50, right: 80 }, bearing: 0, pitch: 0, duration: 700 }); }
  else S.map.easeTo({ center: d.p, zoom: 14 });
}
function share(n, p) { const u = `https://maps.apple.com/?ll=${p[1].toFixed(6)},${p[0].toFixed(6)}&q=${encodeURIComponent(n)}`; navigator.share ? navigator.share({ title: n, url: u }).catch(() => {}) : navigator.clipboard?.writeText(u).then(() => note('Havola nusxalandi', 'info', 3000)); }
function pickPoint(p) { const s = S.roads.snap(p, { max: 60 }), d = describe(p, s?.e); choose({ n: d.road, sub: `${d.sub} · ${p[1].toFixed(5)}, ${p[0].toFixed(5)}`, p }); }

/* ---------- qidiruv ---------- */
const CY = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', қ: 'q', ғ: 'g', ҳ: 'h', ў: 'o' };
const fold = s => s.toLowerCase().replace(/[\u0400-\u04ff]/g, c => CY[c] ?? c).replace(/[^a-z0-9 ]/g, '').replace(/h/g, 'x').trim();
let INDEX;
function buildIndex() {
  const I = S.info; INDEX = [...I.places.map(p => ({ n: p[0], k: KIND[p[1]], p: [p[2], p[3]], c: p[4], w: { city: 0, town: 1, village: 2 }[p[1]] ?? 3, a: p[5] })), ...I.streets.map(p => ({ n: p[0], k: 'koʻcha', p: [p[2], p[3]], c: p[4], w: 3 })), ...I.poi.map(p => ({ n: p[0], k: POIK[p[1]] || 'joy', p: [p[2], p[3]], c: p[4], w: 4 }))];
  for (const x of INDEX) { x.f = fold(x.n); x.g = fold((x.a || '') + ' ' + x.k); }
}
function find(q) {
  const m = q.match(/^\s*(\d{2}[.,]\d+)[\s,;]+(\d{2}[.,]\d+)\s*$/); if (m) { let a = +m[1].replace(',', '.'), b = +m[2].replace(',', '.'); if (a > b) [a, b] = [b, a]; return [{ n: `${a}, ${b}`, k: 'koordinata', p: [b, a], c: '' }]; }
  const f = fold(q); if (!f) return []; const me = S.fix?.p, W = f.split(' '), out = [];
  for (const x of INDEX) { const s = x.f === f ? 0 : x.f.startsWith(f) ? 1 : (' ' + x.f).includes(' ' + f) ? 2 : W.every(w => x.f.includes(w) || x.g.includes(w)) ? 4 : -1; if (s >= 0) out.push([s * 3 + x.w + (me ? Math.min(3, dist(me, x.p) / 30000) : 0), x]); }
  return out.sort((a, b) => a[0] - b[0]).slice(0, 40).map(x => x[1]);
}
function showResults() {
  const q = $('q').value, me = S.fix?.p; let L, h = '';
  if (q.trim()) L = find(q); else { const r = store.get('recent', []); L = [...r.map(x => ({ n: x.n, k: '', c: x.sub, p: x.p })), ...INDEX.filter(x => x.w < 2)]; h = r.length ? 'Oxirgi manzillar va shaharlar' : 'Shaharlar va tuman markazlari'; }
  $('res').innerHTML = (h ? `<h3>${h}</h3>` : '') + (L.length ? L.map((x, i) => `<button data-i="${i}"><b>${esc(x.n)}</b><i>${me ? fmtDist(dist(me, x.p)) : ''}</i><span>${esc([x.k, x.c].filter(Boolean).join(', '))}</span></button>`).join('') : '<h3>Topilmadi. Koordinata ham yozish mumkin: 37.224, 67.278. Yoki xaritada joyni bosib turing.</h3>');
  $('res').onclick = e => { const b = e.target.closest('button'); if (!b) return; const x = L[b.dataset.i]; $('q').blur(); $('search').hidden = true; choose({ n: x.n, sub: [x.k, x.c].filter(Boolean).join(', '), p: x.p }); };
}

/* ---------- tugmalar ---------- */
new ResizeObserver(() => document.documentElement.style.setProperty('--card-h', $('where').offsetHeight + 'px')).observe($('where'));
const VO = { true: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h4l5 4v-13l-5 4zM16.500 9q2 3 0 6M19 6.500q4 5.500 0 11"/></svg>', false: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h4l5 4v-13l-5 4zM17 9.500l5 5M22 9.500l-5 5"/></svg>' };
function layersSheet() {
  const sh = $('sheet'), b = (g, v, t) => `<button data-g="${g}" data-v="${v}" class="${String(S[g]) === v ? 'sel' : ''}">${t}</button>`;
  sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>Xarita turi</h2><div class="acts">${b('sat', 'false', 'Sxema')}${b('sat', 'true', 'Sunʼiy yoʻldosh')}</div><div class="acts" style="grid-template-columns:1fr 1fr 1fr">${b('theme', 'auto', 'Avto')}${b('theme', 'day', 'Kunduzgi')}${b('theme', 'night', 'Tungi')}</div><p id="attr">Yoʻllar: © OpenStreetMap hissadorlari, Overture Maps (2026-yil 16-dekabr). Suratlar: Copernicus Sentinel-2 (2026-yil sentabr–oktabr); internet borida Esri, Maxar.</p>`;
  sh.hidden = false; sh.querySelector('.x').onclick = () => sh.hidden = true;
  sh.querySelectorAll('[data-g]').forEach(x => x.onclick = () => { S[x.dataset.g] = x.dataset.g === 'sat' ? x.dataset.v === 'true' : x.dataset.v; store.set(x.dataset.g, S[x.dataset.g]); applyStyle(); if (S.live) liveLoad(); layersSheet(); });
}
function wire() {
  $('find').onclick = () => { $('search').hidden = false; showResults(); $('q').focus(); $('q').select(); };
  $('q').oninput = showResults; $('q-x').onclick = () => { $('q').blur(); $('search').hidden = true; };
  $('b-in').onclick = () => zoom(1); $('b-out').onclick = () => zoom(-1);
  $('b-me').onclick = () => { if (S.live) { S.live.free = false; return liveLoad(); } if (!V1.p) { startGps(); return note('GPS signali kutilmoqda…', 'info', 3000); } if (S.follow) S.headUp = !S.headUp; setFollow(true, true); };
  $('b-north').onclick = () => { S.headUp = false; S.follow ? setFollow(true, true) : S.map.easeTo({ bearing: 0, pitch: 0 }); };
  $('b-layer').onclick = layersSheet; $('n-stop').onclick = () => { stopNav(); if (V1.p) setFollow(true, true); };
  $('b-voice').innerHTML = VO[S.voice]; $('b-voice').onclick = () => { S.voice = !S.voice; store.set('voice', S.voice); $('b-voice').innerHTML = VO[S.voice]; S.voice ? say('Ovoz yoqildi') : speechSynthesis?.cancel(); };
  const m = S.map; m.on('dragstart', e => { if (e.originalEvent) { S.follow = false; $('b-me').classList.remove('on'); } });
  m.on('zoomstart', e => { if (e.originalEvent && S.follow) { S.follow = false; $('b-me').classList.remove('on'); } });
  m.on('rotate', () => $('b-north').firstElementChild.style.transform = `rotate(${-m.getBearing()}deg)`);
  let hold; const clr = () => clearTimeout(hold);
  m.on('touchstart', e => { clr(); if (e.points.length === 1 && !S.route) { const p = e.lngLat; hold = setTimeout(() => pickPoint([p.lng, p.lat]), 550); } });
  for (const x of ['touchend', 'touchmove', 'touchcancel', 'movestart']) m.on(x, clr);
  m.on('contextmenu', e => { if (!S.route && !matchMedia('(pointer:coarse)').matches) pickPoint([e.lngLat.lng, e.lngLat.lat]); });
  m.on('click', 'poi', e => { if (S.route) return; const f = e.features[0]; choose({ n: f.properties.n, sub: POIK[f.properties.c] || '', p: f.geometry.coordinates }); });
  wireExtras();
  addEventListener('resize', () => { if (S.follow && V1.p) camera(); }); addEventListener('online', () => applyStyle()); addEventListener('offline', () => applyStyle());
}
function zoom(d) { if (S.live) { S.live.z = Math.max(8, Math.min(19, S.live.z + d)); return liveLoad(); } if (S.follow && V1.p) { S.userZoom = Math.max(6, Math.min(19, (S.userZoom ?? V1.z) + d)); V1.z = S.userZoom; camera(); } else S.map.zoomTo(S.map.getZoom() + d); }

/* ---------- ishga tushirish ---------- */
const ready = (async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  $('s-add').hidden = navigator.standalone !== false;
  try { V = (await (await fetch('version.json', { cache: 'no-cache' })).json()).v; } catch {}
  // yangi versiya bor, lekin internet uzilgan bo'lsa ham eski kesh ishlasin
  const dec = new TextDecoder(), [rb, ib] = await Promise.all([getFile('roads.bin'), getFile('info.json')]);
  S.info = JSON.parse(dec.decode(ib)); S.roads = new Roads(rb, S.info.names, S.info.refs); loadMyNames(); buildIndex(); for (const x of store.get('names', [])) buildIndexAdd(x.n, x.p); drawCams();
  const pr = new pmtiles.Protocol(); pr.add(new pmtiles.PMTiles(files.map)); pr.add(new pmtiles.PMTiles(files.sat)); maplibregl.addProtocol('pmtiles', pr.tile);
  const c = await openData(); for (const k in files) { const h = c && await c.match(url(files[k].file)); if (h) files[k].buf = await h.arrayBuffer(); }
  S.map = new maplibregl.Map({ container: 'map', style: applyStyle(true), center: [67.45, 37.95], zoom: 8, maxBounds: [[65.4, 36.4], [69.5, 39.8]], minZoom: 6, maxZoom: 19.5, maxPitch: 60, attributionControl: false, fadeDuration: 150 });
  S.map.touchZoomRotate.enableRotation(); S.map.on('error', e => console.warn(e.error?.message || e)); wire();
})();
ready.catch(e => { console.error(e); $('s-note').textContent = 'Xarita yuklanmadi. Internetni tekshirib, sahifani qayta oching.'; });
$('go').onclick = async () => {
  // ruxsatlar aynan bosish paytida so'ralishi shart (iOS qoidasi)
  try { const D = window.DeviceOrientationEvent; const p = D?.requestPermission ? D.requestPermission() : Promise.resolve('granted'); p.then(r => r === 'granted' && ['deviceorientation', 'deviceorientationabsolute'].forEach(n => addEventListener(n, onCompass))).catch(() => {}); } catch {}
  audioOn(); say('Oq yoʻl'); keepAwake(); $('go').textContent = 'Yuklanmoqda…';
  try { await ready; } catch { $('go').textContent = 'Qayta urinish'; $('go').onclick = () => location.reload(); return; }
  S.started = true; S.lastFixAt = performance.now(); $('start').hidden = true; $('b-me').classList.add('on'); startGps(); downloadAll(); refreshCams();
};
