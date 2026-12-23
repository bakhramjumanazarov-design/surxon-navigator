'use strict';
// Ko'cha nomlari: hokimlik qarorlaridagi rasmiy ro'yxat + Kadastr agentligi ochiq geoportali (telefondan, faqat bosilganda)

/* ---------- rasmiy ro'yxat ---------- */
let OFF = null, offWait;
const nkey = n => fold(n).replace(/\b(kocxasi|kocxa|kosxesi|tor|berk|sxox|yoli|otisx)\b/g, '').replace(/\s+/g, ' ').trim();
const loadOff = () => offWait ??= (async () => { if (!F['baza.rasmiy.bin']) return OFF = []; const L = JSON.parse(new TextDecoder().decode(await F['baza.rasmiy.bin'].unzip())); return OFF = L.map(o => ({ c: o[0], m: o[1], p: o[2] ? [o[2], o[3]] : null, s: o[4] })); })().catch(e => { offWait = null; console.warn('rasmiy', e); return []; });
const offName = n => /koʻcha|yoʻli$|prospekti$|guzari$/.test(n) ? n : n + ' koʻchasi';
const mid = c => { const b = S.info.counties[c].b; return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
async function offIndex(A, br) {               // qidiruvga: xaritada hali chizig'i topilmagan rasmiy ko'chalar
  if (!OFF) return 0;
  const have = new Set(); for (const x of A) if (x.k === 'koʻcha') have.add(x.ci + nkey(x.n)); let n = 0;
  for (const o of OFF) { const g = fold(o.m); for (const s of o.s) { await br(); const hk = o.c + nkey(s); if (have.has(hk)) continue; if (!o.p) have.add(hk); A.push({ n: offName(s), k: 'koʻcha', p: o.p || mid(o.c), ci: o.c, w: o.p ? 3.4 : 4, x: { s: o.m ? o.m + ' mahallasi' : '', of: o.p ? 1 : 2 }, f: fold(offName(s)), g }); n++; } }
  return n;
}
function offNear(p) {                           // shu joyga eng yaqin mahallalarning, hali xaritada yo'q ko'chalari
  const ci = S.info.counties.indexOf(county(p)), d0 = o => dist(o.p, p), used = new Set(); if (!OFF) return { near: [], all: [] };
  if (INDEX) for (const x of INDEX) if (x.k === 'koʻcha' && !x.x?.of && x.ci === ci && dist(x.p, p) < 6000) used.add(nkey(x.n)); for (const x of store.get('names', [])) if (dist(x.p, p) < 6000) used.add(nkey(x.n));
  const C = OFF.filter(o => o.c === ci), N = C.filter(o => o.p && d0(o) < 5000).sort((a, b) => d0(a) - d0(b)).slice(0, 3), near = [];
  for (const o of N) for (const s of o.s) if (!used.has(nkey(s))) near.push({ n: offName(s), m: o.m });
  return { near, all: [...new Set(C.flatMap(o => o.s))].map(offName) };
}
function offSuggest(p) {                        // nom qo'yish oynasidagi takliflar
  const inp = $('nm'), box = $('sg'); if (!box) return; const D = offNear(p);
  const paint = () => {
    const q = fold(inp.value), L = q ? [...new Set([...D.near.map(x => x.n), ...D.all])].filter(n => (' ' + fold(n)).includes(' ' + q) || q.length > 3 && near(q, fold(n).split(' ')[0])).slice(0, 14) : D.near.slice(0, 40).map(x => x.n);
    box.innerHTML = L.length ? `<p>${q ? 'Rasmiy roʻyxatdan' : `Rasmiy roʻyxatda ${esc([...new Set(D.near.slice(0, 40).map(x => x.m).filter(Boolean))].join(', '))} mahallasi koʻchalari`}. Lavhadagisini tanlang:</p><div class="sg">${L.map(n => `<button>${esc(n)}</button>`).join('')}</div>` : '';
    box.querySelectorAll('button').forEach(b => b.onclick = () => { inp.value = b.textContent; inp.blur(); box.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b)); });
  }; inp.addEventListener('input', paint); paint();
}

/* ---------- kadastr geoportali (ArcGIS REST) ---------- */
let KAD = store.get('kad', []), kadDone = new Set(), kadMsg = '', kadStop = false;
const saveKad = () => DB.put('f', 'kad', { L: KAD, d: [...kadDone] }).then(() => localStorage.removeItem('sx-kad')).catch(e => console.warn('kadastr saqlanmadi', e));
const kkey = (x, y) => x.toFixed(4) + y.toFixed(4);
async function loadKad() { const r = await DB.get('f', 'kad').catch(() => null); if (r?.L) { const h = new Set(r.L.map(k => kkey(k[1], k[2]))); KAD = [...r.L, ...KAD.filter(k => !h.has(kkey(k[1], k[2])))]; kadDone = new Set(r.d || []); } if (!KAD.length) return; if (localStorage.getItem('sx-kad')) saveKad(); if (S.roads) loadMyNames(); }
const KB = localStorage.getItem('sx-kb') || 'https://db.ngis.uz/db/rest/services';
const KST = /k[oоu][ʻʼ'`‘’´]?\s?ch(?:a|asi)(?![a-zа-я])|к[ўу]ча(?:си)?(?![а-я])|к[- ]си(?![а-я])|улица|(?:^|\s)ул\.|ulitsa|(?:^|\s)ul\.|street|проезд|proyezd|тупик|tupik|k[oó]she(?:si)?/i;
const CL = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: 'ʼ', ь: '', ы: 'i', э: 'e', ю: 'yu', я: 'ya', ў: 'oʻ', қ: 'q', ғ: 'gʻ', ҳ: 'h' };
const toLat = s => s.replace(/[\u0400-\u04ff]/g, (c, i) => { const l = c.toLowerCase(); let r = l === 'е' && (i === 0 || /[^\u0400-\u04ff]|[аеёиоуэюяўъ]/i.test(s[i - 1])) ? 'ye' : CL[l] ?? c; return c === l ? r : r.charAt(0).toUpperCase() + r.slice(1); });
function streetOf(v) {                          // manzil satridan ko'cha nomi: "…, Bobur ko'chasi, 12-uy" -> "Bobur koʻchasi"
  if (typeof v !== 'string' || v.length < 5 || v.length > 400) return null; let q = v.split(/[,;|]/).map(x => x.trim()).find(x => KST.test(x)); if (!q) return null;
  q = q.replace(/(k[oоu][ʻʼ'`‘’´]?\s?ch(?:asi|a)|к[ўу]ча(?:си)?|к[- ]си|k[oó]she(?:si)?)\s*\.?\s*\d.*$/i, '$1'); let n = toLat(q).replace(/['`‘’´ʼ]/g, 'ʻ'); const low = n.toLowerCase(), t = /\btor\b|proyezd/.test(low) ? 'tor koʻchasi' : /\bberk\b|tupik/.test(low) ? 'berk koʻchasi' : /\bsho[hx]\b/.test(low) ? 'shoh koʻchasi' : 'koʻchasi';
  n = n.replace(/^.*?\b(?:mfy|mahallasi|maxallasi|qishlog\S*|shahri|shaxri|tumani)\b\W*/i, '').replace(/k[ou]ʻ?\s?cha(?:si|sida|ning)?\.?|\bk[- ]si\b|\b(?:ulitsa|ulisa|ulitsasi|street|proyezd|tupik|tor|berk|sho[hx])\b|(?:^|\s)ul\./gi, ' ').replace(/\b\d+[\w/-]*\s*-?\s*(?:uy|dom|xonadon)\b.*$|\b(?:uy|dom|d\.|№).*$/i, '').replace(/\s+/g, ' ').replace(/^[\s.\-–"]+|[\s.\-–"]+$/g, '');
  n = n.replace(/^(\d+)\s*-?\s*(?:chi\s+)?([A-Za-zʻʼ].*)$/, '$2 $1');
  n = n.replace(/([oOgG])ʻ/g, '$1ʻ').replace(/([^oOgG])ʻ/g, '$1ʼ'); if (n.length < 2 || n.length > 45 || !/[a-z]{2}/i.test(n) || /^\d+$/.test(n)) return null;
  return (n[0].toUpperCase() + n.slice(1) + ' ' + t).replace(/ (\d+) (tor|berk) /, ' $1-$2 ');
}
// imlo farqlariga chidamli solishtirish: Moskva / Moskovskaya, Sebzar / Sebzor, Ezgulik 1 / 1-Ezgulik
const phon = n => nkey(n).replace(/\b(ul|ulisa|ulitsa)\b/g, '').replace(/(ovskaya|skaya|inskaya|ova|eva|ov|ev|a)\b/g, '').replace(/[aeiouy]/g, 'a').replace(/(.)\1+/g, '$1').split(/\s+/).filter(Boolean).sort().join(' ');
const sameSt = (a, b) => { const x = nkey(a), y = nkey(b), u = phon(a), w = phon(b); return x === y || x.length > 3 && y.length > 3 && (x.includes(y) || y.includes(x) || near(x, y)) || u.length > 2 && (u === w || near(u, w)); };
async function kj(path, q = {}) {
  const u = `${KB}${path}?${new URLSearchParams({ f: 'json', ...q })}`, r = await fetch(u, { signal: AbortSignal.timeout(25000), credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json(); if (j.error) throw new Error(j.error.message || 'xato ' + j.error.code); return j;
}
async function pool(L, n, f) { const o = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < L.length) { const k = i++; o[k] = await f(L[k], k).catch(e => ({ xato: e.message })); } })); return o; }
const env = (p, m) => { const dx = m / kx(p[1]), dy = m / KY; return { geometry: [p[0] - dx, p[1] - dy, p[0] + dx, p[1] + dy].map(v => v.toFixed(6)).join(), geometryType: 'esriGeometryEnvelope', inSR: 4326, spatialRel: 'esriSpatialRelIntersects', where: '1=1' }; };
const krank = s => /ko.?cha|street|ulits|ko.shalar/i.test(s) ? 3 : /manzil|addr|adres/i.test(s) ? 2.5 : /uzkad|turar|parcel|uchast|kadastr|yer|build|bino/i.test(s) ? 2 : 0;
async function kadDiscover(p, step, rep) {       // qaysi qatlamda ko'cha nomi borligini o'zi topadi
  const c = store.get('kad-l', null); if (c?.L?.length && Date.now() - c.t < 15 * DAY) return c.L;
  step('Portal qatlamlari oʻqilmoqda…'); const root = await kj(''), sv = [...(root.services || [])]; rep.papka = root.folders || [];
  for (const j of await pool((root.folders || []).filter(f => !/utilit|system|printing/i.test(f)).slice(0, 40), 3, f => kj('/' + encodeURIComponent(f)))) sv.push(...(j?.services || []));
  const S1 = sv.filter(s => /^(Map|Feature)Server$/.test(s.type)).sort((a, b) => krank(b.name) - krank(a.name)).slice(0, 45); rep.xizmat = sv.map(s => s.name + ':' + s.type).slice(0, 200);
  const M = await pool(S1, 3, s => kj(`/${s.name.split('/').map(encodeURIComponent).join('/')}/${s.type}`)), C = [];
  M.forEach((m, i) => { for (const l of m?.layers || []) if (!l.subLayerIds) C.push({ u: `/${S1[i].name.split('/').map(encodeURIComponent).join('/')}/${S1[i].type}/${l.id}`, n: S1[i].name + ' / ' + l.name, r: Math.max(krank(S1[i].name), krank(l.name)) }); });
  C.sort((a, b) => b.r - a.r); rep.qatlam = C.map(x => x.n).slice(0, 120); const L = []; rep.namuna = [];
  for (const l of C.slice(0, 40)) {
    if (L.length >= 3) break; step(`Tekshirilmoqda: ${l.n}`);
    try {
      const j = await kj(l.u + '/query', { ...env(p, 1500), outFields: '*', returnGeometry: false, resultRecordCount: 40 }), A = (j.features || []).slice(0, 40).map(f => f.attributes); if (A.length < 3) continue;
      const best = Object.keys(A[0]).map(k => [k, A.filter(a => streetOf(a[k])).length / A.length]).sort((a, b) => b[1] - a[1])[0], byName = Object.keys(A[0]).find(k => /(ko.?cha|street|ulits|kucha)/i.test(k) && A.filter(a => typeof a[k] === 'string' && a[k].trim().length > 2).length > A.length * .3);
      rep.namuna.push({ q: l.n, maydon: Object.keys(A[0]), misol: Object.fromEntries(Object.entries(A[0]).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 60) : v])) });
      if (best[1] >= .3) L.push({ u: l.u, n: l.n, k: best[0] }); else if (byName) L.push({ u: l.u, n: l.n, k: byName, bare: 1 });
    } catch (e) { rep.namuna.push({ q: l.n, xato: e.message }); }
  }
  if (L.length) store.set('kad-l', { t: Date.now(), L }); return L;
}
async function kadFetch(l, p, m, step, deep = 0) { // bitta qatlamdan hududdagi hamma yozuv: sahifalab, bo'lmasa hududni to'rtga bo'lib
  const O = [], q = { ...env(p, m), outFields: l.k, returnGeometry: true, outSR: 4326, geometryPrecision: 6 }; let off = 0, first = '';
  for (let i = 0; i < 40; i++) {
    const j = await kj(l.u + '/query', { ...q, ...(off ? { resultOffset: off } : {}), resultRecordCount: 1000 }), A = j.features || []; if (!A.length) break;
    const f0 = JSON.stringify(A[0]); if (i && f0 === first) { // server sahifalashni bilmaydi
      if (deep > 4) break; const h = m / 2, dx = h / kx(p[1]), dy = h / KY, seen = new Set(), U = []; for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (const r of await kadFetch(l, [p[0] + sx * dx, p[1] + sy * dy], h, step, deep + 1)) { const k = r.n + JSON.stringify(r.p || r.path[0][0]); if (!seen.has(k)) { seen.add(k); U.push(r); } } return U; }
    first ||= f0;
    for (const f of A) { const v = f.attributes[l.k], n = l.bare && typeof v === 'string' && !KST.test(v) ? streetOf(v + ' koʻchasi') : streetOf(v), g = f.geometry; if (!n || !g) continue;
      if (g.paths) O.push({ n, path: g.paths }); else { const r = g.rings?.[0] || (g.x != null ? [[g.x, g.y]] : null); if (!r) continue; let x = 0, y = 0; for (const c of r) { x += c[0]; y += c[1]; } O.push({ n, p: [x / r.length, y / r.length] }); } }
    off += A.length; step(`${l.n}: ${off} ta yozuv`); if (!j.exceededTransferLimit && A.length < 1000) break; await sleep(250);
  }
  return O;
}
function kadAssign(rec) {                       // uchastkalar -> eng yaqin ko'cha bo'lagi, ovoz berish
  const R = S.roads, V = new Map(), skip = e => R.cls[e] >= 8, add = (p, n, max) => { const s = R.snap(p, { max, skip }); if (!s) return; let v = V.get(s.e); if (!v) V.set(s.e, v = { t: 0, m: new Map(), q: s.q }); const k = nkey(n), o = v.m.get(k) || { n, c: 0 }; o.c++; v.t++; v.m.set(k, o); };
  for (const r of rec) if (r.p) add(r.p, r.n, 60); else for (const path of r.path) for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], k = Math.max(1, Math.ceil(dist(a, b) / 20)); for (let j = 0; j < k; j++) add([a[0] + (b[0] - a[0]) * (j + .5) / k, a[1] + (b[1] - a[1]) * (j + .5) / k], r.n, 15); }
  let ok = 0, all = 0; const N = [];
  for (const [e, v] of V) { const b = [...v.m.values()].sort((x, y) => y.c - x.c)[0]; const sh = b.c / v.t; if (!(b.c >= 4 && sh >= .75 || b.c === 3 && sh === 1)) continue; const w = b.c >= 7 && sh >= .85 ? 1 : 0; const cur = R.name[e] && !(R.fl[e] & 32) ? R.names[R.name[e] - 1] : '';
    if (cur) { if (!(R.fl[e] & 64)) { all++; if (sameSt(cur, b.n)) ok++; } } else { const g = R.geom(e * 2), m = g[g.length >> 1]; N.push({ e, w, n: b.n, p: g.length > 2 ? m : [(g[0][0] + g[1][0]) / 2, (g[0][1] + g[1][1]) / 2] }); } }
  return { N, ok, all };
}
function applyKad(L = KAD) {                    // rasmiy nomlarni yo'l tarmog'iga qo'yish
  const R = S.roads; if (!L.length) return 0; const ix = new Map(); let c = 0;
  for (const [n, x, y, w] of L) { const s = R.snap([x, y], { max: 8 }); if (!s || R.name[s.e] && !(R.fl[s.e] & 32)) continue; let i = ix.get(n); if (i == null) { i = R.names.indexOf(n); if (i < 0) { if (R.names.length > 65000) break; i = R.names.push(n) - 1; } ix.set(n, i); } R.name[s.e] = i + 1; w ? R.fl[s.e] &= ~32 : R.fl[s.e] |= 32; R.fl[s.e] |= 64; S.data.my.features.push({ type: 'Feature', properties: { n }, geometry: { type: 'LineString', coordinates: R.geom(s.e * 2) } }); c++; }
  return c;
}
let kadBusy = false, kadRep = null;
function kadAdd(N) { const have = kadAdd.h?.n === KAD ? kadAdd.h.s : (kadAdd.h = { n: KAD, s: new Set(KAD.map(k => kkey(k[1], k[2]))) }).s, A = []; for (const x of N) { const k = kkey(+x.p[0].toFixed(6), +x.p[1].toFixed(6)); if (have.has(k)) continue; have.add(k); const r = [x.n, +x.p[0].toFixed(6), +x.p[1].toFixed(6), x.w]; KAD.push(r); A.push(r); } if (A.length) { applyKad(A); setData('my', S.data.my); } return A; }
async function kadRun(p, m = 4000) {
  if (kadBusy) return; kadBusy = true; const step = t => { const e = $('k-st'); if (e) e.textContent = t; }, rep = kadRep = { sana: new Date().toISOString(), portal: KB };
  try {
    if (!navigator.onLine) throw new Error('internet yoʻq'); await ensureRoads(regionsNear(p, 0)); const L = await kadDiscover(p, step, rep); rep.tanlangan = L;
    if (!L.length) { step('Portal ochildi, lekin koʻcha nomi bor qatlam topilmadi. Hisobotni menga yuboring, moslab beraman.'); return; }
    let rec = []; for (const l of L.slice(0, 2)) { rec = rec.concat(await kadFetch(l, p, m, step)); if (rec.length > 300) break; } rep.yozuv = rec.length; step('Koʻchalarga joylanmoqda…'); await sleep(30);
    const { N, ok, all } = kadAssign(rec); rep.natija = { yangi: N.length, mos: ok, tekshirilgan: all };
    if (all >= 10 && ok / all < .5) { step(`Maʼlum koʻchalarda atigi ${Math.round(ok / all * 100)}% mos keldi, shuning uchun qoʻyilmadi. Hisobotni yuboring.`); return; }
    kadAdd(N); await saveKad(); const st = new Set(N.map(x => x.n)).size; for (const n of new Set(N.map(x => x.n))) buildIndexAdd(n, N.find(x => x.n === n).p);
    if (S.fix) showWhere(S.fix); step(N.length ? `${st} ta koʻchaga rasmiy nom qoʻyildi.${all ? ` Tekshiruv: maʼlum koʻchalarda ${Math.round(ok / all * 100)}% mos.` : ''}` : 'Bu atrofda yangi nom chiqmadi.');
  } catch (e) { rep.xato = e.name + ': ' + e.message; const net = e instanceof TypeError; if (net) rep.ochiq = await fetch(KB, { mode: 'no-cors', signal: AbortSignal.timeout(9000) }).then(() => 'server javob beradi, lekin brauzerga ruxsat bermaydi (CORS)', () => 'server javob bermadi'); step(net ? `Portalga ulanib boʻlmadi: ${rep.ochiq}. Hisobotni yuboring.` : `Olinmadi: ${e.message}. Hisobotni yuborishingiz mumkin.`); console.warn('kadastr', e); }
  finally { kadBusy = false; }
}
const GX = .036, GY = .027;                     // ~3 km kataklar
function kadCells(c) {                          // tumanda nomsiz ko'chasi bor kataklar, zichidan boshlab
  const R = S.roads, G = new Map(); for (let e = 0; e < R.ne; e++) { if (R.cls[e] >= 8 || R.cls[e] < 3 || R.name[e] && !(R.fl[e] & 32)) continue; const g = R.geom(e * 2), p = g[g.length >> 1]; if (p[0] < c.b[0] || p[0] > c.b[2] || p[1] < c.b[1] || p[1] > c.b[3]) continue; const k = Math.floor(p[0] / GX) + ',' + Math.floor(p[1] / GY); let z = G.get(k); if (!z) G.set(k, z = { k, n: 0, p }); z.n++; }
  return [...G.values()].filter(z => { const [x, y] = z.k.split(',').map(Number); z.c = [(x + .5) * GX, (y + .5) * GY]; return z.n >= 3 && (inCounty(z.p, c) || inCounty(z.c, c)); }).sort((a, b) => b.n - a.n);
}
async function kadDistrict(c) {
  if (kadBusy) return; kadBusy = true; kadStop = false; let quiet = 0; const rep = kadRep = { sana: new Date().toISOString(), portal: KB, tuman: c.n }, show = t => { kadMsg = t; const e = $('k-st'); if (e) e.textContent = t; else if (!$('nav').offsetParent && quiet++ % 3 === 0) note(t, 'info', 3500); }, names = new Set(); let ok = 0, all = 0, bad = 0, done = 0, err = ''; const start = KAD.length;
  try {
    if (!navigator.onLine) throw new Error('internet yoʻq'); keepAwake(); await ensureRoads([c.r]); const me = S.fix?.p && inCounty(S.fix.p, c) ? S.fix.p : null, Z = kadCells(c), T = Z.filter(z => !kadDone.has(z.k)); if (!T.length) return show(`${c.n}: hamma katak olingan. Kadastrdan jami ${KAD.length} boʻlak.`);
    const L = await kadDiscover(me || T[0].c, show, rep); rep.tanlangan = L; if (!L.length) return show('Koʻcha nomi bor qatlam topilmadi. Hisobotni yuboring.');
    for (const z of T) {
      if (kadStop) break; const m = GX / 2 * kx(z.c[1]) + 120; let rec = null;
      for (let t = 0; t < 3 && !rec && !kadStop; t++) try { rec = []; for (const l of L.slice(0, 2)) { rec = rec.concat(await kadFetch(l, z.c, m, () => {})); if (rec.length > 60) break; } } catch (e) { rec = null; err = e instanceof TypeError ? 'aloqa uzildi' : e.message; if (t < 2) { show(`${c.n}: aloqa uzildi, qayta urinilmoqda…`); await sleep(1200 * 3 ** t); } }
      if (!rec) { if (++bad >= 3) break; continue; } bad = 0; const r = kadAssign(rec); ok += r.ok; all += r.all; if (all >= 120 && ok / all < .35) { err = `maʼlum koʻchalarda atigi ${Math.round(ok / all * 100)}% mos`; break; }
      for (const x of kadAdd(r.N)) names.add(x[0]); kadDone.add(z.k); done++; if (done % 4 === 0) await saveKad();
      show(`${c.n}: ${done} / ${T.length} katak, ${names.size} ta koʻcha nomlandi. Ilovani yopmang.`); await sleep(350);
    }
    await saveKad(); for (const n of names) { const k = KAD.findLast(k => k[0] === n); buildIndexAdd(n, [k[1], k[2]]); } if (S.fix) showWhere(S.fix);
    rep.natija = { katak: done, jami: T.length, yangi: KAD.length - start, koʻcha: names.size, mos: ok, tekshirilgan: all, xato: err }; const q = all >= 10 ? ` Tekshiruv: maʼlum koʻchalarda ${Math.round(ok / all * 100)}% mos.` : '';
    show(done === T.length ? `Tayyor! ${c.n}da ${names.size} ta koʻcha nomlandi.${q} “Nomlarni yuborish”ni bosing.` : `${done} / ${T.length} katak olindi, ${names.size} ta koʻcha.${kadStop ? ' Toʻxtatildi' : ' Portal toʻxtab qoldi (' + err + ')'}. Tugmani yana bossangiz, qolgan joyidan davom etadi.`);
  } catch (e) { rep.xato = e.name + ': ' + e.message; await saveKad(); show(`Olinmadi: ${e.message}. Olinganlari saqlandi, qayta bossangiz davom etadi.`); console.warn('kadastr', e); }
  finally { kadBusy = false; kadButtons(); }
}
function kadButtons() { const g = $('k-all'), s = $('k-go'), r = $('k-rep'); if (!g) return; g.textContent = kadBusy ? 'Toʻxtatish' : g.dataset.t; s.disabled = kadBusy; r.hidden = !kadRep; const e = $('k-st'); if (e && kadMsg) e.textContent = kadMsg; }
// nomlarni yuborish: siqilgan matn (OZNAV3:...), uch yo'l bilan. Matn oldindan tayyorlanadi, chunki iPhone ulashishni faqat bosilgan zahoti ruxsat qiladi
async function packNames() {
  const k = {}; for (const [n, x, y, w] of KAD) (k[n] ??= []).push(Math.round(x * 1e5), Math.round(y * 1e5), w ? 1 : 0);
  const j = JSON.stringify({ v: 3, sana: new Date().toISOString().slice(0, 10), men: store.get('names', []), k, h: kadRep && { ...kadRep, namuna: (kadRep.namuna || []).slice(0, 6), xizmat: (kadRep.xizmat || []).slice(0, 60), qatlam: (kadRep.qatlam || []).slice(0, 40) } });
  const b = new Uint8Array(await new Response(new Blob([j]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); return 'OZNAV3:' + btoa(t) + ':OXIR';
}
async function sendSheet() {
  const sh = $('sheet'); sh.dataset.v = ''; sh.innerHTML = '<button class="x" aria-label="Yopish">×</button><h2>Nomlarni yuborish</h2><p>Tayyorlanmoqda…</p>'; sh.hidden = false; sh.querySelector('.x').onclick = () => sh.hidden = true;
  let T; try { T = await packNames(); } catch (e) { sh.querySelector('p').textContent = 'Tayyorlab boʻlmadi: ' + e.message; return; }
  const LIM = 80000, P = []; for (let i = 0; i < T.length; i += LIM) P.push(T.slice(i, i + LIM)); const file = new File([T], 'kocha-nomlari.txt', { type: 'text/plain' }), url = URL.createObjectURL(file), can = !!navigator.canShare?.({ files: [file] });
  sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>Nomlarni yuborish</h2><p>${KAD.length ? `${KAD.length} ta boʻlak, ${Math.max(1, Math.round(T.length / 1024))} KB. Qaysi biri qulay boʻlsa, shuni bosing.` : 'Bu telefonda hali kadastr nomi saqlanmagan. Avval “nomlash” tugmasini bosing.'}</p><p id="s-st" class="kst"></p><div class="acts"><button class="p" id="s-copy">Nusxa olish${P.length > 1 ? ` (1/${P.length})` : ''}</button><button id="s-file">Fayl qilib ulashish</button><a id="s-dl" href="${url}" download="kocha-nomlari.txt">Faylni saqlash</a></div><textarea id="s-tx" rows="2" readonly aria-label="Yuboriladigan matn"></textarea>`;
  const say2 = t => $('s-st').textContent = t, tx = $('s-tx'); tx.value = P[0]; sh.querySelector('.x').onclick = () => { sh.hidden = true; setTimeout(() => URL.revokeObjectURL(url), 60000); }; let n = 0;
  $('s-copy').onclick = async () => {
    const part = P[n]; let ok = false; try { await navigator.clipboard.writeText(part); ok = true; } catch { try { tx.value = part; tx.focus(); tx.setSelectionRange(0, part.length); ok = document.execCommand('copy'); } catch {} }
    if (!ok) return say2('Nusxa olinmadi. Pastdagi matnni bosib turing: Select All, keyin Copy.'); n = (n + 1) % P.length; tx.value = P[n]; say2(P.length > 1 ? `${n || P.length}/${P.length}-qism nusxalandi. Claude suhbatiga qoʻyib yuboring${n ? ', keyin qaytib keyingi qismini oling' : ''}.` : 'Nusxalandi. Claude suhbatiga qaytib, xabar joyiga qoʻying (Paste) va yuboring.'); $('s-copy').textContent = P.length > 1 ? `Nusxa olish (${n + 1}/${P.length})` : 'Yana nusxa olish';
  };
  $('s-file').onclick = () => { if (!can) return say2('Bu telefonda fayl ulashish yopiq. “Nusxa olish”ni bosing.'); navigator.share({ files: [file] }).then(() => say2('Yuborildi yoki saqlandi.'), e => say2(e.name === 'AbortError' ? 'Ulashish yopildi. “Nusxa olish”ni ham bosishingiz mumkin.' : `Ulashish ochilmadi (${e.name}). “Nusxa olish”ni bosing.`)); };
}
async function namesSheet() {
  const sh = $('sheet'); sh.dataset.v = ''; await loadOff(); const mine = store.get('names', []).length, all = (OFF || []).reduce((a, o) => a + o.s.length, 0), at = S.fix?.p || S.map.getCenter().toArray(), c = county(at);
  sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>Koʻcha nomlari</h2><p>Qarorlardan ${all.toLocaleString('ru')} ta rasmiy koʻcha olingan. Lavha yoki Yandexda eski nom turgan boʻlishi mumkin.${mine ? ` Siz nomlagan: ${mine}.` : ''}${KAD.length ? ` Kadastrdan: ${KAD.length} boʻlak.` : ''}</p><p><b>Kadastr portali.</b> Rasmiy uy manzillaridan koʻcha nomini oladi. Portalga faqat hudud chegarasi yuboriladi. Butun tuman bir necha daqiqa oladi, Wi-Fi tavsiya etiladi.</p><p id="k-st" class="kst"></p><div class="acts">${c ? `<button class="p" id="k-all" data-t="Butun ${esc(c.n)}ni nomlash"></button>` : '<button id="k-all" hidden></button>'}<button id="k-go">Atrofim (4 km)</button><button id="k-sh">Nomlarni yuborish</button><button id="k-rep" hidden>Hisobotni yuborish</button></div>`;
  sh.hidden = false; sh.querySelector('.x').onclick = () => sh.hidden = true; kadButtons();
  $('k-all').onclick = () => { if (kadBusy) { kadStop = true; $('k-st').textContent = 'Toʻxtatilmoqda…'; return; } kadDistrict(c); kadButtons(); };
  $('k-go').onclick = async () => { const t = kadRun(at); kadButtons(); await t; kadMsg = $('k-st')?.textContent || ''; kadButtons(); };
  $('k-rep').onclick = sendSheet; $('k-sh').onclick = sendSheet;
}
loadKad();
