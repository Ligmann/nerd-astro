// SkyNightStar without a connection. Scope: only /<lang>/sky/. Files with a version or a hash in the name come from the cache, pages from the network when there is one.
const C = 'sky-v2', BASE = self.location.pathname.replace(/sky-sw\.js$/, '');
const KEEP = ['stars-v1.bin', 'core-v1.bin', 'dso-v2.bin', 'dso-all-v2.bin', 'small-v1.bin', 'star-info-v1.bin', 'zones-v1.bin', 'milkyway-v1.webp', 'moon-v1.webp', 'sun-v1.webp'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => Promise.allSettled(KEEP.map((f) => c.add(`${BASE}sky/${f}`))))); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('sky-') && x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
// the first page was opened before the worker: it names its own files and the other two pages, whose files are read from their HTML
self.addEventListener('message', (e) => { if (Array.isArray(e.data)) e.waitUntil(caches.open(C).then((c) => Promise.allSettled(e.data.filter((x) => typeof x === 'string' && x.startsWith(self.location.origin + BASE)).map(async (x) => { let r = await c.match(x); if (!r) { await c.add(x); r = await c.match(x); } if (/\/sky\/([a-z]+\/)?$/.test(x) && r) await Promise.allSettled([...new Set((await r.text()).match(/[^"'\\\s]*\/_next\/static\/[^"'\\\s]+\.(js|css|woff2)/g) || [])].map(async (f) => { if (!(await c.match(f))) await c.add(f); })); }))).then(trim)); });
// Each deploy brings new hashed chunks; keep only the newest ones so the cache does not grow forever.
const trim = async () => { const c = await caches.open(C), k = (await c.keys()).filter((q) => q.url.includes('/_next/static/')); await Promise.all(k.slice(0, Math.max(0, k.length - 400)).map((q) => c.delete(q))); };
const put = async (q, r) => { if (r.ok && r.status === 200) { const c = await caches.open(C); await c.put(q, r.clone()); } return r; };
self.addEventListener('fetch', (e) => {
  const q = e.request, x = new URL(q.url); if (q.method !== 'GET' || x.origin !== self.location.origin || !x.pathname.startsWith(BASE)) return; const p = x.pathname;
  if (/\/_next\/static\/|\/sky\/.*-v\d+\.(bin|webp)$/.test(p)) { e.respondWith(caches.match(q).then((r) => r || fetch(q).then((n) => put(q, n)))); return; }
  if (q.mode === 'navigate' || /\/sky\/|\/orbit\/.*\.gz$/.test(p) || /telescopes\.json\.gz$/.test(p)) e.respondWith(fetch(q).then((n) => put(q, n)).catch(() => caches.match(q, { ignoreSearch: true }).then((r) => r || Response.error())));
});
