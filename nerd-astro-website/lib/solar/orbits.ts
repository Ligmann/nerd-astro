// Orbits of small bodies: sets of elements with a smooth change between them, and the crowd of thousands as one set each.
import { Reader, type Vec } from '../trajectory/path.mjs';

const R = Math.PI / 180, K = 0.01720209894999, T = 2 * Math.PI;      // K = square root of GM of the Sun in au and days
/** t = day these elements are for, tp = day of the closest point to the Sun (both days TDB since 1950), q = distance there in au, angles in degrees, ecliptic J2000 */
export interface El { t: number; q: number; e: number; i: number; o: number; w: number; tp: number; /** directions in space, kept after the first use */ f?: ReturnType<typeof frame> }

/** Directions of the orbit in space: to the perihelion (P) and a quarter ahead (Q). */
export function frame(el: El): [number, number, number, number, number, number] {
  const ci = Math.cos(el.i * R), si = Math.sin(el.i * R), co = Math.cos(el.o * R), so = Math.sin(el.o * R), cw = Math.cos(el.w * R), sw = Math.sin(el.w * R);
  return [co * cw - so * sw * ci, so * cw + co * sw * ci, sw * si, -(co * sw + so * cw * ci), -(so * sw - co * cw * ci), cw * si];
}
/** Place in the plane of the orbit, au. */
export function plane(q: number, e: number, dt: number, out: number[], vel?: number[]) {
  let x: number, y: number;
  if (Math.abs(e - 1) < 1e-4) { const A = 1.5 * K * dt / Math.sqrt(2 * q ** 3), B = Math.cbrt(A + Math.sqrt(A * A + 1)), s = B - 1 / B; x = q * (1 - s * s); y = 2 * q * s; } else if (e < 1) {
    const a = q / (1 - e); let M = (K * dt / a ** 1.5) % T; if (M > Math.PI) M -= T; if (M < -Math.PI) M += T;
    let E = e > 0.7 ? (Math.abs(M) > 0.6 ? Math.sign(M) * Math.PI * 0.9 : Math.sign(M) * Math.cbrt(6 * Math.abs(M))) : M;
    for (let k = 0; k < 40; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d > 0.7 ? 0.7 : d < -0.7 ? -0.7 : d; if (Math.abs(d) < 1e-12) break; }
    x = a * (Math.cos(E) - e); y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  } else {
    const a = q / (e - 1), M = K * dt / a ** 1.5; let H = Math.asinh(M / e);
    for (let k = 0; k < 60; k++) { const d = (e * Math.sinh(H) - H - M) / (e * Math.cosh(H) - 1); H -= d > 1 ? 1 : d < -1 ? -1 : d; if (Math.abs(d) < 1e-12) break; }
    x = a * (e - Math.cosh(H)); y = a * Math.sqrt(e * e - 1) * Math.sinh(H);
  }
  out[0] = x; out[1] = y;
  if (vel) { const r = Math.hypot(x, y), p = q * (1 + e), h = K / Math.sqrt(p); vel[0] = -h * y / r; vel[1] = h * (x / r + e); }   // from the true anomaly
}
const s2 = [0, 0], v2 = [0, 0];
/** Position (au) and velocity (au a day) at a day. */
export function kepler(el: El, t: number, out: Vec = [0, 0, 0], vel?: Vec): Vec {
  const f = (el.f ??= frame(el)); plane(el.q, el.e, t - el.tp, s2, vel ? v2 : undefined);
  for (let k = 0; k < 3; k++) { out[k] = f[k] * s2[0] + f[k + 3] * s2[1]; if (vel) vel[k] = f[k] * v2[0] + f[k + 3] * v2[1]; }
  return out;
}
export function readElements(r: Reader): El[] {
  const n = r.int(), p = [0, 0, 0, 0, 0, 0, 0], out: El[] = [];
  for (let i = 0; i < n; i++) { for (let k = 0; k < 7; k++) p[k] += r.int(); out.push({ t: p[0] / 1e2, q: p[1] / 1e8, e: p[2] / 1e8, i: p[3] / 1e6, o: p[4] / 1e6, w: p[5] / 1e6, tp: p[6] / 1e3 }); }
  return out;
}
/** The set of elements valid at a day: the index of the one before and the share of the next one. */
function mix(els: El[], t: number): [number, number] {
  let a = 0, b = els.length - 1; if (!b || t <= els[0].t) return [0, 0]; if (t >= els[b].t) return [b, 0];
  while (b - a > 1) { const m = (a + b) >> 1; if (els[m].t <= t) a = m; else b = m; }
  const s = (t - els[a].t) / (els[b].t - els[a].t); return [a, s * s * (3 - 2 * s)];
}
const p1: Vec = [0, 0, 0], w1: Vec = [0, 0, 0];
export function along(els: El[], t: number, out: Vec = [0, 0, 0], vel?: Vec): Vec {
  const [i, f] = mix(els, t); kepler(els[i], t, out, vel);
  if (f) { kepler(els[i + 1], t, p1, vel ? w1 : undefined); for (let k = 0; k < 3; k++) { out[k] += (p1[k] - out[k]) * f; if (vel) vel[k] += (w1[k] - vel[k]) * f; } }
  return out;
}
/** The orbit to draw at a moment. */
export const shape = (els: El[], t: number): El => { const [i, f] = mix(els, t); return els[f > 0.5 ? i + 1 : i]; };
/** Points of an orbit: a whole lap, or the part nearer than `far` au for open ones. Closer together near the Sun. */
export function lap(el: El, far = 60, n = 240): Float64Array {
  const f = frame(el), p = el.q * (1 + el.e), open = el.e >= 1 || el.q / (1 - el.e) * (1 + el.e) > far, top = open ? Math.acos(Math.max(-1, Math.min(1, (p / far - 1) / el.e))) : Math.PI, out = new Float64Array(3 * (n + 1));
  for (let j = 0; j <= n; j++) {
    let v: number; if (open) v = top * (2 * j / n - 1); else { const E = (2 * j / n - 1) * Math.PI; v = 2 * Math.atan2(Math.sqrt(1 + el.e) * Math.sin(E / 2), Math.sqrt(1 - el.e) * Math.cos(E / 2)); }
    const r = p / (1 + el.e * Math.cos(v)), x = r * Math.cos(v), y = r * Math.sin(v); for (let k = 0; k < 3; k++) out[3 * j + k] = f[k] * x + f[k + 3] * y;
  }
  return out;
}

/* ---------- the crowd ---------- */
export type Layer = 'neo' | 'belt' | 'trojans' | 'tno' | 'comets';
export interface Crowd {
  layer: Layer; n: number; names: string[]; el: Float64Array /** q, e, i, node, argument, tp */; epoch: Int32Array; cls: Uint8Array; pha: Uint8Array; mag: Float32Array; k1: Float32Array; /** half months since 1800 */ found: Int16Array; km: Float32Array; moid: Float32Array; u: Int8Array;
  axes: Float32Array; motion: Float64Array; a: Float64Array; warm: Float32Array; /** places in au, filled by move() */ at: Float32Array;
}
export function readCrowd(layer: Layer, r: Reader, names: string[]): Crowd {
  const n = r.int(), comet = layer === 'comets', c: Crowd = { layer, n, names, el: new Float64Array(6 * n), epoch: new Int32Array(n), cls: new Uint8Array(n), pha: new Uint8Array(n), mag: new Float32Array(n), k1: new Float32Array(n), found: new Int16Array(n), km: new Float32Array(n), moid: new Float32Array(n), u: new Int8Array(n), axes: new Float32Array(6 * n), motion: new Float64Array(n), a: new Float64Array(n), warm: new Float32Array(n), at: new Float32Array(3 * n) };
  let ep = 0;
  for (let i = 0; i < n; i++) {
    ep += r.int(); c.epoch[i] = ep; const q = r.int() / 1e6, e = r.int() / 1e6, inc = r.int() / 1e4, o = r.int() / 1e4, w = r.int() / 1e4, tp = ep + r.int() / 100; c.el.set([q, e, inc, o, w, tp], 6 * i);
    const k = r.int(); c.cls[i] = k >> 1; c.pha[i] = k & 1; const m = r.int(); c.mag[i] = m < 0 ? NaN : m / 100 - 5; c.found[i] = r.int(); c.km[i] = r.int() / 1000; c.moid[i] = r.int() / 1e5; c.u[i] = r.int(); if (comet) c.k1[i] = r.int() / 10;
    c.axes.set(frame({ t: 0, q, e, i: inc, o, w, tp }), 6 * i); const a = q / (1 - e); c.a[i] = a; c.motion[i] = e < 1 ? K / a ** 1.5 : 0;
  }
  return c;
}
export const elOf = (c: Crowd, i: number): El => { const e = c.el, j = 6 * i; return { t: c.epoch[i], q: e[j], e: e[j + 1], i: e[j + 2], o: e[j + 3], w: e[j + 4], tp: e[j + 5] }; };
/** Moves everybody to a day. Starts from the last answer, so a film needs one or two steps for each. */
export function move(c: Crowd, t: number) {
  const { el, axes, motion, a, warm, at, n } = c;
  for (let i = 0; i < n; i++) {
    const j = 6 * i, e = el[j + 1]; let x: number, y: number;
    if (e < 0.97) {
      let M = motion[i] * (t - el[j + 5]); M -= T * Math.round(M / T); let E = warm[i]; if (Math.abs(E - M) > 1.1) E = M + e * Math.sin(M) * (e > 0.6 ? 1.3 : 1);
      for (let k = 0; k < 12; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d > 0.8 ? 0.8 : d < -0.8 ? -0.8 : d; if (d < 1e-5 && d > -1e-5) break; }
      warm[i] = E; x = a[i] * (Math.cos(E) - e); y = a[i] * Math.sqrt(1 - e * e) * Math.sin(E);
    } else { plane(el[j], e, t - el[j + 5], s2); x = s2[0]; y = s2[1]; }
    const b = 3 * i; at[b] = axes[j] * x + axes[j + 3] * y; at[b + 1] = axes[j + 1] * x + axes[j + 4] * y; at[b + 2] = axes[j + 2] * x + axes[j + 5] * y;
  }
}
