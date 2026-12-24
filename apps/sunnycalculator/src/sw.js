/* Offline support. The file list is filled in after the build. */
const VERSION = __VERSION__;
const CORE = __CORE__;
const PAGES = __PAGES__;
const NAME = `sunny-${VERSION}`;

self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(CORE))));
// No skipWaiting: a new version takes over only when every tab is closed, so it never interrupts a calculation
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sunny-') && k !== NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

/** After the first visit: every page of the visitor's language, and the fonts this page used. */
self.addEventListener('message', (e) => {
  const { lang, loaded } = e.data ?? {};
  const own = (Array.isArray(loaded) ? loaded : []).filter((u) => typeof u === 'string' && u.startsWith(`${self.location.origin}/_astro/`));
  const urls = [...(PAGES[lang] ?? []), ...own.map((u) => new URL(u).pathname)];
  e.waitUntil(
    // A page that fails now is tried again on the next visit
    caches.open(NAME).then((c) => Promise.all(urls.map(async (u) => (await c.match(u)) ?? c.add(u).catch(() => {})))),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || /^\/(embed|ad|cdn-cgi)\//.test(url.pathname)) return;
  if (url.pathname.startsWith('/_astro/')) e.respondWith(cached(e.request));
  else if (e.request.mode === 'navigate' || CORE.includes(url.pathname)) e.respondWith(fresh(e.request, url));
});

async function cached(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) (await caches.open(NAME)).put(request, response.clone());
  return response;
}
async function fresh(request, url) {
  const cache = await caches.open(NAME);
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(4000) });
    if (response.ok && !response.redirected) cache.put(url.pathname, response.clone());
    return response;
  } catch (error) {
    const hit = (await cache.match(url.pathname)) ?? (request.mode === 'navigate' ? await cache.match('/') : undefined);
    if (hit) return hit;
    throw error;
  }
}
