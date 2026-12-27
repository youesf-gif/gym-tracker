const CACHE_NAME = "ironlog-v2";
const PRECACHE_ROUTES = [
  "/",
  "/history",
  "/analytics",
  "/exercises",
  "/workout/offline",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        const assetUrls = new Set();
        for (const route of PRECACHE_ROUTES) {
          try {
            const res = await fetch(route);
            if (res.ok) {
              await cache.put(route, res.clone());
              const ct = res.headers.get("content-type") || "";
              if (ct.includes("text/html")) {
                const html = await res.text();
                const matches = html.match(/\/_next\/static\/[^"'\s>]+/g);
                if (matches) {
                  for (const m of matches) assetUrls.add(m);
                }
              }
            }
          } catch {
            // Ignore individual precache failures
          }
        }
        for (const url of assetUrls) {
          try {
            const res = await fetch(url);
            if (res.ok) await cache.put(url, res);
          } catch {
            // Ignore individual static chunk failures
          }
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/_next/webpack-hmr")) return;

  // Cache-first for hashed Next.js static assets
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-first for page navigations with /workout/offline fallback
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(event.request);
          if (cached) return cached;
          if (url.pathname.startsWith("/workout/")) {
            const offlineShell = await caches.match("/workout/offline");
            if (offlineShell) return offlineShell;
          }
          const home = await caches.match("/");
          return home || new Response("Offline", { status: 503 });
        })
    );
    return;
  }

  // Network-first with cache fallback for other same-origin GETs
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
