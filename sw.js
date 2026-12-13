// Service worker de Sistema Docente: permite abrir la app sin internet.
// - Páginas (HTML): primero la red (para recibir actualizaciones); sin conexión, la copia guardada.
// - Archivos con hash de /assets/ e íconos: primero la copia guardada (no cambian nunca).
// - Tipografía de Google: copia guardada y se refresca en segundo plano.
// Los DATOS del docente no pasan por acá: viven en el navegador (localStorage / IndexedDB).

const CACHE = 'sistema-docente-v2';
// ignoreVary: los archivos se guardan sin la cabecera Origin que manda el navegador al pedirlos
const match = (req) => caches.match(req, { ignoreVary: true });
// Rutas relativas a donde está publicado este archivo (raíz o subcarpeta)
const ROOT = new URL('./', self.location).href;
const SHELL = ['./', './manifest.webmanifest', './favicon.svg', './icons/icon-192.png', './icons/icon-512.png'].map(p => new URL(p, self.location).href);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const put = (req, res) => {
  if (res && (res.ok || res.type === 'opaque')) {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(req, copy));
  }
  return res;
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Navegación: red primero, si falla la página guardada
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(res => put(ROOT, res)).catch(() => match(ROOT))
    );
    return;
  }

  // Tipografías de Google
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      match(req).then(hit => {
        const net = fetch(req).then(res => put(req, res)).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Recursos propios: copia guardada primero, si no, red (y se guarda)
  event.respondWith(
    match(req).then(hit => hit || fetch(req).then(res => put(req, res)))
  );
});
