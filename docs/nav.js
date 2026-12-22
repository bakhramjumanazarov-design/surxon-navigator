// Yo'l tarmog'i: GPS nuqtani yo'lga bog'lash (snap) va marshrut qurish.
// Brauzerda ham, Node testida ham ishlaydi.
const KX = Math.cos(38 * Math.PI / 180) * 111320, KY = 110990;   // 1 gradus necha metr
const CLASS = ['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','track','unknown'];
const KMH = [100, 85, 65, 58, 48, 38, 28, 20, 15, 12, 15];
const CELL = 0.0025;
const angDiff = (a, b) => ((a - b + 540) % 360 + 360) % 360 - 180;
const dist = (a, b) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY);
const bearing = (a, b) => (Math.atan2((b[0] - a[0]) * KX, (b[1] - a[1]) * KY) * 180 / Math.PI + 360) % 360;

class Roads {
  constructor(buf, names, refs) {
    this.names = names; this.refs = refs;
    const [, ne, np, nt, nn] = new Int32Array(buf, 0, 5);
    let o = 20;
    const i32 = n => { const a = new Int32Array(buf, o, n); o += n * 4; return a; };
    this.ends = i32(ne * 2); this.gi = i32(ne + 1); this.g = i32(np * 2);
    const t = i32(nt);
    this.name = new Uint16Array(buf, o, ne); o += ne * 2;
    const u8 = () => { const a = new Uint8Array(buf, o, ne); o += ne; return a; };
    this.ref = u8(); this.cls = u8(); this.spd = u8(); this.fl = u8();
    this.ne = ne; this.nn = nn;
    this.ban = new Set(); for (let i = 0; i < nt; i += 2) this.ban.add(t[i] * 1048576 + t[i + 1]);
    // uzunliklar
    this.len = new Float32Array(ne);
    for (let e = 0; e < ne; e++) for (let i = this.gi[e]; i < this.gi[e + 1] - 1; i++) this.len[e] += dist(this.pt(i), this.pt(i + 1));
    // tugundan chiquvchi yo'naltirilgan qirralar
    const cnt = new Int32Array(nn + 1);
    for (let e = 0; e < ne; e++) for (let h = 0; h < 2; h++) if (this.fl[e] >> h & 1) cnt[this.ends[e * 2 + h] + 1]++;
    for (let i = 0; i < nn; i++) cnt[i + 1] += cnt[i];
    this.adj = new Int32Array(cnt[nn]); this.ai = cnt; const w = cnt.slice();
    for (let e = 0; e < ne; e++) for (let h = 0; h < 2; h++) if (this.fl[e] >> h & 1) this.adj[w[this.ends[e * 2 + h]]++] = e * 2 + h;
    // fazoviy panjara
    this.grid = new Map(); this.segEdge = new Int32Array(np);
    for (let e = 0; e < ne; e++) for (let i = this.gi[e]; i < this.gi[e + 1] - 1; i++) {
      this.segEdge[i] = e;
      const a = this.pt(i), b = this.pt(i + 1);
      const x0 = Math.floor(Math.min(a[0], b[0]) / CELL), x1 = Math.floor(Math.max(a[0], b[0]) / CELL);
      const y0 = Math.floor(Math.min(a[1], b[1]) / CELL), y1 = Math.floor(Math.max(a[1], b[1]) / CELL);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const k = x * 100000 + y, c = this.grid.get(k); c ? c.push(i) : this.grid.set(k, [i]);
      }
    }
  }
  pt(i) { return [this.g[i * 2] / 1e6, this.g[i * 2 + 1] / 1e6]; }
  nameOf(e) { const n = this.name[e], r = this.ref[e]; return { name: n ? this.names[n - 1] : '', ref: r ? this.refs[r - 1] : '', cls: CLASS[this.cls[e]] }; }
  speed(e) { const s = KMH[this.cls[e]] * (this.fl[e] & 8 ? .7 : 1); return (this.spd[e] ? Math.min(this.spd[e], Math.max(s, this.spd[e] * .9)) : s) / 3.6; }
  time(e) { return this.len[e] / this.speed(e); }

  /** Eng mos yo'l. opt: {head, speed, prev, max, car} */
  snap(p, opt = {}) {
    const max = opt.max || 60, moving = opt.head != null && opt.speed > 2;
    const r = Math.ceil(max / 200), cx = Math.floor(p[0] / CELL), cy = Math.floor(p[1] / CELL);
    let best = null; const seen = new Set();
    for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (const i of this.grid.get(x * 100000 + y) || []) {
      if (seen.has(i)) continue; seen.add(i);
      const e = this.segEdge[i]; if (opt.car && !(this.fl[e] & 3)) continue;
      const a = this.pt(i), b = this.pt(i + 1);
      const dx = (b[0] - a[0]) * KX, dy = (b[1] - a[1]) * KY, L = dx * dx + dy * dy;
      const u = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * KX * dx + (p[1] - a[1]) * KY * dy) / L)) : 0;
      const q = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], d = dist(p, q);
      if (d > max) continue;
      const br = bearing(a, b); let s = d, dir = 0;
      if (moving) {
        const f = Math.abs(angDiff(opt.head, br)), bk = 180 - f; dir = bk < f ? 1 : 0;
        s += Math.min(f, bk) * .45; if (!(this.fl[e] >> dir & 1)) s += 25;
      }
      if (this.cls[e] >= 8) s += 5;
      if (opt.prev != null) {
        if (e === opt.prev) s -= 8;
        else { const A = this.ends[e * 2], B = this.ends[e * 2 + 1], C = this.ends[opt.prev * 2], D = this.ends[opt.prev * 2 + 1]; if (A === C || A === D || B === C || B === D) s -= 4; }
      }
      if (!best || s < best.s) best = { s, d, e, i, u, q, dir, br: dir ? (br + 180) % 360 : br };
    }
    if (best) { let t = 0; for (let i = this.gi[best.e]; i < best.i; i++) t += dist(this.pt(i), this.pt(i + 1)); best.at = t + dist(this.pt(best.i), best.q); }
    return best;
  }

  /** Yo'naltirilgan qirra nuqtalari, from..to metr oralig'ida (yo'nalish bo'yicha) */
  geom(de, from = 0, to = Infinity) {
    const e = de >> 1, P = []; for (let i = this.gi[e]; i < this.gi[e + 1]; i++) P.push(this.pt(i));
    if (de & 1) P.reverse();
    if (from <= 0 && to >= this.len[e]) return P;
    const out = []; let t = 0;
    for (let i = 0; i < P.length; i++) {
      if (i) {
        const d = dist(P[i - 1], P[i]), at = x => { const u = d ? (x - t) / d : 0; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * u, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u]; };
        if (from > t && from <= t + d) out.push(at(from));
        if (to >= t && to < t + d) { out.push(at(to)); return out; }
        t += d;
      }
      if (t >= from) out.push(P[i]);
    }
    return out;
  }

  /** A* yo'naltirilgan qirralar ustida (taqiqlangan burilishlar va burilish jarimasi bilan) */
  route(from, to, opt = {}) {
    const S = this.snap(from, { car: 1, max: 3000, head: opt.head, speed: opt.speed });
    const T = this.snap(to, { car: 1, max: 3000 });
    if (!S || !T) return null;
    const N = this.ne * 2, cost = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const V = 100 / 3.6, heap = new Heap();
    const h = de => dist(this.pt(de & 1 ? this.gi[de >> 1] : this.gi[(de >> 1) + 1] - 1), T.q) / V;
    const along = (s, dir) => dir ? this.len[s.e] - s.at : s.at;
    let bestEnd = Infinity, endDe = -1;
    const tryEnd = (de, c) => { if (c < bestEnd) { bestEnd = c; endDe = de; } };
    for (let d = 0; d < 2; d++) if (this.fl[S.e] >> d & 1) {
      const pen = opt.head != null && opt.speed > 2 && d !== S.dir ? 90 : 0, a = along(S, d), de = S.e * 2 + d;
      if (S.e === T.e && along(T, d) >= a) { const c = pen + (along(T, d) - a) / this.speed(S.e); if (c < bestEnd) { bestEnd = c; endDe = -2 - d; } }
      cost[de] = pen + (this.len[S.e] - a) / this.speed(S.e); heap.push(cost[de] + h(de), de);
    }
    while (heap.n) {
      const f = heap.top(), de = heap.pop();
      if (f >= bestEnd) break;
      if (done[de]) continue; done[de] = 1;
      const node = this.ends[(de ^ 1)], b1 = this.outB(de);
      for (let k = this.ai[node]; k < this.ai[node + 1]; k++) {
        const nx = this.adj[k]; if (this.ban.has(de * 1048576 + nx)) continue;
        const uturn = nx === (de ^ 1), a = uturn ? 180 : Math.abs(angDiff(this.inB(nx), b1));
        const base = cost[de] + (uturn ? 60 : a > 150 ? 15 : a > 45 ? 5 : 0);
        if (nx >> 1 === T.e) { tryEnd2(this, nx, de, base + along(T, nx & 1) / this.speed(T.e)); }
        const c = base + this.time(nx >> 1);
        if (c < cost[nx] && !done[nx]) { cost[nx] = c; prev[nx] = de; heap.push(c + h(nx), nx); }
      }
    }
    var lastPrev;
    function tryEnd2(self, nx, de, c) { if (c < bestEnd) { bestEnd = c; endDe = nx; lastPrev = de; } }
    if (endDe === -1) return null;
    let seq;
    if (endDe <= -2) seq = [S.e * 2 + (-2 - endDe)];
    else { seq = [endDe]; for (let x = lastPrev; x >= 0; x = prev[x]) seq.push(x); seq.reverse(); }
    return this.build(seq, S, T, along, endDe <= -2, from, to);
  }
  inB(de) { const p = this.geom(de); return bearing(p[0], ahead(p, 14)); }
  outB(de) { const p = this.geom(de ^ 1); return (bearing(p[0], ahead(p, 14)) + 180) % 360; }

  build(seq, S, T, along, single, from, to) {
    const pts = [], cum = [0], steps = [], parts = []; let L = 0, time = 0;
    seq.forEach((de, i) => {
      const e = de >> 1, a = i ? 0 : along(S, de & 1), b = i === seq.length - 1 ? along(T, de & 1) : this.len[e];
      const start = L;
      for (const p of this.geom(de, a, b)) {
        if (!pts.length) { pts.push(p); continue; }
        const d = dist(pts[pts.length - 1], p); if (d < .05) continue; pts.push(p); L += d; cum.push(L);
      }
      const t = (b - a) / this.speed(e); time += t; parts.push({ e, d0: start, d1: L, t0: time - t, t1: time });
    });
    const nm = de => { const n = this.nameOf(de >> 1); return n.name || n.ref; };
    for (let i = 1; i < seq.length; i++) {
      const a = seq[i - 1], b = seq[i], node = this.ends[a ^ 1], at = parts[i].d0;
      const ra = this.fl[a >> 1] & 4, rb = this.fl[b >> 1] & 4;
      if (!ra && rb) {
        let n = 0, j = i;
        for (; j < seq.length && this.fl[seq[j] >> 1] & 4; j++) {
          const nd = this.ends[seq[j] ^ 1]; for (let k = this.ai[nd]; k < this.ai[nd + 1]; k++) if (!(this.fl[this.adj[k] >> 1] & 4)) { n++; break; }
        }
        steps.push({ at, type: 'round', exit: Math.max(n, 1), name: j < seq.length ? nm(seq[j]) : '' }); continue;
      }
      if (rb || ra) continue;
      if (b === (a ^ 1)) { steps.push({ at, type: 'uturn', name: nm(b) }); continue; }
      const alt = []; for (let k = this.ai[node]; k < this.ai[node + 1]; k++) { const x = this.adj[k]; if (x !== b && x !== (a ^ 1)) alt.push(x); }
      const b1 = this.outB(a), t = angDiff(this.inB(b), b1), A = Math.abs(t);
      if (!alt.length) continue;
      const s = t > 0 ? 'right' : 'left';
      if (A >= 40) steps.push({ at, type: (A > 140 ? 'sharp-' : A < 60 ? 'slight-' : '') + s, name: nm(b) });
      else {
        // ayri: deyarli to'g'ri ketadigan, darajasi teng yoki yuqori boshqa yo'l bormi
        const f = alt.find(x => Math.abs(angDiff(this.inB(x), b1)) < 40 && this.cls[x >> 1] <= this.cls[b >> 1]);
        if (f != null && !(A < 20 && nm(a) && nm(a) === nm(b))) steps.push({ at, type: angDiff(this.inB(f), this.inB(b)) > 0 ? 'keep-left' : 'keep-right', name: nm(b) });
      }
    }
    steps.push({ at: L, type: 'end', name: '' });
    return { pts, cum, steps, parts, length: L, time, from, to, end: T.q, gap: T.d };
  }
}
function ahead(p, m) { let t = 0; for (let i = 1; i < p.length; i++) { t += dist(p[i - 1], p[i]); if (t >= m) return p[i]; } return p[p.length - 1]; }

class Heap {
  constructor() { this.k = []; this.v = []; } get n() { return this.k.length; } top() { return this.k[0]; }
  push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i) { const p = i - 1 >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop() {
    const K = this.k, V = this.v, r = V[0], k = K.pop(), v = V.pop(), n = K.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; }
    return r;
  }
}

/** Marshrut chizig'ida nuqtaning o'rni; near atrofida qidiradi */
function onRoute(R, p, near, head) {
  let b = null;
  for (let i = 0; i < R.pts.length - 1; i++) {
    if (near != null && (R.cum[i + 1] < near - 150 || R.cum[i] > near + 1200)) continue;
    const A = R.pts[i], B = R.pts[i + 1], dx = (B[0] - A[0]) * KX, dy = (B[1] - A[1]) * KY, L = dx * dx + dy * dy;
    const u = L ? Math.max(0, Math.min(1, ((p[0] - A[0]) * KX * dx + (p[1] - A[1]) * KY * dy) / L)) : 0;
    const q = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u], d = dist(p, q), br = bearing(A, B);
    const s = d + (head != null ? Math.abs(angDiff(head, br)) * .3 : 0) + (near != null ? Math.abs(R.cum[i] - near) * .01 : 0);
    if (!b || s < b.s) b = { s, d, at: R.cum[i] + dist(A, q), q, br };
  }
  return b;
}
function atRoute(R, d) {
  d = Math.max(0, Math.min(R.length, d)); let lo = 0, hi = R.cum.length - 1;
  while (hi - lo > 1) { const m = lo + hi >> 1; R.cum[m] <= d ? lo = m : hi = m; }
  const A = R.pts[lo], B = R.pts[hi] || A, L = R.cum[hi] - R.cum[lo], u = L ? (d - R.cum[lo]) / L : 0;
  return { q: [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u], br: bearing(A, B), i: hi };
}
if (typeof module !== 'undefined') module.exports = { Roads, onRoute, atRoute, dist, bearing, angDiff };
