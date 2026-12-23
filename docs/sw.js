// Ilova qobig'i: avval tarmoq, bo'lmasa kesh. Xarita fayllari (pmtiles) app.js tomonidan saqlanadi.
const C = 'qobiq-9';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'extras.js', 'nav.js', 'mapstyle.js', 'paket.json', 'store.js', 'icons.js', 'nomlar.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'lib/maplibre-gl.js', 'lib/maplibre-gl.css', 'lib/pmtiles.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(L => Promise.all(L.filter(n => n.startsWith('qobiq-') && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/data/') || u.pathname.includes('/d/')) return;
  e.respondWith((async () => {
    const c = await caches.open(C), hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!hit) return net;
    net.catch(() => {});
    return Promise.race([net.catch(() => hit), new Promise(r => setTimeout(() => r(hit), 2500))]);
  })());
});
