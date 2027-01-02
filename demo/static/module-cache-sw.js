/*
Module-cache service worker for the doc site.

Live examples load modules from a CDN: what they import, and TypeScript for a `ts` example that
somebody has edited.
The background test runner opens many doc pages, each in its own iframe; without
this, every iframe re-fetches the same cross-origin module. Chrome dedupes that
across iframes, but Firefox/Safari re-fetch per iframe -> slow. A service worker
is shared across all same-origin clients and its cache is persistent, so the
first fetch populates the cache and every later iframe / reload / session gets a
same-origin hit.

Only a module whose address names an exact version is kept: anything else is whatever the CDN has
that day, and the browser's own cache knows how long that is good for.
*/

const CACHE = 'tosi-doc-modules-v1'
const EXACT_VERSION = /@\d+\.\d+\.\d+/
const CDN_HOSTS = ['cdn.jsdelivr.net', 'esm.sh', 'unpkg.com', 'cdn.skypack.dev']

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) =>
  event.waitUntil(self.clients.claim())
)

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  const isCdn = CDN_HOSTS.some(
    (host) => url.hostname === host || url.hostname.endsWith('.' + host)
  )
  // let everything else hit the network normally
  if (!isCdn || !EXACT_VERSION.test(url.pathname)) return

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(event.request)
      if (hit) return hit
      const response = await fetch(event.request)
      // CORS, so not opaque, and an exact version never changes.
      if (response.ok) cache.put(event.request, response.clone())
      return response
    })
  )
})
