/* ============================================================
   WeekMenuIA — service worker.
   Permite instalar la app en el celular y abrirla sin internet.
   Siempre intenta traer la versión nueva de internet; si no hay
   conexión, usa la última copia guardada. No toca Supabase.
   ============================================================ */
const CACHE = 'weekmenuia-v1';
const BASICO = [
  './', 'index.html', 'lista-compras.html', 'historial.html', 'entrar.html',
  'wm.js', 'recetario.js', 'instalar.js', 'manifest.webmanifest',
  'banner.jpg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon-32.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASICO)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  const propio = url.origin === location.origin;
  const libreria = url.hostname === 'cdn.jsdelivr.net' || url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com');
  if(!propio && !libreria) return;            // Supabase y demás: directo a internet

  e.respondWith(
    fetch(req).then(res => {
      if(res && (res.ok || res.type === 'opaque')){
        const copia = res.clone();
        caches.open(CACHE).then(c => c.put(req, copia)).catch(() => {});
      }
      return res;
    }).catch(() =>
      caches.match(req, { ignoreSearch: req.mode === 'navigate' })
        .then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : undefined))
        .then(r => r || Response.error())
    )
  );
});
