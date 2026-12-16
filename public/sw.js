// Retired. Earlier versions of this site installed a cache-first service worker, which kept serving the
// old page after updates. This version clears those caches and removes itself, so browsers that still
// have it pick up the new site on their next visit.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) await caches.delete(key);
      await self.registration.unregister();
      for (const client of await self.clients.matchAll({ type: "window" })) client.navigate(client.url);
    })(),
  );
});
