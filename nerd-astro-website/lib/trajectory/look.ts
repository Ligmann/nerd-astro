// How the bodies and the belts look on the canvas maps (engine.ts): shaded spheres lit from the Sun, rings, cloud bands, a thin glow of air,
// and the two belts of small bodies as faint dust. Everything is drawn, no pictures: cheap on a phone.
//
// Numbers and where they come from:
//   poles of rotation   IAU Working Group on Cartographic Coordinates and Rotational Elements, report 2015 (Archinal et al. 2018), J2000
//   rings, km           Saturn C 74,658–91,980, B 91,980–117,580, A 122,170–136,775 (NASA Saturn Fact Sheet, ring data);
//                       Uranus rings 6 to ε 41,837–51,149 (NASA Uranian Rings Fact Sheet)
//   main belt           2.0–3.2 au: the class "Main-belt Asteroid" of the NASA/JPL Small-Body Database (2.0 au < a < 3.2 au, q > 1.666 au)
//   Kirkwood gaps       semi-major axes of the 3:1, 5:2 and 7:3 resonances with Jupiter from Kepler's third law, a = aJ · (q/p)^(2/3),
//                       aJ = 5.20288700 au (JPL, approximate positions of the planets, Standish)
//   Kuiper belt         30–50 au: NASA Science, "Kuiper Belt: Facts" (inner edge at Neptune's orbit, main region ends around 50 au)
// The dots of the belts are an illustration on circular orbits, not real bodies (those are on the page of small bodies).
import type { Vec } from './path.mjs';

const R = Math.PI / 180, EPS = 23.4392911 * R;
/** Pole of rotation given in right ascension and declination (equator J2000) -> unit vector in the ecliptic J2000. */
const pole = (ra: number, dec: number): Vec => { const x = Math.cos(dec * R) * Math.cos(ra * R), y = Math.cos(dec * R) * Math.sin(ra * R), z = Math.sin(dec * R); return [x, y * Math.cos(EPS) + z * Math.sin(EPS), -y * Math.sin(EPS) + z * Math.cos(EPS)]; };
export const POLE: Record<string, Vec> = { jupiter: pole(268.056595, 64.495303), saturn: pole(40.589, 83.537), uranus: pole(257.311, -15.175), neptune: pole(299.36, 43.46), earth: pole(0, 90), mars: pole(317.269202, 54.432516), venus: pole(272.76, 67.16), mercury: pole(281.0103, 61.4155) };
const SATURN_KM = 60268, URANUS_KM = 25559;
/** Rings in radii of the planet: inner, outer, opacity. */
export const RINGS: Record<string, [number, number, number][]> = {
  saturn: [[74658 / SATURN_KM, 91980 / SATURN_KM, 0.28], [91980 / SATURN_KM, 117580 / SATURN_KM, 0.9], [122170 / SATURN_KM, 136775 / SATURN_KM, 0.62]],
  uranus: [[41837 / URANUS_KM, 51149 / URANUS_KM, 0.16]],
};
/** Cloud bands: latitude in degrees, width in degrees, darker (>0) or lighter (<0). Only a hint of the real look. */
const BANDS: Record<string, [number, number, number][]> = {
  jupiter: [[13, 10, 0.3], [-14, 12, 0.32], [0, 10, -0.18], [27, 6, 0.16], [-28, 6, 0.16], [52, 30, 0.2], [-52, 30, 0.2]],
  saturn: [[18, 10, 0.12], [-18, 10, 0.12], [40, 14, 0.1], [-40, 14, 0.1], [65, 30, 0.12], [-65, 30, 0.12]],
  neptune: [[-22, 8, -0.14], [-55, 12, 0.12]],
  earth: [[0, 22, -0.08], [75, 30, -0.35], [-75, 30, -0.35]],
  mars: [[80, 18, -0.55], [-82, 16, -0.4]],
  venus: [[0, 40, -0.08], [30, 10, 0.06], [-30, 10, 0.06]],
};
/** Thin air seen as a glow at the edge: strength. */
const AIR: Record<string, number> = { venus: 0.5, earth: 0.55, mars: 0.2, jupiter: 0.3, saturn: 0.26, uranus: 0.38, neptune: 0.38, titan: 0.4 };

const hex = (h: string): [number, number, number] => { const s = h.trim(); if (s.startsWith('rgb')) { const m = s.match(/[\d.]+/g) ?? ['136', '136', '136']; return [+m[0], +m[1], +m[2]]; } const n = parseInt(s.length === 4 ? s.slice(1).split('').map((c) => c + c).join('') : s.slice(1, 7), 16) || 0x888888; return [n >> 16, (n >> 8) & 255, n & 255]; };
const cache = new Map<string, [number, number, number]>();
const rgb = (h: string) => { let v = cache.get(h); if (!v) { v = hex(h); cache.set(h, v); } return v; };
/** colour mixed towards white (f > 0) or black (f < 0), with opacity */
export const tone = (h: string, f: number, a = 1) => { const c = rgb(h), t = f > 0 ? 255 : 0, k = Math.abs(f); return `rgba(${Math.round(c[0] + (t - c[0]) * k)},${Math.round(c[1] + (t - c[1]) * k)},${Math.round(c[2] + (t - c[2]) * k)},${a})`; };

/** The camera of the map: turn() gives the picture plane (x right, y down), deep() the part towards the viewer. */
export interface View { yaw: number; pitch: number }
export const deep = (v: ArrayLike<number>, c: View) => -(v[0] * Math.sin(c.yaw) + v[1] * Math.cos(c.yaw)) * Math.cos(c.pitch) + v[2] * Math.sin(c.pitch);
export const flat = (v: ArrayLike<number>, c: View): [number, number] => { const cs = Math.cos(c.yaw), s = Math.sin(c.yaw); return [v[0] * cs - v[1] * s, -((v[0] * s + v[1] * cs) * Math.sin(c.pitch) + v[2] * Math.cos(c.pitch))]; };
const basis = (n: Vec): [Vec, Vec] => { const h = Math.hypot(n[0], n[1]) || 1, X: Vec = [-n[1] / h, n[0] / h, 0], Y: Vec = [n[1] * X[2] - n[2] * X[1], n[2] * X[0] - n[0] * X[2], n[0] * X[1] - n[1] * X[0]]; return [X, Y]; };

/** Half of the rings (the far one or the near one), r = radius of the planet in pixels. */
function rings(c: CanvasRenderingContext2D, k: string, x: number, y: number, r: number, cam: View, ink: string, front: boolean, pole0?: Vec | null) {
  const set = RINGS[k], n = pole0 ?? POLE[k]; if (!set || !n) return;
  const [X, Y] = basis(n), dX = deep(X, cam), dY = deep(Y, cam), mid = Math.atan2(dY, dX) + (front ? 0 : Math.PI), fx = flat(X, cam), fy = flat(Y, cam), N = 40;
  const at = (w: number, s: number): [number, number] => [x + s * r * (Math.cos(w) * fx[0] + Math.sin(w) * fy[0]), y + s * r * (Math.cos(w) * fx[1] + Math.sin(w) * fy[1])];
  for (const [a, b, al] of set) {
    c.beginPath(); for (let i = 0; i <= N; i++) { const p = at(mid - Math.PI / 2 + i / N * Math.PI, b); if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }
    for (let i = N; i >= 0; i--) { const p = at(mid - Math.PI / 2 + i / N * Math.PI, a); c.lineTo(p[0], p[1]); } c.closePath();
    c.fillStyle = tone(ink, k === 'uranus' ? 0.5 : 0.12, al * (front ? 1 : 0.85)); c.fill();
  }
}
/** The night side: everything beyond the terminator, seen with the light coming from (lx, ly) in the picture and kz towards the viewer. */
function night(c: CanvasRenderingContext2D, x: number, y: number, r: number, lx: number, ly: number, kz: number) {
  const a = Math.atan2(ly, lx); c.beginPath(); c.arc(x, y, r, a + Math.PI / 2, a + Math.PI * 1.5);
  if (kz >= 0) c.ellipse(x, y, Math.max(1e-3, r * kz), r, a, Math.PI * 1.5, Math.PI / 2, true); else c.ellipse(x, y, Math.max(1e-3, -r * kz), r, a, -Math.PI / 2, Math.PI / 2, false);
  c.closePath();
}
/** Bands along circles of latitude, only the half that faces the viewer. */
function bands(c: CanvasRenderingContext2D, k: string, x: number, y: number, r: number, cam: View, ink: string) {
  const set = BANDS[k], n = POLE[k]; if (!set || !n) return; const [X, Y] = basis(n), v: Vec = [0, 0, 0];
  c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.lineCap = 'round';
  for (const [lat, w, f] of set) {
    const cl = Math.cos(lat * R), sl = Math.sin(lat * R); c.beginPath(); let on = false;
    for (let i = 0; i <= 64; i++) { const t = i / 64 * 2 * Math.PI; for (let j = 0; j < 3; j++) v[j] = cl * (Math.cos(t) * X[j] + Math.sin(t) * Y[j]) + sl * n[j]; if (deep(v, cam) < -0.05) { on = false; continue; } const p = flat(v, cam); if (on) c.lineTo(x + p[0] * r, y + p[1] * r); else c.moveTo(x + p[0] * r, y + p[1] * r); on = true; }
    c.strokeStyle = f > 0 ? tone(ink, -0.45, f) : tone(ink, 0.7, -f); c.lineWidth = Math.max(0.6, r * w * R); c.stroke();
  }
  c.restore();
}
/**
 * A body as a ball. light = direction to the Sun as [x, y] in the picture (side light) or [x, y, z] with z towards the viewer.
 * pole: a pole of the rings to use instead of the fixed one (moons view with the exact pole of Saturn).
 */
export function drawBody(c: CanvasRenderingContext2D, ink: Record<string, string>, k: string, x: number, y: number, r: number, cam: View, light?: readonly number[], o: { rings?: boolean; pole?: Vec | null; img?: HTMLImageElement | null } = {}) {
  const col = ink[k] ?? ink.small ?? '#888';
  if (k === 'sun') { const g = c.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.1, x, y, r); g.addColorStop(0, tone(col, 0.75)); g.addColorStop(0.6, col); g.addColorStop(1, tone(col, -0.15)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); return; }
  let lx = 0, ly = 0, kz = 1; if (light) { const n = Math.hypot(light[0], light[1], light[2] ?? 0) || 1; lx = light[0] / n; ly = light[1] / n; kz = (light[2] ?? 0) / n; }
  const big = r >= 2.6, ring = o.rings !== false && big;
  if (big && AIR[k]) { const g = c.createRadialGradient(x, y, r * 0.85, x, y, r + Math.max(2.5, r * 0.32)); g.addColorStop(0, tone(k === 'earth' ? '#8fc2ff' : col, 0.35, AIR[k])); g.addColorStop(1, tone(col, 0.35, 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r + Math.max(2.5, r * 0.32), 0, 7); c.fill(); }
  if (ring) rings(c, k, x, y, r, cam, ink.saturn && k === 'saturn' ? ink.saturn : col, false, o.pole);
  // the sphere: brighter towards the Sun, darker at the edge
  const s = Math.sqrt(Math.max(0, 1 - kz * kz)), hx = x + lx * r * 0.5 * (light ? Math.max(s, 0.25) : 0), hy = y + ly * r * 0.5 * (light ? Math.max(s, 0.25) : 0) - (light ? 0 : r * 0.3);
  const g = c.createRadialGradient(hx, hy, r * 0.05, x, y, r * 1.02); g.addColorStop(0, tone(col, 0.32)); g.addColorStop(0.55, col); g.addColorStop(1, tone(col, -0.38));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  // the real face from the map of the planet (public/planets/disc), when it is there; the light of the Sun comes on top
  if (o.img) { c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.drawImage(o.img, x - r, y - r, 2 * r, 2 * r); c.restore(); } else if (r >= 4.5) bands(c, k, x, y, r, cam, col);
  if (light && big && kz < 0.995) {
    // a soft terminator: a wider faint shadow, then the real one
    c.fillStyle = 'rgba(0,0,0,.22)'; night(c, x, y, r, lx, ly, Math.min(1, kz + 0.16)); c.fill();
    c.fillStyle = 'rgba(0,0,0,.5)'; night(c, x, y, r, lx, ly, kz); c.fill();
  } else if (light && kz < 0.995) { c.fillStyle = 'rgba(0,0,0,.38)'; night(c, x, y, r, lx, ly, kz); c.fill(); }
  if (ring) { rings(c, k, x, y, r, cam, ink.saturn && k === 'saturn' ? ink.saturn : col, true, o.pole); }
}

/* ---------- belts ---------- */
const AJ = 5.202887;
/** Kirkwood gaps: resonance p:q with Jupiter -> semi-major axis, au. */
export const GAPS = ([[3, 1], [5, 2], [7, 3], [2, 1]] as const).map(([p, q]) => ({ p, q, a: AJ * Math.pow(q / p, 2 / 3) }));
export const BELT = { from: 2.0, to: 3.2 }, KUIPER = { from: 30, to: 50 };
export interface Dust { a: Float32Array; l: Float32Array; i: Float32Array; node: Float32Array; n: number }
/** Dots of a belt on circular orbits. The cleared lanes of the gaps are drawn about 0.02 au wide: only to show where they are. */
function dust(n: number, from: number, to: number, seed: number, tilt: number, gaps: number[] = []): Dust {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, d: Dust = { a: new Float32Array(n), l: new Float32Array(n), i: new Float32Array(n), node: new Float32Array(n), n };
  for (let k = 0; k < n;) { const a = from + (to - from) * rnd(); if (gaps.some((g) => Math.abs(a - g) < 0.022)) continue; d.a[k] = a; d.l[k] = rnd() * 2 * Math.PI; d.i[k] = tilt * Math.pow(rnd(), 1.6); d.node[k] = rnd() * 2 * Math.PI; k++; }
  return d;
}
let belts: { belt: Dust; kuiper: Dust } | null = null;
export const beltDust = () => (belts ??= { belt: dust(1500, BELT.from, BELT.to, 4242, 0.2, GAPS.filter((g) => g.a < BELT.to).map((g) => g.a)), kuiper: dust(1300, KUIPER.from, KUIPER.to, 977, 0.3) });
