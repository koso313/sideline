/* Sideline service worker: opens the app with no signal and keeps logos handy.
   The page itself is network-first (so updates arrive right away) with the saved
   copy as the fallback; scores and stats are saved by the app in IndexedDB. */
const BUILD = "e82369188d8a", SHELL = "sideline-shell-" + BUILD, IMG = "sideline-img-v1";
self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(["./", "manifest.webmanifest", "apple-touch-icon.png", "icon-192.png"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("sideline-shell-") && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function trim(c) { const ks = await c.keys(); if (ks.length > 500) for (const k of ks.slice(0, ks.length - 500)) await c.delete(k); }
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (r.mode === "navigate" && u.origin === location.origin) {
    e.respondWith((async () => {
      const saved = await caches.match("./", { ignoreSearch: true });
      const net = fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(SHELL).then(c => c.put("./", cp)); } return res; });
      if (!saved) return net;
      // a weak signal shouldn't keep the app from opening: fall back to the saved copy after 3.5 s
      return Promise.race([net.catch(() => saved), new Promise(res => setTimeout(() => res(saved), 3500))]);
    })());
    return;
  }
  if (u.hostname === "a.espncdn.com" && /\/(i|combiner)\//.test(u.pathname) && !/\/photo\//.test(u.pathname)) {   // logos and headshots, not news photos
    e.respondWith(caches.open(IMG).then(async c => {
      const hit = await c.match(r); if (hit) return hit;
      const res = await fetch(r); if (res.ok || res.type === "opaque") { c.put(r, res.clone()); trim(c); }
      return res;
    }).catch(() => fetch(r)));
    return;
  }
  if (u.origin === location.origin && /\.(png|webmanifest)$/.test(u.pathname)) e.respondWith(caches.match(r).then(h => h || fetch(r)));
});
/* notifications sent by the Sideline push worker while the app is closed */
self.addEventListener("push", e => {
  let m = {}; try { m = e.data ? e.data.json() : {}; } catch (err) { m = { title: "Sideline", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(m.title || "Sideline", { body: m.body || "", tag: m.tag || "sideline", icon: "icon-192.png", badge: "icon-192.png", data: { url: m.url || "./" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope)) { c.focus(); return c.navigate ? c.navigate(url) : null; }
    return self.clients.openWindow(url);
  }));
});
