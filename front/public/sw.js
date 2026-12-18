/*
 * Olivia's service worker: the app opens without a network, showing what was loaded last.
 *
 * - Pages: network first, the last copy when offline (or the home page's, for a page never opened).
 * - Built assets (/_next/static, named by content): from the cache once fetched.
 * - API reads (GET /api/…): network first; offline, the last answer, marked with X-Olivia-Offline so the page can
 *   say so. Saves are never cached or replayed: offline they fail and the page says the change wasn't saved.
 * - Sign-in and Backup are never cached. The data cache is emptied on logout and login (the page posts
 *   "clear-data"), so one account's data never shows for another.
 */

const VERSION = "v1";
const PAGES = `olivia-pages-${VERSION}`;
const ASSETS = `olivia-assets-${VERSION}`;
const DATA = "olivia-data";
const NEVER = /^\/api\/(auth|backup)\b/;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, ASSETS, DATA]);
      for (const key of await caches.keys()) if (!keep.has(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "clear-data") event.waitUntil(caches.delete(DATA));
});

async function networkFirst(request, cacheName, fallback) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (err) {
    const saved = (await cache.match(request)) ?? (fallback ? await cache.match(fallback) : undefined);
    if (!saved) throw err;
    return saved;
  }
}

async function offlineData(request) {
  const cache = await caches.open(DATA);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (err) {
    const saved = await cache.match(request);
    if (!saved) throw err;
    const headers = new Headers(saved.headers);
    headers.set("X-Olivia-Offline", "1");
    return new Response(saved.body, { status: saved.status, statusText: saved.statusText, headers });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) {
    if (!NEVER.test(url.pathname)) event.respondWith(offlineData(request));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (request.mode === "navigate") event.respondWith(networkFirst(request, PAGES, "/"));
});
