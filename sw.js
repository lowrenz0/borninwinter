/* Service worker: lets the installed app open without a connection.
   Network first, so an online visit always gets the latest page; the cache is only the offline
   fallback. On the published site the cached page is the encrypted one, so the cache holds no
   readable app. Spotify and its album art (other hosts) are never touched. */
const VERSION = '315eb9420621';                       // tools/build.mjs stamps a hash of the build here
// one cache per install location, so a test copy elsewhere on the same site can't clear this one
const PREFIX = `gojiragram:${new URL(self.registration.scope).pathname}:`;
const CACHE = PREFIX + VERSION;
const FILES = ['./', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  if (req.method !== 'GET' || url.origin !== scope.origin) return;
  // only the app page itself (any ?query, e.g. ?debug or Spotify's ?code=…) and the files above
  const page = url.pathname === scope.pathname || url.pathname === `${scope.pathname}index.html`;
  const key = page ? scope.href : FILES.map((f) => new URL(f, scope).href).find((h) => h === url.origin + url.pathname);
  if (!key) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // no-cache: always ask the server (a quick "not modified" when nothing changed). A plain
      // fetch may answer from the browser's HTTP cache, which GitHub Pages lets keep a file for
      // 10 minutes, so opening the installed app right after a publish showed the old version.
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) await cache.put(key, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(key);
      if (hit) return hit;
      throw err;
    }
  })());
});
