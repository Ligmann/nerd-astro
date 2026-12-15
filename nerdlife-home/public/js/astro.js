// Small astronomy library: Sun, Moon, planets, Earth satellites. Checked by tools/check-astro.mjs.
export const R = Math.PI / 180, AU = 149597870.7, LY = 9.4607304725808e12, DAY = 864e5, RE = 6378.137;
export const mod = (x, m = 360) => ((x % m) + m) % m;
const s = (d) => Math.sin(d * R), c = (d) => Math.cos(d * R);
/** Days since J2000, dynamical time (69.2 s ahead of the clock). */
const days = (ms) => (ms + 69200) / DAY - 10957.5;
/** Greenwich sidereal time, degrees. */
export const gmst = (ms) => mod(280.46061837 + 360.98564736629 * (ms / DAY - 10957.5));
export const obliquity = (ms) => 23.4393 - 3.563e-7 * days(ms);

/** Ecliptic longitude and latitude (degrees) -> right ascension and declination. */
export function equatorial(lon, lat, ms) {
  const e = obliquity(ms), y = s(lon) * c(e) - Math.tan(lat * R) * s(e);
  return [mod(Math.atan2(y, c(lon)) / R), Math.asin(s(lat) * c(e) + c(lat) * s(e) * s(lon)) / R];
}
/** Height above the horizon and azimuth from north through east. */
export function horizontal(ra, de, lat, lon, ms) {
  const h = gmst(ms) + lon - ra, alt = Math.asin(s(lat) * s(de) + c(lat) * c(de) * c(h));
  return [alt / R, mod(Math.atan2(-s(h) * c(de), c(lat) * s(de) - s(lat) * c(de) * c(h)) / R)];
}

// Keplerian elements of JPL for 1800 to 2050 (Standish): a, e, i, L, perihelion, node and their change in a century
const EL = {
  mercury: [.38709927, .20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 3.7e-7, 1.906e-5, -.00594749, 149472.67411175, .16047689, -.12534081],
  venus: [.72333566, .00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 3.9e-6, -4.107e-5, -.0007889, 58517.81538729, .00268329, -.27769418],
  earth: [1.00000261, .01671123, -1.531e-5, 100.46457166, 102.93768193, 0, 5.62e-6, -4.392e-5, -.01294668, 35999.37244981, .32327364, 0],
  mars: [1.52371034, .0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 1.847e-5, 7.882e-5, -.00813131, 19140.30268499, .44441088, -.29257343],
  jupiter: [5.202887, .04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -1.1607e-4, -1.3253e-4, -.00183714, 3034.74612775, .21252668, .20469106],
  saturn: [9.53667594, .05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -.0012506, -5.0991e-4, .00193609, 1222.49362201, -.41897216, -.28867794],
  uranus: [19.18916464, .04725744, .77263783, 313.23810451, 170.9542763, 74.01692503, -.00196176, -4.397e-5, -.00242939, 428.48202785, .40805281, .04240589],
  neptune: [30.06992276, .00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 2.6291e-4, 5.105e-5, 3.5372e-4, 218.45945325, -.32241464, -.00508664],
};
export const PLANETS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
export function kepler(M, e) { let E = M + e * Math.sin(M); for (let k = 0; k < 8; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-9) break; } return E; }
/** Place of a planet seen from the Sun, au, ecliptic of J2000. */
export function planet(name, ms) {
  const q = EL[name], T = days(ms) / 36525, [a, e, i, L, w, N] = q.slice(0, 6).map((x, k) => x + q[k + 6] * T);
  const E = kepler(mod(L - w + 180) * R - Math.PI, e), x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), o = w - N;
  return [(c(o) * c(N) - s(o) * s(N) * c(i)) * x + (-s(o) * c(N) - c(o) * s(N) * c(i)) * y, (c(o) * s(N) + s(o) * c(N) * c(i)) * x + (-s(o) * s(N) + c(o) * c(N) * c(i)) * y, s(o) * s(i) * x + c(o) * s(i) * y];
}
/** Points of the whole orbit. */
export const orbit = (name, ms, n = 120) => { const T = 365.256 * Math.pow(EL[name][0], 1.5) * DAY; return Array.from({ length: n }, (_, k) => planet(name, ms + T * k / n)); };
/** A planet seen from the Earth: distance in au, ecliptic longitude and latitude of date, distance from the Sun on the sky (positive: evening). */
export function fromEarth(name, ms) {
  const e = planet('earth', ms); let p = planet(name, ms), d = Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]);
  p = planet(name, ms - d * 499004.8); const v = [p[0] - e[0], p[1] - e[1], p[2] - e[2]], pre = days(ms) * 3.8247e-5;
  d = Math.hypot(...v); const lon = mod(Math.atan2(v[1], v[0]) / R + pre), sun = mod(Math.atan2(-e[1], -e[0]) / R + pre);
  return { au: d, lon, lat: Math.asin(v[2] / d) / R, elong: mod(lon - sun + 180) - 180 };
}
export function sun(ms) { const e = planet('earth', ms), d = Math.hypot(...e); return { au: d, lon: mod(Math.atan2(-e[1], -e[0]) / R + days(ms) * 3.8247e-5), lat: 0 }; }

// The largest terms of the theory of the Moon (Meeus, Astronomical Algorithms, chapter 47): D, M, M', F, longitude, distance
const LON = [0, 0, 1, 0, 6288774, -20905355, 2, 0, -1, 0, 1274027, -3699111, 2, 0, 0, 0, 658314, -2955968, 0, 0, 2, 0, 213618, -569925, 0, 1, 0, 0, -185116, 48888, 0, 0, 0, 2, -114332, -3149, 2, 0, -2, 0, 58793, 246158, 2, -1, -1, 0, 57066, -152138,
  2, 0, 1, 0, 53322, -170733, 2, -1, 0, 0, 45758, -204586, 0, 1, -1, 0, -40923, -129620, 1, 0, 0, 0, -34720, 108743, 0, 1, 1, 0, -30383, 104755, 2, 0, 0, -2, 15327, 10321, 0, 0, 1, -2, 10980, 79661, 4, 0, -1, 0, 10675, -34782, 0, 0, 3, 0, 10034, -23210,
  4, 0, -2, 0, 8548, -21636, 2, 1, -1, 0, -7888, 24208, 2, 1, 0, 0, -6766, 30824, 1, 0, -1, 0, -5163, -8379, 1, 1, 0, 0, 4987, -16675, 2, -1, 1, 0, 4036, -12831, 2, 0, 2, 0, 3994, -10445, 4, 0, 0, 0, 3861, -11650, 2, 0, -3, 0, 3665, 14403, 0, 1, -2, 0, -2689, -7003,
  2, -1, -2, 0, 2390, 10056, 1, 0, 1, 0, -2348, 6322, 2, -2, 0, 0, 2236, -9884, 2, -2, -1, 0, 2048, -4950];
const LAT = [0, 0, 0, 1, 5128122, 0, 0, 1, 1, 280602, 0, 0, 1, -1, 277693, 2, 0, 0, -1, 173237, 2, 0, -1, 1, 55413, 2, 0, -1, -1, 46271, 2, 0, 0, 1, 32573, 0, 0, 2, 1, 17198, 2, 0, 1, -1, 9266, 0, 0, 2, -1, 8822, 2, -1, 0, -1, 8216, 2, 0, -2, -1, 4324, 2, 0, 1, 1, 4200];
/** The Moon from the centre of the Earth: km, ecliptic place, share of the disc that is lit, phase angle 0..360 (0 new, 180 full). */
export function moon(ms) {
  const T = days(ms) / 36525, L = 218.3164477 + 481267.88123421 * T, D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, m = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T, E = 1 - .002516 * T;
  let l = 0, r = 0, b = 0;
  for (let k = 0; k < LON.length; k += 6) { const a = LON[k] * D + LON[k + 1] * M + LON[k + 2] * m + LON[k + 3] * F, f = E ** Math.abs(LON[k + 1]); l += LON[k + 4] * f * s(a); r += LON[k + 5] * f * c(a); }
  for (let k = 0; k < LAT.length; k += 5) b += LAT[k + 4] * E ** Math.abs(LAT[k + 1]) * s(LAT[k] * D + LAT[k + 1] * M + LAT[k + 2] * m + LAT[k + 3] * F);
  const lon = mod(L + l / 1e6), lat = b / 1e6, q = sun(ms), el = Math.acos(c(lat) * c(lon - q.lon)) / R, km = 385000.56 + r / 1000;
  const i = Math.atan2(q.au * AU * s(el), km - q.au * AU * c(el)) / R;
  return { km, lon, lat, lit: (1 + c(i)) / 2, phase: mod(lon - q.lon) };
}
/** The moment nearest after ms when the phase angle reaches a value (0 new, 180 full). */
export function nextPhase(angle, ms) { let t = ms + mod(angle - moon(ms).phase) / 360 * 29.530589 * DAY; for (let k = 0; k < 6; k++) t -= (mod(moon(t).phase - angle + 180) - 180) / 360 * 29.530589 * DAY; return t; }

/* ---------- satellites ---------- */
const J2 = 1.08262668e-3, MU = 398600.8, RS = 6378.135;
/** One object of the files of scripts/fetch-orbit-data.mjs -> elements in radians. */
export function satellites(gp) {
  const names = gp.name.split('\n'); let id = 0, ep = 0;
  return gp.id.map((d, i) => { id += d; ep += gp.epoch[i]; return { id, name: names[i], t: Date.UTC(2000, 0, 1) + ep / 1000, n: gp.mm[i] / 1e8 * 2 * Math.PI / DAY, e: gp.ecc[i] / 1e8, i: gp.inc[i] / 1e4 * R, N: gp.raan[i] / 1e4 * R, w: gp.argp[i] / 1e4 * R, M: gp.ma[i] / 1e4 * R }; });
}
/** Orbit with the flattening of the Earth (main terms of SGP4 without air drag): good to about 10 km for a day or two. km, equator of date. */
export function place(o, ms) {
  const w = o.n * 1000, a0 = Math.cbrt(MU / (w * w)), ci = Math.cos(o.i), si = Math.sin(o.i), p = a0 * (1 - o.e * o.e), k = 1.5 * J2 * (RS / p) ** 2, dt = ms - o.t;
  const a = a0 * (1 + J2 * (RS / a0) ** 2 * (3 * ci * ci - 1) / 2 / (1 - o.e * o.e) ** 1.5), N = o.N - k * ci * o.n * dt, g0 = o.w + k * (2 - 2.5 * si * si) * o.n * dt;
  // the pull of J3 shifts the centre of the orbit a little to the north
  const ex = o.e * Math.cos(g0), ey = o.e * Math.sin(g0) + .00117 * si * RS / p, e = Math.hypot(ex, ey), g = Math.atan2(ey, ex), E = kepler((o.M + o.n * dt + g0 - g) % (2 * Math.PI), e);
  const f = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(E), Math.cos(E) - e); let r = a * (1 - e * Math.cos(E)), u = f + g;
  const j = J2 * RS * RS / (2 * p); r += j / 2 * si * si * Math.cos(2 * u) - j * 1.5 * (3 * ci * ci - 1); u -= j / (2 * p) * .5 * (7 * ci * ci - 1) * Math.sin(2 * u);
  const x = Math.cos(u), y = Math.sin(u) * ci; return [r * (x * Math.cos(N) - y * Math.sin(N)), r * (x * Math.sin(N) + y * Math.cos(N)), r * Math.sin(u) * si];
}
/** Point below a satellite: latitude, longitude, height above the ellipsoid. */
export function below(v, ms) {
  const r = Math.hypot(...v), la = Math.asin(v[2] / r), geo = Math.atan(Math.tan(la) * 1.0067395); return { lat: geo / R, lon: mod(Math.atan2(v[1], v[0]) / R - gmst(ms) + 180) - 180, km: r - RE * (1 - 1 / 298.257 * Math.sin(la) ** 2) };
}
