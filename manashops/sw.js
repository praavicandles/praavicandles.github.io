// Minimal service worker so the Orders app can be added to the home screen. Always uses the network (no stale data).
self.addEventListener("install", e => self.skipWaiting());
self.addEventListener("activate", e => self.clients.claim());
self.addEventListener("fetch", () => {});
