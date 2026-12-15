// The sky along the ecliptic, seen from the centre of the Earth. The camera, touch and the clock come from the shared drawing engine: here one unit is one degree,
// east is on the left as in the sky of the northern hemisphere. Positions: astronomy-engine with light time and aberration.
import { Body, Constellation, GeoVector, Illumination, JupiterMoons, Rotation_EQD_EQJ, RotateVector, RotationAxis, Vector, type AstroTime } from 'astronomy-engine';
import { Space, type Add, type SpaceState } from '../trajectory/engine';
import { AU, tdb, type Vec } from '../trajectory/path.mjs';
import { RADIUS, type Sky } from '../trajectory/sky';
import { astro, ecl, equ } from './sky';

const R = Math.PI / 180, wrap = (x: number) => ((x + 180) % 360 + 360) % 360 - 180;
export const WANDERERS = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const;
export type Wanderer = (typeof WANDERERS)[number];
const BODY: Record<Wanderer, Body> = { sun: Body.Sun, moon: Body.Moon, mercury: Body.Mercury, venus: Body.Venus, mars: Body.Mars, jupiter: Body.Jupiter, saturn: Body.Saturn, uranus: Body.Uranus, neptune: Body.Neptune };
const BRIGHT: [string, number, number][] = [['aldebaran', 68.98, 16.509], ['regulus', 152.093, 11.967], ['spica', 201.298, -11.161], ['antares', 247.352, -26.432], ['pollux', 116.329, 28.026], ['pleiades', 56.871, 24.105], ['hamal', 31.793, 23.462], ['nunki', 283.816, -26.297], ['castor', 113.65, 31.888]];
/** Seen from the Earth: ecliptic longitude and latitude (degrees, J2000), distance in au, direction as a vector of length 1. */
export interface Seen { lon: number; lat: number; au: number; v: Vec }
export function seen(b: Wanderer, t: AstroTime): Seen { const g = ecl(GeoVector(BODY[b], t, true)), d = Math.hypot(...g), v = g.map((x) => x / d); return { lon: Math.atan2(v[1], v[0]) / R, lat: Math.asin(v[2]) / R, au: d, v }; }
export const apart = (a: Seen, b: Seen) => { const x = a.v, y = b.v, c = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; return Math.atan2(Math.hypot(...c), x[0] * y[0] + x[1] * y[1] + x[2] * y[2]) / R; };
export const constellationOf = (v: Vec) => { const e = equ(v), r = Math.hypot(...e); return Constellation(((Math.atan2(e[1], e[0]) / R + 360) % 360) / 15, Math.asin(e[2] / r) / R).symbol; };

export interface SkyState extends SpaceState { /** bodies to look at; none = the whole band around the Sun */ focus: Wanderer[]; /** width of the picture in degrees */ wide: number }
export class SkyMap extends Space<SkyState> {
  private base = 0; private now = new Map<Wanderer, Seen>(); private light = new Map<string, { mag: number; lit: number; tilt: number }>(); private lightAt = NaN; private star: Float32Array | null = null; private signs: { at: number; to: number; id: string }[] | null = null; private trail: { key: string; p: number[] } = { key: '', p: [] };
  constructor(c: HTMLCanvasElement, sky: Sky, state: SkyState) { super(c, sky, state); this.stars = []; this.look(); const b = this.now.get(state.focus[0] ?? 'sun')!; this.base = b.lon; this.start(); }
  /** Bright stars (public/orbit/stars-v1.bin, Bright Star Catalogue). */
  stars2(b: ArrayBuffer) {
    const d = new DataView(b), n = b.byteLength / 8, out: number[] = [], t = astro(tdb(Date.UTC(2026, 11, 13))), m = Rotation_EQD_EQJ(t);
    for (let i = 0; i < n; i++) { const mag = d.getInt16(i * 8 + 4, true) / 100; if (mag > 5.6) continue; const ra = d.getUint16(i * 8, true) / 65536 * 2 * Math.PI, de = d.getInt16(i * 8 + 2, true) / 32767 * Math.PI / 2, v = ecl(RotateVector(m, new Vector(Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de), t))), lat = Math.asin(v[2]) / R; if (Math.abs(lat) < 42) out.push(Math.atan2(v[1], v[0]) / R, lat, mag); }
    this.star = Float32Array.from(out); this.dirty = true;
  }
  private look() { const t = astro(tdb(this.s.t)); for (const b of WANDERERS) this.now.set(b, seen(b, t)); return t; }
  protected turn(x: number, y: number): [number, number] { this.q[0] = x; this.q[1] = -y; return this.q; }
  rotate() { /* the sky is always level */ } tilt() { /* and flat */ }
  zoom(f: number, px?: number, py?: number, smooth?: boolean) { const z = (this.goal && smooth ? this.goal : this.cam).z; super.zoom(Math.max(this.w / 400 / z, Math.min(30000 / z, f)), px, py, smooth); }
  private x1(lon: number) { return -wrap(lon - this.base); }
  protected moved(o: SkyState, n: SkyState) { return o.focus.join() !== n.focus.join() || o.wide !== n.wide; }
  protected extent(add: Add) {
    this.look(); const f = this.s.focus.length ? this.s.focus : ['sun' as const], m = this.middle(f); if (Math.abs(wrap(m[0] - this.base)) > 60) this.base = m[0]; const x = this.x1(m[0]);
    add([x - this.s.wide / 2, m[1], 0]); add([x + this.s.wide / 2, m[1], 0]); add([x, m[1] + this.s.wide / 6, 0]); add([x, m[1] - this.s.wide / 6, 0]);
  }
  private middle(f: readonly Wanderer[]): [number, number] { let x = 0, y = 0, z = 0; for (const b of f) { const v = this.now.get(b)!.v; x += v[0]; y += v[1]; z += v[2]; } return [Math.atan2(y, x) / R, Math.atan2(z, Math.hypot(x, y)) / R]; }
  protected target(): Vec | null {
    if (!this.now.size) return null; const m = this.middle(this.s.focus.length ? this.s.focus : ['sun']), off = wrap(m[0] - this.base);
    if (Math.abs(off) > 60 && !this.goal) { this.base += off; this.cam.x += off; } return [this.x1(m[0]), m[1], 0];
  }
  protected tick() { if (!this.s.follow && this.auto && this.speed) this.s = { ...this.s, follow: true }; }
  protected draw() { this.look(); super.draw(); }

  protected paint() {
    const c = this.x, ink = this.ink, z = this.cam.z, min = tdb(this.s.t), t = astro(min), wide = this.w / z, { focus, hover } = this.s;
    if (!(Math.abs(min - this.lightAt) < 360)) { this.lightAt = min; for (const b of WANDERERS) if (b !== 'sun') { const i = Illumination(BODY[b], t); this.light.set(b, { mag: i.mag, lit: i.phase_fraction, tilt: i.ring_tilt ?? 0 }); } }
    const at = (lon: number, lat: number): [number, number] => { const q = this.screen(this.x1(lon), lat, 0); return [q[0], q[1]]; };
    // glow of the Sun: here nothing can be seen at night
    const sun = this.now.get('sun')!, so = at(sun.lon, sun.lat), glow = 15 * z, off = Math.hypot(so[0] - this.w / 2, so[1] - this.h / 2) / glow;
    if (glow < 4000) { const g = c.createRadialGradient(so[0], so[1], 0, so[0], so[1], glow); g.addColorStop(0, `${ink.sun}88`); g.addColorStop(0.4, `${ink.sun}2a`); g.addColorStop(1, `${ink.sun}00`); c.fillStyle = g; c.fillRect(0, 0, this.w, this.h); } else if (off < 1) { c.fillStyle = ink.sun; c.globalAlpha = 0.16 * (1 - off); c.fillRect(0, 0, this.w, this.h); c.globalAlpha = 1; }
    // the ecliptic and the constellations it crosses
    const y0 = this.screen(0, 0, 0)[1]; c.strokeStyle = ink.orbit; c.lineWidth = 1; c.setLineDash([5, 5]); c.beginPath(); c.moveTo(0, y0); c.lineTo(this.w, y0); c.stroke(); c.setLineDash([]);
    if (!this.signs) { this.signs = []; let last = ''; for (let l = 0; l < 720; l++) { const a = l / 2 * R, id = constellationOf([Math.cos(a), Math.sin(a), 0]); if (id !== last) { if (this.signs.length) this.signs[this.signs.length - 1].to = l / 2; this.signs.push({ at: l / 2, to: 360, id }); last = id; } } const a = this.signs[0], b = this.signs[this.signs.length - 1]; if (a.id === b.id) { b.to = a.to + 360; this.signs.shift(); } }
    if (this.star) { const s = this.star; c.fillStyle = ink.star === 'none' ? ink.muted : ink.star; for (let i = 0; i < s.length; i += 3) { if (wide > 90 && s[i + 2] > 3.4) continue; const q = at(s[i], s[i + 1]); if (q[0] < 0 || q[1] < 0 || q[0] > this.w || q[1] > this.h) continue; const r = Math.max(0.5, 2.5 - s[i + 2] * 0.36) * (this.w < 560 ? 0.8 : 1); c.globalAlpha = Math.max(0.35, 1 - s[i + 2] * 0.1); c.beginPath(); c.arc(q[0], q[1], r, 0, 7); c.fill(); } c.globalAlpha = 1; }
    this.path(false, min, z, at);
    const jup = wide < 6 ? this.now.get('jupiter')! : null;
    this.boxes.push({ x: 8, y: this.h - 32, w: Math.min(170, this.w * 0.34), h: 30 });
    const list = WANDERERS.map((b) => { const s = this.now.get(b)!, q = at(s.lon, s.lat), l = this.light.get(b), size = Math.asin(RADIUS[b] / AU / s.au) / R * z, least = b === 'sun' ? 9 : b === 'moon' ? 7 : Math.max(2, Math.min(7, 4.3 - 0.75 * (l?.mag ?? 0))); return { b, s, x: q[0], y: q[1], l, size, r: Math.max(size, least) }; }).sort((a, b) => b.s.au - a.s.au);
    for (const p of list) {
      if (p.x < -p.r || p.y < -p.r || p.x > this.w + p.r || p.y > this.h + p.r) continue;
      const dark = p.b !== 'sun' && Math.hypot(p.x - so[0], p.y - so[1]) < Math.asin(RADIUS.sun / AU / sun.au) / R * z && p.s.au < sun.au;
      if (p.b === 'sun') { c.fillStyle = ink.sun; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); this.path(true, min, z, at); } else if (dark) { const r = Math.max(p.size, 2.2); c.fillStyle = '#0b0b0d'; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); if (r < 4) { c.strokeStyle = '#0b0b0d'; c.lineWidth = 1; c.beginPath(); c.arc(p.x, p.y, 8, 0, 7); c.stroke(); } } else this.disc(p.b, p.x, p.y, p.r, p.l?.lit ?? 1, so, p.size > 2.5 || p.b === 'moon', t, p.s, p.l?.tilt ?? 0);
      this.hits.push({ x: p.x, y: p.y, r: p.r, pick: { kind: 'sky', id: p.b } }); this.boxes.push({ x: p.x - p.r, y: p.y - p.r, w: 2 * p.r, h: 2 * p.r });
    }
    if (jup) { const j = JupiterMoons(t), v = jup.v; c.fillStyle = ink.ink; for (const k of ['io', 'europa', 'ganymede', 'callisto'] as const) { const m = ecl(j[k]), s = [0, 1, 2].map((i) => v[i] * jup.au + m[i]), q = at(Math.atan2(s[1], s[0]) / R, Math.asin(s[2] / Math.hypot(...s)) / R), J = list.find((p) => p.b === 'jupiter')!; if (Math.hypot(q[0] - J.x, q[1] - J.y) < J.size + 1) continue; c.beginPath(); c.arc(q[0], q[1], 1.6, 0, 7); c.fill(); } }
    const order = [...list].sort((a, b) => Number(focus.includes(b.b)) - Number(focus.includes(a.b)) || Number(b.b === 'sun' || b.b === 'moon') - Number(a.b === 'sun' || a.b === 'moon'));
    for (const p of order) if (p.x > 0 && p.y > 0 && p.x < this.w && p.y < this.h) this.label(this.s.name(p.b), p.x, p.y, { gap: Math.min(p.r, 60) * (p.b === 'saturn' && p.size > 2.5 ? 2.3 : 1) + 5, bold: focus.includes(p.b), must: hover === `sky:${p.b}` || focus.includes(p.b), size: focus.includes(p.b) ? 13 : 12 });
    if (wide > 8 && wide < 200) for (const [k, ra, de] of BRIGHT) { const v = ecl({ x: Math.cos(de * R) * Math.cos(ra * R), y: Math.cos(de * R) * Math.sin(ra * R), z: Math.sin(de * R) }), q = at(Math.atan2(v[1], v[0]) / R, Math.asin(v[2]) / R); if (q[0] > 0 && q[1] > 0 && q[0] < this.w && q[1] < this.h) this.label(this.s.name(k), q[0], q[1], { size: 11, gap: 6, color: ink.muted }); }
    for (const s of this.signs) { const mid = (s.at + s.to) / 2, q = this.screen(this.x1(s.at), 0, 0)[0]; c.strokeStyle = ink.orbit; c.lineWidth = 1; if (q > 0 && q < this.w) { c.beginPath(); c.moveTo(q, y0 - 5); c.lineTo(q, y0 + 5); c.stroke(); } if (wide < 4 || (s.to - s.at) * z < 34) continue; const x = this.screen(this.x1(mid), 0, 0)[0]; if (x < 0 || x > this.w) continue; const ty = Math.max(16, Math.min(this.h - 34, y0 + Math.min(this.h * 0.3, 60))); this.label(this.s.name(s.id), x, ty, { size: 11.5, gap: 2, color: ink.muted }); }
    this.ruler();
  }
  /** Where the planet goes: across the disc of the Sun in a transit, its loop among the stars otherwise. */
  private path(transit: boolean, min: number, z: number, at: (lon: number, lat: number) => [number, number]) {
    const f = this.s.focus.filter((b) => b !== 'sun' && b !== 'moon'), b = f[0], wide = this.w / z; if (!b || transit !== (wide < 3 && this.s.focus.includes('sun')) || (!transit && (f.length > 1 || wide < 12))) return;
    const c = this.x, sun = this.now.get('sun')!, step = transit ? 10 : 2880, n = transit ? 80 : 75, mid = transit ? Math.round(min / 180) * 180 : Math.round(min / 14400) * 14400, key = `${b}${transit}${mid}`;
    if (this.trail.key !== key) { const p: number[] = []; for (let i = -n; i <= n; i++) { const t = astro(mid + i * step), s = seen(b, t); if (transit) { const o = seen('sun', t); p.push(wrap(s.lon - o.lon), s.lat - o.lat); } else p.push(s.lon, s.lat); } this.trail = { key, p }; }
    const p = this.trail.p; let last = 0; c.save(); c.lineWidth = 1.4;
    if (transit) { const q = at(sun.lon, sun.lat); c.beginPath(); c.arc(q[0], q[1], Math.asin(RADIUS.sun / AU / sun.au) / R * z, 0, 7); c.clip(); c.strokeStyle = '#0b0b0d'; c.globalAlpha = 0.6; c.setLineDash([3, 4]); } else { c.strokeStyle = this.ink[b]; c.globalAlpha = 0.75; }
    c.beginPath(); for (let i = 0; i < p.length; i += 2) { const q = transit ? at(sun.lon + p[i], sun.lat + p[i + 1]) : at(p[i], p[i + 1]); if (i && Math.abs(q[0] - last) < this.w) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); last = q[0]; } c.stroke(); c.restore();
  }
  private disc(b: Wanderer, x: number, y: number, r: number, lit: number, sun: [number, number], phase: boolean, t: AstroTime, s: Seen, tilt: number) {
    const c = this.x, col = this.ink[b], a = Math.atan2(sun[1] - y, sun[0] - x), ring = b === 'saturn' && phase;
    let pa = 0; if (ring || b === 'saturn') { const n = ecl(RotationAxis(Body.Saturn, t).north), lon = s.lon * R, lat = s.lat * R, east = -n[0] * Math.sin(lon) + n[1] * Math.cos(lon), north = -n[0] * Math.sin(lat) * Math.cos(lon) - n[1] * Math.sin(lat) * Math.sin(lon) + n[2] * Math.cos(lat); pa = Math.atan2(-east, north); }
    const rings = (front: boolean) => { c.strokeStyle = col; const open = Math.abs(Math.sin(tilt * R)), up = tilt > 0; for (const [k, w, al] of [[1.78, 0.42, 1], [2.22, 0.24, 0.7]]) { c.globalAlpha = al; c.lineWidth = Math.max(1, w * r * Math.max(open, 0.06)); c.beginPath(); c.ellipse(x, y, r * k, Math.max(0.4, r * k * open), pa, front === up ? 0 : Math.PI, front === up ? Math.PI : 2 * Math.PI); c.stroke(); } c.globalAlpha = 1; };
    if (ring) rings(false);
    if (!phase) { c.fillStyle = this.ink.bg; c.beginPath(); c.arc(x, y, r + 1.2, 0, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); if (b === 'saturn') { c.strokeStyle = col; c.lineWidth = 1.2; c.beginPath(); c.ellipse(x, y, r * 1.9, Math.max(0.5, r * 1.9 * Math.abs(Math.sin(tilt * R))), pa, 0, 7); c.stroke(); } return; }
    c.fillStyle = this.ink.grid; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = col; c.globalAlpha = 0.5; c.lineWidth = 1; c.stroke(); c.globalAlpha = 1;
    // lit half towards the Sun, then the curved edge of the shadow
    c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); c.ellipse(0, 0, Math.abs(2 * lit - 1) * r, r, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5); c.fill(); c.restore();
    if (ring) rings(true);
  }
  private ruler() {
    const c = this.x, max = Math.min(150, this.w * 0.3) / this.cam.z, steps = [1 / 60, 2 / 60, 5 / 60, 10 / 60, 0.5, 1, 2, 5, 10, 20, 30, 45], d = [...steps].reverse().find((s) => s <= max) ?? 1 / 120, w = d * this.cam.z, x = 14, y = this.h - 12;
    c.strokeStyle = this.ink.muted; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y - 4); c.stroke(); c.font = '500 11px "Nerdlife Sans", system-ui, sans-serif'; c.textBaseline = 'bottom'; c.textAlign = 'left'; c.lineWidth = 3; c.strokeStyle = this.ink.bg; c.fillStyle = this.ink.muted; const s = d >= 0.99 ? `${Math.round(d)}°` : `${Math.round(d * 60 * 10) / 10}′`; c.strokeText(s, x, y - 5); c.fillText(s, x, y - 5);
  }
}
