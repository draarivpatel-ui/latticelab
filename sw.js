/**
 * LatticeLab Service Worker
 * Minimal cache-first precaching worker for offline-first reloads.
 * Scoped cache cleanup only removes older latticelab-* caches.
 */

const CACHE_NAME = 'latticelab-v3';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './js/app.js',
  './src/engine/ashby.js',
  './src/engine/lattice.js',
  './src/engine/composite.js',
  './src/engine/stress.js',
  './src/engine/presets.js',
  './src/engine/export.js',
  './src/engine/takeaway.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('latticelab-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => {
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('', { status: 503, statusText: 'Offline' });
        });
    })
  );
});
