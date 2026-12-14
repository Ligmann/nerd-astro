// Skylines: our own generated silhouettes, or the one a person describes (altitude for directions). Two values per step: near and far edge, degrees.
import { clamp } from './vec';
export type Land = { kind: 'flat' | 'hills' | 'forest' | 'city' } | { kind: 'own'; alt: number[] };       // own: equal steps from north through east
export const LANDS = ['flat', 'hills', 'forest', 'city'] as const;
const N = 2048;
const rnd = (i: number, s: number) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const noise = (t: number, n: number, s: number) => { const x = t * n, i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return rnd(i % n, s) * (1 - k) + rnd((i + 1) % n, s) * k; };
export function skyline(l: Land): Float32Array {
  const d = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const t = i / N; let near = 0, far = 0;
    if (l.kind === 'hills') { near = 0.5 + 2.4 * noise(t, 9, 1) + 0.7 * noise(t, 31, 2) + 0.12 * noise(t, 260, 3); far = 1.6 + 4.2 * noise(t, 7, 5) + 1.2 * noise(t, 23, 6) + 0.2 * noise(t, 120, 7); }
    else if (l.kind === 'forest') { near = 3 + 3 * noise(t, 24, 1) + 2.6 * Math.pow(noise(t, 420, 2), 1.4) + 1.1 * noise(t, 900, 3); far = 0; }
    else if (l.kind === 'city') { const b = Math.floor(t * 150), f = t * 150 - b, w = 0.62 + 0.38 * rnd(b, 4); near = f < w ? 0.8 + 6.5 * Math.pow(rnd(b, 1), 2.4) : 0.7; const c = Math.floor(t * 70); far = t * 70 - c < 0.8 ? 1 + 5 * Math.pow(rnd(c, 8), 2) : 0.6; }
    else if (l.kind === 'own') { const n = l.alt.length, x = t * n, a = Math.floor(x), f = x - a; near = clamp(l.alt[a % n] * (1 - f) + l.alt[(a + 1) % n] * f, 0, 85); }
    d[i * 2] = near; d[i * 2 + 1] = far;
  }
  return d;
}
/** Altitude of the skyline in an azimuth (degrees), for the planner. */
export const groundAt = (l: Land) => { const d = skyline(l); return (az: number) => d[(Math.round(az / 360 * N) % N + N) % N * 2]; };
