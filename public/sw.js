// Opens without a network: hashed files from the cache, pages from the network with the last copy behind them.
const CACHE = "screen-1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), key = url.pathname;
    const saved = await cache.match(key);
    if (saved && key.startsWith("/assets/")) return saved;
    try {
      const fresh = await fetch(e.request);
      if (fresh.ok) cache.put(key, fresh.clone());
      return fresh;
    } catch (error) {
      if (saved) return saved;
      throw error;
    }
  })());
});
