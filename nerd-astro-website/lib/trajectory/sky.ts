// Positions of the planets, the Moon and a few small bodies for the maps. Independent of the space probes.
// Planets: JPL Horizons (DE441) on a grid, 1957-10 to 2040-01, interpolated with 8 points; see `fetch-trajectories.mjs --check` for the errors.
import { BODY_UNIT, Reader, gridAt, kepler, onOrbit, readGrid, seek, tdb, utc, type Elements, type Grid, type Vec } from './path.mjs';

export type Center = 'sun' | 'earth';
export const PLANETS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const;
export type Planet = (typeof PLANETS)[number];
/** Mean radius in km. */
export const RADIUS: Record<string, number> = { sun: 695700, mercury: 2440, venus: 6052, earth: 6371, moon: 1737, mars: 3390, jupiter: 69911, saturn: 58232, uranus: 25362, neptune: 24622, pluto: 1188 };
const YEAR: Record<Planet, number> = { mercury: 87.97, venus: 224.7, earth: 365.256, mars: 686.98, jupiter: 4332.6, saturn: 10759, uranus: 30687, neptune: 60190, pluto: 90560 };

/** Elements of a small body: t in minutes TDB, M degrees at t, n degrees per day; el = [a km, e, i, node, argument of perihelion]. */
export interface Small { name: string; t: number; el: Elements; M: number; n: number }
/** from, to: ms UTC; outside of them there are no planets. small can be filled by the page. */
export interface Sky { from: number; to: number; grids: Record<string, Grid>; small: Record<string, Small> }

export const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/data/trajectories/`;
export async function unpack(name: string, v: string | number): Promise<Reader> {
  const r = await fetch(`${BASE}${name}?v=${v}`);
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  let b = new Uint8Array(await r.arrayBuffer());
  // some servers unpack .gz files on the way: look at the first bytes, not at the name
  if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return new Reader(b);
}

/** The planets and the Moon (180 kB). v: anything that changes with the files. */
export async function loadSky(v: string | number = 1): Promise<Sky> {
  const [p, m] = await Promise.all([unpack('planets.bin.gz', v), unpack('moon.bin.gz', v)]), grids: Record<string, Grid> = {};
  for (const k of ['mercury', 'venus', 'emb', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto']) grids[k] = readGrid(p, BODY_UNIT.sun);
  grids.moon = readGrid(m, BODY_UNIT.earth);
  return { from: Date.UTC(1957, 9, 1), to: Date.UTC(2040, 0, 1), grids, small: {} };
}

/* ---------- positions (km, seen from the Sun or the Earth) ---------- */
const moonShare = 1 / (1 + 81.3005691), o1 = [0, 0, 0];
export function bodyAt(w: Sky, k: string, min: number, center: Center, out: Vec = [0, 0, 0]): Vec {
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
export const known = (w: Sky, k: string) => !!(w.grids[k] || w.small[k] || k === 'earth' || k === 'moon' || k === 'sun');
export const yearOf = (p: Planet) => YEAR[p];
export { seek, tdb, utc };
