const cacheName = 'donde-lo-puse-v30';
const assets = ['./', './index.html', './style.css', './app.js', './app.webmanifest', './icon.png', './icon-192.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName)
    .then(cache => cache.addAll(assets.map(asset => new Request(
      new URL(asset, self.registration.scope), { cache: 'reload' }
    ))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('donde-lo-puse-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !assets.some(asset =>
    new URL(asset, self.registration.scope).href === event.request.url)) return;
  event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(event.request)) ?? fetch(event.request)));
});
