// The planets and the Moon for any day from 1700 to 2200, for the drawing engine in lib/trajectory/engine.ts. Calculated with astronomy-engine (MIT) in the browser,
// nothing to download. The engine wants positions on a grid: outer planets get one for all the years, the fast ones a piece around the moment shown, renewed on the way.
import { AstroTime, Body, GeoMoon, HelioVector, type Vector } from 'astronomy-engine';
import { AU, tdb, type Grid, type Vec } from '../trajectory/path.mjs';
import type { Sky } from '../trajectory/sky';

export const FROM = Date.UTC(1700, 0, 1), TO = Date.UTC(2200, 0, 1);
const J2000 = 18262.5 * 1440;                                        // minutes from 1950 to 2000-01-01 12:00
const E = 84381.448 / 3600 * Math.PI / 180, CE = Math.cos(E), SE = Math.sin(E);
/** Equator of J2000 (astronomy-engine) -> ecliptic of J2000 (everything drawn here), au stays au. */
export const ecl = (v: { x: number; y: number; z: number }, out: Vec = [0, 0, 0]): Vec => { out[0] = v.x; out[1] = v.y * CE + v.z * SE; out[2] = v.z * CE - v.y * SE; return out; };
export const equ = (v: Vec): Vec => [v[0], v[1] * CE - v[2] * SE, v[2] * CE + v[1] * SE];
/** Time of the files (minutes TDB since 1950) -> time of the library. */
export const astro = (min: number) => AstroTime.FromTerrestrialTime((min - J2000) / 1440);

/** step and half width of the window in days; no width = all years at once */
const PLAN: Record<string, [Body, number, number?]> = {
  mercury: [Body.Mercury, 3, 420], venus: [Body.Venus, 7, 1100], emb: [Body.EMB, 9, 1500], mars: [Body.Mars, 14, 2600],
  jupiter: [Body.Jupiter, 80], saturn: [Body.Saturn, 160], uranus: [Body.Uranus, 300], neptune: [Body.Neptune, 300], pluto: [Body.Pluto, 300], moon: [Body.Moon, 1.5, 200],
};
const tmp: Vec = [0, 0, 0];
function grid(k: string, mid: number): Grid {
  const [body, step, half] = PLAN[k], lo = tdb(FROM) / 1440, hi = tdb(TO) / 1440, a = (half ? mid / 1440 - half : lo) - 6 * step, n = Math.ceil(((half ? 2 * half : hi - lo) + 12 * step) / step) + 1, t0 = Math.round(a * 1440), p = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) { const t = astro(t0 + i * step * 1440), v: Vector = k === 'moon' ? GeoMoon(t) : HelioVector(body, t); ecl(v, tmp); p[3 * i] = tmp[0] * AU; p[3 * i + 1] = tmp[1] * AU; p[3 * i + 2] = tmp[2] * AU; }
  return { t0, step: step * 1440, p };
}
export interface WideSky extends Sky { /** call before drawing a moment */ ensure(ms: number): void }
export function wideSky(ms: number): WideSky {
  const grids: Record<string, Grid> = {}, at: Record<string, number> = {};
  const sky: WideSky = { from: FROM, to: TO, grids, small: {}, ensure(ms) {
    const m = tdb(ms);
    for (const k in PLAN) { const half = PLAN[k][2]; if (!grids[k] || (half && Math.abs(m - at[k]) > half * 1440 * 0.45)) { at[k] = m; grids[k] = grid(k, m); } }
  } };
  sky.ensure(ms); return sky;
}
