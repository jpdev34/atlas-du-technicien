/* Version du cache : à changer à chaque publication pour déclencher la mise à jour. */
const VERSION = 'atlas-1.2.0';
const SHELL = ['./', './index.html', './app.css', './app.js', './manifest.webmanifest', './data/contenu.json', './data/parcours.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/qr.png', './fonts/inter-latin.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
/* Fichiers qui changent d'une version à l'autre : la version en ligne si possible, la copie locale hors connexion. */
const FRESH = /(\/|\.html|\.js|\.css|\.json|\.webmanifest)$/;
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate' || FRESH.test(url.pathname)) {
    const key = e.request.mode === 'navigate' ? './index.html' : e.request;
    e.respondWith(fetch(e.request, { cache: 'no-store' }).then(r => {
      if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(key, cp)); }
      return r;
    }).catch(() => caches.match(key, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); }
    return r;
  })).catch(() => caches.match('./index.html')));
});
