// v3: stop caching signed-in pages. Bumping the name makes `activate` delete
// the v2 cache, which held per-user HTML (Clerk session state included) that
// could be served offline to the next person on a shared device.
const CACHE_NAME = "gymlog-v3";
// Only the public landing page is cached as a page. Never the auth pages
// (/sign-in, /sign-up) — they embed Clerk CSRF tickets/nonces that go stale;
// serving a cached copy made Clerk reject the flow (an endless sign-in loop).
const OFFLINE_PAGE = "/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.add(OFFLINE_PAGE)),
  );
  self.skipWaiting();
});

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

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API data and auth pages: always the network, never cached.
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/sign-in") || url.pathname.startsWith("/sign-up")) {
    return;
  }

  // Build assets have content hashes in their names, so a cached copy can
  // never be stale — cache first.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return response;
          }),
      ),
    );
    return;
  }

  // Page navigations: always the network. Signed-in pages are per-user, so
  // they are NOT cached; offline, fall back to the public landing page.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(OFFLINE_PAGE).then((cached) => cached || Response.error()),
      ),
    );
  }
  // Everything else (icons, manifest, images): browser default (HTTP cache).
});
