// Time, Sun, Earth and observer geometry. Distances in km, angles in radians unless the name says otherwise.
import { ecfToLookAngles, eciToEcf, eciToGeodetic, geodeticToEcf, gstime, sgp4, type SatRec } from 'satellite.js';

export const RE = 6378.137;                       // equatorial radius, WGS84
export const FLAT = 1 / 298.257223563;
export const RAD = Math.PI / 180;
export type V3 = { x: number; y: number; z: number };
export type State = { position: V3; velocity: V3 };

export const jd = (ms: number) => ms / 864e5 + 2440587.5;
export const gmst = (ms: number) => gstime(jd(ms));
export const wrap = (a: number) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

/** Position and velocity (TEME, km and km/s) or null when the model cannot give a sensible answer. */
export function stateAt(s: SatRec, ms: number): State | null {
  const r = sgp4(s, (jd(ms) - s.jdsatepoch) * 1440) as State | null;
  if (!r || !r.position || !Number.isFinite(r.position.x)) return null;
  const p = r.position;
  return p.x * p.x + p.y * p.y + p.z * p.z < (RE + 60) ** 2 ? null : r;   // below 60 km: it has re-entered
}

/** Unit vector to the Sun, equator and equinox of date (Astronomical Almanac low-precision formula, about 0.01°). */
export function sunDir(ms: number): V3 {
  const n = jd(ms) - 2451545;
  const g = (357.528 + 0.9856003 * n) * RAD;
  const l = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 4e-7 * n) * RAD;
  return { x: Math.cos(l), y: Math.cos(e) * Math.sin(l), z: Math.sin(e) * Math.sin(l) };
}
export function subsolar(ms: number) {
  const s = sunDir(ms);
  return { lat: Math.asin(s.z) / RAD, lon: wrap(Math.atan2(s.y, s.x) - gmst(ms)) / RAD };
}

export function geodetic(p: V3, ms: number) {
  const g = eciToGeodetic(p, gmst(ms));
  return { lat: g.latitude / RAD, lon: wrap(g.longitude) / RAD, alt: g.height };
}

/** Is the object in sunlight? Cylinder shadow: the edge is off by a few seconds at most for low orbits. */
export function sunlit(p: V3, sun: V3) {
  const d = p.x * sun.x + p.y * sun.y + p.z * sun.z;
  if (d >= 0) return true;
  return p.x * p.x + p.y * p.y + p.z * p.z - d * d > (RE - 10) ** 2;
}

export type Observer = { lat: number; lon: number; alt?: number };
/** Azimuth (from north through east) and elevation in degrees, distance in km; no refraction. */
export function look(p: V3, ms: number, o: Observer) {
  const l = ecfToLookAngles({ latitude: o.lat * RAD, longitude: o.lon * RAD, height: o.alt ?? 0 }, eciToEcf(p, gmst(ms)));
  return { az: ((l.azimuth / RAD) % 360 + 360) % 360, el: l.elevation / RAD, range: l.rangeSat };
}
export function sunElevation(ms: number, o: Observer) {
  const s = sunDir(ms), t = gmst(ms) + o.lon * RAD, la = o.lat * RAD;
  return Math.asin(s.x * Math.cos(la) * Math.cos(t) + s.y * Math.cos(la) * Math.sin(t) + s.z * Math.sin(la)) / RAD;
}

export type PassPoint = { t: number; az: number; el: number };
export type Pass = { rise: PassPoint; top: PassPoint; set: PassPoint; visible: 'yes' | 'part' | 'shadow' | 'day' };
export type PassResult = { kind: 'list'; passes: Pass[]; until: number } | { kind: 'always'; az: number; el: number } | { kind: 'never' } | { kind: 'error' };

/**
 * Next passes above the horizon. A pass counts when it climbs over `minTop` degrees.
 * visible: the object is in sunlight while the Sun is at least 6° below the horizon, at a height of 10° or more.
 */
export function findPasses(s: SatRec, from: number, o: Observer, days = 5, max = 8, minTop = 10): PassResult {
  const el = (t: number) => { const r = stateAt(s, t); return r ? look(r.position, t, o).el : NaN; };
  const at = (t: number): PassPoint => { const r = stateAt(s, t)!; const l = look(r.position, t, o); return { t, az: l.az, el: l.el }; };
  const period = (2 * Math.PI / s.no) * 60e3;
  const end = from + days * 864e5;
  const step = Math.min(period / 90, 5 * 60e3);
  const cross = (a: number, b: number) => {           // el changes sign between a and b
    const up = el(b) > 0;
    for (let i = 0; i < 30 && Math.abs(b - a) > 200; i++) { const m = (a + b) / 2; if ((el(m) > 0) === up) b = m; else a = m; }
    return (a + b) / 2;
  };
  const passes: Pass[] = [];
  let t = from, e = el(t);
  if (Number.isNaN(e)) return { kind: 'error' };
  let rise = NaN, anyUp = e > 0, anyDown = e <= 0;
  if (e > 0) {                                         // already up: look back for the rise
    let b = t;
    const lim = from - Math.min(2 * period, 2 * 864e5);
    while (b > lim && el(b) > 0) b -= step;
    if (b > lim) rise = cross(b, b + step);
  }
  while (t < end && passes.length < max) {
    const t2 = t + step, e2 = el(t2);
    if (Number.isNaN(e2)) break;
    if (e2 > 0) anyUp = true; else anyDown = true;
    if (e <= 0 && e2 > 0) rise = cross(t, t2);
    else if (e > 0 && e2 <= 0 && !Number.isNaN(rise)) {
      const set = cross(t, t2);
      // highest point: coarse scan, then ternary search around the best sample
      const N = 60; let k = 0, best = -99;
      for (let i = 0; i <= N; i++) { const v = el(rise + ((set - rise) * i) / N); if (v > best) { best = v; k = i; } }
      let a = rise + ((set - rise) * Math.max(0, k - 1)) / N, b = rise + ((set - rise) * Math.min(N, k + 1)) / N;
      while (b - a > 200) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (el(m1) < el(m2)) a = m1; else b = m2; }
      const top = at((a + b) / 2);
      if (top.el >= minTop) {
        let lit = 0, dark = 0, both = 0, n = 0;
        for (let i = 0; i <= N; i++) {
          const q = rise + ((set - rise) * i) / N, r = stateAt(s, q);
          if (!r || look(r.position, q, o).el < 10) continue;
          const L = sunlit(r.position, sunDir(q)), D = sunElevation(q, o) < -6;
          n++; if (L) lit++; if (D) dark++; if (L && D) both++;
        }
        passes.push({ rise: at(rise), top, set: at(set), visible: both === 0 ? (dark === 0 ? 'day' : 'shadow') : both === n ? 'yes' : 'part' });
      }
      rise = NaN;
    }
    t = t2; e = e2;
  }
  if (!anyDown) { const p = at(from); return { kind: 'always', az: p.az, el: p.el }; }
  if (!anyUp) return { kind: 'never' };
  return { kind: 'list', passes, until: t };
}

/** Times (ms offsets) that sample one revolution evenly along the ellipse, from -half to +half of the period around `ms`. */
export function orbitOffsets(s: SatRec, ms: number, n: number, span = 0.5): Float64Array {
  const e = s.ecco, rate = s.no / 60e3;                 // rad per ms
  const M0 = wrap(s.mo + s.no * (jd(ms) - s.jdsatepoch) * 1440);
  let E0 = e > 0.8 ? Math.PI * Math.sign(M0 || 1) : M0;
  for (let i = 0; i < 12; i++) E0 -= (E0 - e * Math.sin(E0) - M0) / (1 - e * Math.cos(E0));
  const M = E0 - e * Math.sin(E0);
  return Float64Array.from({ length: n + 1 }, (_, i) => {
    const E = E0 + ((i / n) * 2 - 1) * 2 * Math.PI * span;
    return (E - e * Math.sin(E) - M) / rate;
  });
}

/** Geodetic degrees -> scene position (Earth radii, Earth-fixed axes). */
export function surface(latDeg: number, lonDeg: number, altKm = 0): [number, number, number] {
  const p = geodeticToEcf({ latitude: latDeg * RAD, longitude: lonDeg * RAD, height: altKm });
  return [p.x / RE, p.y / RE, p.z / RE];
}
