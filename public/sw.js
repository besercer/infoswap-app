// Bumped to v2 so the activate handler below drops v1 on the next visit. v1 kept
// a copy of "/" — the signed-in HTML, display name and Admin link included — and
// never cleared it on logout. See ADR-011.
const CACHE_NAME = "infoswap-v2";

// Only pages that look the same for everyone, signed in or not. "/" is NOT here:
// it is server-rendered per user, so precaching it would store one account's
// shell and hand it to whoever opens the app next on a shared device.
const APP_SHELL = ["/login", "/offline"];

// Runtime-cacheable: static build output only, never a rendered page.
const CACHEABLE_ASSET = /\.(js|css|png|svg|ico|webmanifest|woff2?)$/;

// Install: cache app shell
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

// Activate: clean old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Lets the page wipe everything on sign-out — a service worker cache outlives the
// session cookie, so signing out has to take it with it.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "CLEAR_CACHES") return;
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => event.source?.postMessage({ type: "CACHES_CLEARED" }))
  );
});

// Fetch: network-first for API, cache-first for static assets
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET requests
  if (event.request.method !== "GET") return;

  // Skip cross-origin requests entirely
  if (url.origin !== self.location.origin) return;

  // Skip SSE stream endpoint
  if (url.pathname === "/api/items/stream") return;

  // API requests: network-first, no cache fallback (encrypted data)
  if (url.pathname.startsWith("/api/")) return;

  // Navigations: straight to the network, with the offline page as the fallback.
  // The response is never cached — every page here is rendered for one specific
  // signed-in user.
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(async () => {
        return (await caches.match("/offline")) ?? new Response("Offline", { status: 503 });
      })
    );
    return;
  }

  // Build output: network-first, cached for offline use.
  if (CACHEABLE_ASSET.test(url.pathname)) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok && response.type === "basic") {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(async () => {
          return (await caches.match(event.request)) ?? new Response("Offline", { status: 503 });
        })
    );
    return;
  }

  // Anything else the worker does not handle. Falling through instead of
  // wrapping it in respondWith keeps the worker out of the path for requests it
  // would never cache anyway — fewer ways for it to alter a response it has no
  // business touching.
});
