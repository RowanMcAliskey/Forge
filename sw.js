const CACHE = "forge-v2-pages-6a9871de4f18";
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
  "./legacy.html",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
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
    (new URL(event.request.url).origin !== location.origin || !event.request.url.startsWith(self.registration.scope))
  )
    return;
  event.respondWith(
    caches
      .match(event.request)
      .then((cached) => cached || fetch(event.request)),
  );
});
