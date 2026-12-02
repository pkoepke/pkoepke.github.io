const V = 'convert-v1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== V && k !== 'share').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);

  // Web Share Target: the OS posts the shared file here
  if (req.method === 'POST' && u.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      try {
        const f = (await req.formData()).get('media');
        if (f && typeof f !== 'string') {
          const c = await caches.open('share');
          await c.put('shared-file', new Response(f, { headers: { 'x-name': encodeURIComponent(f.name), 'content-type': f.type } }));
        }
      } catch (_) {}
      return Response.redirect(new URL('./?shared=1', self.registration.scope).href, 303);
    })());
    return;
  }
  if (req.method !== 'GET') return;

  const same = u.origin === location.origin;
  e.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: same });
    const net = fetch(req).then(r => {
      if (r.status === 200 || r.type === 'opaque') { const cp = r.clone(); caches.open(V).then(c => c.put(req, cp)); }
      return r;
    });
    if (hit) { if (same) e.waitUntil(net.catch(() => {})); return hit; } // same-origin: instant, refresh in background; CDN: cache-first
    try { return await net; } catch (err) {
      if (req.mode === 'navigate') return caches.match('index.html');
      throw err;
    }
  })());
});
