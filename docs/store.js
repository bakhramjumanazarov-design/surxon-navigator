'use strict';
// Xarita paketlari: serverdan bo'laklab o'qish yoki telefonga saqlash (IndexedDB, 1 MB bo'laklar)
const CH = 1048576;
const DB = {
  p: null,
  open() { return this.p ??= new Promise((ok, no) => { const r = indexedDB.open('uz-xarita', 1); r.onupgradeneeded = () => { r.result.createObjectStore('b'); r.result.createObjectStore('f'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async run(s, mode, f) { const d = await this.open(); return new Promise((ok, no) => { const t = d.transaction(s, mode), q = f(t.objectStore(s)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); },
  get(s, k) { return this.run(s, 'readonly', o => o.get(k)); }, put(s, k, v) { return this.run(s, 'readwrite', o => o.put(v, k)); }, keys(s) { return this.run(s, 'readonly', o => o.getAllKeys()); },
  delFile(k) { return this.run('b', 'readwrite', o => o.delete(IDBKeyRange.bound(k + '/', k + '/\uffff'))).then(() => this.run('f', 'readwrite', o => o.delete(k))); }
};
const pad5 = i => String(i).padStart(5, '0');
class Pack {                                   // bitta fayl; k = nom@versiya
  constructor(name, meta) { this.name = name; this.size = meta.b; this.k = name + '@' + meta.h; this.url = `d/${name}?h=${meta.h}`; this.ok = false; this.mem = new Map(); }
  getKey() { return this.k; }
  async load() { try { this.ok = !!(await DB.get('f', this.k))?.done; } catch { this.ok = false; } return this.ok; }
  async chunk(i) {
    let c = this.mem.get(i); if (c) { this.mem.delete(i); this.mem.set(i, c); return c; }
    c = DB.get('b', `${this.k}/${pad5(i)}`).then(x => { if (!x) throw new Error('bo‘lak yo‘q'); return x; }); this.mem.set(i, c); c.catch(() => this.mem.delete(i));
    if (this.mem.size > 20) this.mem.delete(this.mem.keys().next().value); return c;
  }
  async getBytes(o, n, signal) {
    if (this.ok) try {
      const end = Math.min(o + n, this.size), out = new Uint8Array(end - o);
      for (let i = Math.floor(o / CH); i * CH < end; i++) { const c = new Uint8Array(await this.chunk(i)), a = Math.max(o, i * CH), b = Math.min(end, i * CH + c.length); out.set(c.subarray(a - i * CH, b - i * CH), a - o); }
      return { data: out.buffer };
    } catch (e) { console.warn(this.name, e); this.ok = false; }
    const r = await fetch(this.url, { headers: { Range: `bytes=${o}-${Math.min(o + n, this.size) - 1}` }, signal, cache: 'no-store' }); if (!r.ok) throw new Error(this.name + ' ' + r.status);
    const d = await r.arrayBuffer(); return { data: r.status === 206 ? d : d.slice(o, o + n) };
  }
  /** Yuklab saqlaydi; uzilsa, keyingi safar qolgan joyidan davom etadi */
  async save(prog, ctl) {
    if (this.ok || await this.load()) return;
    const st = await DB.get('f', this.k) || { n: 0 }; let i = st.n;
    if (i * CH < this.size) {
      const ab = new AbortController(), stop = () => ab.abort(new DOMException('bekor', 'AbortError')); ctl?.signal.addEventListener('abort', stop); let st0; const alive = () => { clearTimeout(st0); st0 = setTimeout(() => ab.abort(new Error('aloqa osilib qoldi')), 20000); }; alive();
      try {
      const r = await fetch(this.url, { headers: i ? { Range: `bytes=${i * CH}-` } : {}, signal: ab.signal, cache: 'no-store' }); if (!r.ok) throw new Error(this.name + ' ' + r.status); if (i && r.status !== 206) i = 0;
      const rd = r.body.getReader(); let buf = new Uint8Array(CH), n = 0, all = i * CH;
      const flush = async len => { await DB.put('b', `${this.k}/${pad5(i)}`, buf.slice(0, len).buffer); i++; if (i % 4 === 0) await DB.put('f', this.k, { n: i }); };
      for (;;) { const { done, value } = await rd.read(); if (done) break; alive(); let p = 0; while (p < value.length) { const m = Math.min(CH - n, value.length - p); buf.set(value.subarray(p, p + m), n); n += m; p += m; if (n === CH) { await flush(CH); n = 0; } } all += value.length; prog?.(all); }
      if (all !== this.size) { if (all > this.size) await DB.delFile(this.k); throw new Error(`${this.name}: hajm mos emas (${all}/${this.size})`); }
      if (n) await flush(n);
      } finally { clearTimeout(st0); }
    }
    // nazorat summasi: buzilgan fayl telefonda qolmasin
    if (globalThis.crypto?.subtle) { this.ok = true; let h; try { h = await crypto.subtle.digest('SHA-1', (await this.getBytes(0, this.size)).data); } finally { this.ok = false; this.mem.clear(); }
      if ([...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 10) !== this.k.split('@')[1]) { await DB.delFile(this.k); throw new Error(this.name + ': fayl buzilgan'); } }
    await DB.put('f', this.k, { n: i, done: true }); this.ok = true;
  }
  async whole() { if (this.ok) return (await this.getBytes(0, this.size)).data; const r = await fetch(this.url, { signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(this.name + ' ' + r.status); const b = await r.arrayBuffer(); if (b.byteLength !== this.size) throw new Error(this.name + ': boshqa nashr'); return b; }
  async unzip() { return new Response(new Blob([await this.whole()]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
  async remove() { await DB.delFile(this.k); this.ok = false; this.mem.clear(); }
}
