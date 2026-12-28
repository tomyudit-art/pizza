// Lets the game install as an app and open without internet. Online parts still need a connection.
const CACHE = "pizza-v1", CORE = ["./", "./online.js", "./manifest.json", "./logo.svg", "./icon-192.png", "./icon-512.png", "./icon-180.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())));
// other games share this address, so only old copies of this game are removed
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith("pizza-") && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url), own = u.origin === location.origin, lib = /(^|\.)gstatic\.com$|fonts\.googleapis\.com$/.test(u.hostname);
  if (!own && !lib) return;
  const keep = (r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(own && e.request.mode === "navigate" ? "./" : e.request, c)); } return r; };
  if (own) e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true }).then((r) => r || Response.error())));
  else e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then(keep)));
});
