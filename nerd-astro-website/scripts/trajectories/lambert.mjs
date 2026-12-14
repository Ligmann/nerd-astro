// The path between two places with a known flight time (Lambert's problem, universal variables, less than one lap around the Sun, in the
// direction of the planets). Used only for old flights without published positions: the page draws them dashed and calls them calculated.
const MU = 1.32712440018e11; // km^3/s^2, Sun
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const C = (z) => (z > 1e-6 ? (1 - Math.cos(Math.sqrt(z))) / z : z < -1e-6 ? (Math.cosh(Math.sqrt(-z)) - 1) / -z : 0.5 - z / 24);
const S = (z) => { if (z > 1e-6) { const s = Math.sqrt(z); return (s - Math.sin(s)) / (s * s * s); } if (z < -1e-6) { const s = Math.sqrt(-z); return (Math.sinh(s) - s) / (s * s * s); } return 1 / 6 - z / 120; };
/** Start speed for a flight from r1 to r2 (km) in dt seconds. */
export function lambert(r1, r2, dt) {
  const a = Math.hypot(...r1), b = Math.hypot(...r2);
  let th = Math.acos(Math.max(-1, Math.min(1, dot(r1, r2) / a / b)));
  if (cross(r1, r2)[2] < 0) th = 2 * Math.PI - th;
  const A = Math.sin(th) * Math.sqrt(a * b / (1 - Math.cos(th))), y = (z) => a + b + A * (z * S(z) - 1) / Math.sqrt(C(z));
  const time = (z) => { const q = y(z); return q < 0 ? -1 : (Math.pow(q / C(z), 1.5) * S(z) + A * Math.sqrt(q)) / Math.sqrt(MU); };
  let lo = -60, hi = 4 * Math.PI * Math.PI - 1e-6;
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (time(m) < dt) lo = m; else hi = m; }
  const z = (lo + hi) / 2, q = y(z), f = 1 - q / a, g = A * Math.sqrt(q / MU);
  return [0, 1, 2].map((k) => (r2[k] - f * r1[k]) / g);
}
/** Orbit [a, e, i, node, argument (degrees)], mean anomaly (degrees) and daily motion from a position and a speed. */
export function elements(r, v, mu = MU) {
  const R = Math.hypot(...r), V2 = dot(v, v), h = cross(r, v), H = Math.hypot(...h), a = 1 / (2 / R - V2 / mu), D = 180 / Math.PI;
  const ev = cross(v, h).map((x, k) => x / mu - r[k] / R), e = Math.hypot(...ev), i = Math.acos(h[2] / H), node = Math.atan2(h[0], -h[1]);
  const n = [Math.cos(node), Math.sin(node), 0], m = cross(h, n).map((x) => x / H), w = Math.atan2(dot(ev, m), dot(ev, n));
  const E = Math.atan2(dot(r, v) / Math.sqrt(mu * a), 1 - R / a), M = E - e * Math.sin(E), deg = (x) => ((x * D) % 360 + 360) % 360;
  return { el: [Math.round(a), +e.toFixed(6), +(i * D).toFixed(4), +deg(node).toFixed(4), +deg(w).toFixed(4)], M: +deg(M).toFixed(4), n: +(Math.sqrt(mu / a ** 3) * 86400 * D).toFixed(7) };
}
