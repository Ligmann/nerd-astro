// Positions for one place and moment. astronomy-engine for the Sun, the Moon and the planets; two-body orbits for comets and asteroids; own fits for moons.
import * as A from 'astronomy-engine';
import data from './moons-data.json';
import { RAD, add, clamp, cross, dot, eastNorth, len, lonlat, mul, norm, sph, type M3, type V } from './vec';

export type Place = { lat: number; lon: number; alt: number; name: string; tz: string; guess?: boolean };
export const C_AUDAY = 173.1446326846693, AU = 149597870.7;
export const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'] as const;
export type SolarName = 'Sun' | 'Moon' | (typeof PLANETS)[number];
export const SOLAR: SolarName[] = ['Sun', 'Moon', ...PLANETS];
/** Equatorial radius in km (IAU 2015 working group on cartographic coordinates) and the flattening. */
export const RADIUS: Record<string, number> = { Sun: 695700, Moon: 1737.4, Mercury: 2440.5, Venus: 6051.8, Mars: 3396.2, Jupiter: 71492, Saturn: 60268, Uranus: 25559, Neptune: 24764, Pluto: 1188.3 };
export const FLAT: Record<string, number> = { Mars: 0.00589, Jupiter: 0.06487, Saturn: 0.09796, Uranus: 0.02293, Neptune: 0.01708 };

const rows = (r: A.RotationMatrix): M3 => [r.rot[0][0], r.rot[1][0], r.rot[2][0], r.rot[0][1], r.rot[1][1], r.rot[2][1], r.rot[0][2], r.rot[1][2], r.rot[2][2]];
export const vecOf = (v: { x: number; y: number; z: number }): V => [v.x, v.y, v.z];
export const body = (n: string) => A.Body[n as keyof typeof A.Body];

/** Refraction in degrees for a true altitude (Saemundsson, the formula of astronomy-engine "normal"), fading out below the horizon. */
export const refract = (alt: number) => {
  const h = Math.max(alt, -1), r = 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * RAD) / 60;
  return alt < -1 ? r * clamp((alt + 90) / 89, 0, 1) : r;
};
export const bend = (h: V): V => { const a = Math.asin(clamp(h[2], -1, 1)) / RAD, b = (a + refract(a)) * RAD, c = Math.hypot(h[0], h[1]); if (c < 1e-9) return h; const k = Math.cos(b) / c; return [h[0] * k, h[1] * k, Math.sin(b)]; };

/** Everything that depends on the moment and the place only. Directions are J2000 (EQJ) unit vectors; hor: x north, y west, z up. */
export type Frame = {
  ms: number; time: A.AstroTime; place: Place; obs: A.Observer;
  hor: M3;                // EQJ -> horizon, no refraction
  eqd: M3;                // EQJ -> equator of date
  ect: M3;                // EQJ -> ecliptic of date
  earth: V; vel: V;       // Earth seen from the Sun (AU); speed over the speed of light
  site: V;                // observer from the centre of the Earth, AU, EQJ
  years: number;          // Julian years since J2000
};
export function frame(ms: number, place: Place): Frame {
  const time = A.MakeTime(new Date(ms)), obs = new A.Observer(place.lat, place.lon, place.alt || 0);
  const e = A.BaryState(A.Body.Earth, time);
  return { ms, time, place, obs, hor: rows(A.Rotation_EQJ_HOR(time, obs)), eqd: rows(A.Rotation_EQJ_EQD(time)), ect: rows(A.Rotation_EQJ_ECT(time)),
    earth: vecOf(A.HelioVector(A.Body.Earth, time)), vel: [e.vx / C_AUDAY, e.vy / C_AUDAY, e.vz / C_AUDAY], site: vecOf(A.ObserverVector(time, obs, false)), years: time.tt / 365.25 };
}
/** Apparent direction of something with a fixed J2000 direction (adds the aberration). */
export const apparent = (f: Frame, u: V): V => norm(add(u, f.vel));
/** Altitude and azimuth in degrees of an apparent direction. */
export function altaz(f: Frame, u: V, air = true): { alt: number; az: number } {
  const h = mul(f.hor, u), a = Math.asin(clamp(h[2], -1, 1)) / RAD;
  return { alt: air ? a + refract(a) : a, az: ((Math.atan2(-h[1], h[0]) / RAD) % 360 + 360) % 360 };
}
export const fromAltAz = (f: Frame, alt: number, az: number): V => { const h: V = sph(-az, alt), m = f.hor; return [m[0] * h[0] + m[3] * h[1] + m[6] * h[2], m[1] * h[0] + m[4] * h[1] + m[7] * h[2], m[2] * h[0] + m[5] * h[1] + m[8] * h[2]]; };
/** Right ascension and declination in degrees of date. */
export const radecDate = (f: Frame, u: V) => lonlat(mul(f.eqd, u));

export type Solar = {
  name: SolarName; dir: V; dist: number;                 // apparent direction from the observer, distance in AU
  mag: number; rad: number;                              // angular radius in radians
  phase: number; frac: number;                           // phase angle in degrees, lit part 0..1
  sun: V;                                                // direction from the body to the Sun
  axis: M3; pole: V;                                     // EQJ -> body-fixed frame (x: prime meridian, z: north pole)
};
export function solar(f: Frame, name: SolarName, full = true): Solar {
  const b = body(name), geo = vecOf(name === 'Moon' ? A.GeoMoon(f.time) : A.GeoVector(b, f.time, true)), top = add(geo, f.site, -1), dist = len(top);
  const sunGeo = name === 'Sun' ? geo : vecOf(A.GeoVector(A.Body.Sun, f.time, true)), toSun = name === 'Sun' ? ([0, 0, 1] as V) : norm(add(sunGeo, geo, -1));
  const dir = norm(top), cosP = clamp(-dot(dir, toSun), -1, 1), phase = name === 'Sun' ? 0 : Math.acos(cosP) / RAD;
  let axis: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], pole: V = [0, 0, 1], mag = 0;
  if (full) {
    const ax = A.RotationAxis(b, f.time), q: V = [-Math.sin(ax.ra * 15 * RAD), Math.cos(ax.ra * 15 * RAD), 0];
    pole = vecOf(ax.north);
    // light left the body some minutes ago: turn it back by that time (degrees a day from two spins)
    const lt = dist / C_AUDAY, spin = (A.RotationAxis(b, f.time.AddDays(0.01)).spin - ax.spin) * 100, w = (ax.spin - spin * lt) * RAD, r = cross(pole, q), x: V = add([q[0] * Math.cos(w), q[1] * Math.cos(w), q[2] * Math.cos(w)], r, Math.sin(w)), y = cross(pole, x);
    axis = [...x, ...y, ...pole];
    mag = A.Illumination(b, f.time).mag;
  }
  return { name, dir, dist, mag, rad: Math.asin(Math.min(1, RADIUS[name] / AU / dist)), phase, frac: (1 + cosP) / 2, sun: toSun, axis, pole };
}

/* ---------- moons of the planets */
export type MoonInfo = { name: string; planet: string; r: number; mag: number };
/** Mean radius (km) and mean magnitude at opposition (JPL "Planetary Satellite Physical Parameters"). */
export const MOONS: MoonInfo[] = [
  { name: 'Io', planet: 'Jupiter', r: 1821.5, mag: 5.0 }, { name: 'Europa', planet: 'Jupiter', r: 1560.8, mag: 5.3 }, { name: 'Ganymede', planet: 'Jupiter', r: 2631.2, mag: 4.6 }, { name: 'Callisto', planet: 'Jupiter', r: 2410.3, mag: 5.7 },
  { name: 'Phobos', planet: 'Mars', r: 11.1, mag: 11.4 }, { name: 'Deimos', planet: 'Mars', r: 6.2, mag: 12.5 },
  { name: 'Mimas', planet: 'Saturn', r: 198.2, mag: 12.8 }, { name: 'Enceladus', planet: 'Saturn', r: 252.1, mag: 11.8 }, { name: 'Tethys', planet: 'Saturn', r: 531.1, mag: 10.2 }, { name: 'Dione', planet: 'Saturn', r: 561.4, mag: 10.4 }, { name: 'Rhea', planet: 'Saturn', r: 763.5, mag: 9.6 }, { name: 'Titan', planet: 'Saturn', r: 2574.7, mag: 8.4 }, { name: 'Iapetus', planet: 'Saturn', r: 734.3, mag: 11 },
  { name: 'Ariel', planet: 'Uranus', r: 578.9, mag: 13.7 }, { name: 'Umbriel', planet: 'Uranus', r: 584.7, mag: 14.5 }, { name: 'Titania', planet: 'Uranus', r: 788.9, mag: 13.5 }, { name: 'Oberon', planet: 'Uranus', r: 761.4, mag: 13.7 },
  { name: 'Triton', planet: 'Neptune', r: 1353.4, mag: 13.5 },
];
type Fit = { n: string; pole: number[]; q: number[]; dw: number; dO: number };
const FITS = new Map((data.moons as Fit[]).map((m) => [m.n, m]));
/** Moon seen from its planet, km, EQJ. */
function moonKm(m: Fit, jdTdb: number): V {
  const t = jdTdb - data.t0, [a, h, k, l0, n, P, Q] = m.q, e = Math.hypot(h, k), w = Math.atan2(h, k) + m.dw * t, O = Math.atan2(P, Q) + m.dO * t, i = 2 * Math.atan(Math.hypot(P, Q)), Me = l0 + n * t - w;
  let E = Me; for (let j = 0; j < 7; j++) E -= (E - e * Math.sin(E) - Me) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), c = Math.cos(w - O), s = Math.sin(w - O), X = x * c - y * s, Y = (x * s + y * c), cO = Math.cos(O), sO = Math.sin(O), Z = Y * Math.sin(i), Yc = Y * Math.cos(i);
  const p = [X * cO - Yc * sO, X * sO + Yc * cO, Z], pole = sph(m.pole[0], m.pole[1]), bx: V = [-Math.sin(m.pole[0] * RAD), Math.cos(m.pole[0] * RAD), 0], by = cross(pole, bx);
  return [0, 1, 2].map((j) => bx[j] * p[0] + by[j] * p[1] + pole[j] * p[2]) as V;
}
export type MoonPos = MoonInfo & { dir: V; rad: number; dist: number; m: number; front: boolean; hidden: boolean; shadow: boolean; off: [number, number] };
export function moonsOf(f: Frame, p: Solar): MoonPos[] {
  const list = MOONS.filter((m) => m.planet === p.name); if (!list.length) return [];
  const back = f.time.AddDays(-p.dist / C_AUDAY), jm = p.name === 'Jupiter' ? A.JupiterMoons(back) : null, R = RADIUS[p.name], helio = Math.max(0.3, len(vecOf(A.HelioVector(body(p.name), f.time))));
  const opp: Record<string, number> = { Mars: 1.524 * 0.524, Jupiter: 5.203 * 4.203, Saturn: 9.537 * 8.537, Uranus: 19.19 * 18.19, Neptune: 30.07 * 29.07 }, dm = 5 * Math.log10((helio * p.dist) / opp[p.name]), [ea, no] = eastNorth(p.dir);
  return list.map((m) => {
    const j = jm && { Io: jm.io, Europa: jm.europa, Ganymede: jm.ganymede, Callisto: jm.callisto }[m.name], r: V = j ? [j.x * AU, j.y * AU, j.z * AU] : moonKm(FITS.get(m.name)!, back.tt + 2451545);
    const at = add(p.dir.map((c) => c * p.dist * AU) as V, r), dist = len(at), along = dot(r, p.dir), side = Math.sqrt(Math.max(0, dot(r, r) - along * along)), s = dot(r, p.sun), off = Math.sqrt(Math.max(0, dot(r, r) - s * s));
    return { ...m, dir: norm(at), dist: dist / AU, rad: m.r / dist, m: m.mag + dm, front: along < 0, hidden: along > 0 && side < R, shadow: s < 0 && off < R, off: [dot(r, ea) / R, dot(r, no) / R] };
  });
}

/* ---------- comets and asteroids: ellipse or hyperbola around the Sun, elements of the epoch in the file */
export type Small = { kind: 'ast' | 'com'; name: string; num: number; H: number; G: number; ep: number; e: number; q: number; i: number; om: number; w: number; tp: number; diam: number };
const OBL = 23.4392911 * RAD, KG = 0.01720209895;
export function smallHelio(s: Small, jdTT: number): V {
  const dt = jdTT - s.tp, e = s.e; let x: number, y: number;
  if (Math.abs(e - 1) < 5e-4) {                           // parabola
    const W = 1.5 * KG / Math.sqrt(2) * dt / s.q ** 1.5, g = Math.cbrt(W + Math.sqrt(W * W + 1)), t = g - 1 / g;
    x = s.q * (1 - t * t); y = 2 * s.q * t;
  } else if (e < 1) {
    const a = s.q / (1 - e), M = ((KG / a ** 1.5 * dt + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; let E = e > 0.8 ? Math.PI * Math.sign(M || 1) : M;
    for (let k = 0; k < 40; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-13) break; }
    x = a * (Math.cos(E) - e); y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  } else {
    const a = s.q / (e - 1), M = KG / a ** 1.5 * dt; let E = Math.asinh(M / e);
    for (let k = 0; k < 60; k++) { const d = (e * Math.sinh(E) - E - M) / (e * Math.cosh(E) - 1); E -= d; if (Math.abs(d) < 1e-13) break; }
    x = a * (e - Math.cosh(E)); y = a * Math.sqrt(e * e - 1) * Math.sinh(E);
  }
  const cw = Math.cos(s.w * RAD), sw = Math.sin(s.w * RAD), cO = Math.cos(s.om * RAD), sO = Math.sin(s.om * RAD), ci = Math.cos(s.i * RAD), si = Math.sin(s.i * RAD), u = x * cw - y * sw, v = x * sw + y * cw;
  const X = u * cO - v * sO * ci, Y = u * sO + v * cO * ci, Z = v * si;
  return [X, Y * Math.cos(OBL) - Z * Math.sin(OBL), Y * Math.sin(OBL) + Z * Math.cos(OBL)];
}
export function smallPos(f: Frame, s: Small): { dir: V; dist: number; r: number; mag: number; phase: number } {
  const jd = f.time.tt + 2451545; let h = smallHelio(s, jd), g = add(add(h, f.earth, -1), f.site, -1);
  for (let k = 0; k < 2; k++) { h = smallHelio(s, jd - len(g) / C_AUDAY); g = add(add(h, f.earth, -1), f.site, -1); }
  const d = len(g), r = len(h), cosP = clamp(dot(h, g) / r / d, -1, 1), ph = Math.acos(cosP);
  const mag = s.kind === 'com' ? s.H + 5 * Math.log10(d) + 2.5 * s.G * Math.log10(r)
    : s.H + 5 * Math.log10(d * r) - 2.5 * Math.log10((1 - s.G) * Math.exp(-3.33 * Math.tan(ph / 2) ** 0.63) + s.G * Math.exp(-1.87 * Math.tan(ph / 2) ** 1.22));
  return { dir: apparent(f, norm(g)), dist: d, r, mag, phase: ph / RAD };
}
