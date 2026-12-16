// Only the instrument itself is cached. Never cache tracks, previews or projects.
const base = new URL(self.registration.scope);
const prefix = "thecrate-shell-" + base.pathname + "-";
const cacheName = prefix + "2";
const url = name => new URL(name, base).href;
const home = url("index.html");
const files = ["index.html", "monitor.js", "flip.html", "app.webmanifest", "icons/crate-32.png",
  "icons/crate-180.png", "icons/crate-192.png", "icons/crate-512.png", "icons/crate.svg"].map(url);
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map(file => new Request(file, {cache:"reload"})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for(const name of await caches.keys()){
      if(name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if(request.method !== "GET") return;
  const target = new URL(request.url);
  if(target.origin !== base.origin) return;
  const path = target.origin + target.pathname;
  const key = path === base.href ? home : path;
  if(!files.includes(key)) return;
  // Prefer the online version. Refresh offline copies in the background so
  // future releases don't need to interrupt playback or reload an open project.
  const cache = caches.open(cacheName);
  const online = fetch(request, {cache:"no-cache"}).then(response => {
    if(!response.ok || response.redirected || response.status === 206) return {response};
    return {response, copy:response.clone()};
  }).catch(() => ({}));
  event.waitUntil(online.then(async ({copy}) => {
    if(copy) await (await cache).put(key,copy);
  }).catch(() => {}));
  event.respondWith(online.then(async ({response}) => {
    if(response && response.status < 500) return response;
    return (await cache).match(key).then(saved => saved || response || Response.error());
  }));
});
