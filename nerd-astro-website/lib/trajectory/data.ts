// Everything the solar system page knows: the list of missions, positions of the planets and the paths. Loaded only on that page.
import { CATALOG, type Entry, type Kind } from '@/data/trajectory/catalog.mjs';
import { BODY_UNIT, ROUGH, Reader, UNIT, at, gridAt, kepler, onOrbit, readGrid, readPath, seek, tdb, utc, type Elements, type Grid, type Path, type Vec } from './path.mjs';

export type Center = 'sun' | 'earth';
export const PLANETS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const;
export type Planet = (typeof PLANETS)[number];
/** Places with a close-up view. */
export const HOSTS = ['moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'] as const;
export type Host = (typeof HOSTS)[number];
export const isHost = (b?: string): b is Host => HOSTS.includes(b as Host);
/** Mean radius in km. */
export const RADIUS: Record<string, number> = { sun: 695700, mercury: 2440, venus: 6052, earth: 6371, moon: 1737, mars: 3390, jupiter: 69911, saturn: 58232, uranus: 25362, neptune: 24622, pluto: 1188 };
const YEAR: Record<Planet, number> = { mercury: 87.97, venus: 224.7, earth: 365.256, mars: 686.98, jupiter: 4332.6, saturn: 10759, uranus: 30687, neptune: 60190, pluto: 90560 };

/** One orbit: day of the files (minutes TDB / 1440), a km, e, i, node, argument. */
export type Orbit = [number, number, number, number, number, number];
export type Leg = [from: number, to: number, el: Elements, M: number, n: number];
interface Flight {
  view?: Center; from?: number; to?: number; until?: number; stop?: string; at?: [string, string, string?][]; passes?: { body: string; t: string; km: number }[]; small?: [string, string][];
  orbits?: Orbit[]; part?: 1; stage?: 1; spice?: string; size?: number;
}
interface Index { made: string; from: number; to: number; craft: Record<string, [string, string]>; flights: Record<string, Flight>; small: Record<string, { name: string; t: number; el: Elements; M: number; n: number }>; calc: Record<string, Leg[]>; bundle: string[] }

export interface Moment { kind: Kind; body?: string; km?: number; /** km is measured from the surface */ up?: boolean; t: number; text: string; plan?: boolean }
export interface Mission extends Entry {
  launch: number; rocket: string; f: Flight; legs: Leg[]; moments: Moment[];
  /** end of the mission; Infinity for flights that go on */
  end: number; over: boolean; /** times in orbit around or on the surface of a body */
  stays: { body: string; from: number; to: number }[];
}
export interface World { made: number; from: number; to: number; missions: Mission[]; by: Map<string, Mission>; rough: Map<string, Path>; fine: Map<string, Path>; grids: Record<string, Grid>; small: Index['small'] }

const ms = (d: string) => Date.parse(d.length === 4 ? `${d}-07-01T00:00Z` : d.length === 7 ? `${d}-15T00:00Z` : d.length === 10 ? `${d}T12:00Z` : `${d}Z`);
const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/data/trajectories/`;
async function unpack(name: string, v: string | number): Promise<Reader> {
  const r = await fetch(`${BASE}${name}?v=${v}`);
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  let b = new Uint8Array(await r.arrayBuffer());
  // some servers unpack .gz files on the way: look at the first bytes, not at the name
  if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return new Reader(b);
}

function mission(c: Entry, ix: Index): Mission {
  const [when, rocket] = ix.craft[c.id] ?? ['', ''], f = ix.flights[c.id] ?? {}, launch = ms(when);
  const moments: Moment[] = [{ kind: 'launch', t: launch, text: when }];
  for (const e of c.events) moments.push({ ...e, t: ms(e.t), text: e.t, plan: e.kind.startsWith('plan') });
  for (const p of f.passes ?? []) {
    const t = ms(p.t);
    if (f.view === 'earth' ? p.body !== 'moon' : p.body === 'earth' && (p.km > 1e5 || t - launch < 60 * 864e5)) continue;
    if (c.events.some((e) => e.body === p.body && Math.abs(ms(e.t) - t) < 2 * 864e5) || (f.at ?? []).some((a) => a[0] === p.body && ms(a[1]) < t + 864e5)) continue;
    moments.push({ kind: 'flyby', body: p.body, km: p.km, up: true, t, text: p.t, plan: t > Date.now() });
  }
  moments.sort((a, b) => a.t - b.t);
  const past = moments.filter((m) => !m.plan), over = c.state === 'ended', last = past[past.length - 1];
  const end = c.result === 'fail' ? launch : over ? (c.events.length ? last.t : f.to ?? launch) : Infinity;
  const stays: Mission['stays'] = [];
  for (const m of past) if ((m.kind === 'orbit' || m.kind === 'land') && !stays.some((s) => s.body === m.body)) {
    const gone = past.find((x) => x.t > m.t && x.kind === 'depart' && x.body === m.body);
    stays.push({ body: m.body!, from: m.t, to: gone?.t ?? (over ? Math.max(end, m.t) : Infinity) });
  }
  // only the rocket stage has a known path: it stands for the crew until they reach the Moon
  if (f.stage) f.to = Math.min(f.to!, stays[0]?.from ?? moments.find((m) => m.body === 'moon')?.t ?? Infinity);
  return { ...c, launch, rocket, f, legs: ix.calc[c.id] ?? [], moments, end, over, stays };
}

const trim = (p: Path, f: Flight): Path => { if (!f.stage) return p; const n = Math.min(p.t.length, seek(p.t, tdb(f.to!)) + 1); return { t: p.t.slice(0, n), p: p.p.slice(0, 3 * n), v: p.v.slice(0, 3 * n) }; };
export async function loadWorld(): Promise<World> {
  const r = await fetch(`${BASE}index.json`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const ix = await r.json() as Index, v = Date.parse(ix.made);
  const [p, m, all] = await Promise.all([unpack('planets.bin.gz', v), unpack('moon.bin.gz', v), unpack('all.bin.gz', v)]);
  const grids: Record<string, Grid> = {};
  for (const k of ['mercury', 'venus', 'emb', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto']) grids[k] = readGrid(p, BODY_UNIT.sun);
  grids.moon = readGrid(m, BODY_UNIT.earth);
  const missions = CATALOG.map((c) => mission(c, ix)), by = new Map(missions.map((x) => [x.id, x])), rough = new Map<string, Path>();
  for (const id of ix.bundle) rough.set(id, trim(readPath(all, ROUGH[ix.flights[id].view!]), ix.flights[id]));
  return { made: v, from: ix.from, to: ix.to, missions, by, rough, fine: new Map(), grids, small: ix.small };
}
export async function loadPath(w: World, id: string): Promise<void> {
  const f = w.by.get(id)?.f;
  if (!f?.view || w.fine.has(id)) return;
  const path = trim(readPath(await unpack(`${id}.bin.gz`, w.made), UNIT[f.view]), f), key = SHARED[id];
  w.fine.set(id, path);
  // the server renews the file of the telescopes page more often: both pages then show the same numbers
  if (key) try { w.fine.set(id, await renewed(path, key)); } catch { /* the saved path is enough */ }
}
/** Observatories that are also on the page "Station and telescopes" (names there). */
const SHARED: Record<string, string> = { webb: 'webb', roman: 'roman', euclid: 'euclid', soho: 'soho', 'aditya-l1': 'aditya' };
let live: Promise<import('../orbit/paths').Data> | null = null;
async function renewed(own: Path, key: string): Promise<Path> {
  const d = await (live ??= import('../orbit/paths').then((m) => m.loadData((process.env.NEXT_PUBLIC_ORBIT_DATA || '').replace(/catalog(\.json\.gz)$/, 'telescopes$1'), `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/orbit/telescopes-snapshot.json.gz`)).catch((e) => { live = null; throw e; }));
  const q = d.paths[key], from = q.step > 5 * 864e5 ? Infinity : Math.max(q.t0, d.pathsAt - 2 * 864e5), rows: number[][] = [];   // what already happened stays as measured
  const a = tdb(from), b = tdb(q.end);
  for (let i = 0; i < own.t.length; i++) if (own.t[i] < a - 60 || own.t[i] > b + 60) rows.push([own.t[i], ...own.p.subarray(3 * i, 3 * i + 3), ...own.v.subarray(3 * i, 3 * i + 3)]);
  for (let i = 0; i < q.n; i++) { const t = q.t0 + i * q.step; if (t >= from) rows.push([tdb(t), q.p[0][i], q.p[1][i], q.p[2][i], q.v[0][i], q.v[1][i], q.v[2][i]]); }
  rows.sort((x, y) => x[0] - y[0]);
  return { t: Float64Array.from(rows, (r) => r[0]), p: Float64Array.from(rows.flatMap((r) => r.slice(1, 4))), v: Float64Array.from(rows.flatMap((r) => r.slice(4))) };
}

/* ---------- positions (km, seen from the Sun or the Earth) ---------- */
const moonShare = 1 / (1 + 81.3005691), o1 = [0, 0, 0];
export function bodyAt(w: World, k: string, min: number, center: Center, out: Vec = [0, 0, 0]): Vec {
  if (center === 'earth') {
    if (k === 'moon') return gridAt(w.grids.moon, min, out);
    const s = k === 'earth' ? [0, 0, 0] : k === 'sun' ? [0, 0, 0] : bodyAt(w, k, min, 'sun'), e = bodyAt(w, 'earth', min, 'sun');
    for (let i = 0; i < 3; i++) out[i] = k === 'earth' ? 0 : s[i] - e[i];
    return out;
  }
  if (k === 'sun') { out[0] = out[1] = out[2] = 0; return out; }
  if (k === 'earth' || k === 'moon') {
    gridAt(w.grids.emb, min, out); gridAt(w.grids.moon, min, o1);
    for (let i = 0; i < 3; i++) out[i] += o1[i] * (k === 'moon' ? 1 - moonShare : -moonShare);
    return out;
  }
  const s = w.small[k];
  if (s) return onOrbit(s.el, kepler((s.M + s.n * (min - s.t) / 1440) * Math.PI / 180, s.el[1]), out);
  return gridAt(w.grids[k], min, out);
}
export const known = (w: World, k: string) => !!(w.grids[k] || w.small[k] || k === 'earth' || k === 'moon' || k === 'sun');
export const pathOf = (w: World, id: string) => w.fine.get(id) ?? w.rough.get(id);
export const legAt = (l: Leg, min: number, out: Vec = [0, 0, 0]) => onOrbit(l[2], kepler((l[3] + l[4] * (min - l[0]) / 1440) * Math.PI / 180, l[2][1]), out);

/** Has the craft (or its lander) touched down there by then? */
export const onGround = (m: Mission, body: string, t: number) => m.moments.some((x) => x.kind === 'land' && x.body === body && x.t <= t);

export interface Where { how: 'path' | 'calc' | 'body'; pos: Vec; vel?: Vec; body?: string; ground?: boolean }
/** Where a craft is at a moment, in its own frame (see center). Null: not flying, or nobody published it. */
export function whereIs(w: World, m: Mission, t: number): (Where & { center: Center }) | null {
  if (t < m.launch) return null;
  const min = tdb(t), path = pathOf(w, m.id), center: Center = m.f.view ?? 'sun';
  const stay = m.stays.find((s) => t >= s.from && t <= s.to);
  if (path && (!stay || t < stay.from + 3 * 864e5 || !known(w, stay.body))) { const vel = [0, 0, 0], pos = at(path, min, undefined, vel); if (pos) return { how: 'path', pos, vel, center }; }
  if (stay && known(w, stay.body)) { const c: Center = stay.body === 'moon' ? 'earth' : 'sun'; return { how: 'body', pos: bodyAt(w, stay.body, min, c), body: stay.body, ground: onGround(m, stay.body, t), center: c }; }
  const leg = m.legs.find((l) => min >= l[0] && min <= l[1]);
  if (leg) return { how: 'calc', pos: legAt(leg, min), center: 'sun' };
  return null;
}
/** Distances in km and speed in km/s (Sun flights: around the Sun, Earth flights: seen from the Earth). */
export function numbers(w: World, m: Mission, t: number): { earth: number; sun: number; speed: number | null; calc: boolean } | null {
  const x = whereIs(w, m, t);
  if (!x) return null;
  const min = tdb(t), e = bodyAt(w, 'earth', min, 'sun'), p = x.center === 'sun' ? x.pos : x.pos.map((v, i) => v + e[i]);
  return { earth: Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]), sun: Math.hypot(p[0], p[1], p[2]), speed: x.vel ? Math.hypot(x.vel[0], x.vel[1], x.vel[2]) : null, calc: x.how === 'calc' };
}
export const yearOf = (p: Planet) => YEAR[p];
/** The orbit closest in time to a moment. */
export function orbitAt(m: Mission, t: number): Orbit | null {
  const day = tdb(t) / 1440, list = m.f.orbits;
  if (!list?.length) return null;
  return list.reduce((a, b) => (Math.abs(b[0] - day) < Math.abs(a[0] - day) ? b : a));
}
export const orbitDay = (o: Orbit) => utc(o[0] * 1440);
/** Is the mission under way at this moment (used by the map, the list of the day and the film)? */
export const flying = (m: Mission, t: number) => m.result !== 'fail' && m.result !== 'stuck' && t >= m.launch && t <= m.end;
export { seek, tdb, utc };
