/* Service worker L'ESCALE — phase 1 : coquille et ressources statiques hors ligne.
   Les données ne sont jamais servies depuis un cache périmé : les pages passent par le réseau,
   avec repli sur une page « hors connexion ». La file d'attente des ventes hors ligne arrive avec la caisse (phase 4). */
const CACHE = "escale-v1";
const OFFLINE = "/offline";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/manifest.webmanifest", "/icons/icon-192.png"]))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const url = new URL(r.url);
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)); return res; })));
    return;
  }
  if (r.mode === "navigate") e.respondWith(fetch(r).catch(() => caches.match(OFFLINE)));
});
