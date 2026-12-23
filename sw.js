// Paddock — service worker : rend le site installable et garde l'interface en cache.
const CACHE = "paddock-v41";
const SHELL = ["./", "index.html", "manifest.webmanifest", "manifest-pro.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
const put = (req, r) => { if (r && r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return r; };
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // API Supabase et photos : jamais en cache
  // fichiers versionnés (cars.js?v=…, online.js?v=…) : ils ne changent jamais à version égale → cache d'abord
  if (u.searchParams.has("v")) {
    e.respondWith(caches.match(e.request).then(m => m || fetch(e.request).then(r => {
      if (r && r.ok) caches.open(CACHE).then(x => x.keys().then(ks => ks.forEach(k => { const o = new URL(k.url); if (o.pathname === u.pathname && o.search !== u.search) x.delete(k); }))); // anciennes versions
      return put(e.request, r);
    })));
    return;
  }
  e.respondWith(fetch(e.request).then(r => put(e.request, r)).catch(() => caches.match(e.request)));
});
// notifications sur le téléphone (enchère dépassée, paquets prêts, messages…)
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "Paddock", {
    body: d.body || "", icon: "icons/icon-192.png", badge: "icons/icon-192.png", data: { url: d.url || "./" }, tag: "paddock", renotify: true }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if ("focus" in c) { c.postMessage("open-notifs"); return c.focus(); }
    return self.clients.openWindow((e.notification.data && e.notification.data.url) || "./");
  }));
});
