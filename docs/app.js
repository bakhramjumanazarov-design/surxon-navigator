'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sx-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sx-' + k, JSON.stringify(v)); } catch {} } };
const empty = () => ({ type: 'FeatureCollection', features: [] });
const line = c => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const S = {
  roads: null, info: null, map: null, fix: null, snap: null, lastFixAt: 0,
  follow: true, headUp: true, sat: store.get('sat', false), theme: store.get('theme', 'auto'), voice: store.get('voice', true), relief: false,
  route: null, dest: null, via: [], sim: null, compass: null, data: { route: empty(), alt: empty(), acc: empty(), my: empty(), cams: empty() }
};

/* ---------- xarita paketlari ---------- */
let UPD = null;                                 // yangi nashr: {txt, L:[Pack]}
async function updatePacks() {
  if (!UPD || UPD.on) return; UPD.on = true; const all = UPD.L.reduce((a, f) => a + f.size, 0); let base = 0;
  try { for (const f of UPD.L) { await f.save(n => note(`Yangi xarita yuklanmoqda: ${Math.round((base + n) / 1e6)} / ${mb(all)}`, 'info')); base += f.size; } localStorage.setItem('sx-paket', UPD.txt); if (!S.route && !(S.fix?.speed > 1)) { note('Xarita yangilandi, qayta ochilmoqda.', 'info', 3000); setTimeout(() => location.reload(), 1800); } else note('Xarita yangilandi. Ilovani keyingi ochganingizda yangi nomlar chiqadi.', 'info', 7000); }
  catch (e) { console.warn(e); UPD.on = false; note('Yangilash uzildi, eski xarita ishlayveradi.', 'info', 5000); }
}
let PK, F = {}, BYZ = new Map();                // PK: paket.json, F: fayl nomi -> Pack
const roadBuf = new Map();                      // yuklab ochilgan yo'l bo'laklari
let loadedParts = [];
const region = (k, P = PK) => P.packs.find(p => p.k === k);
async function initPacks() {
  const saved = localStorage.getItem('sx-paket'); let txt; try { const r = await fetch('paket.json', { cache: 'no-cache' }); if (r.ok) txt = await r.text(); JSON.parse(txt); } catch { txt = null; }
  if (txt && saved && txt !== saved) {          // yangi nashr: eskisi yangisi to'liq yuklanmaguncha ishlayveradi
    const O = JSON.parse(saved), N = JSON.parse(txt), key = (P, n) => n + '@' + P.files[n].h, done = new Set(); for (const k of await DB.keys('f').catch(() => [])) if ((await DB.get('f', k))?.done) done.add(k);
    const mine = Object.keys(O.files).filter(n => done.has(key(O, n))), need = mine.filter(n => N.files[n] && !done.has(key(N, n)));
    if (need.length && region('baza', O).f.every(n => mine.includes(n))) { UPD = { txt, L: need.map(n => new Pack(n, N.files[n])) }; txt = saved; }
    else { const keep = new Set(Object.keys(N.files).map(n => key(N, n))); for (const k of done) if (!keep.has(k)) DB.delFile(k).catch(() => {}); }
  }
  PK = JSON.parse(txt || saved); try { localStorage.setItem('sx-paket', txt || saved); } catch {}
  for (const [n, m] of Object.entries(PK.files)) F[n] = new Pack(n, m);
  for (const p of PK.packs) for (const z of p.z10 || []) { const a = BYZ.get(z); a ? a.push(p.k) : BYZ.set(z, [p.k]); }
  await Promise.all(Object.values(F).map(f => f.load()));
  for (const [n, f] of Object.entries(F)) if (n.endsWith('.pmtiles')) f.pm = new pmtiles.PMTiles(f);
  maplibregl.addProtocol('uz', async (q, ab) => {
    const [, kind, z, x, y] = /uz:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/.exec(q.url).map((v, i) => i > 1 ? +v : v), none = () => { if (kind === 'surat') throw new Error('yoʻq'); return { data: new ArrayBuffer(0) }; };
    let f; if (z < 10) f = F[`baza.${kind}.pmtiles`]; else { const c = (BYZ.get((x >> z - 10) + ',' + (y >> z - 10)) || []).map(k => F[`${k}.${kind}.pmtiles`]).filter(Boolean); f = c.find(p => p.ok) || c[0]; }
    if (!f) return none(); const t = await f.pm.getZxy(z, x, y, ab.signal); return t ? { data: t.data } : none();
  });
}
const packFiles = (p, sat) => [...p.f, ...(sat ? p.s || [] : [])].map(n => F[n]);
const packOk = (p, sat) => packFiles(p, sat).every(f => f.ok);
const mb = b => Math.max(1, Math.round(b / 1e6)) + ' MB', packSize = (p, sat) => packFiles(p, sat).reduce((a, f) => a + f.size, 0);
let dl = null;                                  // {k, ctl, done, all}
const dlQueue = [], tries = new Map();
async function downloadPack(k, sat, quiet) {
  if (dlQueue.some(q => q.k === k && q.sat === sat) || dl?.k === k && dl.sat === sat) return; dlQueue.push({ k, sat, quiet }); if (dl) return;
  while (dlQueue.length) {
    const q = dlQueue.shift(), p = region(q.k), L = packFiles(p, q.sat).filter(f => !f.ok); if (!L.length) continue;
    dl = { ...q, ctl: new AbortController(), done: 0, all: L.reduce((a, f) => a + f.size, 0) };
    try { let base = 0; for (const f of L) { await f.save(n => { dl.done = base + n; const t = `${p.nom}: ${Math.round(dl.done / 1e6)} / ${mb(dl.all)}`; const el = document.querySelector(`[data-pk="${q.k}"] i`); if (el) el.textContent = t.split(': ')[1]; else if (!$('nav').offsetParent) note('Oflayn xarita yuklanmoqda. ' + t, 'info'); }, dl.ctl); base += f.size; }
      note(`${p.nom} telefonga saqlandi. Internetsiz ham ishlaydi.`, 'info', 4000); navigator.storage?.persist?.();
      tries.delete(q.k); if (S.fix && !S.route) ensureRoads(regionsNear(S.fix.p));
    } catch (e) { if (e.name !== 'AbortError') { // aloqa uzilsa: 3, 6, 12... soniyada o'zi davom ettiradi
      const n = (tries.get(q.k) || 0) + 1, full = e.name === 'QuotaExceededError'; tries.set(q.k, n); console.warn('yuklash uzildi', q.k, n, e.message);
      if (full) note('Telefonda joy yetmadi.', 'info', 6000); else { if (n > 1) note(`${p.nom}: aloqa uzildi, yuklash davom ettiriladi.`, 'info', 4000); const go = () => { clearTimeout(t); removeEventListener('online', go); downloadPack(q.k, q.sat, true); }, t = setTimeout(go, Math.min(60000, 1500 * 2 ** n)); addEventListener('online', go); }
    } }
    dl = null; if (!$('sheet').hidden && $('sheet').dataset.v === 'packs') packsSheet();
  }
}
function packsSheet() {
  const sh = $('sheet'), sat = store.get('dlsat', false), L = PK.packs; sh.dataset.v = 'packs';
  const have = L.filter(p => packOk(p, false)).reduce((a, p) => a + packSize(p, packOk(p, true)), 0);
  sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>Oflayn xaritalar</h2><p>Saqlangan: ${have ? mb(have) : 'hali yoʻq'}. Xarita sanasi: ${PK.sana}.</p>${UPD ? `<div class="acts"><button class="p" id="upd">Yangi nashrni yuklash · ${mb(UPD.L.reduce((a, f) => a + f.size, 0))}</button></div>` : ''}<label class="chk"><input type="checkbox" id="dlsat" ${sat ? 'checked' : ''}> Sunʼiy yoʻldosh surati bilan</label><div class="packs">${L.map(p => { const ok = packOk(p, sat), part = !ok && packOk(p, false); return `<button data-pk="${p.k}" class="${ok ? 'ok' : ''}"><b>${esc(p.nom)}</b><i>${dl?.k === p.k ? `${Math.round(dl.done / 1e6)} / ${mb(dl.all)}` : dlQueue.some(q => q.k === p.k) ? 'navbatda' : ok ? 'Saqlangan' : (part ? 'surat: ' + mb(packSize(p, true) - packSize(p, false)) : mb(packSize(p, sat)))}</i></button>`; }).join('')}</div><div class="acts"><button class="p" id="allpk">Butun Oʻzbekiston · ${mb(L.reduce((a, p) => a + (packOk(p, sat) ? 0 : packSize(p, sat)), 0))}</button></div>`;
  sh.hidden = false; const close = () => { sh.hidden = true; sh.dataset.v = ''; }; sh.querySelector('.x').onclick = close;
  if (UPD) $('upd').onclick = () => { close(); updatePacks(); };
  $('dlsat').onchange = e => { store.set('dlsat', e.target.checked); packsSheet(); };
  $('allpk').onclick = () => { for (const p of L) if (!packOk(p, sat)) downloadPack(p.k, sat); packsSheet(); };
  sh.querySelectorAll('[data-pk]').forEach(b => b.onclick = async () => {
    const p = region(b.dataset.pk); if (dl?.k === p.k) { dl.ctl.abort(); return; }
    if (!packOk(p, sat)) { downloadPack(p.k, sat); return packsSheet(); }
    if (p.k === 'baza') return; if (b.dataset.sure) { for (const f of packFiles(p, true)) await f.remove(); return packsSheet(); } b.dataset.sure = 1; b.querySelector('i').textContent = 'Oʻchirish uchun yana bosing';
  });
}
/* yo'l tarmog'i: bazaviy yo'llar doim, mahalla ko'chalari kerakli viloyatlar uchun */
async function roadPart(k) { if (!roadBuf.has(k)) roadBuf.set(k, F[k === 'baza' ? 'baza.yol.bin' : k + '.yol.bin'].unzip().catch(e => { roadBuf.delete(k); throw e; })); return { key: k, buf: await roadBuf.get(k) }; }
let building = null;
async function ensureRoads(keys) {
  while (building) await building;
  const need = [...new Set(keys)].filter(k => k && !loadedParts.includes(k)); if (!need.length) return;
  building = (async () => {
    const got = []; for (const k of need) try { got.push(await roadPart(k)); } catch (e) { console.warn('yoʻl boʻlagi', k, e); }
    if (!got.length) return; const keep = loadedParts.filter(k => k !== 'baza').slice(-3), all = ['baza', ...new Set([...keep, ...got.map(g => g.key)].filter(k => k !== 'baza'))];
    for (const k of [...roadBuf.keys()]) if (!all.includes(k)) roadBuf.delete(k);
    S.roads = new Roads(await Promise.all(all.map(roadPart)), S.info.names, S.info.refs, S.info.ban, S.info.nn); loadedParts = all; S.snap = null; loadMyNames();
  })(); try { await building; } finally { building = null; }
}
function regionsNear(p, m = 12000) {            // nuqta joylashgan va yaqin viloyatlar
  const o = []; for (const c of S.info.counties) { const b = c.b; if (p[0] < b[0] - .2 || p[0] > b[2] + .2 || p[1] < b[1] - .15 || p[1] > b[3] + .15) continue; if (inCounty(p, c)) o.unshift(c.r); else if (c.g.some(r => r.some(q => dist(p, q) < m))) o.push(c.r); }
  return [...new Set(o)];
}
let noteT;
function note(t, cls = '', ms) { const w = $('warn'); clearTimeout(noteT); w.className = cls; w.textContent = t || ''; w.hidden = !t; if (ms) noteT = setTimeout(() => w.hidden = true, ms); }

/* ---------- tun / kun ---------- */
function sunAlt(lat, lon, d = new Date()) {
  const n = d / 864e5 + 2440587.5 - 2451545, r = Math.PI / 180, L = 280.46 + .9856474 * n, g = (357.528 + .9856003 * n) * r;
  const l = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, e = 23.439 * r, ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l));
  const H = ((18.697374558 + 24.06570982441908 * n) * 15 + lon) * r - ra; return Math.asin(Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(H)) / r;
}
const isNight = () => S.theme === 'auto' ? sunAlt(S.fix?.p[1] ?? 40, S.fix?.p[0] ?? 65) < -3 : S.theme === 'night';
let styleKey = '';
function applyStyle(force) {
  const night = isNight(), online = navigator.onLine, k = [night, S.sat, online, S.relief].join();
  document.documentElement.classList.toggle('night', night);
  if (k === styleKey && !force) return; styleKey = k;
  const st = mapStyle({ night, sat: S.sat, online, relief: S.relief, data: S.data });
  if (S.map) { const t = S.map.getTerrain(); if (t) S.map.setTerrain(null); S.map.setStyle(st, { diff: !t && !st.terrain }); } return st;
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
  'keep-right': 'Oʻng tomondan yuring', 'keep-left': 'Chap tomondan yuring', uturn: 'Orqaga qayriling', end: 'Manzil', via: 'Oraliq nuqta'
};
const turnText = s => s.type === 'round' ? `Aylanma yoʻldan ${s.exit}-chiqish` : TURN[s.type];
const ordn = n => { const w = num(n); return w + (/[aeiou]$|oʻ$/.test(w) ? 'nchi' : 'inchi'); };
const turnSay = s => s.type === 'round' ? `aylanma yoʻldan ${ordn(s.exit)} chiqishdan chiqing` : s.type === 'end' ? 'manzilga yetib borasiz' : s.type === 'via' ? 'oraliq nuqtaga yetib borasiz' : TURN[s.type].toLowerCase();
function turnIcon(s) {
  const f = /left/.test(s.type) ? ' style="transform:scaleX(-1)"' : '', k = s.type.replace(/-?(left|right)/, '');
  const p = { '': 'M7 21v-9q0-3 3-3h9M15 5l4 4-4 4', slight: 'M8 21v-7l8-9M10 4.500h6.500V11', sharp: 'M7 21V5l10 11M17 9.500V16h-6.500', keep: 'M12 21v-6l5-6V4M13.500 7 17 3.500 20.500 7M12 15 7 10', uturn: 'M7 21V9q0-5 5-5t5 5v9M13 14l4 4 4-4', round: 'M12 21v-4M12 17a5.500 5.500 0 1 1 5.500-5.500H22M19 8.500l3 3-3 3', end: 'M6 21V4h12l-3 4 3 4H6', via: 'M12 21s-6-5.500-6-10.500a6 6 0 0 1 12 0C18 15.500 12 21 12 21zM12 10.500v.01' }[k];
  return `<svg viewBox="0 0 24 24"${f}><path d="${p}"/></svg>`;
}

/* ---------- qayerdaman ---------- */
const KIND = { cap: 'shahar', city: 'shahar', town: 'shaharcha', village: 'qishloq', hamlet: 'qishloq', mahalla: 'mahalla', kocha: 'koʻcha' };
const POIK = { fuel: 'yoqilgʻi shoxobchasi', charge: 'elektr quvvatlash', auto: 'avtoservis', wash: 'avtomoyka', hospital: 'shifoxona', clinic: 'klinika', pharm: 'dorixona', dent: 'stomatologiya', bank: 'bank', atm: 'bankomat', money: 'valyuta ayirboshlash', food: 'restoran', cafe: 'kafe', tea: 'choyxona', fast: 'tez ovqat', bar: 'bar', hotel: 'mehmonxona', market: 'bozor', mall: 'savdo markazi', super: 'supermarket', shop: 'doʻkon', school: 'maktab', kinder: 'bogʻcha', uni: 'oʻquv yurti', mosque: 'masjid', church: 'ibodatxona', police: 'ichki ishlar', fire: 'oʻt oʻchirish', post: 'pochta', gov: 'davlat idorasi', embassy: 'elchixona', bus: 'avtostansiya', stop: 'bekat', taxi: 'taksi', metro: 'metro', rail: 'temir yoʻl', air: 'aeroport', border: 'chegara posti', toll: 'toʻlov punkti', museum: 'muzey', theatre: 'teatr', cinema: 'kinoteatr', lib: 'kutubxona', sight: 'diqqatga sazovor joy', view: 'manzarali joy', zoo: 'hayvonot bogʻi', fun: 'istirohat', park: 'bogʻ', stadium: 'stadion', sport: 'sport', pool: 'basseyn', grave: 'qabriston', park_car: 'avtoturargoh', wc: 'hojatxona', water: 'ichimlik suvi', plant: 'korxona', dam: 'toʻgʻon', peak: 'choʻqqi', pass: 'dovon', spring: 'buloq', fall: 'sharshara', cave: 'gʻor', office: 'idora', estate: 'turar joy', bld: 'bino', suv: 'suv ombori yoki koʻl' };
const ROADK = { motorway: 'Avtomagistral', trunk: 'Magistral yoʻl', primary: 'Asosiy yoʻl', secondary: 'Viloyat yoʻli', tertiary: 'Mahalliy yoʻl', unclassified: 'Qishloq yoʻli', residential: 'Nomsiz koʻcha', living_street: 'Nomsiz mahalla koʻchasi', service: 'Ichki yoʻl', track: 'Dala yoʻli', unknown: 'Yoʻl' };
const inRing = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const inCounty = (p, c) => p[0] >= c.b[0] && p[0] <= c.b[2] && p[1] >= c.b[1] && p[1] <= c.b[3] && c.g.some(r => inRing(p, r));
const county = p => S.info.counties.find(c => inCounty(p, c)), cname = c => c ? c.n + (c.r === 'UZ-TK' || c.n.startsWith(region(c.r).nom + ' sh') ? '' : ', ' + region(c.r).nom) : '';
const REACH = { cap: 7000, city: 4000, town: 2000, village: 1200, hamlet: 700, mahalla: 700 };
function locality(p) { let b = null, s = 1e9; for (const l of S.info.places) { if (Math.abs(l[2] - p[0]) > .12 || Math.abs(l[3] - p[1]) > .09) continue; const d = dist(p, [l[2], l[3]]), k = d - (REACH[l[1]] || 500) * .5; if (d < 9000 && k < s) { s = k; b = l; } } return b ? { n: b[0], k: b[1], d: dist(p, [b[2], b[3]]) } : null; }
function describe(p, e) {
  const r = e == null ? null : S.roads.nameOf(e), l = locality(p), c = county(p);
  const road = r ? (r.name || (r.ref ? r.ref + ' yoʻli' : ROADK[r.cls])) : 'Yoʻldan chetda';
  const near = l ? (l.d < (REACH[l.k] || 700) ? l.n : `${l.n} yaqinida`) : '';
  return { road, ref: r?.ref && r.name ? r.ref : '', sub: [r?.name && S.roads.fl[e] & 32 ? 'nomi taxminiy' : '', c && c.n === near + ' shahri' ? '' : near, c ? cname(c) : 'Oʻzbekistondan tashqarida'].filter(Boolean).join(', ') };
}

/* ---------- GPS ---------- */
function onFix(f) {                          // f: {p:[lon,lat], acc, speed(m/s), head, alt}
  const now = performance.now(), prev = S.fix; S.lastFixAt = now;
  if (f.speed == null || f.speed < 0) f.speed = prev ? Math.min(60, dist(prev.p, f.p) / Math.max(.5, (now - prev.t) / 1000)) : 0;
  if (f.speed < .6) f.speed = 0;
  if ((f.head == null || isNaN(f.head) || f.head < 0) && f.speed > 1.5 && prev && dist(prev.p, f.p) > 3) f.head = bearing(prev.p, f.p);
  if (f.head == null || isNaN(f.head) || f.head < 0) f.head = f.speed > 1.5 ? prev?.head : null;
  if (f.head == null) f.head = S.compass ?? prev?.head ?? null;
  f.t = now; const first = !S.fix; S.fix = f; areaCheck(f, first); marker?.getElement().classList.remove('lost');
  const mv = f.speed > 2 ? f.head : null;
  S.snap = S.roads.snap(f.p, { head: mv, speed: f.speed, prev: S.snap?.e, max: Math.min(60, Math.max(28, f.acc * 1.3)) });
  let tgt = f.p, br = f.head ?? 0;
  if (S.route) { const r = navStep(f, mv); if (r) { tgt = r.q; br = r.br; } }
  else if (S.snap && f.speed > 1.5 && S.snap.d < Math.max(18, f.acc)) { tgt = S.snap.q; if (f.head == null || Math.abs(angDiff(f.head, S.snap.br)) < 50) br = S.snap.br; }
  camCheck(f, mv); liveMove(f);
  if (!S.route && f.speed > 2) { const m = f.speed * .7, a = br * Math.PI / 180; tgt = [tgt[0] + Math.sin(a) * m / kx(tgt[1]), tgt[1] + Math.cos(a) * m / KY]; }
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
  const R = Math.min(f.acc, 500), ring = []; for (let i = 0; i <= 36; i++) { const a = i * Math.PI / 18; ring.push([f.p[0] + Math.cos(a) * R / kx(f.p[1]), f.p[1] + Math.sin(a) * R / KY]); }
  setData('acc', R > 12 ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } } : empty());
}
function setData(k, d) { S.data[k] = d; S.map.getSource(k)?.setData(d); }

let areaAt = null;
async function areaCheck(f, first) {            // yangi viloyatga kirganda uning ko'chalari o'zi yuklanadi
  if (!first && areaAt && dist(areaAt, f.p) < 3000) return; areaAt = f.p; const R = regionsNear(f.p); if (!R.length) return;
  if (first && !S.sim) for (const k of new Set(['baza', ...regionsNear(f.p, 0)])) if (!packOk(region(k), false)) downloadPack(k, false, true);
  await ensureRoads(R);
}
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
  for (const s of R.steps) if (s.type === 'via' && !s.gone && s.at < R.d + 25) { s.gone = true; S.via.shift(); viaM.shift()?.remove(); say('Oraliq nuqtaga yetdingiz'); }
  const i = R.steps.findIndex(s => s.at > R.d + 4), s = R.steps[i], to = s.at - R.d; R.next = s; R.toNext = to;
  $('t-ic').innerHTML = turnIcon(s) + (s.type === 'round' ? `<i>${s.exit}</i>` : '');
  $('t-d').textContent = fmtDist(to); $('t-n').textContent = turnText(s) + (s.name ? ` · ${s.name}` : '');
  const nx = R.steps[i + 1]; $('then').hidden = !(nx && nx.at - s.at < 250 && to < 600); if (nx) $('then').innerHTML = 'Keyin ' + turnIcon(nx);
  const tl = remaining(R, R.d);
  $('n-km').textContent = fmtDist(left); $('n-time').textContent = tl >= 3570 ? `${Math.round(tl / 60) / 60 | 0}:${String(Math.round(tl / 60) % 60).padStart(2, '0')}` : fmtTime(tl); $('n-tl').textContent = tl >= 3570 ? 'soat qoldi' : 'qoldi'; $('n-eta').textContent = new Date(Date.now() + tl * 1000).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
  // ovoz: uzoqdan, yaqindan va burilish oldida
  const v = Math.max(f.speed, 5), lv = to < Math.max(35, v * 4) ? 3 : to < Math.max(180, v * 14) ? 2 : to < 1100 && to > 700 && v > 14 ? 1 : 0;
  s.said ??= 0;
  if (lv > s.said) { s.said = lv; if (!(s.type === 'end' && lv === 3)) say(lv === 3 ? (s.type === 'round' ? 'Hozir ' + turnSay(s) : 'Hozir ' + turnSay(s)) : `${sayDist(to)} soʻng ${turnSay(s)}`); }
  drawRoute(R.d);
  return atRoute(R, R.d + Math.min(f.speed * .9, 35));
}
function calc(from, stops, o = {}) {            // from -> oraliq nuqtalar -> manzil
  const L = []; let a = from; for (const p of stops) { const r = S.roads.route(a, p, a === from ? o : { pen: o.pen }); if (!r) return null; L.push(r); a = p; } return joinRoutes(L);
}
const stopsLeft = () => [...S.via.map(v => v.p), S.dest.p];
function reroute(f) {
  const R = calc(f.p, stopsLeft(), { head: f.speed > 2 ? f.head : null, speed: f.speed });
  if (!R) { S.route.off = 0; return; }
  S.route = R; say('Marshrut qayta tuzildi'); drawRoute(); if (S.sim) S.sim.d = 0;
}
function startNav(sim) {
  S.route = S.plan; S.plan = null; setData('alt', empty()); $('sheet').hidden = true; $('find').hidden = true; $('turn').hidden = false; $('nav').hidden = false;
  S.headUp = true; S.follow = true; const R = S.route;
  if (sim) { S.sim = { d: 0, v: 0 }; $('warn').hidden = true; simTick(); }
  else if (S.fix) onFix({ ...S.fix });
  setFollow(true); say(`Yoʻlga chiqdik. Masofa ${R.length > 950 ? num(Math.round(R.length / 1000)) + ' kilometr' : num(Math.round(R.length / 50) * 50) + ' metr'}`);
  const r = store.get('recent', []).filter(x => x.n !== S.dest.n); r.unshift(S.dest); store.set('recent', r.slice(0, 12));
}
function simTick() {
  if (!S.sim || !S.route) return; const R = S.route, i = R.parts.findIndex(p => p.d1 > S.sim.d), lim = R.parts[Math.max(0, i)].v;
  const nx = R.steps.find(s => s.at > S.sim.d + 1), goal = nx && nx.at - S.sim.d < 70 && nx.type !== 'end' ? Math.min(lim, 8) : lim;
  S.sim.v += Math.max(-5, Math.min(3, goal - S.sim.v)); S.sim.d += S.sim.v; const q = atRoute(R, S.sim.d);
  note('Sinov yurishi: haqiqiy GPS emas', 'info');
  onFix({ p: q.q, acc: 5, speed: S.sim.v, head: q.br, alt: null }); S.simT = setTimeout(simTick, 1000);
}
function stopNav() {
  if (S.sim) { clearTimeout(S.simT); S.sim = null; if ($('warn').textContent.startsWith('Sinov')) note(''); }
  S.route = null; S.plan = null; S.via = []; viaM.forEach(m => m.remove()); viaM = []; setData('alt', empty()); destM?.remove(); destM = null; drawRoute(); $('turn').hidden = $('nav').hidden = $('then').hidden = true; $('find').hidden = false; $('where').hidden = false;
}

/* ---------- manzil tanlash ---------- */
let destM, viaM = [], chooseId = 0;
const pin = (p, c) => new maplibregl.Marker({ color: c }).setLngLat(p).addTo(S.map);
async function choose(d) {                      // d: {n, sub, p, x?: {t,h,a,s}}
  if (d.x?.of === 2) { S.addVia = false; const sh = $('sheet'); sh.dataset.v = ''; sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>${esc(d.n)}</h2><p>${esc([d.sub, d.x.s].filter(Boolean).join(' · '))}</p><p>Hokimlik qarorida bor koʻcha. Mahallasining xaritadagi oʻrni topilmagani uchun yoʻl koʻrsatib boʻlmaydi.</p>`; sh.hidden = false; sh.querySelector('.x').onclick = () => sh.hidden = true; return; }
  if (S.addVia) { S.addVia = false; if (S.via.length < 4) { S.via.push(d); viaM.push(pin(d.p, '#e07b1f')); } d = S.dest; } else { S.dest = d; S.via = []; viaM.forEach(m => m.remove()); viaM = []; }
  const id = ++chooseId; destM?.remove(); destM = pin(d.p, '#d8342b'); S.follow = false; $('b-me').classList.remove('on');
  const from = S.fix?.p || S.map.getCenter().toArray(), sh = $('sheet'); sh.dataset.v = 'dest'; S.plan = null; S.alts = [];
  const paint = (busy) => {
    const [x, y] = d.p, R = S.plan, X = d.x || {};
    sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>${esc(d.n)}</h2><p>${esc([d.sub, X.s, X.a].filter(Boolean).join(' · '))}</p>${X.of ? '<p>Hokimlik qarorida bor koʻcha. Aniq chizigʻi hali nomaʼlum, shuning uchun yoʻl mahallasigacha koʻrsatiladi.</p>' : ''}${X.h ? `<p>Ish vaqti: ${esc(X.h)}</p>` : ''}${X.t ? `<p><a class="tel" href="tel:${esc(X.t.replace(/[^+\d]/g, ''))}">${esc(X.t)}</a></p>` : ''}${S.via.length ? `<p>Orqali: ${esc(S.via.map(v => v.n).join(', '))}</p>` : ''}` +
      (busy ? '<p class="big">Yoʻl hisoblanmoqda…</p>' : S.alts.length ? `<div class="alts">${S.alts.map((r, i) => `<button data-a="${i}" class="${r === R ? 'sel' : ''}"><b>${fmtTime(r.time)}</b><span>${fmtDist(r.length)}${i === 0 ? ' · eng tez' : ''}</span></button>`).join('')}</div>${S.fix ? '' : '<p>GPS hali yoʻq, hisob xarita markazidan.</p>'}${R.gap > 60 ? `<p>Yoʻl manzildan ${fmtDist(R.gap)} narida tugaydi.</p>` : ''}` : '<p class="big">Bu joyga avtomobil yoʻli topilmadi</p>') +
      `<div class="acts">${R ? `<button class="p" ${S.fix ? '' : 'disabled style="opacity:.5"'}>Yoʻlga chiqish</button><button class="s">Sinab koʻrish</button><button class="v">Oraliq nuqta</button>` : ''}<button class="h">Joyni yuborish</button><a href="yandexnavi://build_route_on_map?lat_to=${y}&lon_to=${x}">Yandex Navigator</a></div>`;
    sh.hidden = false; $('where').hidden = true; const q = c => sh.querySelector(c);
    q('.x').onclick = () => { sh.hidden = true; chooseId++; stopNav(); if (V1.p) setFollow(true, true); };
    if (R) { q('.p').onclick = () => { $('where').hidden = false; startNav(false); }; q('.s').onclick = () => { $('where').hidden = false; startNav(true); }; q('.v').onclick = () => { S.addVia = true; openSearch('Oraliq nuqta: joy nomi yoki turi'); }; }
    q('.h').onclick = () => share(d.n, d.p); sh.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { S.plan = S.alts[b.dataset.a]; paint(); showPlan(); });
  };
  const showPlan = fit => { const R = S.plan; setData('route', R ? line(R.pts) : empty()); setData('alt', { type: 'FeatureCollection', features: S.alts.filter(r => r !== R).map(r => line(r.pts)) }); if (!fit) return;
    if (!R) return S.map.easeTo({ center: d.p, zoom: 14 }); const b = new maplibregl.LngLatBounds(); for (const r of S.alts) for (let i = 0; i < r.pts.length; i += 5) b.extend(r.pts[i]); b.extend(d.p); S.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); const land = innerWidth > innerHeight; S.map.fitBounds(b, { padding: land ? { left: 420, right: 90, top: 40, bottom: 40 } : { top: 130, bottom: Math.min(420, innerHeight * .46), left: 50, right: 80 }, bearing: 0, pitch: 0, duration: 700, maxZoom: 16.5 }); };
  setData('route', empty()); setData('alt', empty()); paint(true); await sleep(30);
  await ensureRoads([from, ...stopsLeft()].flatMap(p => regionsNear(p, 5000).slice(0, 2))); if (id !== chooseId) return;
  const o = { head: S.fix?.speed > 2 ? S.fix.head : null, speed: S.fix?.speed }, R = calc(from, stopsLeft(), o); S.plan = R; S.alts = R ? [R] : []; paint(); showPlan(true);
  if (!R || R.length < 1500) return; const pen = new Set();
  for (let k = 0; k < 2; k++) {                 // muqobil yo'llar: ishlatilgan yo'llarga jarima qo'yib qayta qidiramiz
    await sleep(60); if (id !== chooseId || S.route) return; for (const p of S.alts[S.alts.length - 1].parts) pen.add(p.e);
    const A = calc(from, stopsLeft(), { ...o, pen }); if (!A || A.time > R.time * 1.4) continue;
    const same = r => { const s = new Set(r.parts.map(p => p.e)); return A.parts.reduce((a, p) => a + (s.has(p.e) ? p.d1 - p.d0 : 0), 0) / A.length; };
    if (S.alts.every(r => same(r) < .75) && id === chooseId && !S.route) { S.alts.push(A); paint(); showPlan(true); }
  }
}
function share(n, p) { const u = `https://maps.apple.com/?ll=${p[1].toFixed(6)},${p[0].toFixed(6)}&q=${encodeURIComponent(n)}`; navigator.share ? navigator.share({ title: n, url: u }).catch(() => {}) : navigator.clipboard?.writeText(u).then(() => note('Havola nusxalandi', 'info', 3000)); }
async function pickPoint(p) { await ensureRoads(regionsNear(p, 0)); const s = S.roads.snap(p, { max: 60 }), d = describe(p, s?.e); choose({ n: d.road, sub: `${d.sub} · ${p[1].toFixed(5)}, ${p[0].toFixed(5)}`, p }); }

/* ---------- qidiruv ---------- */
const CY = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', қ: 'q', ғ: 'g', ҳ: 'h', ў: 'o' };
const fold = s => s.toLowerCase().replace(/[\u0400-\u04ff]/g, c => CY[c] ?? c).replace(/[^a-z0-9 ]/g, '').replace(/h/g, 'x').replace(/q/g, 'k').replace(/w/g, 'v').trim();
let INDEX, indexing;
const CHIPS = [['fuel', 'Zapravka'], ['food,cafe,tea,fast', 'Ovqatlanish'], ['pharm', 'Dorixona'], ['hospital,clinic', 'Shifoxona'], ['mosque', 'Masjid'], ['atm,bank,money', 'Bank, bankomat'], ['auto,wash', 'Avtoservis'], ['hotel', 'Mehmonxona'], ['market,mall,super,shop', 'Doʻkon, bozor'], ['charge', 'Elektr quvvat'], ['wc', 'Hojatxona'], ['park_car', 'Turargoh'], ['police', 'Ichki ishlar'], ['sight,museum,view', 'Diqqatga sazovor']];
const PG = {};
function buildIndex() {
  return indexing ??= (async () => {
    const Q = JSON.parse(new TextDecoder().decode(await F['baza.qidiruv.bin'].unzip())), C = S.info.counties, W = { cap: 0, city: .3, town: 1, village: 2 };
    let tk = performance.now(); const br = async () => { if (performance.now() - tk > 14) { await sleep(6); tk = performance.now(); } };
    const A = S.info.places.map(p => ({ n: p[0], k: KIND[p[1]] || p[1], p: [p[2], p[3]], ci: p[4], w: W[p[1]] ?? 3, f: fold(p[0]), g: fold(p[5] || '') }));
    for (const p of Q.st) { await br(); A.push({ n: p[0], k: 'koʻcha', p: [p[1], p[2]], ci: p[3], w: 3, f: fold(p[0]), g: '' }); }
    for (const p of Q.poi) { await br(); A.push({ n: p[0], k: POIK[p[1]] || 'joy', c: p[1], p: [p[2], p[3]], ci: p[4], w: ['air', 'suv', 'market', 'uni', 'hospital', 'rail', 'metro'].includes(p[1]) ? 2.5 : 4, x: { a: p[5], s: p[6], t: p[7], h: p[8] }, f: fold(p[0]), g: PG[p[1]] ??= fold(POIK[p[1]] || '') }); }
    if (window.loadOff || typeof loadOff === 'function') { await loadOff(); await offIndex(A, br); } INDEX = A; for (const x of store.get('names', [])) buildIndexAdd(x.n, x.p); void C;
  })().catch(e => { indexing = null; throw e; });
}
const inName = x => x.ci >= 0 ? cname(S.info.counties[x.ci]) : '';
function near(a, b) {                           // bitta-ikkita harf xatosiga chidamli
  const m = a.length <= 4 ? 0 : a.length < 8 ? 1 : 2; if (!m || Math.abs(a.length - b.length) > m) return false; let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const q = [i]; let mn = i; for (let j = 1; j <= b.length; j++) { q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (q[j] < mn) mn = q[j]; } if (mn > m) return false; p = q; } return p[b.length] <= m;
}
let cg;
function find(q) {
  const m = q.match(/^\s*(\d{2}[.,]\d+)[\s,;]+(\d{2}[.,]\d+)\s*$/); if (m) { let a = +m[1].replace(',', '.'), b = +m[2].replace(',', '.'); if (a > b) [a, b] = [b, a]; return [{ n: `${a}, ${b}`, k: 'koordinata', p: [b, a], ci: -1 }]; }
  const f = fold(q); if (!f) return []; const me = S.fix?.p || S.map.getCenter().toArray(), W = f.split(' '), out = [];
  const add = (s, x) => out.push([s * 3 + x.w + Math.min(6, Math.log2(1 + dist(me, x.p) / 3000)), x]);
  cg ??= S.info.counties.map(c => fold(c.n + ' ' + region(c.r).nom));
  const last = W.length > 1 ? W[W.length - 1] : '', head = last ? W.slice(0, -1).join(' ') : '';
  for (const x of INDEX) { const s = last && x.f.startsWith(head) && cg[x.ci]?.includes(last) && x.f !== f ? (x.w < 1 ? 0 : 1.2) : x.f === f ? 0 : x.f.startsWith(f) ? 1 : (' ' + x.f).includes(' ' + f) ? 2 : W.every(w => x.f.includes(w) || x.g.includes(w)) ? 4 : W.length > 1 && W.every(w => x.f.includes(w) || x.g.includes(w) || cg[x.ci]?.includes(w)) ? 4.2 : -1; if (s >= 0) add(s, x); }
  if (out.length < 5) for (const x of INDEX) if (near(f, x.f)) add(x.w < 2.5 ? 2.5 : 4, x); else if (x.f.includes(' ') && near(f, x.f.split(' ')[0])) add(5, x);
  const seen = new Set(); return out.sort((a, b) => a[0] - b[0]).map(x => x[1]).filter(x => { const k = x.f + x.ci + x.k; return !seen.has(k) && seen.add(k); }).slice(0, 50);
}
function byKind(k) {                            // toifa bo'yicha: yo'lda bo'lsa marshrut bo'ylab oldindagilar
  const c = new Set(k.split(',')), me = S.fix?.p || S.map.getCenter().toArray(), R = S.route, L = [];
  for (const x of INDEX) if (x.c && c.has(x.c)) { if (Math.abs(x.p[1] - me[1]) > 1.2 || Math.abs(x.p[0] - me[0]) > 1.6) continue; const d = dist(me, x.p); if (R) { if (d > 90000) continue; const o = onRoute(R, x.p); if (o && o.d < 1200 && o.at > (R.d || 0)) L.push([o.at - (R.d || 0), x]); } else L.push([d, x]); }
  return L.sort((a, b) => a[0] - b[0]).slice(0, 50).map(x => ({ ...x[1], d: x[0] }));
}
let chip = null;
function openSearch(ph) { $('q').placeholder = ph || 'Shahar, koʻcha, joy yoki tashkilot'; $('q').value = ''; chip = null; $('search').hidden = false; showResults(); if (!INDEX) buildIndex().then(showResults, () => { $('res').innerHTML = '<h3>Qidiruv bazasi yuklanmadi. Internetni tekshiring.</h3>'; }); }
function showResults() {
  const q = $('q').value, me = S.fix?.p; let L, h = '';
  $('chips').innerHTML = CHIPS.map(c => `<button data-c="${c[0]}" class="${chip === c[0] ? 'sel' : ''}">${c[1]}</button>`).join('');
  if (!INDEX) { L = []; h = 'Qidiruv bazasi yuklanmoqda…'; }
  else if (chip && !q.trim()) { L = byKind(chip); h = S.route ? 'Yoʻlingiz ustida, oldinda' : 'Eng yaqinlari'; }
  else if (q.trim()) L = find(q); else { const r = store.get('recent', []); L = [...r.map(x => ({ n: x.n, k: '', c0: x.sub, p: x.p, x: x.x })), ...INDEX.filter(x => x.w === 0)]; h = r.length ? 'Oxirgi manzillar va shaharlar' : 'Shaharlar'; }
  $('res').innerHTML = (h ? `<h3>${h}</h3>` : '') + (L.length ? L.map((x, i) => `<button data-i="${i}"><b>${esc(x.n)}</b><i>${x.x?.of === 2 ? '' : x.d != null ? fmtDist(x.d) : me ? fmtDist(dist(me, x.p)) : ''}</i><span>${esc([x.k, x.x?.s, x.x?.a, x.c0 ?? inName(x)].filter(Boolean).join(', '))}</span></button>`).join('') : INDEX ? '<h3>Topilmadi. Koordinata ham yozish mumkin: 41.311, 69.279. Yoki xaritada joyni bosib turing.</h3>' : '');
  $('res').onclick = e => { const b = e.target.closest('button'); if (!b) return; const x = L[b.dataset.i]; $('q').blur(); $('search').hidden = true; const d = { n: x.n, sub: [x.k, x.c0 ?? inName(x)].filter(Boolean).join(', '), p: x.p, x: x.x }; if (S.route) return addStop(d); choose(d); };
}
async function addStop(d) {                     // yurish paytida oraliq nuqta qo'shish
  if (S.sim || !S.fix) return; await ensureRoads(regionsNear(d.p, 0)); S.via.unshift(d); const R = calc(S.fix.p, stopsLeft(), { head: S.fix.speed > 2 ? S.fix.head : null, speed: S.fix.speed });
  if (!R) { S.via.shift(); return note('Bu joyga yoʻl topilmadi.', '', 4000); } viaM.unshift(pin(d.p, '#e07b1f')); S.route = R; drawRoute(); setFollow(true); say('Oraliq nuqta qoʻshildi');
}

/* ---------- tugmalar ---------- */
new ResizeObserver(() => document.documentElement.style.setProperty('--card-h', $('where').offsetHeight + 'px')).observe($('where'));
const VO = { true: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h4l5 4v-13l-5 4zM16.500 9q2 3 0 6M19 6.500q4 5.500 0 11"/></svg>', false: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h4l5 4v-13l-5 4zM17 9.500l5 5M22 9.500l-5 5"/></svg>' };
function layersSheet() {
  const sh = $('sheet'); sh.dataset.v = ''; const b = (g, v, t) => `<button data-g="${g}" data-v="${v}" class="${String(S[g]) === v ? 'sel' : ''}">${t}</button>`;
  sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>Xarita turi</h2><div class="acts">${b('sat', 'false', 'Sxema')}${b('sat', 'true', 'Sunʼiy yoʻldosh')}</div><div class="acts" style="grid-template-columns:1fr 1fr 1fr">${b('theme', 'auto', 'Avto')}${b('theme', 'day', 'Kunduzgi')}${b('theme', 'night', 'Tungi')}</div><div class="acts"><button data-r="1" class="${S.relief ? 'sel' : ''}">Hajmli relyef</button><button data-o="1">Oflayn xaritalar</button><button data-c="1">Radarlar</button><button data-n="1">Koʻcha nomlari</button></div><p id="attr">Xarita: © OpenStreetMap hissadorlari, Overture Maps (${PK.sana}). Suratlar: Copernicus Sentinel-2 (2026-yil sentabr–oktabr); internet borida Esri, Maxar. Relyef: Mapzen, AWS Terrain Tiles. Rasmiy koʻcha roʻyxati: hokimlik qarorlari, lex.uz. Belgilar: Maki.</p>`;
  sh.querySelector('[data-r]').onclick = () => { if (!navigator.onLine) return note('Relyef uchun internet kerak.', 'info', 3000); S.relief = !S.relief; applyStyle(); layersSheet(); }; sh.querySelector('[data-o]').onclick = packsSheet; sh.querySelector('[data-c]').onclick = radarSheet; sh.querySelector('[data-n]').onclick = namesSheet;
  sh.hidden = false; sh.querySelector('.x').onclick = () => sh.hidden = true;
  sh.querySelectorAll('[data-g]').forEach(x => x.onclick = () => { S[x.dataset.g] = x.dataset.g === 'sat' ? x.dataset.v === 'true' : x.dataset.v; store.set(x.dataset.g, S[x.dataset.g]); applyStyle(); if (S.live) liveLoad(); layersSheet(); });
}
function wire() {
  $('find').onclick = () => { S.addVia = false; openSearch(); $('q').focus(); }; $('b-find').onclick = () => openSearch('Yoʻl ustida: joy nomi yoki turi');
  $('chips').onclick = e => { const b = e.target.closest('button'); if (!b) return; chip = chip === b.dataset.c ? null : b.dataset.c; $('q').value = ''; $('q').blur(); showResults(); };
  let qT; $('q').oninput = () => { clearTimeout(qT); qT = setTimeout(showResults, 150); }; $('q-x').onclick = () => { S.addVia = false; $('q').blur(); $('search').hidden = true; };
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
  m.on('click', 'poi', e => { if (S.route) return; const f = e.features[0]; const q = f.properties, p = f.geometry.coordinates; choose({ n: q.n, sub: [POIK[q.c], cname(county(p))].filter(Boolean).join(', '), p, x: { s: q.s, t: q.t, h: q.h, a: q.a } }); });
  wireExtras();
  for (const l of ['n-lake', 'n-lakeb', 'n-nat', 'n-vil', 'n-ham', 'n-town', 'n-city', 'n-cap']) m.on('click', l, e => { if (S.route || e.done) return; e.done = 1; if (m.queryRenderedFeatures(e.point, { layers: ['poi', 'cams'] }).length) return; const f = e.features[0], p = f.geometry.type === 'Point' ? f.geometry.coordinates : [e.lngLat.lng, e.lngLat.lat]; choose({ n: f.properties.n, sub: cname(county(p)), p }); });
  addEventListener('resize', () => { if (S.follow && V1.p) camera(); }); addEventListener('online', () => applyStyle()); addEventListener('offline', () => applyStyle());
}
function zoom(d) { if (S.live) { S.live.z = Math.max(8, Math.min(19, S.live.z + d)); return liveLoad(); } if (S.follow && V1.p) { S.userZoom = Math.max(6, Math.min(19, (S.userZoom ?? V1.z) + d)); V1.z = S.userZoom; camera(); } else S.map.zoomTo(S.map.getZoom() + d); }

/* ---------- ishga tushirish ---------- */
const ready = (async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  $('s-add').hidden = navigator.standalone !== false; globalThis.caches?.keys().then(L => L.filter(n => n.startsWith('xarita-')).forEach(n => caches.delete(n))).catch(() => {});
  await initPacks(); const [ib] = await Promise.all([F['baza.info.bin'].unzip(), roadPart('baza')]);
  S.info = JSON.parse(new TextDecoder().decode(ib)); S.info.names = S.info.names.slice(); await ensureRoads(['baza']); drawCams();
  S.map = new maplibregl.Map({ container: 'map', style: applyStyle(true), center: [65.2, 40.9], zoom: 5.3, maxBounds: [[52, 34.5], [77, 48]], minZoom: 4.5, maxZoom: 19.8, maxPitch: 65, attributionControl: false, fadeDuration: 150 });
  S.map.touchZoomRotate.enableRotation(); addIcons(S.map); S.map.on('styleimagemissing', () => addIcons(S.map)); S.map.on('styledata', () => addIcons(S.map)); S.map.on('error', e => { const m = e.error?.message || ''; if (m !== 'yoʻq') console.warn(m); }); wire();
})();
ready.catch(e => { console.error(e); $('s-note').textContent = 'Xarita yuklanmadi. Internetni tekshirib, sahifani qayta oching.'; });
$('go').onclick = async () => {
  // ruxsatlar aynan bosish paytida so'ralishi shart (iOS qoidasi)
  try { const D = window.DeviceOrientationEvent; const p = D?.requestPermission ? D.requestPermission() : Promise.resolve('granted'); p.then(r => r === 'granted' && ['deviceorientation', 'deviceorientationabsolute'].forEach(n => addEventListener(n, onCompass))).catch(() => {}); } catch {}
  audioOn(); say('Oq yoʻl'); keepAwake(); $('go').textContent = 'Yuklanmoqda…';
  try { await ready; } catch { $('go').textContent = 'Qayta urinish'; $('go').onclick = () => location.reload(); return; }
  S.started = true; S.lastFixAt = performance.now(); $('start').hidden = true; $('b-me').classList.add('on'); startGps(); refreshCams(); if (UPD) setTimeout(() => UPD.L.reduce((a, f) => a + f.size, 0) < 9e7 ? updatePacks() : note('Xaritaning yangi nashri bor: Qatlamlar → Oflayn xaritalar.', 'info', 7000), 7000); setTimeout(() => buildIndex().catch(() => {}), 4000);
};
