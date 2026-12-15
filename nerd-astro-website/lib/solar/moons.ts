// The main moons. Those of Jupiter come from astronomy-engine; the others from orbits fitted to JPL Horizons (public/data/planets/moons.json, scripts/make-moons.mjs).
import { Body, GeoMoon, JupiterMoons, RotationAxis } from 'astronomy-engine';
import { AU, type Vec } from '../trajectory/path.mjs';
import type { MoonDot } from './map';
import { astro, ecl } from './sky';

export const WITH_MOONS = ['earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const;
/** t0: day of the first row (since 1950), step in days; each row: normal of the orbit and direction of the closest point times e (both * 1e5), longitude minus the steady motion (1e-3 degree) */
interface Fit { id: string; planet: string; a: number; n: number; l0: number; t0: number; step: number; rows: number[][] }
export const MOON_FROM = Date.UTC(1950, 0, 2), MOON_TO = Date.UTC(2050, 0, 1);
let fits: Promise<Fit[]> | null = null;
const R = Math.PI / 180;
function place(f: Fit, min: number, out: Vec): Vec {
  const d = min / 1440, x = Math.max(0, Math.min(f.rows.length - 1.0001, (d - f.t0) / f.step)), i = Math.floor(x), s = x - i, a = f.rows[i], b = f.rows[i + 1], g = (k: number) => a[k] + (b[k] - a[k]) * s;
  const n = [g(0), g(1), g(2)], len = Math.hypot(...n); for (let k = 0; k < 3; k++) n[k] /= len;
  // a fixed direction in the plane of the orbit: where it crosses the ecliptic
  const h = Math.hypot(n[0], n[1]) || 1, X = [-n[1] / h, n[0] / h, 0], Y = [-n[2] * X[1], n[2] * X[0], n[0] * X[1] - n[1] * X[0]], ex = (g(3) * X[0] + g(4) * X[1]) / 1e5, ey = (g(3) * Y[0] + g(4) * Y[1] + g(5) * Y[2]) / 1e5;
  const L = (f.l0 + f.n * (d - f.t0) % 360 + g(6) / 1e3) * R, node = Math.atan2(X[1], X[0]), l = L - node, e = Math.hypot(ex, ey), w = Math.atan2(ey, ex), M = l - w, v = l + 2 * e * Math.sin(M) + 1.25 * e * e * Math.sin(2 * M), r = f.a * (1 - e * e) / (1 + e * Math.cos(v - w)), c = r * Math.cos(v), q = r * Math.sin(v);
  for (let k = 0; k < 3; k++) out[k] = c * X[k] + q * Y[k]; return out;
}
const GALILEAN: [string, number][] = [['io', 1.769], ['europa', 3.551], ['ganymede', 7.155], ['callisto', 16.689]];
export async function moonsOf(planet: string): Promise<MoonDot[]> {
  if (planet === 'earth') return [{ id: 'moon', lap: 27.32, at: (m, o) => { ecl(GeoMoon(astro(m)), o); for (let k = 0; k < 3; k++) o[k] *= AU; return o; } }];
  if (planet === 'jupiter') return GALILEAN.map(([id, lap]) => ({ id, lap, at: (m: number, o: Vec) => { ecl(JupiterMoons(astro(m))[id as 'io'], o); for (let k = 0; k < 3; k++) o[k] *= AU; return o; } }));
  fits ??= fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/data/planets/moons.json`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() as Promise<Fit[]>; }).catch((e) => { fits = null; throw e; });
  return (await fits).filter((f) => f.planet === planet).map((f) => ({ id: f.id, lap: 360 / f.n, at: (m: number, o: Vec) => place(f, m, o) }));
}
export const saturnPole = (min: number): Vec => ecl(RotationAxis(Body.Saturn, astro(min)).north);
