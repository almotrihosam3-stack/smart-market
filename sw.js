// SMART MARKET service worker: cache the app shell so repeat visits use almost no data.
// Versioned cache name: bump with each asset version (?v=N in index.html) to refresh.
const CACHE = 'smart-market-shell-v9';

self.addEventListener('install', () => { self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache Supabase API/auth traffic: always fresh, never stored.
  if (url.hostname.endsWith('supabase.co')) return;

  // Page navigations: network first (so updates arrive), cached shell as offline fallback.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put('index.html', copy));
        return res;
      }).catch(() => caches.match('index.html'))
    );
    return;
  }

  // Static assets (versioned app files, CDN libraries, manifest): cache first.
  const staticAsset =
    url.hostname === 'cdn.jsdelivr.net' ||
    (url.origin === location.origin &&
      (url.pathname.startsWith('/assets/') || url.search.includes('v=') ||
       url.pathname.endsWith('.js') || url.pathname.endsWith('.css') ||
       url.pathname.endsWith('.webmanifest') || url.pathname === '/sw.js'));
  if (!staticAsset) return;

  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || res.type === 'opaque') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});
