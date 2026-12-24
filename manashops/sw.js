// Service worker for the Orders app (/app). It lets the app be added to the home screen, and makes it open fast:
// the Orders page (/app) and /inv.js are kept on the phone. When the app opens, the newest page is fetched from the
// internet; if that takes longer than FAST_MS (slow signal, train, no internet), the copy on the phone is shown at once
// and the newest one is saved for next time. Orders and other data always come live from the server: nothing else is kept.
const CACHE = "orders-shell-v1";
const FAST_MS = 1500;
const SHELL = { "/app": "/app", "/app.html": "/app", "/inv.js": "/inv.js", "/lang.js": "/lang.js" }; // request path -> cache key

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  const key = SHELL[u.pathname];
  if (!key) return; // shop pages, admin, photos, API: straight to the network as before
  if (key === "/app" && r.mode !== "navigate") return;
  e.respondWith(fast(e, r, key));
});

async function fast(e, req, key) {
  const cache = await caches.open(CACHE);
  const fresh = fetch(req).then((res) => {
    if (res.ok && res.type === "basic" && !res.redirected) e.waitUntil(cache.put(key, res.clone()));
    return res;
  });
  e.waitUntil(fresh.catch(() => {}));
  const kept = await cache.match(key);
  if (!kept) return fresh; // first open: nothing on the phone yet
  return Promise.race([
    fresh.then((res) => (res.ok ? res : kept), () => kept),
    new Promise((ok) => setTimeout(() => ok(kept), FAST_MS)),
  ]);
}
