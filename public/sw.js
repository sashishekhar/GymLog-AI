const CACHE_NAME = "gymlog-v2";
// Only precache the public landing page. Never cache the auth pages
// (/sign-in, /sign-up) — they embed Clerk CSRF tickets/nonces that go stale;
// serving a cached copy makes Clerk reject the flow and bounce the user back,
// which read as an endless sign-in loop in the PWA.
const STATIC_ASSETS = ["/"];

// Install: precache key pages
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)),
  );
  self.skipWaiting();
});

// Activate: clean old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
        ),
      ),
  );
  self.clients.claim();
});

// Fetch: network-first for pages, cache-first for assets
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return;

  // API requests — network only (data changes too often)
  if (url.pathname.startsWith("/api/")) return;

  // Auth pages — always network, never cache (stale Clerk tickets loop sign-in)
  if (url.pathname.startsWith("/sign-in") || url.pathname.startsWith("/sign-up")) {
    return;
  }

  // Static assets — cache first (hashed filenames, never change)
  if (url.pathname.match(/\.(js|css|woff2?|png|jpg|svg)$/)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request)),
    );
    return;
  }

  // Navigation & pages — network first, fallback to cache
  event.respondWith(
    fetch(request)
      .then((response) => {
        const clone = response.clone();
        // Only cache successful responses
        if (response.ok || response.type === "opaqueredirect") {
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => caches.match(request)),
  );
});