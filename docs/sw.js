const VERSION = 'gastos-79295373f71a';
const ARCHIVOS = ["./","index.html","app.js","manifest.json","icono-180.png","icono-512.png","figtree.woff2"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k.startsWith('gastos-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
// La app abre siempre desde el teléfono; una versión nueva se descarga aparte y entra la próxima vez.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
