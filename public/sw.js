const VERSION = "afterhours-v2";
const SHELL_CACHE = `${VERSION}-shell`;
const STATIC_CACHE = `${VERSION}-static`;
const SHELL_ASSETS = [
    "/",
    "/offline.html",
    "/manifest.webmanifest",
    "/icon-192.png",
    "/icon-512.png",
    "/icon-maskable-512.png",
    "/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(SHELL_CACHE).then(async (cache) => {
            const response = await fetch("/").catch(() => null);
            if (!response?.ok) {
                await Promise.allSettled(SHELL_ASSETS.filter((asset) => asset !== "/").map((asset) => cache.add(asset)));
                return;
            }
            await cache.put("/", response.clone());
            const html = await response.text();
            const assets = [...new Set([...html.matchAll(/(?:src|href)=(['\"])([^'\"]*\/_next\/static\/[^'\"]+)\1/g)]
                .map((match) => new URL(match[2], self.location.origin).href))];
            await Promise.allSettled([
                ...SHELL_ASSETS.filter((asset) => asset !== "/").map((asset) => cache.add(asset)),
                ...assets.map((asset) => cache.add(asset)),
            ]);
        })
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key.startsWith("afterhours-") && key !== SHELL_CACHE && key !== STATIC_CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

    if (url.pathname.startsWith("/_next/static/")) {
        event.respondWith(caches.open(STATIC_CACHE).then(async (cache) => {
            const cached = await cache.match(request);
            if (cached) return cached;
            const response = await fetch(request);
            if (response.ok) await cache.put(request, response.clone());
            return response;
        }));
        return;
    }

    if (request.mode === "navigate") {
        event.respondWith(fetch(request).then(async (response) => {
            if (response.ok && url.pathname === "/") await (await caches.open(SHELL_CACHE)).put("/", response.clone());
            return response;
        }).catch(async () => (await caches.match(request)) || (await caches.match("/")) || (await caches.match("/offline.html"))));
    }
});