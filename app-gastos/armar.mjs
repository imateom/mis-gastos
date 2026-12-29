// Ajusta la versión web para que sirva desde cualquier carpeta y abra sin internet.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const js = join(dir, '_expo/static/js/web');
const [paquete, ...otros] = readdirSync(js).filter((x) => x.endsWith('.js'));
if (!paquete || otros.length) throw new Error('Se esperaba un solo archivo de código.');
renameSync(join(js, paquete), join(dir, 'app.js'));
for (const x of ['_expo', 'metadata.json', 'favicon.ico']) rmSync(join(dir, x), { recursive: true, force: true });

// Aunque algo malo entrara en la app, el navegador solo la deja hablar con Google.
const politica = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; manifest-src 'self'; worker-src 'self'; connect-src 'self' https://script.google.com https://script.googleusercontent.com https://gmail.googleapis.com; base-uri 'none'; form-action 'none'";
let html = readFileSync(join(dir, 'index.html'), 'utf8')
  .replace(/<script src="[^"]*_expo[^"]*"[^>]*><\/script>/, '<script src="app.js" defer></script>')
  .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="icono-180.png">')
  .replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${politica}">`);
if (!html.includes('src="app.js"') || !html.includes(politica) || html.includes('_expo')) throw new Error('index.html no tiene la forma esperada.');
writeFileSync(join(dir, 'index.html'), html);

const archivos = ['index.html', 'app.js', 'manifest.json', 'icono-180.png', 'icono-512.png', 'figtree.woff2'];
const h = createHash('sha256');
for (const a of archivos) h.update(readFileSync(join(dir, a)));
writeFileSync(join(dir, 'sw.js'), `const VERSION = 'gastos-${h.digest('hex').slice(0, 12)}';
const ARCHIVOS = ${JSON.stringify(['./', ...archivos])};
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k.startsWith('gastos-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
// La app abre siempre desde el teléfono; una versión nueva se descarga aparte y entra la próxima vez.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
`);
