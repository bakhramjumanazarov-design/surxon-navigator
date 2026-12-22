'use strict';
// Radar ogohlantirishi, jonli Yandex tirbandligi va ko'chalarga nom qo'yish

/* ---------- radarlar ---------- */
const CAMK = { radar: 'Radar', kochma: 'Koʻchma radar', kamera: 'Chorraha kamerasi', post: 'YHXX posti', xavf: 'Xavfli joy' };
const CAMT = { radar: 'R', kochma: 'K', kamera: 'S', post: 'P', xavf: '!' };
const CAMSVG = '<svg viewBox="0 0 24 24"><path d="M3 7l12-3 2 7-12 3zM9 13v7M5 20h8M17.500 6.500l3.500-1M18.500 10l3 .5"/></svg>';
let myCams = store.get('cams', []), osmCams = store.get('cams-osm2', null), offCams = store.get('cams-yhxx', []), camState = new Map(), camNow = null, camSaid = null;
const DAY = 864e5;
function allCams() {
  const hid = new Set(store.get('cams-off', []));
  return [...[...(osmCams || S.info?.cams || []), ...offCams].filter(c => !hid.has(c.id)), ...myCams.filter(c => c.k !== 'kochma' || Date.now() - c.ts < DAY)];
}
function drawCams() { const d = { type: 'FeatureCollection', features: allCams().map(c => ({ type: 'Feature', properties: { id: c.id, k: c.k, t: c.v ? String(c.v) : CAMT[c.k] }, geometry: { type: 'Point', coordinates: c.p } })) }; S.map ? setData('cams', d) : S.data.cams = d; }
async function refreshCams() {                 // kuniga bir marta OpenStreetMap'dan eng yangi ro'yxat
  if (!navigator.onLine || Date.now() - store.get('cams-ts2', 0) < DAY) return;
  try {
    const q = '[out:json][timeout:25];node[highway=speed_camera](37.1,55.9,45.7,73.3);out meta;';
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }) }); if (!r.ok) return;
    const j = await r.json(); if (!Array.isArray(j.elements) || j.remark) return;
    if (j.elements.length < 100) return; const old = new Map(S.info.cams.map(c => [c.id, c])), now = new Set(j.elements.map(e => 'o' + e.id));
    osmCams = [...j.elements.filter(e => old.has('o' + e.id) || S.info.counties.some(c => inCounty([e.lon, e.lat], c))).map(e => ({ id: 'o' + e.id, k: old.get('o' + e.id)?.k || 'radar', p: [e.lon, e.lat], v: parseInt(e.tags?.maxspeed) || old.get('o' + e.id)?.v || 0, ts: Date.parse(e.timestamp) || 0, osm: 1 })), ...S.info.cams.filter(c => c.r && !now.has(c.id))];
    store.set('cams-osm2', osmCams); store.set('cams-ts2', Date.now()); drawCams();
  } catch (e) { console.warn('radar yangilanmadi', e); }
}
let actx; function audioOn() { try { actx ??= new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch {} }
function beep(n = 2) { if (!S.voice || !actx) return; for (let i = 0; i < n; i++) { const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * .22; o.frequency.value = 1050; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.4, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .15); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .16); } }
const hazAt = new Map();
function hazCheck(f, mv) {                     // yo'l ustidagi temir yo'l kesishmasi va sun'iy notekislik
  if (mv == null || f.speed < 6 || !S.info) return; const far = Math.max(110, f.speed * 9), now = performance.now();
  for (const [L, t] of [[S.info.rx, 'Oldinda temir yoʻl kesishmasi'], [S.info.bumps, 'Oldinda sunʼiy notekislik']]) for (const p of L) {
    if (Math.abs(p[1] - f.p[1]) > .004 || Math.abs(p[0] - f.p[0]) > .005) continue; const d = dist(f.p, p); if (d > far || d < 25) continue;
    let on; if (S.route) { const r = onRoute(S.route, p, S.route.d); on = r && r.d < 12 && r.at > (S.route.d || 0); } else { const a = Math.abs(angDiff(bearing(f.p, p), mv)); on = a < 40 && d * Math.sin(a * Math.PI / 180) < 12; }
    if (!on) continue; const k = p.join(), g = hazAt.get(t); if (now - (hazAt.get(k) || -1e9) < 90000 || g && now - g.t < 20000 && dist(g.p, p) < 80) continue; hazAt.set(k, now); hazAt.set(t, { t: now, p }); note(t, 'info', 6000); say(t); return;
  }
}
function camCheck(f, mv) {
  hazCheck(f, mv);
  const kmh = f.speed * 3.6, warn = Math.max(300, Math.min(1000, f.speed * 25)); let best = null;
  if (mv != null) for (const c of allCams()) {
    if (Math.abs(c.p[1] - f.p[1]) > .011 || Math.abs(c.p[0] - f.p[0]) > .016) continue; const d = dist(f.p, c.p); if (d > 1100) continue;
    let ahead, along = d;
    if (S.route) { const r = onRoute(S.route, c.p, S.route.d); ahead = r && r.d < 35 && r.at > (S.route.d || 0) - 5; if (ahead) along = Math.max(d, r.at - (S.route.d || 0)); }
    if (!ahead) { const a = Math.abs(angDiff(bearing(f.p, c.p), mv)); ahead = d < 25 ? a < 90 : a < 60 && d * Math.sin(a * Math.PI / 180) < 45; along = d; }
    if (ahead && along < warn && (!best || along < best.d)) best = { c, d: along };
  }
  // o'tib ketilgan bo'lsa, hali bor-yo'qligini so'raymiz
  if (camNow && (!best || best.c.id !== camNow.c.id)) { const c = camNow.c; if (camNow.d < 90 && dist(f.p, c.p) < 200) askCam(c); camState.delete(c.id); }
  camNow = best; const el = $('cam'); el.hidden = !best; if (!best) return;
  const { c, d } = best, lim = c.v || (S.snap ? S.roads.spd[S.snap.e] : 0), over = lim && kmh > lim, st = camState.get(c.id) || { l: 0, b: 0 };
  $('c-ic').innerHTML = CAMSVG; $('c-d').textContent = fmtDist(d); $('c-t').textContent = CAMK[c.k] + (lim ? ` · ${lim} km/soat` : '') + ` · tasdiqlangan ${ago(c.ts)}`; el.classList.toggle('over', !!over);
  const heard = camSaid && camSaid.id !== c.id && performance.now() - camSaid.t < 25000 && dist(camSaid.p, c.p) < 400 && (c.v || 0) === camSaid.v;
  if (!st.l && heard) st.l = 1;
  if (!st.l) { st.l = 1; camSaid = { id: c.id, p: c.p, v: c.v || 0, t: performance.now() }; say(`${sayDist(d)} soʻng ${CAMK[c.k].toLowerCase()}${lim ? '. Chegara ' + num(lim) : ''}`); }
  else if (st.l === 1 && d < Math.max(120, f.speed * 7)) { st.l = 2; beep(over ? 4 : 2); if (over) say('Sekinlang'); }
  if (over && performance.now() - st.b > 4000) { st.b = performance.now(); beep(2); }
  camState.set(c.id, st);
}
const ago = ts => { const d = Math.floor((Date.now() - ts) / DAY); return !ts ? 'sanasi nomaʼlum' : d < 1 ? 'bugun' : d < 60 ? d + ' kun oldin' : Math.round(d / 30) + ' oy oldin'; };
let askT; function askCam(c) {
  const a = $('ask'); a.innerHTML = `${CAMK[c.k]} joyida turibdimi?<div><button class="y">Ha, bor</button><button class="n">Yoʻq</button></div>`; a.hidden = false; clearTimeout(askT); askT = setTimeout(() => a.hidden = true, 12000);
  a.querySelector('.y').onclick = () => { confirmCam(c, true); a.hidden = true; }; a.querySelector('.n').onclick = () => { confirmCam(c, false); a.hidden = true; };
}
function confirmCam(c, ok) {
  if (c.yx) { if (ok) c.ts = Date.now(); else store.set('cams-off', [...store.get('cams-off', []), c.id]); store.set('cams-yhxx', offCams); }
  else if (c.osm) { if (ok) { const x = (osmCams || S.info.cams).find(o => o.id === c.id); if (x) x.ts = Date.now(); store.set('cams-osm2', osmCams || S.info.cams); } else store.set('cams-off', [...store.get('cams-off', []), c.id]); }
  else { if (ok) c.ts = Date.now(); else myCams = myCams.filter(x => x.id !== c.id); store.set('cams', myCams); }
  drawCams();
}
function camSheet(p, c) {
  const sh = $('sheet'); let v = c?.v ?? (S.snap && !c ? S.roads.spd[S.snap.e] : 0);
  const lims = () => `<p>Tezlik chegarasi (bilsangiz)</p><div class="lim">${[40, 50, 60, 70, 80, 90, 100, 110].map(x => `<button data-v="${x}" class="${x === v ? 'sel' : ''}">${x}</button>`).join('')}</div>`;
  if (c) sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>${CAMK[c.k]}</h2><p>${c.v ? c.v + ' km/soat · ' : ''}tasdiqlangan ${ago(c.ts)} · ${c.yx ? 'YHXX rasmiy roʻyxati' : c.osm ? 'OpenStreetMap' : 'siz qoʻshgansiz'}</p>${c.t ? `<p>${esc(c.t)}</p>` : ''}<div class="acts"><button class="ok">Hali bor</button><button class="no">Olib tashlash</button></div>`;
  else sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>Shu yerda nima bor?</h2>${lims()}<div class="acts">${Object.entries(CAMK).map(([k, t], i) => `<button data-k="${k}" class="${i ? '' : 'p'}">${t}</button>`).join('')}</div>`;
  sh.hidden = false; sh.querySelector('.x').onclick = () => sh.hidden = true;
  sh.querySelectorAll('.lim button').forEach(b => b.onclick = () => { v = v === +b.dataset.v ? 0 : +b.dataset.v; sh.querySelectorAll('.lim button').forEach(x => x.classList.toggle('sel', +x.dataset.v === v)); });
  sh.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const n = { id: 'm' + Date.now(), k: b.dataset.k, p, v, ts: Date.now() }; myCams.push(n); store.set('cams', myCams); camState.set(n.id, { l: 2, b: 0 }); drawCams(); sh.hidden = true; say(CAMK[n.k] + ' belgilandi'); });
  if (c) { sh.querySelector('.ok').onclick = () => { confirmCam(c, true); sh.hidden = true; }; sh.querySelector('.no').onclick = () => { confirmCam(c, false); sh.hidden = true; }; }
}

/* YHXX rasmiy ro'yxatini nusxalangan matndan olish: koordinatalar va ularning oldidagi manzil */
function parseCams(txt) {
  const O = [], s = txt.replace(/(\d{2})\s*°\s*(\d{1,2})\s*['′’ʼ]\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:["″”]|''|’’)?(?:\s*[NESWСВ])?/g, (_, a, b, c) => (+a + b / 60 + parseFloat(c.replace(',', '.')) / 3600).toFixed(6) + ' '), re = /(\d{2}[.,]\d{3,})[^\d]{1,12}(\d{2}[.,]\d{3,})/g;
  let m, at = 0; while ((m = re.exec(s))) {
    let a = +m[1].replace(',', '.'), b = +m[2].replace(',', '.'); if (a > b) [a, b] = [b, a]; const before = s.slice(Math.max(at, m.index - 260), m.index).replace(/\s+/g, ' ').trim(); at = re.lastIndex;
    if (a < 37 || a > 45.7 || b < 55.9 || b > 73.3) continue; const l = before.toLowerCase(), v = /(\d{2,3})\s*(?:km|км)/.exec(l);
    O.push({ id: 'y' + a.toFixed(5) + b.toFixed(5), k: /kamera|камера|chorraha|чорраҳа|svetofor|intellektual|интеллектуал/.test(l) && !/statsionar radar|фоторадар|fotoradar|стационар радар/.test(l) ? 'kamera' : 'radar', p: [b, a], v: v && +v[1] >= 30 && +v[1] <= 110 && !/\d\s*-\s*(?:km|км)/.test(v[0]) ? +v[1] : 0, ts: Date.now(), yx: 1, t: before.slice(-140) });
  } return O;
}
function addOfficial(L) {                      // takrorlarni (40 m) qo'shmaymiz, qo'shilganlar sonini qaytaradi
  const have = allCams().filter(c => c.k === 'radar' || c.k === 'kamera').map(c => c.p); let n = 0;
  for (const c of L) { if (offCams.some(o => o.id === c.id) || have.some(p => Math.abs(p[1] - c.p[1]) < .0005 && dist(p, c.p) < 40)) continue; offCams.push(c); have.push(c.p); n++; }
  store.set('cams-yhxx', offCams); drawCams(); return n;
}
function radarSheet() {
  const sh = $('sheet'), a = allCams(), osm = a.filter(c => c.osm).length; sh.dataset.v = '';
  sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>Radarlar</h2><p>Xaritada: ${a.length} ta. OpenStreetMap: ${osm}, YHXX rasmiy roʻyxatidan: ${offCams.length}, siz qoʻshgan: ${myCams.length}.</p><p>YHXX saytidagi roʻyxatni oching, hammasini nusxalab, shu yerga qoʻying. Ilova koordinatalarni oʻzi topadi.</p><textarea id="rx" rows="3" placeholder="Nusxalangan matn"></textarea><div class="acts"><button class="p">Roʻyxatni qoʻshish</button><a href="https://yhxx.uz/oz/news/respublikamiz-ududida-2025-jilning-fevral-ojiga-adar-ishga-tushirilgan-onlajn-rezhimida-ishlovchi-statsionar-radar-va-kameralar-trisida-malumot" target="_blank" rel="noopener">YHXX roʻyxati</a><a href="https://yhxx.uz/oz/news" target="_blank" rel="noopener">YHXX yangiliklari</a></div>`;
  sh.hidden = false; sh.querySelector('.x').onclick = () => sh.hidden = true;
  sh.querySelector('.p').onclick = () => { const L = parseCams($('rx').value); if (!L.length) return note('Matnda koordinata topilmadi.', 'info', 4000); const n = addOfficial(L); radarSheet(); note(`${L.length} ta manzil topildi, ${n} tasi yangi.`, 'info', 5000); };
}

/* ---------- jonli tirbandlik (Yandex vidjeti) ---------- */
function liveToggle() {
  if (S.live) { clearInterval(S.live.t); S.live = null; $('live').hidden = true; $('l-map').innerHTML = ''; document.body.classList.remove('live'); if (V1.p && S.follow) setFollow(true); return; }
  if (!navigator.onLine) return note('Jonli tirbandlik uchun internet kerak.', 'info', 4000);
  S.live = { z: 15, free: false, c: null, at: 0 }; $('live').hidden = false; document.body.classList.add('live'); $('sheet').hidden = true;
  liveLoad(); S.live.t = setInterval(() => S.live && !S.live.free && document.visibilityState === 'visible' && Date.now() - S.live.at > 55000 && liveLoad(), 5000);
}
function liveLoad() {
  const L = S.live; if (!L) return; const c = S.fix?.p || S.map.getCenter().toArray(); let p = c;
  if (S.fix?.speed > 3 && S.fix.head != null) { const mpp = 156543 * Math.cos(c[1] * Math.PI / 180) / 2 ** L.z, a = S.fix.head * Math.PI / 180, m = mpp * Math.min($('live').clientHeight, $('live').clientWidth) * .22; p = [c[0] + Math.sin(a) * m / kx(c[1]), c[1] + Math.cos(a) * m / KY]; }
  L.at = Date.now(); L.want = p; const f = document.createElement('iframe'); f.title = 'Yandex jonli xarita'; f.style.opacity = 0;
  f.src = `https://yandex.com/map-widget/v1/?lang=en_US&ll=${p[0].toFixed(5)},${p[1].toFixed(5)}&z=${L.z}&l=${S.sat ? 'sat,skl' : 'map'},trf,trfe`;
  const z = L.z; f.onload = () => setTimeout(() => { if (S.live !== L || L.want !== p) return f.remove(); L.c = p; L.cz = z; f.style.opacity = 1; setTimeout(() => { for (const x of [...$('l-map').children]) if (x !== f) x.remove(); }, 450); liveMove(S.fix); }, 1500);
  $('l-map').append(f);
}
function liveMove(f) {
  const L = S.live, m = $('l-me'); if (!L) return; $('l-tap').hidden = L.free; m.hidden = L.free || !f || !L.c; if (m.hidden) return;
  const y = l => Math.log(Math.tan(Math.PI / 4 + l * Math.PI / 360)), k = 256 * 2 ** L.cz, W = $('live').clientWidth, H = $('live').clientHeight;
  const dx = (f.p[0] - L.c[0]) / 360 * k, dy = -(y(f.p[1]) - y(L.c[1])) / (2 * Math.PI) * k;
  m.style.transform = `translate(${W / 2 + dx}px,${H / 2 + dy}px) rotate(${f.head || 0}deg)`;
  if ((Math.abs(dx) > W * .33 || Math.abs(dy) > H * .3) && Date.now() - L.at > 6000) liveLoad();
}

/* ---------- ko'chaga nom qo'yish ---------- */
function streetChain(e0) {                    // shu ko'chaning nomsiz, to'g'ri davom etgan bo'laklari
  const R = S.roads, seen = new Set([e0]);
  for (const s of [0, 1]) { let de = e0 * 2 + s, L = 0;
    for (let k = 0; k < 60 && L < 2500; k++) {
      const node = R.ends[de ^ 1], b = R.outB(de); let best = -1, ba = 28;
      for (let i = R.ai[node]; i < R.ai[node + 1]; i++) { const n = R.adj[i]; if (seen.has(n >> 1) || R.name[n >> 1] || Math.abs(R.cls[n >> 1] - R.cls[e0]) > 1) continue; const a = Math.abs(angDiff(R.inB(n), b)); if (a < ba) { ba = a; best = n; } }
      if (best < 0) break; seen.add(best >> 1); L += R.len[best >> 1]; de = best;
    } }
  return [...seen];
}
function applyName(x) {
  const s = S.roads.snap(x.p, { max: 25 }); if (!s) return;
  let i = S.roads.names.indexOf(x.n); if (i < 0) i = S.roads.names.push(x.n) - 1;
  const old = S.roads.name[s.e], ch = old ? [s.e] : streetChain(s.e); for (const e of ch) { S.roads.name[e] = i + 1; S.roads.fl[e] &= ~32; }
  for (const e of ch) S.data.my.features.push({ type: 'Feature', properties: { n: x.n }, geometry: { type: 'LineString', coordinates: S.roads.geom(e * 2) } });
}
function loadMyNames() { S.data.my = empty(); window.applyKad?.(); for (const x of store.get('names', [])) applyName(x); if (S.map) setData('my', S.data.my); }
function nameSheet(p, e) {
  const sh = $('sheet'), cur = S.roads.nameOf(e).name, len = streetChain(e).reduce((a, x) => a + S.roads.len[x], 0);
  sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>${cur ? 'Koʻcha nomini tuzatish' : 'Koʻchaga nom qoʻyish'}</h2><p>${cur ? esc(cur) : 'Lavhadagi nomni yozing. Koʻchaning ' + fmtDist(len) + ' qismiga qoʻyiladi.'}</p><input id="nm" maxlength="60" autocomplete="off" placeholder="Masalan: Navroʻz koʻchasi"><p class="hint">Yozmasdan: maydonni bosib turing, <b>Scan Text</b> (Сканировать текст) ni tanlab, kamerani lavhaga tuting.</p><div id="sg"></div><div class="acts"><button class="p">Saqlash</button><a href="https://yandex.com/maps/?ll=${p[0]},${p[1]}&z=18&l=map" target="_blank" rel="noopener">Yandexda koʻrish</a><a href="https://www.openstreetmap.org/edit#map=19/${p[1].toFixed(6)}/${p[0].toFixed(6)}" target="_blank" rel="noopener">Hammaga qoʻshish (OSM)</a></div>`;
  sh.hidden = false; sh.querySelector('.x').onclick = () => sh.hidden = true; loadOff().then(() => offSuggest(p));
  sh.querySelector('.p').onclick = () => { const n = $('nm').value.trim().replace(/['`‘’]/g, 'ʻ'); if (!n) return; const x = { n, p }, L = store.get('names', []); L.push(x); store.set('names', L); applyName(x); setData('my', S.data.my); buildIndexAdd(n, p); sh.hidden = true; if (S.fix) showWhere(S.fix); note(`“${n}” saqlandi`, 'info', 3000); };
}
function buildIndexAdd(n, p) { if (INDEX) INDEX.push({ n, k: 'koʻcha', p, ci: S.info.counties.indexOf(county(p)), w: 3, f: fold(n), g: '' }); }

function wireExtras() {
  $('b-live').onclick = liveToggle; $('l-tap').onclick = () => { S.live.free = true; liveMove(S.fix); note('Xaritani erkin suring. Qaytish uchun koʻk oʻqni bosing.', 'info', 4000); };
  $('b-cam').onclick = () => { const p = S.fix?.p || S.map.getCenter().toArray(); camSheet(S.snap && S.fix ? S.snap.q : p); };
  $('w-road').onclick = () => { if (S.fix && S.snap) nameSheet(S.snap.q, S.snap.e); };
  S.map.on('click', 'cams', e => { const c = allCams().find(x => x.id === e.features[0].properties.id); if (c) camSheet(c.p, c); });
  addEventListener('online', refreshCams);
}
