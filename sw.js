const CACHE_NAME = 'royal-caisse-offline-v2';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg'
];
const CDN_ASSETS = [
  'https://cdn.tailwindcss.com/3.4.17',
  'https://unpkg.com/lucide@0.460.0/dist/umd/lucide.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_ASSETS);
    // Cache CDN assets softly so one failure never blocks offline install
    await Promise.allSettled(
      CDN_ASSETS.map(async url => {
        try {
          const res = await fetch(url, { mode: 'cors' });
          if (res && res.ok) await cache.put(url, res);
        } catch (e) {
          try {
            const opaque = await fetch(url, { mode: 'no-cors' });
            if (opaque) await cache.put(url, opaque);
          } catch (_) {}
        }
      })
    );
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)));
    self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(event.request, { ignoreSearch: true });
    if (cached) {
      // Update cache silently in background when online
      event.waitUntil(
        fetch(event.request).then(res => {
          if (res && (res.ok || res.type === 'opaque')) cache.put(event.request, res.clone());
        }).catch(() => {})
      );
      return cached;
    }
    try {
      const res = await fetch(event.request);
      if (res && (res.ok || res.type === 'opaque')) {
        cache.put(event.request, res.clone());
      }
      return res;
    } catch (e) {
      if (event.request.mode === 'navigate') {
        return (await cache.match('./index.html')) || (await cache.match('./'));
      }
      return new Response('', { status: 503, statusText: 'Offline' });
    }
  })());
});
