// Service worker de SongBook: permite abrir la página sin conexión.
// La página se pide siempre a internet primero, así que una versión nueva se ve al volver a abrirla.
const PAGE = 'songbook-page-v1';   // la página y sus iconos
const LIBS = 'songbook-libs-v1';   // lectores de partituras, Firebase y letras (direcciones con versión fija)
const SHELL = ['./', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
const CDN = 'https://cdn.jsdelivr.net/npm/';
const EXTRA = [
  CDN + 'abcjs@6.7.3/dist/abcjs-basic-min.js',
  CDN + 'opensheetmusicdisplay@3.0.0/build/opensheetmusicdisplay.min.js',
  CDN + 'pdfjs-dist@3.11.174/build/pdf.min.js',
  CDN + 'pdfjs-dist@3.11.174/build/pdf.worker.min.js'
];
const LIB_HOSTS = ['cdn.jsdelivr.net', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(PAGE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('songbook-') && name !== PAGE && name !== LIBS) await caches.delete(name);
    await self.clients.claim();
  })());
  // Los lectores se descargan aparte: si fallan, la página funciona igual y se intenta al usarlos.
  caches.open(LIBS).then(c => Promise.allSettled(EXTRA.map(async url => { if (!await c.match(url)) await c.add(new Request(url, { mode: 'cors' })); })));
});

async function pageFirst(request) {
  const cache = await caches.open(PAGE);
  try {
    const fresh = await fetch(request);
    if (fresh.ok && !fresh.redirected) await cache.put('./', fresh.clone());
    return fresh;
  } catch (e) {
    return await cache.match('./') || Response.error();
  }
}
async function cacheFirst(request, name) {
  const cache = await caches.open(name), hit = await cache.match(request);
  // Una copia opaca no sirve para una petición que exige comprobar la integridad
  if (hit && !(hit.type === 'opaque' && request.mode === 'cors')) return hit;
  const fresh = await fetch(request);
  if (fresh.ok || fresh.type === 'opaque') cache.put(request, fresh.clone()).catch(() => {});
  return fresh;
}

self.addEventListener('fetch', event => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== 'GET') return;
  const root = new URL('./', self.registration.scope).href;
  if (request.mode === 'navigate') {
    if (url.href.split(/[?#]/)[0] === root || url.pathname.endsWith('/index.html')) event.respondWith(pageFirst(request));
  } else if (LIB_HOSTS.includes(url.hostname)) event.respondWith(cacheFirst(request, LIBS));
  else if (SHELL.slice(1).some(path => root + path === url.href)) event.respondWith(cacheFirst(request, PAGE));
});
