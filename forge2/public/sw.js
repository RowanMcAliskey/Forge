const CACHE = "forge-v2-20261207-1";
const ASSETS = [
  "./",
  "./index.html",
  "./app.js",
  "./domain.js",
  "./seed.js",
  "./storage.js",
  "./style.css",
  "./manifest.webmanifest",
  "./icon.svg",
  "./art/today-waterfront.jpg",
  "./art/mastery-boulevard.jpg",
];
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS))),
);
// A new worker waits for old pages to close. Never force reload an active workout.
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("forge-v2-") && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (event) => {
  if (
    event.request.method !== "GET" ||
    new URL(event.request.url).origin !== location.origin
  )
    return;
  event.respondWith(
    caches
      .match(event.request)
      .then((cached) => cached || fetch(event.request)),
  );
});
