const CACHE_PREFIX = 'zuoren-fonts-';
const CACHE_NAME = 'zuoren-fonts-v1';
const FONT_EXT_RE = /\.(?:woff2|woff|ttf|otf)$/i;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
    } catch { /* Ignore Cache Storage cleanup errors. */ }
    await self.clients.claim();
  })());
});

async function cacheFirstFont(request, url) {
  const cacheKey = url.origin + url.pathname;
  let cache = null;
  try {
    cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  } catch {
    return fetch(request);
  }
  const response = await fetch(request);
  if (cache && response && response.ok && response.status === 200 && (response.type === 'basic' || response.type === 'cors')) {
    try {
      await cache.put(cacheKey, response.clone());
    } catch { /* Quota or private-mode failures must never block font loading. */ }
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  const scopePath = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scopePath + 'fonts/') || !FONT_EXT_RE.test(url.pathname)) return;
  event.respondWith(cacheFirstFont(request, url));
});
