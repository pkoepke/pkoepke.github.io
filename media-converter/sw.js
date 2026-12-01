const CACHE_NAME = 'media-converter-v1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Store shared file temporarily in memory/Cache API so the redirected page can read it reliably
async function storeSharedFile(file) {
  const cache = await caches.open('shared-media-temp');
  const headers = new Headers({
    'Content-Type': file.type || 'application/octet-stream',
    'X-File-Name': encodeURIComponent(file.name || 'shared-media')
  });
  await cache.put('/shared-file', new Response(file, { headers }));
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // 1. Intercept Web Share Target POST request
  if (event.request.method === 'POST' && url.searchParams.has('share-target')) {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const file = formData.get('media');
          if (file) {
            await storeSharedFile(file);
          }
        } catch (err) {
          console.error('Share target error:', err);
        }
        return Response.redirect('./index.html?shared=1', 303);
      })()
    );
    return;
  }

  // 2. Cache-first strategy for CDN WASM/JS assets & app shell
  if (event.request.method === 'GET') {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request)
          .then((response) => {
            if (
              response.ok &&
              (url.origin === self.location.origin ||
                url.hostname.includes('jsdelivr.net') ||
                url.hostname.includes('unpkg.com'))
            ) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
            }
            return response;
          })
          .catch(() => caches.match('./index.html'));
      })
    );
  }
});