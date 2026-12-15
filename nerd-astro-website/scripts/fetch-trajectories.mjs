#!/usr/bin/env node
// Flight paths of space probes from NASA/JPL Horizons -> public/data/trajectories/ (read by the solar system page).
//   node scripts/fetch-trajectories.mjs            download what is missing or may have changed, write the files
//   node scripts/fetch-trajectories.mjs --offline  write the files again from the saved answers
//   node scripts/fetch-trajectories.mjs --check    compare the written files with fresh Horizons positions at other times
//   ... --only=voyager-1,webb                      only these flights (the rest is kept)
// Horizons allows one request at a time: this script never sends two together. Answers are kept in .cache/trajectories, so it can be
// stopped and started again. Answers about flights that still go on expire after 6 days, all others are kept for good.
// Flights before Horizons: SPICE kernels of NAIF, read once by trajectories/spice.py into .cache/trajectories/spice.json. Without that file the
// finished paths of these flights are kept as they are. Curves of flights without any data are calculated (trajectories/lambert.mjs).
// Launch times and rockets: GCAT (J. McDowell, planet4589.org/space/gcat), CC-BY.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { BODY_UNIT, ROUGH, Reader, UNIT, Writer, at, between, gridAt, kepler, onOrbit, readGrid, readPath, tdb, utc, writeGrid, writePath } from '../lib/trajectory/path.mjs';
import { CATALOG } from '../data/trajectory/catalog.mjs';
import { elements, lambert } from './trajectories/lambert.mjs';
import { CALCULATED, MISSIONS, SMALL, WHEN } from './trajectories/missions.mjs';

const ROOT = new URL('..', import.meta.url), CACHE = new URL('.cache/trajectories/', ROOT), OUT = new URL('public/data/trajectories/', ROOT);
const arg = (k) => process.argv.find((a) => a === `--${k}` || a.startsWith(`--${k}=`));
const OFFLINE = !!arg('offline'), ONLY = arg('only')?.split('=')[1].split(',');
mkdirSync(CACHE, { recursive: true }); mkdirSync(OUT, { recursive: true });
const NOW = Date.now(), DAY = 1440;
const END = tdb(Date.UTC(2040, 0, 1)), BEGIN = tdb(Date.UTC(1957, 9, 1));
const ms = (d) => Date.parse(d.length === 10 ? `${d}T00:00:00Z` : d.length === 16 ? `${d}:00Z` : d);
const sleep = (x) => new Promise((r) => setTimeout(r, x));

/* ---------- Horizons ---------- */
let asked = 0;
async function get(url, key, days, parse = (t) => t) {
  const file = new URL(`${createHash('sha1').update(key).digest('hex').slice(0, 20)}.txt`, CACHE);
  if (existsSync(file) && (OFFLINE || !days || NOW - statSync(file).mtimeMs < days * 864e5)) return parse(readFileSync(file, 'utf8'));
  if (OFFLINE) throw new Error(`not saved yet: ${key}`);
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(180_000) });
      const t = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      // a refusal that names the limits of the data is an answer too
      let out; try { out = parse(t); } catch (e) { if (e.final && e.limits) writeFileSync(file, t); throw e; }
      writeFileSync(file, t); asked++;
      await sleep(250);
      return out;
    } catch (e) { if (e.final || k > 5) throw e; console.warn(`  ${e.message}, waiting`); await sleep(5000 * (k + 1)); }
  }
}
const iso = (min) => { const d = new Date(min * 60000 + Date.UTC(1950, 0, 1)); return d.toISOString().slice(0, 19).replace('T', ' '); };
const JD0 = 2433282.5; // 1950-01-01 00:00
async function horizons(command, center, time, { elements = false, days = 0, quiet = false } = {}) {
  const q = { format: 'text', COMMAND: `'${command}'`, OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", EPHEM_TYPE: elements ? "'ELEMENTS'" : "'VECTORS'", CENTER: `'${center}'`, REF_PLANE: "'ECLIPTIC'", REF_SYSTEM: "'ICRF'", OUT_UNITS: "'KM-S'", CSV_FORMAT: "'YES'", ...(elements ? {} : { VEC_TABLE: "'2'", VEC_CORR: "'NONE'" }), TIME_TYPE: "'TDB'", ...time };
  const query = new URLSearchParams(q).toString();
  return get(`https://ssd.jpl.nasa.gov/api/horizons.api?${query}`, query, days, (t) => {
    const a = t.indexOf('$$SOE'), b = t.indexOf('$$EOE');
    if (a < 0) { const m = /No ephemeris for target[^\n]*/.exec(t)?.[0] ?? t.slice(-400); const e = new Error(m.trim()); if (!/busy|unavailable|try again/i.test(t)) e.final = true; e.limits = /No ephemeris for target/.test(t); if (quiet) e.text = t; throw e; }
    const rows = t.slice(a + 5, b).trim().split('\n').map((l) => l.split(','));
    if (elements) return rows.map((c) => ({ t: (Number(c[0]) - JD0) * DAY, e: +c[2], i: +c[4], o: +c[5], w: +c[6], n: +c[8], M: +c[9], a: +c[11] }));
    const n = rows.length, path = { t: new Float64Array(n), p: new Float64Array(3 * n), v: new Float64Array(3 * n) };
    rows.forEach((c, i) => { path.t[i] = Math.round((Number(c[0]) - JD0) * DAY * 60) / 60; for (let k = 0; k < 3; k++) { path.p[3 * i + k] = +c[2 + k]; path.v[3 * i + k] = +c[5 + k]; } });
    return path;
  });
}
const range = (a, b, step) => { const n = Math.max(1, Math.floor((b - a) / step)); if (b - a < step) step = Math.max(1, b - a); return { START_TIME: `'${iso(a)}'`, STOP_TIME: `'${iso(a + n * step)}'`, STEP_SIZE: `'${n}'` }; };
const list = (ts) => ({ TLIST: ts.map((t) => `'${(t / DAY + JD0).toFixed(9)}'`).join(' '), TLIST_TYPE: "'JD'" });
/** First and last minute Horizons knows for a craft. */
async function span(h, days) {
  const ask = async (when, word) => {
    try { await horizons(h, '500@10', { START_TIME: `'${when}-01-01'`, STOP_TIME: `'${when}-01-02'`, STEP_SIZE: "'1'" }, { days }); } catch (e) {
      const m = new RegExp(`${word} A\\.D\\. (\\d+)-([A-Z]+)-(\\d+) (\\d+):(\\d+):([\\d.]+)`).exec(e.message);
      if (m) return tdb(Date.parse(`${m[3]} ${m[2]} ${m[1]} ${m[4]}:${m[5]}:00 UTC`)) - tdb(0) + (0 - Date.UTC(1950, 0, 1)) / 60000 + 0 * Number(m[6]);
      throw e;
    }
    return null;
  };
  const exact = (x) => (x === null ? null : Math.round(x));
  return [Math.ceil(exact(await ask(1955, 'prior to')) + 2), Math.floor((exact(await ask(2199, 'after')) ?? END + 10) - 2)];
}

/* ---------- planets and the Moon ---------- */
const GRID = { mercury: ['199', 4], venus: ['299', 8], emb: ['3', 10], mars: ['499', 16], jupiter: ['5', 80], saturn: ['6', 160], uranus: ['7', 300], neptune: ['8', 300], pluto: ['9', 300] };
const CENTER = { mercury: 199, venus: 299, earth: 399, moon: 301, mars: 499, jupiter: 599, saturn: 699, uranus: 799, neptune: 899, pluto: 999 };
const RADIUS = { mercury: 2440, venus: 6052, earth: 6378, moon: 1737, mars: 3396, jupiter: 71492, saturn: 60268, uranus: 25559, neptune: 24764, pluto: 1188 };
const MU = 1 / (1 + 81.3005691); // share of the Moon in the mass of the Earth-Moon pair
const grids = {};
async function bodies() {
  const load = async (cmd, center, step) => {
    const t0 = BEGIN - 5 * step * DAY - ((BEGIN - 5 * step * DAY) % 1), n = Math.ceil((END - BEGIN) / (step * DAY)) + 10;
    const p = await horizons(cmd, center, range(t0, t0 + n * step * DAY, step * DAY));
    return { t0: p.t[0], step: step * DAY, p: p.p };
  };
  const w = new Writer();
  for (const [k, [cmd, step]] of Object.entries(GRID)) { grids[k] = await load(cmd, '500@10', step); grids[k].t0 = Math.round(grids[k].t0); writeGrid(w, grids[k], BODY_UNIT.sun); }
  save('planets.bin.gz', w);
  const m = new Writer();
  grids.moon = await load('301', '500@399', 2); grids.moon.t0 = Math.round(grids.moon.t0); writeGrid(m, grids.moon, BODY_UNIT.earth);
  save('moon.bin.gz', m);
}
const tmp = [0, 0, 0];
function bodyAt(k, t, frame, out = [0, 0, 0]) {
  if (frame === 'earth') return k === 'earth' ? ((out[0] = out[1] = out[2] = 0), out) : gridAt(grids.moon, t, out);
  if (k === 'earth') { gridAt(grids.emb, t, out); gridAt(grids.moon, t, tmp); for (let i = 0; i < 3; i++) out[i] -= tmp[i] * MU; return out; }
  return gridAt(grids[k], t, out);
}
function save(name, w) { const z = gzipSync(Uint8Array.from(w.bytes), { level: 9 }); writeFileSync(new URL(`${name}.new`, OUT), z); renameSync(new URL(`${name}.new`, OUT), new URL(name, OUT)); return z.length; }

const open = (n) => new Reader(gunzipSync(readFileSync(new URL(n, OUT))));

/* ---------- one flight ---------- */
const PLANETS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
const NEAR = { mercury: 2e6, venus: 4e6, earth: 5e6, mars: 4e6, jupiter: 1e8, saturn: 1e8, uranus: 6e7, neptune: 1e8, pluto: 2e6 };   // denser samples inside
const PASS = { mercury: 3e5, venus: 1e6, earth: 1e6, mars: 1e6, jupiter: 1.2e7, saturn: 5e6, uranus: 2e6, neptune: 2e6, pluto: 1e5, moon: 4e4 }; // counted as a flyby
const dist = (path, i, c) => Math.hypot(path.p[3 * i] - c[0], path.p[3 * i + 1] - c[1], path.p[3 * i + 2] - c[2]);
function merge(parts) {
  const all = [];
  for (const p of parts) for (let i = 0; i < p.t.length; i++) all.push([p.t[i], p, i]);
  all.sort((a, b) => a[0] - b[0]);
  const keep = all.filter((x, i) => !i || x[0] - all[i - 1][0] > 0.4), n = keep.length, out = { t: new Float64Array(n), p: new Float64Array(3 * n), v: new Float64Array(3 * n) };
  keep.forEach(([t, p, j], i) => { out.t[i] = t; for (let k = 0; k < 3; k++) { out.p[3 * i + k] = p.p[3 * j + k]; out.v[3 * i + k] = p.v[3 * j + k]; } });
  return out;
}
/** Keeps as few points as possible: the curve between them never leaves the samples by more than the tolerance. */
function thin(s, tol) {
  const n = s.t.length, keep = [0], o = [0, 0, 0];
  const ok = (i, j) => { for (let k = i + 1; k < j; k++) { between(s, i, j, s.t[k], o); if (Math.hypot(o[0] - s.p[3 * k], o[1] - s.p[3 * k + 1], o[2] - s.p[3 * k + 2]) > tol[k]) return false; } return true; };
  for (let i = 0; i < n - 1;) {
    let good = i + 1, step = 1;
    while (i + step * 2 < n && ok(i, i + step * 2)) { step *= 2; good = i + step; }
    let a = good, b = Math.min(n - 1, i + step * 2);
    if (ok(i, b)) a = b; else while (b - a > 1) { const m = (a + b) >> 1; if (ok(i, m)) a = m; else b = m; }
    keep.push(a); i = a;
  }
  const out = { t: new Float64Array(keep.length), p: new Float64Array(3 * keep.length), v: new Float64Array(3 * keep.length) };
  keep.forEach((j, i) => { out.t[i] = Math.round(s.t[j]); for (let k = 0; k < 3; k++) { out.p[3 * i + k] = s.p[3 * j + k]; out.v[3 * i + k] = s.v[3 * j + k]; } });
  return out;
}
const closest = (s, i, view) => { let d = Infinity; for (const k of view === 'sun' ? PLANETS : ['moon', 'earth']) d = Math.min(d, dist(s, i, bodyAt(k, s.t[i], view))); return d; };
/** The path as the page draws it for one flight: never more than a few millionths of the distance away from the samples. */
const allowed = (s, i, view) => { const d = closest(s, i, view); return view === 'sun' ? Math.max(150, Math.min(dist(s, i, [0, 0, 0]) * 4e-6, d * 1e-3)) : Math.max(4, Math.min(150, d * 1e-3)); };
const fine = (s, view) => thin(s, Float64Array.from(s.t, (_, i) => allowed(s, i, view)));
/** Stretches where the samples are too far apart: a sample left out is missed by the curve through its neighbours (a curve twice as short is 16 times better). */
function sparse(s, view) {
  const out = [], o = [0, 0, 0];
  for (let i = 1; i < s.t.length - 1; i++) {
    const a = s.t[i - 1], b = s.t[i + 1]; if (b - a <= 4) continue;
    between(s, i - 1, i + 1, s.t[i], o);
    if (dist(s, i, o) / 8 < allowed(s, i, view)) continue;
    const step = Math.max(1, Math.floor(Math.min(s.t[i] - a, b - s.t[i]) / 4)), w = out[out.length - 1];
    if (w && a <= w[1]) { w[1] = b; w[2] = Math.min(w[2], step); } else out.push([a, b, step]);
  }
  return out;
}
/** The same path with a few points only, for views with all flights at once. */
function rough(path, view) {
  const t = new Set(path.t), n = path.t.length, s = [];
  const step = view === 'sun' ? 5 * DAY : 180;
  for (let x = Math.ceil(path.t[0]); x < path.t[n - 1]; x += step) t.add(x);
  const ts = [...t].sort((a, b) => a - b), all = { t: Float64Array.from(ts), p: new Float64Array(3 * ts.length), v: new Float64Array(3 * ts.length) }, o = [0, 0, 0], v = [0, 0, 0];
  ts.forEach((x, i) => { at(path, x, o, v); for (let k = 0; k < 3; k++) { all.p[3 * i + k] = o[k]; all.v[3 * i + k] = v[k]; } });
  return thin(all, Float64Array.from(ts, (_, i) => (view === 'sun' ? Math.max(2e5, dist(all, i, [0, 0, 0]) * 4e-3) : Math.max(1500, dist(all, i, [0, 0, 0]) * 1.5e-2))));
}
async function flight(m, launch) {
  const live = !m.stop && !m.done, days = live ? 6 : 0;
  const center = m.view === 'sun' ? '500@10' : '500@399', near = m.view === 'sun' ? PLANETS : ['moon', 'earth'];
  let [a, b] = await span(m.h, days);
  const known = b;
  if (m.from) a = Math.max(a, Math.round(tdb(ms(m.from))));
  if (launch) a = Math.max(a, Math.ceil(tdb(launch) + 5));
  b = Math.min(b, END);
  if (m.stop) b = Math.min(b, Math.round(tdb(ms(m.stop) + 864e5)));
  const dock = m.at?.[0], ref = dock && Math.round(tdb(ms(dock[1])));
  const end = ref ? Math.min(b, ref + (dock[1].length > 10 ? 0 : DAY)) : b;
  const grab = (from, to, step) => horizons(m.h, center, range(Math.max(a, Math.round(from)), Math.min(end, Math.round(to)), step), { days: to > tdb(NOW - 30 * 864e5) ? days : 0 });
  const parts = [];
  // steps: the whole flight, then smaller ones at the start, at the end and around every planet passed on the way
  const long = end - a, base = m.view === 'sun' ? (long > 25 * 365 * DAY ? 2 * DAY : DAY) : long > 500 * DAY ? 6 * 60 : 60;
  const rough = await grab(a, end, long < base * 2 ? 10 : base); parts.push(rough);
  const around = async (t, left, right) => {
    const s = m.view === 'sun' ? [[30, 180], [3, 12], [0.4, 1]] : [[8, 60], [1.5, 5], [0.3, 1]];
    for (const [d, step] of s) {
      let from = left ? Math.max(a, Math.round(t - d * DAY)) : t;
      if (!right) from += (t - from) % step;   // the last sample has to be the end itself
      parts.push(await grab(from, right ? t + d * DAY : t, step));
    }
  };
  await around(a, false, true);
  if (dock || end - a < 400 * DAY) await around(end, true, false); else parts.push(await grab(end - 10, end, 10));
  const o = [0, 0, 0], passes = [];
  for (const k of near) {
    const lim = m.view === 'earth' ? (k === 'moon' ? 1.2e5 : 4e5) : NEAR[k], d = [...rough.t].map((t, i) => dist(rough, i, bodyAt(k, t, m.view, o)));
    for (let i = 1; i < d.length - 1; i++) if (d[i] < lim && d[i] <= d[i - 1] && d[i] < d[i + 1] && rough.t[i] - a > (m.view === 'sun' ? 20 * DAY : 60) && (!ref || end - rough.t[i] > (m.view === 'sun' ? 10 * DAY : 1 * DAY))) {
      // the same minutes seen from the passed body give its true closest approach
      let t = rough.t[i], best = null;
      for (const [w, step] of [[base * 1.2, Math.max(1, base / 200)], [base / 40 + 20, 1]]) {
        const s = await horizons(m.h, `500@${CENTER[k]}`, range(Math.max(a, Math.round(t - w)), Math.min(end, Math.round(t + w)), step), { days: t > tdb(NOW - 30 * 864e5) ? days : 0 });
        let j = 0; for (let q = 1; q < s.t.length; q++) if (dist(s, q, [0, 0, 0]) < dist(s, j, [0, 0, 0])) j = q;
        const P = s.p.subarray(3 * j, 3 * j + 3), V = s.v.subarray(3 * j, 3 * j + 3), dt = -(P[0] * V[0] + P[1] * V[1] + P[2] * V[2]) / (V[0] ** 2 + V[1] ** 2 + V[2] ** 2);
        t = s.t[j]; best = { t: t + (Math.abs(dt) < 60 ? dt / 60 : 0), d: Math.hypot(P[0] + V[0] * dt * (Math.abs(dt) < 60), P[1] + V[1] * dt * (Math.abs(dt) < 60), P[2] + V[2] * dt * (Math.abs(dt) < 60)) };
      }
      await around(t, true, true);
      if (best.d < PASS[k]) passes.push({ body: k, t: new Date(Math.round(utc(best.t) / 60000) * 60000).toISOString().slice(0, 16), km: Math.round(best.d - RADIUS[k]) });
    }
  }
  let full = merge(parts);
  for (let round = 0; round < 4; round++) {
    const holes = sparse(full, m.view); if (!holes.length) break;
    if (process.env.VERBOSE) console.log(`  ${m.id}: more samples in ${holes.length} places`);
    for (const [from, to, step] of holes) for (let x = from; x < to; x += 3000 * step) full = merge([full, await grab(x, Math.min(to, x + 3000 * step), step)]);
  }
  const path = fine(full, m.view);
  const orbits = [];
  if (dock && m.orbit) {
    const from = ref + 2 * DAY, to = Math.min(b, known) - 60, now = tdb(NOW), ts = new Set();
    for (let i = 0; i < 30; i++) ts.add(Math.round(from + (Math.min(to, now) - from) * (i + 0.5) / 30));
    if (live) for (let t = now - 5 * DAY; t < Math.min(to, now + 500 * DAY); t += 10 * DAY) ts.add(Math.round(t / 100) * 100);
    const want = [...ts].filter((t) => t >= from && t <= to).sort((x, y) => x - y);
    // 25 times in one question: longer lists end with an error of the server
    for (let i = 0; i < want.length; i += 25) for (const e of await horizons(m.h, `500@${CENTER[dock[0]]}`, list(want.slice(i, i + 25)), { elements: true, days })) if (e.e < 1) orbits.push([Math.round(e.t / DAY), Math.round(e.a), +e.e.toFixed(4), +e.i.toFixed(1), +e.o.toFixed(1), +e.w.toFixed(1)]);
  }
  passes.sort((x, y) => (x.t < y.t ? -1 : 1));
  return { path, passes: passes.filter((p, i) => !i || p.t.slice(0, 13) !== passes[i - 1].t.slice(0, 13)), orbits, until: known, samples: full.t.length };
}

/* ---------- run ---------- */
async function gcat() {
  const t = await get('https://planet4589.org/space/gcat/tsv/launch/launch.tsv', 'gcat-launch', 30);
  const at = new Map();
  for (const l of t.split('\n')) { const c = l.split('\t').map((x) => x.trim()); const key = c[0] === '' ? '' : c[0]; if (!at.has(key)) at.set(key, c); }
  return (cospar) => { const c = at.get(cospar); const m = c && /^(\d{4}) (\w{3}) +(\d+)(?: (\d\d)(\d\d)(?::(\d\d))?)?/.exec(c[2]); return m ? { ms: Date.parse(`${m[3]} ${m[2]} ${m[1]} ${m[4] ?? '00'}:${m[5] ?? '00'}:${m[6] ?? '00'} UTC`), rocket: c[3], tag: c[0] } : null; };
}


/** A flight from the SPICE samples: the same steps as for Horizons. */
function fromSpice(x, from, to) {
  const rows = x.rows.filter((r) => r[0] >= from && r[0] <= to), n = rows.length, s = { t: new Float64Array(n), p: new Float64Array(3 * n), v: new Float64Array(3 * n) };
  rows.forEach((r, i) => { s.t[i] = r[0]; for (let k = 0; k < 3; k++) { s.p[3 * i + k] = r[1 + k]; s.v[3 * i + k] = r[4 + k]; } });
  return fine(merge([s]), x.view);
}
const smallAt = (x, t) => onOrbit(x.el, kepler((x.M + x.n * (t - x.t) / DAY) * Math.PI / 180, x.el[1]));
/** Calculated curves: [from, to, orbit, mean anomaly at the start, daily motion]; from and to in minutes TDB. */
function calculated(c, launch, small) {
  const legs = [], stops = [['earth', tdb(launch)], ...c.events.filter((e) => ['flyby', 'orbit', 'entry', 'land', 'crash'].includes(e.kind) && (grids[e.body] || small[e.body])).map((e) => [e.body, tdb(ms(e.t.length > 10 ? e.t : `${e.t}T12:00`))])].filter((x, i, a) => !i || x[0] !== a[i - 1][0]);
  const place = ([k, t]) => (small[k] ? smallAt(small[k], t) : bodyAt(k, t, 'sun'));
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1], b = stops[i], r = place(a), v = lambert(r, place(b), (b[1] - a[1]) * 60), o = elements(r, v);
    if (o.el[2] > 20) console.error(`${c.id}: calculated path to ${b[0]} is tilted by ${o.el[2]} degrees`);
    legs.push([Math.round(a[1]), Math.round(b[1]), o.el, o.M, o.n]);
    if (c.events.some((e) => e.kind === 'orbit' && e.body === b[0])) break;
  }
  return legs;
}

async function build() {
  await bodies();
  console.log('planets and Moon ready');
  const launchOf = await gcat(), file = new URL('index.json', OUT), old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { flights: {}, small: {} };
  const index = { made: new Date(NOW).toISOString(), from: utc(BEGIN), to: utc(END), craft: {}, flights: {}, small: {}, calc: {}, bundle: [] };
  for (const c of CATALOG) { const l = launchOf(c.tag); if (l) index.craft[c.id] = [new Date(l.ms).toISOString().slice(0, 16), l.rocket]; else console.error(`${c.id}: no launch ${c.tag} in GCAT`); }
  for (const [k, [name, cmd]] of Object.entries(SMALL)) {
    const when = WHEN[k] ?? MISSIONS.flatMap((m) => m.small ?? []).find((x) => x[0] === k)[1];
    try { const [e] = await horizons(cmd, '500@10', list([Math.round(tdb(ms(when)))]), { elements: true }); index.small[k] = { name, t: e.t, el: [Math.round(e.a), +e.e.toFixed(7), +e.i.toFixed(5), +e.o.toFixed(5), +e.w.toFixed(5)], M: +e.M.toFixed(5), n: e.n * 86400 }; } catch (e) { console.error(`${k}: ${e.message}`); if (old.small[k]) index.small[k] = old.small[k]; }
  }
  const note = (id, f, path, more) => { const w = new Writer(); writePath(w, path, UNIT[more.view]); const n = path.t.length; index.flights[id] = { from: utc(path.t[0]), to: utc(path.t[n - 1]), ...more, size: save(`${id}.bin.gz`, w) }; console.log(`${id}: ${f} samples -> ${n} points, ${index.flights[id].size} bytes, ${new Date(utc(path.t[0])).toISOString().slice(0, 10)} - ${new Date(utc(path.t[n - 1])).toISOString().slice(0, 10)}, ${(more.passes ?? []).map((p) => `${p.body} ${p.t.slice(0, 10)} ${p.km} km`).join(', ')}`); };
  for (const m of MISSIONS) {
    if (ONLY && !ONLY.includes(m.id)) { if (old.flights[m.id]) index.flights[m.id] = old.flights[m.id]; continue; }
    const launch = index.craft[m.id] ? ms(index.craft[m.id][0]) : null;
    try {
      const f = await flight(m, launch);
      // the page never shows passes of the Earth on a path drawn around the Earth (perigees of TESS: hundreds): not kept
      note(m.id, f.samples, f.path, { view: m.view, until: Math.min(utc(f.until), utc(END)), stop: m.stop, at: m.at, passes: m.view === 'earth' ? f.passes.filter((p) => p.body !== 'earth') : f.passes, small: m.small, orbits: f.orbits.length ? f.orbits : undefined, part: m.part, stage: m.stage });
    } catch (e) { console.error(`${m.id}: FAILED ${e.message}`); if (old.flights[m.id]) index.flights[m.id] = old.flights[m.id]; }
  }
  const spice = new URL('spice.json', CACHE);
  if (existsSync(spice)) {
    const s = JSON.parse(readFileSync(spice, 'utf8'));
    for (const [id, x] of Object.entries(s.paths)) {
      const c = CATALOG.find((q) => q.id === id), stay = c.events.find((e) => e.kind === 'orbit'), from = Math.max(x.rows[0][0], tdb(ms(index.craft[id][0])) + 5), to = Math.min(x.rows[x.rows.length - 1][0], stay ? tdb(ms(stay.t)) + (stay.t.length > 10 ? 0 : DAY) : Infinity);
      note(id, x.rows.length, fromSpice(x, from, to), { view: x.view, at: stay ? [[stay.body, stay.t]] : undefined, spice: x.files[0].split('/').pop(), part: from - tdb(ms(index.craft[id][0])) > 5 * DAY ? 1 : undefined, orbits: s.orbits[id]?.rows });
      index.flights[id].until = index.flights[id].to;
    }
    for (const [id, x] of Object.entries(s.orbits)) if (!index.flights[id]) { const stay = CATALOG.find((q) => q.id === id).events.find((e) => e.kind === 'orbit'); index.flights[id] = { at: [[stay.body, stay.t]], spice: x.file.split('/').pop(), orbits: x.rows }; }
  } else for (const [id, f] of Object.entries(old.flights)) if (f.spice) index.flights[id] = f;
  for (const id of CALCULATED) index.calc[id] = calculated(CATALOG.find((c) => c.id === id), ms(index.craft[id][0]), index.small);
  if (index.flights['mariner-10']) { // after the first Mercury flyby: the measured speed of the last day, carried on around the Sun
    const p = readPath(open('mariner-10.bin.gz'), UNIT.sun), n = p.t.length - 1, o = elements([...p.p.subarray(3 * n)], [...p.v.subarray(3 * n)]);
    index.calc['mariner-10'] = [...index.calc['mariner-10'].slice(0, 2), [p.t[n], Math.round(tdb(ms('1975-03-24'))), o.el, o.M, o.n]];
  }
  const w = new Writer();
  for (const [id, f] of Object.entries(index.flights)) if (f.view) { index.bundle.push(id); writePath(w, rough(readPath(open(`${id}.bin.gz`), UNIT[f.view]), f.view), ROUGH[f.view]); }
  console.log(`all paths together, simplified: ${save('all.bin.gz', w)} bytes`);
  writeFileSync(file, JSON.stringify(index));
  lookups(index, launchOf);
  for (const f of readdirSync(OUT)) if (f.endsWith('.bin.gz') && !['planets.bin.gz', 'moon.bin.gz', 'all.bin.gz'].includes(f) && !index.flights[f.slice(0, -7)]) rmSync(new URL(f, OUT));
  const size = readdirSync(OUT).reduce((s, f) => s + statSync(new URL(f, OUT)).size, 0);
  console.log(`done: ${Object.keys(index.flights).length} flights, ${index.bundle.length} paths, ${Object.keys(index.calc).length} calculated, ${size} bytes in all, ${asked} questions to Horizons`);
}

/** Before 1963 launches were counted with Greek letters: 1962-049 = 1962 B ALP. */
const GREEK = 'ALP BET GAM DEL EPS ZET ETA THE IOT KAP LAM MU NU XI OMI PI RHO SIG TAU UPS PHI CHI PSI OME'.split(' ');
const greek = (tag) => { const [y, n] = tag.split('-').map(Number); return y > 1962 ? tag : `${y} ${n > 24 ? `${' AB'[Math.floor((n - 1) / 24)]} ` : ''}${GREEK[(n - 1) % 24]}`; };
/** Two small files for the details of a launch: missions by launch, and which catalogued object a launch to Earth orbit carried. */
function lookups(index, launchOf) {
  const rows = CATALOG.filter((c) => index.craft[c.id]).map((c) => [c.id, c.name, ...index.craft[c.id], index.flights[c.id]?.view || index.calc[c.id] ? 1 : 0]);
  writeFileSync(new URL('data/trajectory/launches.json', ROOT), `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
  const j = JSON.parse(gunzipSync(readFileSync(new URL('public/orbit/catalog-snapshot.json.gz', ROOT)))), intl = j.intl.split('\n'), first = new Map();
  let id = 0;
  for (let i = 0; i < intl.length; i++) { id += j.id[i]; const m = /^(\d{4}-\d{3})([A-Z]+)/.exec(intl[i]), kind = j.cats[j.cat[i]]; if (!m || kind === 'rocket' || kind === 'debris') continue; const k = first.get(m[1]), key = m[2].padStart(3); if (!k || key < k[0]) first.set(m[1], [key, id]); }
  const out = [...first].map(([tag, [, n]]) => [launchOf(greek(tag))?.ms, n]).filter((x) => x[0]).map(([t, n]) => [Math.round(t / 60000), n]).sort((a, b) => a[0] - b[0]);
  let last = 0; writeFileSync(new URL('earth.json', OUT), JSON.stringify(out.flatMap(([t, n]) => { const d = t - last; last = t; return [d, n]; })));
  console.log(`launch lookups: ${rows.length} missions, ${out.length} launches to Earth orbit`);
}

async function check() {
  const p = open('planets.bin.gz'); for (const k of Object.keys(GRID)) grids[k] = readGrid(p, BODY_UNIT.sun);
  grids.moon = readGrid(open('moon.bin.gz'), BODY_UNIT.earth);
  let seed = Number(arg("seed")?.split("=")[1] ?? 7); const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const show = (name, e, extra = '') => { e.sort((x, y) => x - y); console.log(`${name}\tmedian ${e[e.length >> 1].toFixed(0)} km\tmax ${e[e.length - 1].toFixed(0)} km${extra}`); };
  for (const k of [...Object.keys(GRID), 'earth', 'moon']) {
    const ts = Array.from({ length: 40 }, () => Math.round(BEGIN + rnd() * (END - BEGIN))).sort((x, y) => x - y);
    const h = await horizons(GRID[k]?.[0] ?? CENTER[k], k === 'moon' ? '500@399' : '500@10', list(ts), { days: 0.0001 });
    show(k, ts.map((t, i) => dist(h, i, k === 'emb' ? gridAt(grids.emb, t) : bodyAt(k, t, k === 'moon' ? 'earth' : 'sun'))));
  }
  const all = [];
  for (const m of MISSIONS) {
    if (ONLY && !ONLY.includes(m.id) || !existsSync(new URL(`${m.id}.bin.gz`, OUT))) continue;
    const path = readPath(open(`${m.id}.bin.gz`), UNIT[m.view]), a = path.t[0], b = path.t[path.t.length - 1];
    // half of the times at random, half in the middle between two kept points: the worst place of a curve
    const ts = [...new Set(Array.from({ length: 40 }, (_, i) => { if (i % 2) return a + rnd() * (b - a); const j = Math.floor(rnd() * (path.t.length - 1)); return (path.t[j] + path.t[j + 1]) / 2; }).map((t) => Math.round(t)))].sort((x, y) => x - y);
    const h = await horizons(m.h, m.view === 'sun' ? '500@10' : '500@399', list(ts), { days: 0.0001 });
    const e = ts.map((t, i) => dist(h, i, at(path, t))), rel = Math.max(...ts.map((t, i) => e[i] / dist(h, i, [0, 0, 0])));
    const worst = new Date(utc(ts[e.indexOf(Math.max(...e))])).toISOString().slice(0, 16);
    all.push(...e); show(m.id, e, `\t${(rel * 1e6).toFixed(1)} millionths of the distance, worst at ${worst}`);
  }
  show('all flights', all);
}

if (arg('check')) await check(); else await build();
