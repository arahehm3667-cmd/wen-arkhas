"use strict";
const CACHE = "wen-arkhas-shell-v7";
const ASSET_CACHE = "wen-arkhas-static-assets-v1";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./app.js", "./config.js", "./sw-register.js", "./.nojekyll", "./sitemap.xml", "./sitemap.txt", "./robots.txt", "./about/", "./privacy-policy/", "./contact/"];
const STATIC_HOSTS = new Set([
  "cdn.tailwindcss.com",
  "cdn.jsdelivr.net",
  "fonts.googleapis.com",
  "fonts.gstatic.com"
]);
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE && key !== ASSET_CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    if (!STATIC_HOSTS.has(url.hostname)) return;
    event.respondWith(caches.open(ASSET_CACHE).then(async cache => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok || response.type === "opaque") await cache.put(request, response.clone());
      return response;
    }).catch(() => new Response("", { status: 504, statusText: "Offline asset unavailable" })));
    return;
  }
  // Sitemap and robots.txt are static documents, never SPA navigation fallbacks.
  if (url.pathname === "/sitemap.xml" || url.pathname === "/sitemap.txt" || url.pathname === "/robots.txt") {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(async () => {
      const cached = await caches.match(request);
      return cached || new Response("Static document temporarily unavailable", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
      });
    }));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(() => caches.match(request).then(cached => cached || caches.match("./index.html").then(home => home || caches.match("./")))));
    return;
  }
  if (/\/(app\.js|config\.js|sw-register\.js|index\.html)$/.test(url.pathname) || url.pathname.endsWith("/")) {
    event.respondWith(caches.match(request).then(cached => {
      const fresh = fetch(request).then(response => {
        if (response.ok) caches.open(CACHE).then(cache => cache.put(request, response.clone()));
        return response;
      });
      return cached || fresh;
    }));
  }
});
