// Nerd Astro service worker: installable app, offline pages, Web Push.
// Scope = the site folder only (e.g. /sirilapp/nerd-astro/); it never touches other apps on the domain.
// scripts/postbuild.mjs writes BUILD and PRECACHE into out/sw.js, so every deploy is a new worker.
// The pages of /<lang>/sky/ have their own, narrower worker (sky-sw.js): the browser gives those pages to it.
const BUILD = 'dev';
const PRECACHE = [];

const BASE = new URL(self.registration.scope).pathname;
const SHELL = `na-shell-${BUILD}`, STATIC = 'na-static-v1', PAGES = 'na-pages-v1', DATA = 'na-data-v1', PREFS = 'na-prefs';
const KEEP = [SHELL, STATIC, PAGES, DATA, PREFS];
const OFFLINE = `${BASE}offline.html`;
const LIMIT = { [STATIC]: 600, [PAGES]: 150, [DATA]: 120 };

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.add(new Request(OFFLINE, { cache: 'reload' }));
    await Promise.allSettled(PRECACHE.map((p) => c.add(new Request(BASE + p, { cache: 'reload' }))));
    // Hashed chunks never change: the open page keeps working with the new worker, so take over at once.
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter((k) => k.startsWith('na-') && !KEEP.includes(k)).map((k) => caches.delete(k)));
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
  if (e.data === 'BUILD' && e.ports[0]) e.ports[0].postMessage(BUILD); // the page compares it with its own build
});

const good = (r) => r && r.ok && r.status === 200 && r.type === 'basic';
const trim = async (name) => {
  const c = await caches.open(name), k = await c.keys(), n = LIMIT[name] || 0;
  if (n && k.length > n) await Promise.all(k.slice(0, k.length - n).map((q) => c.delete(q)));
};
const put = async (name, key, r) => { if (good(r)) { const c = await caches.open(name); await c.put(key, r.clone()); trim(name); } return r; };
const noSearch = (u) => { const x = new URL(u); x.search = ''; return x.href; };

// _next/static: hashed file names, cache first, kept forever (trimmed to the newest entries)
const cacheFirst = async (q) => (await caches.match(q)) || put(STATIC, q, await fetch(q));

// pages: network first, then the copy from the last visit, then the offline page
const page = async (e) => {
  const q = e.request, key = noSearch(q.url);
  try {
    const r = (await e.preloadResponse) || (await fetch(q));
    if (good(r)) await put(PAGES, key, r);
    return r;
  } catch {
    return (await caches.match(key, { ignoreSearch: true })) || (await caches.match(OFFLINE)) || Response.error();
  }
};

// RSC payloads of client-side navigation (index.txt?_rsc=…): network first, so offline links still open visited pages
const rsc = async (q) => {
  const key = noSearch(q.url);
  try { return await put(PAGES, key, await fetch(q)); } catch { return (await caches.match(key)) || Response.error(); }
};

// live launch data: always fresh when there is a network
const networkFirst = async (q) => {
  try { return await put(DATA, q, await fetch(q)); } catch { return (await caches.match(q)) || Response.error(); }
};

// other data files: answer from the cache at once, refresh it in the background
const swr = async (e) => {
  const q = e.request, hit = await caches.match(q);
  const net = fetch(q).then((r) => put(DATA, q, r)).catch(() => undefined);
  if (hit) { e.waitUntil(net); return hit; }
  return (await net) || Response.error();
};

self.addEventListener('fetch', (e) => {
  const q = e.request;
  if (q.method !== 'GET' || q.headers.has('range')) return;
  const url = new URL(q.url);
  if (url.origin !== self.location.origin) return; // never cross-origin
  const p = url.pathname;
  if (p.endsWith('/launches-live.json')) { e.respondWith(networkFirst(q)); return; }
  if (!p.startsWith(BASE)) return; // other apps on the same domain
  const rest = p.slice(BASE.length);
  if (rest === 'sw.js' || rest === 'sky-sw.js' || rest === 'push-config.json') return;
  if (rest.startsWith('_next/static/')) { e.respondWith(cacheFirst(q)); return; }
  if (q.mode === 'navigate') { e.respondWith(page(e)); return; }
  if (url.searchParams.has('_rsc') || q.headers.get('RSC') === '1') { e.respondWith(rsc(q)); return; }
  if (rest.startsWith('data/') || /\.(json|webmanifest)$/.test(rest) || rest.startsWith('icons/')) { e.respondWith(swr(e)); return; }
});

// ---------- Web Push ----------
const inScope = (u, fallback) => {
  try { const x = new URL(u, self.location.origin + BASE); return x.origin === self.location.origin && x.pathname.startsWith(BASE) ? x.href : fallback; } catch { return fallback; }
};

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const icon = `${BASE}icons/icon-192.png`;
  e.waitUntil(self.registration.showNotification(String(d.title || 'Nerd Astro'), {
    body: String(d.body || ''),
    icon: d.icon ? inScope(d.icon, icon) : icon,
    badge: `${BASE}icons/badge-96.png`,
    ...(d.image ? { image: inScope(d.image, undefined) } : {}),
    ...(d.tag ? { tag: String(d.tag), renotify: true } : {}),
    ...(d.lang ? { lang: String(d.lang) } : {}),
    ...(typeof d.ts === 'number' ? { timestamp: d.ts } : {}),
    data: { url: inScope(d.url || BASE, self.location.origin + BASE) },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.location.origin + BASE;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const same = all.find((c) => c.url === url);
    if (same) return same.focus();
    const ours = all.find((c) => new URL(c.url).pathname.startsWith(BASE) && 'navigate' in c);
    if (ours) { try { const c = await ours.navigate(url); if (c) return c.focus(); } catch { /* page of another worker */ } }
    return self.clients.openWindow(url);
  })());
});

// The push service replaced the subscription: subscribe again with the stored choices and tell the server.
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    const r = await caches.match(`${BASE}__push-prefs`, { cacheName: PREFS });
    if (!r) return;
    const prefs = await r.json();
    if (!prefs.publicKey || !prefs.endpoint) return;
    const key = Uint8Array.from(atob(prefs.publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (prefs.publicKey.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
    const sub = e.newSubscription || (await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    await fetch(`${prefs.endpoint}/subscribe`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: sub.toJSON(), topics: prefs.topics, lang: prefs.lang, ...(prefs.loc ? { loc: prefs.loc } : {}), ...(e.oldSubscription ? { oldEndpoint: e.oldSubscription.endpoint } : {}) }),
    });
  })().catch(() => {}));
});
