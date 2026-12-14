// Builds the place list, the time zone table and the small world map of SkyNightStar: node scripts/sky/make-sky-places.mjs <folder with the sources>
// GeoNames (CC BY 4.0): cities15000.txt, cities1000.txt, altnames.zip (alternateNamesV2.zip). Natural Earth (public domain): ne_50m land and borders.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { gzipSync } from 'node:zlib';

const SRC = process.argv[2], OUT = new URL('../../public/sky/', import.meta.url);
const put = (name, o) => { const b = gzipSync(JSON.stringify(o), { level: 9 }); writeFileSync(new URL(name, OUT), b); console.log(name, b.length); };
const HOME = new Set(['PL', 'DE', 'AT', 'CH', 'CZ', 'SK']);          // the languages of the site: smaller places too
const read = (f) => readFileSync(`${SRC}/${f}`, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
const rows = new Map();
for (const r of read('cities15000.txt')) rows.set(r[0], r);
for (const r of read('cities1000.txt')) if (HOME.has(r[8])) rows.set(r[0], r);
const bad = new Set(['PPLX', 'PPLQ', 'PPLW', 'PPLH']);
let L = [...rows.values()].filter((r) => !bad.has(r[7])).map((r) => ({ id: r[0], n: r[1], la: +r[4], lo: +r[5], c: r[8], a1: r[10], pop: +r[14], el: r[15] !== '' ? +r[15] : +r[16] > -500 ? +r[16] : 0, tz: r[17], alt: {} }));
L.sort((a, b) => b.pop - a.pop);
const by = new Map(L.filter((p) => p.pop > 60000).map((p) => [p.id, p]));
const un = spawn('unzip', ['-p', `${SRC}/altnames.zip`, 'alternateNamesV2.txt']);
for await (const line of createInterface({ input: un.stdout })) {
  const [, gid, lang, name, pref, , , hist] = line.split('\t');
  if (hist === '1' || (lang !== 'pl' && lang !== 'de' && lang !== 'en')) continue;
  const p = by.get(gid);
  if (p && (pref === '1' || !p.alt[lang])) p.alt[lang] = name;
}
const strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const tzs = [...new Set(L.map((p) => p.tz))].sort(), cc = [...new Set(L.map((p) => p.c))].sort();
const admin = new Map(read('admin1.txt').map((r) => [r[0], r[1]]));
const a1 = [...new Set(L.filter((p) => HOME.has(p.c) || p.c === 'US').map((p) => admin.get(`${p.c}.${p.a1}`) ?? ''))].sort();
put('places-v1.bin', { tz: tzs, cc, a1,
  n: L.map((p) => p.n).join('\n'),
  alt: L.map((p) => { const s = ['en', 'pl', 'de'].map((l) => (p.alt[l] && p.alt[l] !== p.n ? p.alt[l] : '')); return s.some(Boolean) ? s.join('|') : ''; }).join('\n'),
  la: L.map((p) => Math.round(p.la * 1000)), lo: L.map((p) => Math.round(p.lo * 1000)), el: L.map((p) => p.el), t: L.map((p) => tzs.indexOf(p.tz)), c: L.map((p) => cc.indexOf(p.c)),
  a: L.map((p) => (HOME.has(p.c) || p.c === 'US' ? a1.indexOf(admin.get(`${p.c}.${p.a1}`) ?? '') : -1)), p: L.map((p) => Math.round(Math.log10(Math.max(1, p.pop)) * 10)) });
console.log('places', L.length, 'time zones', tzs.length);
// largest city of every time zone: a first guess of the place without asking for a permission
const first = {};
for (const p of L) if (!first[p.tz]) first[p.tz] = [[p.alt.en ?? p.n, p.alt.pl ?? p.n, p.alt.de ?? p.n].join('|'), +p.la.toFixed(2), +p.lo.toFixed(2), p.el];
put('zones-v1.bin', first);

// map: Douglas-Peucker, then whole numbers of 1/20 degree, stored as differences
const K = 20;
const simplify = (pts, tol) => {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let m = 0, k = 0; const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) { const d = len < 1e-9 ? Math.hypot(pts[i][0] - x1, pts[i][1] - y1) : Math.abs(dy * (pts[i][0] - x1) - dx * (pts[i][1] - y1)) / len; if (d > m) { m = d; k = i; } }
    if (m > tol) { keep[k] = 1; st.push([a, k], [k, b]); }
  }
  return pts.filter((_, i) => keep[i]);
};
const enc = (line) => { const o = []; let px = 0, py = 0; for (const [x, y] of line) { const a = Math.round(x * K), b = Math.round(y * K); if (o.length && a === px && b === py) continue; o.push(a - px, b - py); px = a; py = b; } return o; };
const geo = (f) => JSON.parse(readFileSync(`${SRC}/${f}`, 'utf8')).features.map((x) => x.geometry);
const land = geo('land50.json').flatMap((g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)).flat().map((r) => enc(simplify(r, 0.04))).filter((r) => r.length >= 8);
const edge = geo('borders50.json').flatMap((g) => (g.type === 'LineString' ? [g.coordinates] : g.coordinates)).map((r) => enc(simplify(r, 0.04))).filter((r) => r.length >= 4);
put('world-v1.bin', { k: K, land, edge });
