// Builds the files in public/sky/ from open catalogues. Run by hand when a source changes:
//   node scripts/sky/make-sky-data.mjs <folder with the downloaded sources>
// The sources and their licences are listed in the README ("SkyNightStar") and on the page itself.
import { createReadStream, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip, gunzipSync, gzipSync } from 'node:zlib';

const SRC = process.argv[2];
if (!SRC) throw new Error('usage: make-sky-data.mjs <source folder>');
const OUT = new URL('../../public/sky/', import.meta.url);
const RAD = Math.PI / 180;
const src = (f) => `${SRC}/${f}`;
const put = (name, buf) => { writeFileSync(new URL(name, OUT), buf); console.log(name.padEnd(22), buf.length); };
const gz = (o) => gzipSync(typeof o === 'string' ? o : JSON.stringify(o), { level: 9 });
const csv = (line, sep) => {            // one line with "quoted" fields
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
};
const table = (text, sep) => {
  const L = text.split(/\r?\n/).filter(Boolean), h = csv(L[0], sep);
  return L.slice(1).map((l) => { const c = csv(l, sep); return Object.fromEntries(h.map((k, i) => [k, c[i] ?? ''])); });
};
const vec = (ra, de) => [Math.cos(de * RAD) * Math.cos(ra * RAD), Math.cos(de * RAD) * Math.sin(ra * RAD), Math.sin(de * RAD)];
const sep = (a, b) => 2 * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2)) / RAD;

/* ------------------------------------------------------------------ stars */
// Cube-sphere tiles: face (0..5) and an n x n grid with equal angles. The same function is in lib/sky/tiles.ts.
const tileOf = (v, n) => {
  const a = v.map(Math.abs), k = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2;
  const f = k * 2 + (v[k] < 0 ? 1 : 0), m = a[k];
  const g = (x) => Math.min(n - 1, Math.floor((Math.atan(x / m) / (Math.PI / 4) + 1) / 2 * n));
  return f * n * n + g(v[(k + 1) % 3]) * n + g(v[(k + 2) % 3]);
};
const BRIGHT = 6.5, MID = 9.5, DEEP = 11, N2 = 4, N3 = 8;

console.log('stars: HYG');
const hyg = table(gunzipSync(readFileSync(src('hyg.csv.gz'))).toString(), ',').filter((s) => s.mag !== '' && +s.id > 0);
const stars = hyg.map((s) => ({
  ra: +s.ra * 15, de: +s.dec, mag: +s.mag, ci: s.ci === '' ? NaN : +s.ci, pmra: +s.pmra || 0, pmde: +s.pmdec || 0, hip: +s.hip || 0, hd: +s.hd || 0, tyc: 0,
  dist: +s.dist > 0 && +s.dist < 1e5 ? +s.dist : 0, sp: s.spect, name: s.proper, bayer: s.bayer, flam: s.flam, con: s.con, v: vec(+s.ra * 15, +s.dec),
}));
// Components of one star that HYG lists on their own would shine twice: keep the entry with the HIP number.
const grid = new Map();
const cell = (v) => v.map((x) => Math.floor(x * 400)).join();
for (const s of stars) { const k = cell(s.v); (grid.get(k) ?? grid.set(k, []).get(k)).push(s); }
const near = (v, deg, f) => {
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++)
    for (const s of grid.get([Math.floor(v[0] * 400) + i, Math.floor(v[1] * 400) + j, Math.floor(v[2] * 400) + k].join()) ?? []) if (f(s) && sep(s.v, v) < deg) return s;
  return null;
};
let all = stars.filter((s) => s.hip || !near(s.v, 20 / 3600, (o) => o !== s && o.hip > 0 && o.mag < s.mag + 3));
console.log('  kept', all.length, 'of', stars.length);

console.log('stars: AT-HYG');
{
  const rl = createInterface({ input: createReadStream(src('athyg.csv.gz')).pipe(createGunzip()) });
  let head = null, n = 0, skipped = 0;
  const seen = new Set(all.map((s) => s.hip).filter(Boolean)), byHip = new Map(all.filter((s) => s.hip).map((s) => [s.hip, s]));
  for await (const line of rl) {
    const c = csv(line, ',');
    if (!head) { head = Object.fromEntries(c.map((k, i) => [k, i])); continue; }
    const g = (k) => c[head[k]];
    const t = g('tyc') ? g('tyc').split('-').map(Number) : null, tyc = t ? t[0] * 65536 + t[1] * 4 + t[2] : 0;  // 14 + 14 + 2 bits
    if (g('hip') && seen.has(+g('hip'))) { const s = byHip.get(+g('hip')); if (s && !s.tyc) s.tyc = tyc; continue; }
    if (g('hyg') || g('mag') === '') continue;
    const mag = +g('mag');
    if (mag > DEEP) continue;
    if (mag < BRIGHT) { skipped++; continue; }
    const ra = +g('ra') * 15, de = +g('dec'), v = vec(ra, de);
    if (near(v, 3 / 3600, () => true)) { skipped++; continue; }
    all.push({ ra, de, mag, ci: g('ci') === '' ? NaN : +g('ci'), pmra: +g('pmra') || 0, pmde: +g('pmdec') || 0, hip: +g('hip') || 0, hd: +g('hd') || 0, tyc, dist: +g('dist') > 0 ? +g('dist') : 0, v });
    n++;
  }
  console.log('  added', n, 'skipped as a component of a HYG star', skipped);
}
all.sort((a, b) => a.mag - b.mag);

class W {                                  // columns, one byte plane after another: compresses better and is quick to read
  constructor() { this.p = []; }
  col(list, bytes) { for (let b = bytes - 1; b >= 0; b--) this.p.push(Uint8Array.from(list, (x) => Math.floor(x / 256 ** b) & 255)); return this; }
  buf() { return Buffer.concat(this.p); }
}
const u24ra = (d) => Math.round(((d % 360 + 360) % 360) / 360 * 16777216) % 16777216;
const u24de = (d) => Math.min(16777215, Math.round((d + 90) / 180 * 16777215));
const ciByte = (c) => (Number.isFinite(c) ? Math.max(1, Math.min(255, Math.round((c + 0.5) * 64))) : 0);     // 0 = unknown
const distU = (pc) => (pc ? Math.max(1, Math.min(65535, Math.round(Math.log(pc * 3.26156) / Math.log(1e5) * 65535))) : 0); // light years, log
const pm16 = (x) => Math.max(0, Math.min(65535, Math.round(x) + 32768));
const pm8 = (x) => Math.max(0, Math.min(255, Math.round(x / 8) + 128));                   // steps of 8 mas a year

const bright = all.filter((s) => s.mag < BRIGHT);
bright.forEach((s, i) => { s.i = i; });
put('stars-v1.bin', gzipSync(new W().col(bright.map((s) => u24ra(s.ra)), 3).col(bright.map((s) => u24de(s.de)), 3).col(bright.map((s) => Math.round(s.mag * 100) + 1000), 2)
  .col(bright.map((s) => ciByte(s.ci)), 1).col(bright.map((s) => pm16(s.pmra)), 2).col(bright.map((s) => pm16(s.pmde)), 2).buf(), { level: 9 }));
put('star-info-v1.bin', gz({ hip: bright.map((s) => s.hip), hd: bright.map((s) => s.hd), d: bright.map((s) => distU(s.dist)), sp: bright.map((s) => s.sp).join('\n') }));

for (const [dir, n, lo, hi] of [['t2', N2, BRIGHT, MID], ['t3', N3, MID, DEEP]]) {
  rmSync(new URL(dir, OUT), { recursive: true, force: true }); mkdirSync(new URL(dir, OUT), { recursive: true });
  const tiles = Array.from({ length: 6 * n * n }, () => []);
  for (const s of all) if (s.mag >= lo && s.mag < hi) tiles[tileOf(s.v, n)].push(s);
  let a = 0, b = 0;
  tiles.forEach((t, k) => {
    const g = new W().col(t.map((s) => u24ra(s.ra)), 3).col(t.map((s) => u24de(s.de)), 3).col(t.map((s) => Math.round((s.mag - lo) / (hi - lo) * 255)), 1).col(t.map((s) => ciByte(s.ci)), 1)
      .col(t.map((s) => pm8(s.pmra)), 1).col(t.map((s) => pm8(s.pmde)), 1).buf();
    const m = new W().col(t.map((s) => s.tyc), 4).col(t.map((s) => s.hip), 3).col(t.map((s) => distU(s.dist)), 2).buf();
    writeFileSync(new URL(`${dir}/${k}-v1.bin`, OUT), g); writeFileSync(new URL(`${dir}/${k}i-v1.bin`, OUT), gzipSync(m, { level: 9 })); a += g.length; b += m.length;
  });
  console.log(dir, tiles.length, 'tiles, stars', tiles.reduce((x, t) => x + t.length, 0), 'bytes', a, 'info', b, 'largest', Math.max(...tiles.map((t) => t.length)));
}
const hip = all.filter((s) => s.hip && s.mag >= BRIGHT).sort((a, b) => a.hip - b.hip);
put('hip-v1.bin', gzipSync(new W().col(hip.map((s) => s.hip), 3).col(hip.map((s) => u24ra(s.ra)), 3).col(hip.map((s) => u24de(s.de)), 3).col(hip.map((s) => Math.round(s.mag * 100)), 2).col(hip.map((s) => s.hd), 3).buf(), { level: 9 }));

/* --------------------------------------------- names, constellation lines and borders */
const named = bright.filter((s) => s.name).map((s) => [s.i, s.name]);
const faint = all.filter((s) => s.name && s.mag >= BRIGHT).map((s) => [s.name, +s.ra.toFixed(4), +s.de.toFixed(4), +s.mag.toFixed(2), Math.round(s.pmra), Math.round(s.pmde)]);
const lines = JSON.parse(readFileSync(src('conlines.json'))).features;
let far = 0;
const con = {};
for (const f of lines) {
  con[f.id] = [...(con[f.id] ?? []), ...f.geometry.coordinates.map((l) => l.map(([ra, de]) => {
    const v = vec(ra, de); let best = null, d = 9;
    for (const s of bright) { const q = sep(v, s.v); if (q < d - 0.02) { d = q; best = s; } }
    if (d > 0.3) { far++; console.log('  no star near a line point', f.id, ra, de, d.toFixed(2)); }
    return best.i;
  }))];
}
// Borders: corners in B1875, where they follow lines of right ascension and declination (IAU, Delporte 1930).
const P1875 = (() => {                    // rotation J2000 -> B1875, IAU 1976 precession
  const T = (2405889.25855 - 2451545) / 36525, s = RAD / 3600;
  const z1 = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * s, z2 = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * s, th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * s;
  const [a, b, c, d, e, f] = [Math.cos(z1), Math.sin(z1), Math.cos(z2), Math.sin(z2), Math.cos(th), Math.sin(th)];
  return [[a * c * e - b * d, -b * c * e - a * d, -c * f], [a * d * e + b * c, -b * d * e + a * c, -d * f], [a * f, -b * f, e]];
})();
const to1875 = (ra, de) => { const v = vec(ra, de), w = P1875.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]); return [+((Math.atan2(w[1], w[0]) / RAD + 360) % 360).toFixed(3), +(Math.asin(w[2]) / RAD).toFixed(3)]; };
const borders = JSON.parse(readFileSync(src('borders.json'))).features.flatMap((f) => f.geometry.coordinates.map((l) => l.flatMap(([ra, de]) => to1875(ra, de))));
put('core-v1.bin', gz({ names: named, faint, bf: bright.map((s) => (s.bayer || s.flam ? `${s.bayer},${s.flam},${s.con}` : s.con)).join('\n'), lines: con, borders, p1875: P1875.flat().map((x) => +x.toFixed(9)) }));
console.log('line points without a star:', far, 'constellations', Object.keys(con).length);

/* ------------------------------------------------------------------ deep sky (OpenNGC) */
// Coordinates as in the source (RA to 0.01 s, Dec to 0.1″): 6 decimals of a degree keep them. h: Hubble type of galaxies.
const raw = [...table(readFileSync(src('ongc.csv'), 'utf8'), ';'), ...table(readFileSync(src('ongc_add.csv'), 'utf8'), ';')];
const dup = new Map();                    // second catalogue numbers of the same object: found by search
for (const x of raw) if (x.Type === 'Dup') { const to = x.NGC ? `NGC${x.NGC}` : x.IC ? `IC${x.IC}` : x.M ? `M${x.M}` : ''; if (to) dup.set(to, [...(dup.get(to) ?? []), x.Name.replace(/^(NGC|IC)0*/, '$1 ')]); }
const ngc = raw.filter((x) => x.RA && !['Dup', 'NonEx'].includes(x.Type));
const hms = (s, k) => { const n = s.startsWith('-'), [a, b, c] = s.replace(/^[+-]/, '').split(':').map(Number); return (n ? -1 : 1) * (a + b / 60 + c / 3600) * k; };
const f1 = (x, d = 1) => (x === '' || x === undefined ? null : +(+x).toFixed(d));
const dso = ngc.map((x) => {
  const id = x.Name.replace(/^(NGC|IC|Mel|Cl|UGC|PGC|ESO|HCG|B|H|M|C|MWSC)0*(\d)/, '$1 $2').replace(/ (NED|NOTES)/, ' $1').replace(/^Cl /, 'Cr ');
  const alt = [...x.Identifiers.matchAll(/\b(SH 2-\d+|LBN \d+|UGC \d+|PGC \d+|Mel \d+|Cr \d+)\b/g)].map((m) => m[1].replace('SH 2', 'Sh2')).filter((s) => !/^PGC/.test(s)).map((s) => s.replace(/ 0+/, ' '));
  const c = (x.Identifiers.match(/\bC (\d{3})\b/) ?? x.Name.match(/^C(\d{3})$/))?.[1];
  return { id, t: x.Type, ra: +hms(x.RA, 15).toFixed(6), de: +hms(x.Dec, 1).toFixed(6), a: f1(x.MajAx, 2), b: f1(x.MinAx, 2), pa: f1(x.PosAng, 0), v: f1(x['V-Mag'], 2), bm: f1(x['B-Mag'], 2), sb: f1(x.SurfBr, 1), m: x.M ? +x.M : 0, c: c ? +c : 0, n: x['Common names'].replace(/\bthe /g, ''), alt: [...new Set([...alt, ...(dup.get(x.Name) ?? [])])].join(','), z: f1(x.Redshift, 5), px: f1(x.Pax, 3), h: x.Hubble };
}).sort((p, q) => (p.v ?? p.bm ?? 99) - (q.v ?? q.bm ?? 99));
const cols = (L) => Object.fromEntries(Object.keys(L[0]).map((k) => [k, ['id', 't', 'n', 'alt', 'h'].includes(k) ? L.map((o) => o[k]).join('\n') : L.map((o) => o[k])]));
const star = new Set(['*', '**', '*Ass', 'Other']);
const core = dso.filter((o) => o.m || o.c || o.n || (!star.has(o.t) && (o.v ?? o.bm ?? 99) <= 10.5));      // the rest comes when the view is zoomed in
const set = new Set(core);
put('dso-v2.bin', gz(cols(core))); put('dso-all-v2.bin', gz(cols(dso.filter((o) => !set.has(o)))));
console.log('deep sky', core.length, dso.length);

/* ------------------------------------------------------------------ small bodies */
const ast = JSON.parse(readFileSync(src('ast.json'))), AF = ast.fields;
const A = ast.data.map((r) => Object.fromEntries(AF.map((f, i) => [f, r[i]]))).filter((o) => o.name && +o.H < 8.6);
const comets = readFileSync(src('CometEls.txt'), 'utf8').split('\n').filter((l) => l.length > 100).map((l) => {
  const y = +l.slice(14, 18), m = +l.slice(19, 21), d = +l.slice(22, 29), tp = Date.UTC(y, m - 1, 1) / 864e5 + 2440587.5 + d - 1;
  return { n: l.slice(102, 158).trim(), tp: +tp.toFixed(4), q: +l.slice(30, 39), e: +l.slice(41, 49), w: +l.slice(51, 59), om: +l.slice(61, 69), i: +l.slice(71, 79), ep: l.slice(81, 89).trim(), h: +l.slice(91, 95), g: +l.slice(96, 100) };
}).filter((c) => Number.isFinite(c.tp) && Number.isFinite(c.h) && c.h && Math.abs(c.tp - 2461389) < 900 && c.h + 2.5 * c.g * Math.log10(Math.max(c.q, 0.3)) < 14);
put('small-v1.bin', gz({ date: process.env.DATA_DATE ?? new Date().toISOString().slice(0, 10),
  ast: A.map((o) => [+o.pdes, o.name, +o.H, o.G ? +o.G : 0.15, +o.epoch, +(+o.e).toFixed(8), +(+o.a).toFixed(8), +(+o.i).toFixed(6), +(+o.om).toFixed(6), +(+o.w).toFixed(6), +(+o.ma).toFixed(6), o.diameter ? +o.diameter : 0]),
  com: comets.map((c) => [c.n, c.tp, c.q, c.e, c.i, c.om, c.w, c.h, c.g, c.ep]) }));
console.log('asteroids', A.length, 'comets', comets.length);
