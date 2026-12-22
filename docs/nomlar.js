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
async function kadFetch(l, p, m, step) {         // bitta qatlamdan hududdagi hamma yozuv, sahifalab
  const O = [], q = { ...env(p, m), outFields: l.k, returnGeometry: true, outSR: 4326, geometryPrecision: 6 }; let off = 0;
  for (let i = 0; i < 40; i++) {
    const j = await kj(l.u + '/query', { ...q, ...(off ? { resultOffset: off } : {}), resultRecordCount: 1000 }), A = j.features || []; if (!A.length) break;
    for (const f of A) { const v = f.attributes[l.k], n = l.bare && typeof v === 'string' && !KST.test(v) ? streetOf(v + ' koʻchasi') : streetOf(v), g = f.geometry; if (!n || !g) continue;
      if (g.paths) O.push({ n, path: g.paths }); else { const r = g.rings?.[0] || (g.x != null ? [[g.x, g.y]] : null); if (!r) continue; let x = 0, y = 0; for (const c of r) { x += c[0]; y += c[1]; } O.push({ n, p: [x / r.length, y / r.length] }); } }
    off += A.length; step(`${l.n}: ${off} ta yozuv`); if (!j.exceededTransferLimit && A.length < 1000) break; if (i && O.at(-1)?.off === off) break; await sleep(250);
  }
  return O;
}
function kadAssign(rec) {                       // uchastkalar -> eng yaqin ko'cha bo'lagi, ovoz berish
  const R = S.roads, V = new Map(), skip = e => R.cls[e] >= 8, add = (p, n, max) => { const s = R.snap(p, { max, skip }); if (!s) return; let v = V.get(s.e); if (!v) V.set(s.e, v = { t: 0, m: new Map(), q: s.q }); const k = nkey(n), o = v.m.get(k) || { n, c: 0 }; o.c++; v.t++; v.m.set(k, o); };
  for (const r of rec) if (r.p) add(r.p, r.n, 60); else for (const path of r.path) for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], k = Math.max(1, Math.ceil(dist(a, b) / 20)); for (let j = 0; j < k; j++) add([a[0] + (b[0] - a[0]) * (j + .5) / k, a[1] + (b[1] - a[1]) * (j + .5) / k], r.n, 15); }
  let ok = 0, all = 0; const N = [];
  for (const [e, v] of V) { const b = [...v.m.values()].sort((x, y) => y.c - x.c)[0]; const sh = b.c / v.t; if (!(b.c >= 4 && sh >= .75 || b.c === 3 && sh === 1)) continue; const w = b.c >= 7 && sh >= .85 ? 1 : 0; const cur = R.name[e] && !(R.fl[e] & 32) ? R.names[R.name[e] - 1] : '';
    if (cur) { all++; if (sameSt(cur, b.n)) ok++; } else { const g = R.geom(e * 2), m = g[g.length >> 1]; N.push({ e, w, n: b.n, p: g.length > 2 ? m : [(g[0][0] + g[1][0]) / 2, (g[0][1] + g[1][1]) / 2] }); } }
  return { N, ok, all };
}
function applyKad() {                           // saqlangan rasmiy nomlarni yo'l tarmog'iga qayta qo'yish
  const R = S.roads, L = store.get('kad', []); if (!L.length) return; const ix = new Map(); let c = 0;
  for (const [n, x, y, w] of L) { const s = R.snap([x, y], { max: 8 }); if (!s || R.name[s.e] && !(R.fl[s.e] & 32)) continue; let i = ix.get(n); if (i == null) { i = R.names.indexOf(n); if (i < 0) { if (R.names.length > 65000) break; i = R.names.push(n) - 1; } ix.set(n, i); } R.name[s.e] = i + 1; w ? R.fl[s.e] &= ~32 : R.fl[s.e] |= 32; S.data.my.features.push({ type: 'Feature', properties: { n }, geometry: { type: 'LineString', coordinates: R.geom(s.e * 2) } }); c++; }
  return c;
}
let kadBusy = false, kadRep = null;
async function kadRun(p, m = 4000) {
  if (kadBusy) return; kadBusy = true; const step = t => { const e = $('k-st'); if (e) e.textContent = t; }, rep = kadRep = { sana: new Date().toISOString(), portal: KB };
  try {
    if (!navigator.onLine) throw new Error('internet yoʻq'); await ensureRoads(regionsNear(p, 0)); const L = await kadDiscover(p, step, rep); rep.tanlangan = L;
    if (!L.length) { step('Portal ochildi, lekin koʻcha nomi bor qatlam topilmadi. Hisobotni menga yuboring, moslab beraman.'); return; }
    let rec = []; for (const l of L.slice(0, 2)) { rec = rec.concat(await kadFetch(l, p, m, step)); if (rec.length > 300) break; } rep.yozuv = rec.length; step('Koʻchalarga joylanmoqda…'); await sleep(30);
    const { N, ok, all } = kadAssign(rec); rep.natija = { yangi: N.length, mos: ok, tekshirilgan: all };
    if (all >= 10 && ok / all < .5) { step(`Maʼlum koʻchalarda atigi ${Math.round(ok / all * 100)}% mos keldi, shuning uchun qoʻyilmadi. Hisobotni yuboring.`); return; }
    const K = store.get('kad', []), have = new Set(K.map(k => k[1].toFixed(4) + k[2].toFixed(4))); for (const x of N) if (!have.has(x.p[0].toFixed(4) + x.p[1].toFixed(4))) K.push([x.n, +x.p[0].toFixed(6), +x.p[1].toFixed(6), x.w]);
    localStorage.setItem('sx-kad', JSON.stringify(K)); loadMyNames(); const st = new Set(N.map(x => x.n)).size; for (const n of new Set(N.map(x => x.n))) buildIndexAdd(n, N.find(x => x.n === n).p);
    if (S.fix) showWhere(S.fix); step(N.length ? `${st} ta koʻchaga rasmiy nom qoʻyildi.${all ? ` Tekshiruv: maʼlum koʻchalarda ${Math.round(ok / all * 100)}% mos.` : ''}` : 'Bu atrofda yangi nom chiqmadi.');
  } catch (e) { rep.xato = e.name + ': ' + e.message; const net = e instanceof TypeError; if (net) rep.ochiq = await fetch(KB, { mode: 'no-cors', signal: AbortSignal.timeout(9000) }).then(() => 'server javob beradi, lekin brauzerga ruxsat bermaydi (CORS)', () => 'server javob bermadi'); step(net ? `Portalga ulanib boʻlmadi: ${rep.ochiq}. Hisobotni yuboring.` : `Olinmadi: ${e.message}. Hisobotni yuborishingiz mumkin.`); console.warn('kadastr', e); }
  finally { kadBusy = false; const b = $('k-rep'); if (b) b.hidden = false; }
}
async function shareText(name, txt) { const f = new File([txt], name, { type: 'application/json' }); try { if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] }); await navigator.clipboard.writeText(txt); note('Nusxalandi, endi xabarga qoʻying.', 'info', 4000); } catch (e) { if (e.name !== 'AbortError') note('Ulashib boʻlmadi.', 'info', 3000); } }
async function namesSheet() {
  const sh = $('sheet'); sh.dataset.v = ''; await loadOff(); const mine = store.get('names', []).length, kad = store.get('kad', []).length, all = (OFF || []).reduce((a, o) => a + o.s.length, 0);
  sh.innerHTML = `<button class="x" aria-label="Yopish">×</button><h2>Koʻcha nomlari</h2><p>Hokimlik va kengash qarorlaridan ${all.toLocaleString('ru')} ta rasmiy koʻcha olingan. Nomi yangi boʻlgani uchun lavha yoki Yandexda eski nom turgan boʻlishi mumkin.${mine ? ` Siz nomlagan: ${mine}.` : ''}${kad ? ` Kadastrdan: ${kad} boʻlak.` : ''}</p><p><b>Kadastr portali (sinov).</b> Atrofingizdagi 4 km uchun rasmiy manzillar olinadi. Portal faqat Oʻzbekistondan ochiladi, unga shu hudud chegarasi yuboriladi.</p><p id="k-st" class="kst"></p><div class="acts"><button class="p" id="k-go">Atrofimni nomlash</button><button id="k-rep" ${kadRep ? '' : 'hidden'}>Hisobotni yuborish</button><button id="k-sh">Nomlarni ulashish</button></div>`;
  sh.hidden = false; sh.querySelector('.x').onclick = () => sh.hidden = true;
  $('k-go').onclick = async e => { e.target.disabled = true; await kadRun(S.fix?.p || S.map.getCenter().toArray()); const b = $('k-go'); if (b) b.disabled = false; };
  $('k-rep').onclick = () => shareText('kadastr-hisobot.json', JSON.stringify(kadRep, null, 1)); $('k-sh').onclick = () => shareText('kocha-nomlari.json', JSON.stringify({ men: store.get('names', []), kadastr: store.get('kad', []) }));
}
