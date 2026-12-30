// Permite abrir la app sin conexion. Siempre intenta primero la version nueva.
const C = 'ct-1', F = ['./', 'index.html', 'app.js', 'calculo.js', 'datos.js', 'captura.js', 'manifest.webmanifest', 'icono-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(F))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const guarda = r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; };
  e.respondWith(u.pathname.includes('/ocr/') ? caches.match(e.request).then(r => r || fetch(e.request).then(guarda)) : fetch(e.request, { cache: 'no-cache' }).then(guarda).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
