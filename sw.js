// À CHAQUE modification de l'app : augmenter VERSION, sinon l'iPhone garde l'ancienne copie.
// Ce fichier ne gère que les fichiers de l'app. Les données (IndexedDB) ne sont jamais touchées ici.
const VERSION = '1.0.0';
const PREFIX = 'panel-perso-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', 'css/app.css', 'manifest.webmanifest',
  'js/theme.js', 'js/app.js', 'js/core.js', 'js/db.js', 'js/store.js', 'js/ui.js', 'js/views.js', 'js/forms.js',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png',
];

self.addEventListener('install', (e) => {
  // « reload » contourne le cache HTTP de GitHub Pages ; addAll échoue en bloc si un fichier manque.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  // L'origine github.io est partagée : ne supprimer que les caches de cette app.
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => {
  if (e.data === 'activate') self.skipWaiting();
  if (e.data === 'version') e.ports[0]?.postMessage(VERSION);
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async (c) =>
    (await c.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true })) || fetch(request)));
});
