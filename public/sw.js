// SilphScope DVR PWA Service Worker (v10.30)
const CACHE_NAME = 'silphscope-dvr-pwa-v1030';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/pwa-icon-192.svg',
  '/pwa-icon-512.svg',
  '/overlay.html'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[SilphScope SW] Pre-cache skipped some assets:', err);
      });
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Let cross-origin assets (CDN sprites, PvPoke raw GitHub, Google Sheets) use native HTTP caching cleanly
  if (url.origin !== self.location.origin) {
    return;
  }

  // Always use Network-Only for dynamic APIs, WebSockets, Range video requests and Stripe
  if (
    url.pathname.startsWith('/v1/') ||
    url.pathname.startsWith('/api') ||
    url.hostname.includes('stripe.com') ||
    url.hostname.includes('buymeacoffee.com') ||
    event.request.headers.has('range') ||
    event.request.method !== 'GET'
  ) {
    return;
  }

  // Always force fresh network fetch (no-cache) for HTML navigations so PWA updates take effect immediately
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('/index.html', clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/index.html') || caches.match('/'))
    );
    return;
  }

  // Network-first for icons/assets with offline cache fallback
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          }).catch(() => {});
        }
        return networkResponse;
      })
      .catch(() => caches.match(event.request))
  );
});
