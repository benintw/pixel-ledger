// M0 uses the network for all pages and financial data. This worker only retires
// old app caches; it deliberately has no fetch handler and no offline fallback.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) =>
      name === "pages" || name.startsWith("workbox-precache-") ||
      name.startsWith("pixel-ledger-")
    ).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});
