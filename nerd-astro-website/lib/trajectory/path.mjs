// Flight paths and planet positions as compact files, shared by the download script (Node) and the website (browser).
// All times inside the files are minutes TDB since 1950-01-01 (the time scale of Horizons); tdb() and utc() convert to clock time.
// Coordinates: ecliptic and equinox of J2000, kilometres, seen from the Sun or from the centre of the Earth.
// Types: path.d.mts

const EPOCH = Date.UTC(1950, 0, 1);
export const AU = 149597870.7;
export const LIGHT = 299792.458;
// leap seconds since 1972 (IERS); before that the difference is a smooth 33 to 42 seconds, given here by year
const LEAP = [[1962, 1, 34], [1966, 1, 36.6], [1968, 2, 38.3], [1970, 1, 40.2], [1972, 1, 42.184], [1972, 7, 43.184], [1973, 1, 44.184], [1974, 1, 45.184], [1975, 1, 46.184], [1976, 1, 47.184], [1977, 1, 48.184], [1978, 1, 49.184], [1979, 1, 50.184], [1980, 1, 51.184],
  [1981, 7, 52.184], [1982, 7, 53.184], [1983, 7, 54.184], [1985, 7, 55.184], [1988, 1, 56.184], [1990, 1, 57.184], [1991, 1, 58.184], [1992, 7, 59.184], [1993, 7, 60.184], [1994, 7, 61.184], [1996, 1, 62.184], [1997, 7, 63.184], [1999, 1, 64.184],
  [2006, 1, 65.184], [2009, 1, 66.184], [2012, 7, 67.184], [2015, 7, 68.184], [2017, 1, 69.184]].map(([y, m, s]) => [Date.UTC(y, m - 1, 1), s]);
const shift = (ms) => { let s = LEAP[0][1]; for (const [t, v] of LEAP) { if (ms < t) break; s = v; } return s; };
/** Clock time (ms since 1970, UTC) -> minutes TDB of the files. */
export const tdb = (ms) => (ms - EPOCH + shift(ms) * 1000) / 60000;
export const utc = (min) => { const ms = min * 60000 + EPOCH; return ms - shift(ms) * 1000; };

/* ---- whole numbers of any size up to 2^53 as 7-bit groups; small numbers take one byte ---- */
export class Writer {
  bytes = [];
  int(n) { let x = n < 0 ? -2 * n - 1 : 2 * n; while (x >= 128) { this.bytes.push((x % 128) | 128); x = Math.floor(x / 128); } this.bytes.push(x); }
}
export class Reader {
  constructor(bytes) { this.b = bytes; this.i = 0; }
  int() { let x = 0, k = 1, c; do { c = this.b[this.i++]; x += (c & 127) * k; k *= 128; } while (c > 127); return x % 2 ? -(x + 1) / 2 : x / 2; }
}

/* ---- a flight path: points with position and velocity, a cubic curve between them ---- */
export const UNIT = { sun: { p: 10, v: 1e-4 }, earth: { p: 0.5, v: 1e-6 } };
/** The simplified paths of all flights in one file. */
export const ROUGH = { sun: { p: 5000, v: 1e-3 }, earth: { p: 100, v: 1e-5 } };
/** path: { t: minutes[], p: km[3n], v: km/s[3n] } */
export function writePath(w, path, unit) {
  const n = path.t.length, q = [0, 0, 0], s = [0, 0, 0];
  let last = 0;
  w.int(n);
  for (let i = 0; i < n; i++) {
    const dt = path.t[i] - last; last = path.t[i];
    w.int(dt);
    for (let k = 0; k < 3; k++) {
      const guess = i ? Math.round(q[k] + s[k] * unit.v * dt * 60 / unit.p) : 0;
      const p = Math.round(path.p[3 * i + k] / unit.p), v = Math.round(path.v[3 * i + k] / unit.v);
      w.int(p - guess); w.int(v - s[k]); q[k] = p; s[k] = v;
    }
  }
}
export function readPath(r, unit) {
  const n = r.int(), path = { t: new Float64Array(n), p: new Float64Array(3 * n), v: new Float64Array(3 * n) };
  const q = [0, 0, 0], s = [0, 0, 0];
  let last = 0;
  for (let i = 0; i < n; i++) {
    const dt = r.int(); last += dt; path.t[i] = last;
    for (let k = 0; k < 3; k++) {
      const guess = i ? Math.round(q[k] + s[k] * unit.v * dt * 60 / unit.p) : 0;
      q[k] = guess + r.int(); s[k] += r.int();
      path.p[3 * i + k] = q[k] * unit.p; path.v[3 * i + k] = s[k] * unit.v;
    }
  }
  return path;
}
/** Last point with time <= t. */
export function seek(t, x) { let a = 0, b = t.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (t[m] <= x) a = m; else b = m; } return a; }
/** Cubic Hermite between points i and j at time x; out = [x, y, z], vel (optional) in km/s. */
export function between(path, i, j, x, out, vel) {
  const h = (path.t[j] - path.t[i]) * 60, s = h ? (x - path.t[i]) * 60 / h : 0, s2 = s * s, s3 = s2 * s;
  const a = 2 * s3 - 3 * s2 + 1, b = (s3 - 2 * s2 + s) * h, c = 3 * s2 - 2 * s3, d = (s3 - s2) * h;
  for (let k = 0; k < 3; k++) {
    const p0 = path.p[3 * i + k], p1 = path.p[3 * j + k], v0 = path.v[3 * i + k], v1 = path.v[3 * j + k];
    out[k] = a * p0 + b * v0 + c * p1 + d * v1;
    if (vel) vel[k] = h ? (6 * s2 - 6 * s) * (p0 - p1) / h + (3 * s2 - 4 * s + 1) * v0 + (3 * s2 - 2 * s) * v1 : v0;
  }
  return out;
}
/** Position at a time inside the path, otherwise null. */
export function at(path, x, out = [0, 0, 0], vel) {
  const n = path.t.length;
  if (!n || x < path.t[0] || x > path.t[n - 1]) return null;
  const i = seek(path.t, x);
  return between(path, i, Math.min(n - 1, i + 1), x, out, vel);
}

/* ---- planets and the Moon: positions at equal steps, 8-point Lagrange interpolation ---- */
export const BODY_UNIT = { sun: 40, earth: 4 };
export function writeGrid(w, grid, unit) {
  w.int(grid.t0); w.int(grid.step); w.int(grid.p.length / 3);
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], d = [0, 0, 0];
  for (let i = 0; i < grid.p.length / 3; i++) for (let k = 0; k < 3; k++) {
    const q = Math.round(grid.p[3 * i + k] / unit), guess = i > 3 ? 4 * a[k] - 6 * b[k] + 4 * c[k] - d[k] : a[k];
    w.int(q - guess); d[k] = c[k]; c[k] = b[k]; b[k] = a[k]; a[k] = q;
  }
}
export function readGrid(r, unit) {
  const t0 = r.int(), step = r.int(), n = r.int(), p = new Float64Array(3 * n);
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], d = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const guess = i > 3 ? 4 * a[k] - 6 * b[k] + 4 * c[k] - d[k] : a[k], q = guess + r.int();
    d[k] = c[k]; c[k] = b[k]; b[k] = a[k]; a[k] = q; p[3 * i + k] = q * unit;
  }
  return { t0, step, p };
}
const W = [-1 / 5040, 1 / 720, -1 / 240, 1 / 144, -1 / 144, 1 / 240, -1 / 720, 1 / 5040];
export function gridAt(g, x, out = [0, 0, 0]) {
  const n = g.p.length / 3, u = (x - g.t0) / g.step, i = Math.max(0, Math.min(n - 8, Math.floor(u) - 3)), s = u - i;
  out[0] = out[1] = out[2] = 0;
  for (let j = 0; j < 8; j++) {
    let f = W[j];
    for (let m = 0; m < 8; m++) if (m !== j) f *= s - m;
    const o = 3 * (i + j);
    out[0] += f * g.p[o]; out[1] += f * g.p[o + 1]; out[2] += f * g.p[o + 2];
  }
  return out;
}

/* ---- ellipse from orbital elements [a km, e, i, node, argument (degrees)] ---- */
/** Position on the orbit for an eccentric anomaly E (radians). */
export function onOrbit(el, E, out = [0, 0, 0]) {
  const [a, e, i, o, w] = el, R = Math.PI / 180;
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E);
  const ci = Math.cos(i * R), si = Math.sin(i * R), co = Math.cos(o * R), so = Math.sin(o * R), cw = Math.cos(w * R), sw = Math.sin(w * R);
  out[0] = x * (co * cw - so * sw * ci) - y * (co * sw + so * cw * ci);
  out[1] = x * (so * cw + co * sw * ci) - y * (so * sw - co * cw * ci);
  out[2] = x * sw * si + y * cw * si;
  return out;
}
/** Eccentric anomaly from the mean anomaly (radians). */
export function kepler(M, e) { let E = e > 0.8 ? Math.PI : M; M = ((M + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; if (e <= 0.8) E = M; else E = M < 0 ? -Math.PI : Math.PI; for (let k = 0; k < 30; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-10) break; } return E; }
