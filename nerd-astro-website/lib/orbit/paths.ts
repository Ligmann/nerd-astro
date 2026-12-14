// Positions of distant telescopes from prepared JPL Horizons tables, the Moon, and "what is below" for low orbits.
// Frame of the tables: centre of the Earth, ecliptic and equinox J2000, km and km/s.
import { decode, gunzip, type Catalog, type Raw } from './catalog';
import { RAD, jd, type State, type V3 } from './astro';

type Table = { t0: number; step: number; p: number[][]; v: number[][] };
export type Path = { t0: number; step: number; end: number; n: number; p: Float64Array[]; v: Float64Array[] };
export type Crew = { at: number; expedition: string; crew: [name: string, agency: string][]; docked: [ship: string, since: number][] };
export type Data = { iss?: Crew; cat: Catalog; paths: Record<string, Path>; pathsAt: number; source: 'live' | 'snapshot' };

const sum = (a: number[], k: number) => { let s = 0; return Float64Array.from(a, (x) => (s += x) / k); };

export async function loadData(live: string, snapshot: string): Promise<Data> {
  const get = async (url: string, source: Data['source']): Promise<Data> => {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = JSON.parse(await gunzip(await r.arrayBuffer())) as { v: number; gp: Raw; pathsAt: string; paths: Record<string, Table>; iss?: Crew };
    if (d.v !== 1) throw new Error('unknown format');
    const paths = Object.fromEntries(Object.entries(d.paths).map(([k, t]) => {
      const n = t.p[0].length;
      return [k, { t0: t.t0, step: t.step, n, end: t.t0 + (n - 1) * t.step, p: t.p.map((c) => sum(c, 1)), v: t.v.map((c) => sum(c, 1e5)) }];
    }));
    return { iss: d.iss, cat: decode(d.gp), paths, pathsAt: Date.parse(d.pathsAt), source };
  };
  if (live) try { return await get(live, 'live'); } catch { /* the saved copy below */ }
  return get(snapshot, 'snapshot');
}

/** Cubic interpolation through positions and velocities; null outside the table. */
export function pathAt(q: Path | undefined, ms: number): State | null {
  if (!q || ms < q.t0 || ms > q.end) return null;
  const i = Math.min(q.n - 2, Math.floor((ms - q.t0) / q.step)), s = (ms - q.t0) / q.step - i, h = q.step / 1000;
  const s2 = s * s, s3 = s2 * s, f = [2 * s3 - 3 * s2 + 1, (s3 - 2 * s2 + s) * h, 3 * s2 - 2 * s3, (s3 - s2) * h], g = [(6 * s2 - 6 * s) / h, 3 * s2 - 4 * s + 1, (6 * s - 6 * s2) / h, 3 * s2 - 2 * s];
  const mix = (w: number[], k: number) => w[0] * q.p[k][i] + w[1] * q.v[k][i] + w[2] * q.p[k][i + 1] + w[3] * q.v[k][i + 1];
  return { position: { x: mix(f, 0), y: mix(f, 1), z: mix(f, 2) }, velocity: { x: mix(g, 0), y: mix(g, 1), z: mix(g, 2) } };
}

export const len = (a: V3) => Math.hypot(a.x, a.y, a.z);
export const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });

/** Equator of date (SGP4) to ecliptic J2000. */
export function toEcliptic(p: V3, ms: number): V3 {
  const T = (jd(ms) - 2451545) / 36525, e = (23.4393 - 0.013 * T) * RAD, a = -1.39697 * T * RAD;     // general precession in longitude
  const y = p.y * Math.cos(e) + p.z * Math.sin(e), z = -p.y * Math.sin(e) + p.z * Math.cos(e);
  return { x: p.x * Math.cos(a) - y * Math.sin(a), y: p.x * Math.sin(a) + y * Math.cos(a), z };
}

/** The Moon, main terms of the theory (about 0.3° and 1%), ecliptic J2000, km. Enough for a drawing. */
export function moon(ms: number): V3 {
  const d = jd(ms) - 2451545, r = (a: number, b: number) => ((a + b * d) % 360) * RAD;
  const L = r(218.316, 13.176396), M = r(134.963, 13.064993), F = r(93.272, 13.22935), D = r(297.85, 12.190749), S = r(357.529, 0.98560028);
  const lon = L + (6.289 * Math.sin(M) + 1.274 * Math.sin(2 * D - M) + 0.658 * Math.sin(2 * D) + 0.214 * Math.sin(2 * M) - 0.186 * Math.sin(S) - 0.114 * Math.sin(2 * F)) * RAD - 1.39697 * (d / 36525) * RAD;
  const lat = (5.128 * Math.sin(F) + 0.281 * Math.sin(M + F) + 0.278 * Math.sin(M - F) + 0.173 * Math.sin(2 * D - F)) * RAD;
  const R = 385001 - 20905 * Math.cos(M) - 3699 * Math.cos(2 * D - M) - 2956 * Math.cos(2 * D) - 570 * Math.cos(2 * M);
  return { x: R * Math.cos(lat) * Math.cos(lon), y: R * Math.cos(lat) * Math.sin(lon), z: R * Math.sin(lat) };
}

/** Frame that turns with the Earth: x away from the Sun, y along the Earth's motion, z to the north of its orbit. */
export function rotating(p: V3, sun: V3): V3 {
  const r = Math.hypot(sun.x, sun.y), c = -sun.x / r, s = -sun.y / r;
  return { x: p.x * c + p.y * s, y: -p.x * s + p.y * c, z: p.z };
}

/* ---------- countries and seas ---------- */

export type Places = (lat: number, lon: number) => string;
export async function loadPlaces(url: string, lang: 'en' | 'pl' | 'de'): Promise<Places> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = await r.json() as { w: number; h: number; names: (string | string[])[]; runs: number[] };
  const grid = new Int16Array(d.w * d.h), country = new Intl.DisplayNames([lang], { type: 'region' }), n = { en: 0, pl: 1, de: 2 }[lang];
  for (let i = 0, at = 0; i < d.runs.length; at += d.runs[i + 1], i += 2) grid.fill(d.runs[i], at, at + d.runs[i + 1]);
  const names = d.names.map((x) => (Array.isArray(x) ? x[n] : country.of(x) ?? x));
  return (lat, lon) => names[grid[Math.min(d.h - 1, Math.floor((90 - lat) * 2)) * d.w + ((Math.floor((lon + 180) * 2) + d.w) % d.w)]] ?? '';
}
