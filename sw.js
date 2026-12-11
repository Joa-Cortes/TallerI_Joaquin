const VERSION = 'vagos-v9';
const BASICOS = [
  './', 'index.html', 'manifest.webmanifest', 'favicon.svg', 'css/estilos.css',
  'js/main.js', 'js/pwa.js', 'js/config.js', 'js/util.js', 'js/geo.js', 'js/rutas.js', 'js/escena.js', 'js/vista.js', 'js/gestos.js',
  'js/ciudad.js', 'js/edificios.js', 'js/edificios.worker.js', 'js/trafico.js', 'js/interfaz.js', 'js/contenido.js', 'js/ar.js',
  'icons/icon-192.png', 'icons/icon-512.png',
  'contenido/fotos/figura1.webp', 'contenido/fotos/figura2.webp', 'contenido/fotos/figura3.webp'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(BASICOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== location.origin || r.headers.has('range')) return;
  e.respondWith(
    fetch(r).then(res => {
      if (res.ok && res.status === 200) { const copia = res.clone(); caches.open(VERSION).then(c => c.put(r, copia)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(r).then(g => g || (r.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
