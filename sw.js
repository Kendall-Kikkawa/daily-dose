// Keeps the app opening without a connection. Always tries for the newest
// version first and only falls back to the saved copy when offline.
const PREFIX = 'daily-dose-';
const CACHE = `${PREFIX}v5`;
const FILES = [
  './', 'styles.css', 'app.js', 'config.js', 'logic.js', 'sample-data.js', 'weather.js', 'live.js', 'vendor/supabase.js',
  'manifest.webmanifest', 'fonts/figtree.woff2', 'icons/icon-180.png', 'icons/icon-192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // Other projects can share this web address, so only touch our own caches.
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(request.url, { cache: 'no-cache' });
      if (fresh.ok) await cache.put(request, fresh.clone());
      return fresh;
    } catch (error) {
      const saved = await cache.match(request, { ignoreSearch: true })
        || (request.mode === 'navigate' && await cache.match('./'));
      if (saved) return saved;
      throw error;
    }
  })());
});
