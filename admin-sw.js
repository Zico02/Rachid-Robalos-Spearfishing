/* =========================================================
   Espace capitaine, installed on the phone: keeps a copy of the page itself so the app
   always opens, even without network. Only /admin is concerned, never the public site.
   Reservations and everything else under /api are never stored on the phone.
   ========================================================= */
const CACHE = "rr-admin-v1";
const PAGE = "/admin.html";
const isShell = (path) => path === PAGE || path === "/admin.webmanifest" || path === "/favicon.ico" || /^\/(css|js|assets\/(icons|lures))\//.test(path);

// the page and every file it names, so there is no list to keep up to date here
self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch(PAGE, { cache: "no-cache" });
    if (!page.ok) throw new Error("page " + page.status);
    const html = await page.clone().text();
    const files = [...new Set([...html.matchAll(/(?:href|src)="((?:css|js|assets)\/[^"]+)"/g)].map((m) => "/" + m[1]))];
    await Promise.all([cache.put(PAGE, page), cache.addAll(files)]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("rr-admin-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// network first, so a new version of the site shows at once; the copy only helps when the network does not answer
self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || !isShell(url.pathname)) return;
  const page = request.mode === "navigate";
  const fresh = fetch(request).then(async (res) => {
    if (res.status === 200 && !res.redirected) {
      const copy = res.clone(), cache = await caches.open(CACHE);
      if (!page) await cache.delete(request, { ignoreSearch: true }); // the older ?v= of the same file
      await cache.put(page ? PAGE : request, copy);
    }
    return res;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => {
    const saved = () => caches.match(page ? PAGE : request, { ignoreSearch: page });
    const slow = new Promise((ok) => setTimeout(ok, 4000)).then(saved);
    try { return (await Promise.race([fresh, slow])) || (await fresh); }
    catch { return (await saved()) || Response.error(); }
  })());
});
