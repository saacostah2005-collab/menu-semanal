/* ============================================================
   WeekMenuIA — service worker.
   Permite instalar la app en el celular y abrirla sin internet.
   Siempre intenta traer la versión nueva de internet; si no hay
   conexión, usa la última copia guardada. No toca Supabase.
   ============================================================ */
const CACHE = 'weekmenuia-v3';
const BASICO = [
  './', 'index.html', 'lista-compras.html', 'historial.html', 'entrar.html',
  'wm.js', 'recetario.js', 'instalar.js', 'aviso.js', 'manifest.webmanifest',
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

/* ---------- Aviso de las 16:00 (notificación) ---------- */
self.addEventListener('push', e => {
  let d = {};
  try{ d = e.data ? e.data.json() : {}; }catch(err){ d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'WeekMenuIA', {
    body: d.body || '',
    icon: 'icons/icon-192.png',
    tag: 'manana',
    renotify: true,
    lang: 'es-PE',
    data: { url: d.url || './' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const destino = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ventanas => {
      for(const v of ventanas){
        if(v.url.startsWith(self.registration.scope) && 'focus' in v){
          if('navigate' in v) v.navigate(destino).catch(() => {});
          return v.focus();
        }
      }
      return self.clients.openWindow(destino);
    })
  );
});
