// Field Tools no longer keeps an offline copy. A phone that still runs the old worker fetches this
// file, which removes the stored app and then itself.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith("field-shell-")) await caches.delete(name);
    await self.registration.unregister();
  })());
});
