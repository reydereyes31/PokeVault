// Service worker de PokeVault: permite instalar la app y abrirla con mala conexión.
// Estrategia "primero la red": siempre intenta la versión nueva y solo usa la copia
// guardada si no hay conexión, así nunca se queda una versión vieja tras subir cambios.
const CACHE = 'pokevault-1.94.7';   // misma versión que APP_VERSION en main.js
// Imágenes (portadas de sobres, cajas y clientes): se guardan aparte y NO se borran al
// cambiar de versión. Se sirven al instante desde lo guardado y se revisan por detrás.
const ASSETS = 'pokevault-assets';
const CORE = ['./', './index.html', './style.css', './js/main.js', './js/api.js', './js/inventory.js', './js/cloud.js', './js/logros.js', './js/frases.js', './js/especiales.js', './js/booster.js', './js/data/pack-prices.js', './js/data/precios-fijos.js', './js/data/precios-vg.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== ASSETS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;   // APIs de cartas y precios: siempre por red
    if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/changelog.json')) return;   // aviso de versión nueva y novedades: siempre por red, sin guardar
    if (/\/assets\/(img|clients|texturas)\/.+\.(webp|png|jpe?g|gif)$/i.test(url.pathname)) {
        e.respondWith(caches.open(ASSETS).then(async c => {
            const hit = await c.match(req);
            const net = fetch(req).then(res => { if (res.status === 200) c.put(req, res.clone()).catch(() => {}); return res; }).catch(() => hit || Response.error());
            return hit || net;
        }));
        return;
    }
    // cache: 'no-cache' → pregunta siempre a GitHub si hay versión nueva (evita mezclar
    // un index.html nuevo con un main.js viejo guardado por el navegador)
    e.respondWith(
        fetch(req, { cache: 'no-cache' }).then(res => {
            if (res.status === 200) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
            return res;
        }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
});
