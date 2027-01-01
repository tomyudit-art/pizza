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

// "You have a message" and "someone is calling", also when the game is closed. The text never holds the message itself.
self.addEventListener("push", (e) => e.waitUntil((async () => {
  let d = {}; try { d = e.data.json(); } catch (x) {}
  const who = String(d.l || "").slice(0, 20) || "חבר", call = d.k === "call", wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const open = wins.some((w) => w.url.startsWith(self.registration.scope) && w.visibilityState === "visible"), apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && !/Chrom/.test(navigator.userAgent);
  if (open && !apple) { if (d.k === "end") for (const n of await self.registration.getNotifications({ tag: "call" + d.c })) n.close(); return; }
  const o = { lang: "he", dir: "rtl", icon: "icon-192.png", badge: "icon-192.png", data: { c: d.c }, renotify: true };
  if (call) return self.registration.showNotification("📞 " + who + " מתקשר אליך", { ...o, tag: "call" + d.c, body: "לוחצים כדי לענות בפיצה בוערת", requireInteraction: true, vibrate: [500, 250, 500, 250, 500, 250, 500], actions: [{ action: "yes", title: "לענות" }, { action: "no", title: "לא עכשיו" }] });
  if (d.k === "end") return self.registration.showNotification("שיחה שלא נענתה", { ...o, tag: "call" + d.c, body: who + " ניסה להתקשר אליך", renotify: false, silent: true });
  return self.registration.showNotification((d.g ? "קבוצה: " : "") + who, { ...o, tag: "msg" + d.c, body: d.g ? "יש הודעה חדשה בקבוצה" : "שלח לך הודעה בפיצה בוערת", vibrate: [200, 100, 200] });
})()));
self.addEventListener("notificationclick", (e) => { const c = /^[A-Z2-9]{6}$/.test((e.notification.data || {}).c) ? e.notification.data.c : ""; e.notification.close(); if (e.action === "no") return;
  e.waitUntil((async () => { const w = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).find((x) => x.url.startsWith(self.registration.scope)); if (w) { await w.focus().catch(() => {}); w.postMessage({ chat: c }); } else await self.clients.openWindow(self.registration.scope + (c ? "#chat" + c : "")); })()); });
