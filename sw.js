// Abre sem internet. Com internet, busca sempre a versão mais nova.
const C = 'fin-v22', FILES = ['./', 'index.html', 'app.js', 'voz.js', 'app.css', 'fonts.css', 'manifest.webmanifest', 'vambora3-180.png', 'vambora3-192.png', 'vambora3-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'}))))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('fin-v') && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: sem isso o GitHub Pages pode entregar a versão de até 10 minutos atrás.
  e.respondWith(fetch(e.request.url, {cache: 'no-cache'}).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || Response.error())));
});
