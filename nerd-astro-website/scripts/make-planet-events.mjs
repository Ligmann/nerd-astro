#!/usr/bin/env node
// Events of the planets 1700 to 2200 -> public/data/planets/events.bin.gz (read by /solar-system/). No network: everything is calculated with
// astronomy-engine, the same library that draws the map. Run it again only when the rules below change; scripts/check-solar-system.mjs compares the result with Horizons.
import * as A from 'astronomy-engine';
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Writer } from '../lib/trajectory/path.mjs';

const OUT = new URL('../public/data/planets/', import.meta.url); mkdirSync(OUT, { recursive: true });
const P = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'], DAY = 864e5, R = Math.PI / 180;
const FROM = Date.UTC(1700, 0, 1), TO = Date.UTC(2200, 0, 1), at = (ms) => A.MakeTime(new Date(ms));
/** Kinds of events; the order is the code in the file (lib/planets/events.ts). */
const K = ['opposition', 'conjunction', 'inferior', 'east', 'west', 'transit', 'meeting', 'group', 'perihelion', 'aphelion', 'rings', 'ringsun', 'closest'];
const out = []; const add = (kind, t, bodies, v, w = 0, x = 0) => { if (t >= FROM && t < TO) out.push({ k: K.indexOf(kind), t, b: bodies.reduce((s, b) => s | (1 << P.indexOf(b)), 0), v, w, x }); };
const geo = (b, ms) => { const v = A.GeoVector(b, at(ms), true); return [v.x, v.y, v.z]; };
const len = (a) => Math.hypot(...a), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const angle = (a, b) => { const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; return Math.atan2(len(c), dot(a, b)) / R; };
const lon = (b, ms) => A.Ecliptic(A.GeoVector(b, at(ms), true)).elon;
const wrap = (x) => ((x + 180) % 360 + 360) % 360 - 180;
const root = (f, a, b) => { let fa = f(a); for (let i = 0; i < 60 && b - a > 2000; i++) { const m = (a + b) / 2, fm = f(m); if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m; } return (a + b) / 2; };
const lowest = (f, a, b) => { const g = (Math.sqrt(5) - 1) / 2; let c = b - g * (b - a), d = a + g * (b - a), fc = f(c), fd = f(d); while (b - a > 20000) { if (fc < fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c); } else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d); } } return (a + b) / 2; };
const elong = (b, ms) => angle(geo(b, ms), geo('Sun', ms));
const log = console.log;

/* ---- with the Sun: same or opposite ecliptic longitude, seen from the centre of the Earth ---- */
for (const b of P) {
  if (b === 'Earth') continue;
  const inner = b === 'Mercury' || b === 'Venus', step = b === 'Mercury' ? 2 * DAY : 5 * DAY, d = (ms) => wrap(lon(b, ms) - lon('Sun', ms)); let p = d(FROM - step);
  for (let t = FROM; t < TO + step; t += step) {
    const q = d(t);
    if ((p < 0) !== (q < 0)) { const opp = Math.abs(p) > 90, x = root(opp ? (ms) => wrap(d(ms) + 180) : d, t - step, t), dist = len(geo(b, x)); add(opp ? 'opposition' : inner && dist < 1 ? 'inferior' : 'conjunction', x, [b], dist); }
    p = q;
  }
}
log('with the Sun', out.length);
/* ---- greatest elongations and transits ---- */
for (const b of ['Mercury', 'Venus']) {
  for (let t = at(FROM - 40 * DAY); ;) { const e = A.SearchMaxElongation(b, t); const ms = +e.time.date; if (ms > TO) break; add(e.visibility === 'evening' ? 'east' : 'west', ms, [b], e.elongation); t = e.time.AddDays(5); }
  for (let e = A.SearchTransit(b, at(FROM)); +e.peak.date < TO; e = A.NextTransit(b, e.finish)) add('transit', +e.peak.date, [b], e.separation / 60, (e.peak.ut - e.start.ut) * 1440, (e.finish.ut - e.peak.ut) * 1440);
}
log('elongations, transits', out.length);
/* ---- closest to the Sun and to the Earth ---- */
for (const b of P) for (let a = A.SearchPlanetApsis(b, at(FROM - (b === 'Neptune' ? 170 : 90) * 365 * DAY)); +a.time.date < TO; a = A.NextPlanetApsis(b, a)) { if (a.kind === 0) add('perihelion', +a.time.date, [b], a.dist_au); else if (b === 'Earth') add('aphelion', +a.time.date, [b], a.dist_au); }
for (const b of ['Venus', 'Mars']) for (const e of out.filter((x) => x.b === 1 << P.indexOf(b) && (x.k === 0 || x.k === 2))) { const f = (ms) => len(geo(b, ms)), t = lowest(f, e.t - 15 * DAY, e.t + 15 * DAY); add('closest', t, [b], f(t)); }
/* ---- rings of Saturn seen exactly from the side ---- */
const pole = (ms) => { const n = A.RotationAxis('Saturn', at(ms)).north; return [n.x, n.y, n.z]; };
const tilt = { rings: (ms) => dot(geo('Saturn', ms), pole(ms)), ringsun: (ms) => { const v = A.HelioVector('Saturn', at(ms)); return dot([v.x, v.y, v.z], pole(ms)); } };
for (const [k, f] of Object.entries(tilt)) { let p = f(FROM); for (let t = FROM + 4 * DAY; t < TO; t += 4 * DAY) { const q = f(t); if ((p < 0) !== (q < 0)) { const x = root(f, t - 4 * DAY, t); add(k, x, ['Saturn'], elong('Saturn', x)); } p = q; } }
log('rings, apsides', out.length);
/* ---- two planets close together in the sky, and groups ---- */
const V = P.filter((b) => b !== 'Earth'), N = Math.round((TO - FROM) / DAY) + 1, pos = {}, lo = {};
for (const b of [...V, 'Sun']) { pos[b] = new Float64Array(3 * N); lo[b] = new Float64Array(N); for (let i = 0; i < N; i++) { const g = A.GeoVector(b, at(FROM + i * DAY), true); pos[b].set([g.x, g.y, g.z], 3 * i); lo[b][i] = A.Ecliptic(g).elon; } }
const limit = (a, b) => (a === 'Neptune' || b === 'Neptune' ? 0.25 : a === 'Uranus' || b === 'Uranus' ? 0.5 : 1.5);
const day = (b, i) => pos[b].subarray(3 * i, 3 * i + 3);
for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
  const a = V[i], b = V[j], lim = limit(a, b); let p2 = 999, p1 = 999;
  for (let k = 0; k < N; k++) {
    const s = angle(day(a, k), day(b, k));
    if (p1 < lim + 3 && p1 <= p2 && p1 < s && k > 1) { const f = (ms) => angle(geo(a, ms), geo(b, ms)), t = lowest(f, FROM + (k - 2) * DAY, FROM + k * DAY), v = f(t); if (v < lim) add('meeting', t, [a, b], v, elong(a, t)); }
    p2 = p1; p1 = s;
  }
}
log('meetings', out.length);
const EYE = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
const span = (set, k) => { const l = set.map((b) => lo[b][k]).sort((a, b) => a - b); let gap = 360 - l[l.length - 1] + l[0]; for (let i = 1; i < l.length; i++) gap = Math.max(gap, l[i] - l[i - 1]); return 360 - gap; };
const sets = [[EYE, 45], ...EYE.map((x) => [EYE.filter((y) => y !== x), 14])];
for (const [set, lim] of sets) { const s = Array.from({ length: N }, (_, k) => span(set, k)); for (let k = 1; k < N - 1; k++) if (s[k] < lim && s[k] <= s[k - 1] && s[k] < s[k + 1]) { let best = true; for (let m = Math.max(0, k - 40); m < Math.min(N, k + 40); m++) if (s[m] < s[k]) best = false; if (best) add('group', FROM + k * DAY, set, s[k], Math.min(...set.map((b) => angle(day(b, k), day('Sun', k))))); } }
// a group of five makes its groups of four superfluous
const five = out.filter((e) => e.k === 7 && e.b.toString(2).replace(/0/g, '').length === 5); for (const f of five) for (const e of [...out]) if (e.k === 7 && e !== f && e.b.toString(2).replace(/0/g, '').length === 4 && Math.abs(e.t - f.t) < 20 * DAY && e.v > f.v * 0.5) out.splice(out.indexOf(e), 1);

out.sort((a, b) => a.t - b.t);
const w = new Writer(); let last = 0; w.int(out.length);
for (const e of out) { const m = Math.round((e.t - FROM) / 6e4); w.int(e.k); w.int(e.b); w.int(m - last); last = m; w.int(Math.round(e.v * 1e4)); if (K[e.k] === 'meeting' || K[e.k] === 'group' || K[e.k] === 'transit') w.int(Math.round(e.w * 10)); if (K[e.k] === 'transit') w.int(Math.round(e.x * 10)); }
const z = gzipSync(Uint8Array.from(w.bytes), { level: 9 }); writeFileSync(new URL('events.bin.gz', OUT), z);
log(out.length, 'events', (z.length / 1024).toFixed(0), 'KB'); const c = {}; for (const e of out) c[K[e.k]] = (c[K[e.k]] ?? 0) + 1; log(c);
const show = (f) => out.filter(f).forEach((e) => log(K[e.k], new Date(e.t).toISOString().slice(0, 16), P.filter((_, i) => e.b >> i & 1).join('+'), e.v.toFixed(4), e.w.toFixed(1)));
show((e) => e.t > Date.UTC(2026, 10, 1) && e.t < Date.UTC(2028, 0, 1)); log('---'); show((e) => e.k === 7 || e.k === 10 || (e.k === 5 && e.b === 2) || (e.b === 48 && e.k === 6));
