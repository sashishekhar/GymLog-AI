// v4: never cache on a dev server. Dev chunk names aren't content-hashed, so
// the cache-first rule below kept serving old code after every edit. Bumping
// the name makes `activate` delete the v3 cache holding those stale chunks.
// (v3 stopped caching signed-in pages: v2 held per-user HTML.)
const CACHE_NAME = "gymlog-v4";
const DEV_HOST = ["localhost", "127.0.0.1"].includes(self.location.hostname);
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

  // Cache first, but only where a URL's content can never change:
  // - production build assets have content hashes in their names;
  // - exercise demo photos live in a versioned folder (/exercise-media/v1/),
  //   bumped whenever the photos change.
  // Not on a dev server, where chunk names are stable across edits.
  const immutable =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/exercise-media/");
  if (immutable && !DEV_HOST) {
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
