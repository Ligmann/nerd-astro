// The map of the planets and of the small bodies: the shared drawing engine (lib/trajectory/engine.ts) with asteroids, comets, moons and lines of sight.
// Views: 'sun', 'earth' (Earth and Moon in true scale, with one pass) and 'moons:<planet>'.
import { Space, type Add, type SpaceState } from '../trajectory/engine';
import { AU, between, seek, type Path, type Vec } from '../trajectory/path.mjs';
import { RADIUS, bodyAt, tdb } from '../trajectory/sky';
import { along, elOf, lap, move, shape, type Crowd, type El, type Layer } from './orbits';
import type { WideSky } from './sky';

const R = Math.PI / 180, K1 = 1e5, K2 = 1e4;
export type Kind = 'dwarf' | 'tno' | 'centaur' | 'belt' | 'trojan' | 'neo' | 'impactor' | 'comet' | 'interstellar' | 'fall';
/** What the map has to know about a small body. els: rough or exact orbit, span: days it is valid for. */
export interface Dot { id: string; name: string; kind: Kind; els: El[]; span: [number, number]; /** day of the discovery (since 1950) */ found?: number; major?: boolean }
export interface Sight { /** lines from the Earth to these bodies */ to: string[]; /** draw them on to the orbit of the farthest */ sun?: boolean }
export interface Pass { path: Path; t: number; km: number; hit?: boolean }
export interface MoonDot { id: string; at: (min: number, out: Vec) => Vec; /** days for one lap */ lap: number }
export interface MapState extends SpaceState {
  sel: string; sight: Sight | null; /** only what was known at the moment shown */ film?: boolean; layers: Layer[];
}
const INKS = ['neo', 'belt', 'trojans', 'tno', 'comets', 'inter', 'sel'] as const;
const COLOR: Record<Kind, string> = { dwarf: 'tno', tno: 'tno', centaur: 'tno', belt: 'belt', trojan: 'trojans', neo: 'neo', impactor: 'neo', comet: 'comets', interstellar: 'inter', fall: 'neo' };
/** Half months since 1800 -> days since 1950 */
const HALF = 365.2425 / 24, D1800 = -54787;

export class SolarMap extends Space<MapState> {
  dots: Dot[] = []; crowds = new Map<Layer, Crowd>(); pass: Pass | null = null; moons: MoonDot[] = []; ringPole: Vec | null = null;
  /** in every frame, with the time of the picture */ onFrame: (t: number) => void = () => {};
  private lines = new Map<string, { key: string; p: Float64Array }>(); private seen: { layer: Layer; i: number[]; x: number[]; y: number[] }[] = []; private atDay = new Map<Layer, number>(); private before = NaN;
  constructor(c: HTMLCanvasElement, private wide: WideSky, state: MapState) { super(c, wide, state); this.start(); }
  get planet() { return this.s.view.startsWith('moons:') ? this.s.view.slice(6) : ''; }
  protected colours() { super.colours(); const s = getComputedStyle(this.c); for (const k of INKS) this.ink[k] = s.getPropertyValue(`--so-${k}`).trim() || '#888'; }
  protected moved(o: MapState, n: MapState) { return o.sel !== n.sel; }
  dot2(id: string) { return this.dots.find((d) => d.id === id); }
  protected unit(p: Vec, t: number, out: Vec): Vec { if (this.s.view === 'sun') return super.unit(p, t, out); const k = this.s.view === 'earth' ? K1 : K2; out[0] = p[0] / k; out[1] = p[1] / k; out[2] = p[2] / k; return out; }
  /** au around the Sun -> units */
  private au(x: number, y: number, z: number, out: Vec): Vec { const r = Math.sqrt(x * x + y * y + z * z), f = r > 1e-9 ? Math.pow(r, this.g - 1) : 0; out[0] = x * f; out[1] = y * f; out[2] = z * f; return out; }

  /* ---------- camera ---------- */
  protected extent(add: Add) {
    this.wide.ensure(this.s.t);
    const { view, sel, t, sight } = this.s, day = tdb(t) / 1440, u: Vec = [0, 0, 0], d = this.dot2(sel);
    if (view === 'earth') {
      const p = this.pass; if (!p) { this.circle(add, 4.2); return; }
      const r = Math.max(p.km * 2.4, Math.min(4.3e5, Math.max(p.km * 5, 9e4))); this.circle(add, r / K1); return;
    }
    if (view !== 'sun') { const far = this.moons.map((m) => Math.hypot(...m.at(tdb(t), u))).sort((a, b) => a - b); this.circle(add, (far.length > 3 && far[far.length - 1] > far[far.length - 2] * 2 ? far[far.length - 2] : far[far.length - 1] ?? RADIUS[this.planet] * 4) / K2 * 1.05); return; }
    add([0, 0, 0]);
    if (d) {
      const el = shape(d.els, day), p = lap(el, 60, 60), Q = el.e < 1 ? el.q / (1 - el.e) * (1 + el.e) : 99; along(d.els, day, u); const r = Math.hypot(u[0], u[1], u[2]), max = Math.max(1.3, Math.min(Q, Math.max(r * 1.15, 6)));
      for (let i = 0; i < p.length; i += 3) if (Math.hypot(p[i], p[i + 1], p[i + 2]) <= max) add(this.au(p[i], p[i + 1], p[i + 2], [0, 0, 0]));
      if (r < 120) { const v = this.au(u[0], u[1], u[2], [0, 0, 0]); add(v, 0.14 * Math.hypot(v[0], v[1], v[2])); } this.circle(add, Math.pow(1.05, this.gTo)); return;
    }
    if (sight) { let far = 1.05; for (const b of sight.to) { const p = bodyAt(this.wide, b, tdb(t), 'sun'); far = Math.max(far, Math.hypot(p[0], p[1], p[2]) / AU); } this.circle(add, Math.pow(far * 1.05, this.gTo)); return; }
    this.circle(add, Math.pow(this.s.squeezed ? 31 : 5.6, this.gTo));
  }
  protected target(): Vec | null {
    const d = this.dot2(this.s.sel); if (this.s.view === 'earth' && this.pass) return null;
    if (this.s.view !== 'sun' || !d) return null; const u = along(d.els, tdb(this.s.t) / 1440); return this.au(u[0], u[1], u[2], u);
  }
  protected tick() { if (this.s.t !== this.before) { this.before = this.s.t; this.onFrame(this.s.t); } }
  protected draw() { this.wide.ensure(this.s.t); super.draw(); }
  protected paint() { const v = this.s.view; this.seen = []; if (v === 'sun') this.paintSun(); else if (v === 'earth') this.paintEarth(); else this.paintMoons(); }
  /** Dots of the crowd can be picked too, but the named ones win. */
  protected near(x: number, y: number, reach: number) {
    const hit = super.near(x, y, reach); if (hit) return hit;
    let best = null as { kind: string; id: string } | null, d = reach * 0.7; for (const s of this.seen) for (let k = 0; k < s.i.length; k++) { const q = Math.hypot(s.x[k] - x, s.y[k] - y); if (q < d) { d = q; best = { kind: s.layer, id: String(s.i[k]) }; } } return best;
  }

  /* ---------- around the Sun ---------- */
  private line(d: Dot, day: number) { const el = shape(d.els, day), key = `${el.t}`; let l = this.lines.get(d.id); if (l?.key !== key) { l = { key, p: lap(el, d.kind === 'tno' || d.kind === 'dwarf' ? 2000 : 120, 360) }; this.lines.set(d.id, l); if (this.lines.size > 60) this.lines.delete(this.lines.keys().next().value!); } return l.p; }
  private trace(p: Float64Array) { const c = this.x, u: Vec = [0, 0, 0]; c.beginPath(); for (let i = 0; i < p.length; i += 3) { this.au(p[i], p[i + 1], p[i + 2], u); const q = this.screen(u[0], u[1], u[2]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); } }
  /** Thousands of dots go straight into the pixels of a picture of their own: much faster than one drawing command each. */
  private crowdPic: { c: HTMLCanvasElement; x: CanvasRenderingContext2D; d: ImageData; px: Uint32Array } | null = null; private rgba = new Map<string, number>();
  private pixel(hex: string, alpha: number) { const k = `${hex}${alpha}`; let v = this.rgba.get(k); if (v === undefined) { const n = parseInt(hex.slice(1, 7), 16) || 0; v = ((Math.round(alpha * 255) << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; this.rgba.set(k, v); } return v; }
  private people(day: number) {
    if (!this.s.layers.length) return;
    const cam = this.cam, cs = Math.cos(cam.yaw), sn = Math.sin(cam.yaw), sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch), now = (day - D1800) / HALF, k1 = this.dpr, W = Math.round(this.w * k1), H = Math.round(this.h * k1), g = (this.g - 1) / 2, film = !!this.s.film;
    let pic = this.crowdPic; if (!pic || pic.c.width !== W || pic.c.height !== H) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!, d = x.createImageData(W, H); pic = this.crowdPic = { c, x, d, px: new Uint32Array(d.data.buffer) }; }
    const px = pic.px, size = Math.max(1, Math.round((this.w < 560 ? 1.2 : 1.6) * k1)), big = Math.round(3 * k1), hot = this.pixel(this.ink.sel, 1), dim = this.s.sel && !film ? 0.6 : 1; px.fill(0);
    const put = (x: number, y: number, n: number, v: number) => { const a = Math.max(0, x), b = Math.min(W, x + n), e = Math.min(H, y + n); for (let j = Math.max(0, y); j < e; j++) for (let i = a, o = j * W + a; i < b; i++, o++) px[o] = v; };
    for (const layer of ['neo', 'tno', 'trojans', 'belt', 'comets'] as const) {
      if (!this.s.layers.includes(layer)) continue;
      const k = this.crowds.get(layer); if (!k) continue; if (this.atDay.get(layer) !== day) { move(k, day); this.atDay.set(layer, day); }
      const at = k.at, seen = { layer, i: [] as number[], x: [] as number[], y: [] as number[] }, v = this.pixel(this.ink[layer], (layer === 'neo' ? 0.45 : 0.8) * dim), comet = layer === 'comets', keep = !film && !this.speed, new0 = now - 24;
      for (let i = 0, b = 0; i < k.n; i++, b += 3) {
        const f = k.found[i]; if (film && f > now) continue;
        const X = at[b], Y = at[b + 1], Z = at[b + 2], r2 = X * X + Y * Y + Z * Z; if (comet && r2 > 900) continue;
        const s = Math.pow(r2, g), ux = X * s, uy = Y * s, x = (ux * cs - uy * sn - cam.x) * cam.z + this.w / 2, y = (-((ux * sn + uy * cs) * sp + Z * s * cp) - cam.y) * cam.z + this.h / 2;
        if (x < 0 || y < 0 || x > this.w || y > this.h) continue;
        if (film && f > new0) put(Math.round(x * k1 - big / 2), Math.round(y * k1 - big / 2), big, hot); else put(Math.round(x * k1 - size / 2), Math.round(y * k1 - size / 2), size, v);
        if (keep) { seen.i.push(i); seen.x.push(x); seen.y.push(y); }
      }
      this.seen.push(seen);
    }
    pic.x.putImageData(pic.d, 0, 0); this.x.drawImage(pic.c, 0, 0, this.w, this.h);
  }
  private paintSun() {
    const c = this.x, { t, sel, hover, film } = this.s, min = tdb(t), day = min / 1440, u: Vec = [0, 0, 0], ink = this.ink;
    this.people(day); this.sunBack(); const o = this.screen(0, 0, 0), sx = o[0], sy = o[1];
    const valid = (d: Dot) => day >= d.span[0] - 1 && day <= d.span[1] + 1 && (!film || d.found === undefined || d.found <= day), here: { d: Dot; x: number; y: number; r: number }[] = [], main = this.dot2(sel);
    // the orbit of the chosen one: solid above the plane of the Earth's orbit, fainter below it
    if (main) { const p = this.line(main, day); c.lineCap = 'round'; c.strokeStyle = ink.sel; c.lineWidth = 1.8; c.globalAlpha = 0.45; this.trace(p); c.stroke(); c.globalAlpha = 1; c.beginPath(); let up = false; for (let i = 0; i < p.length; i += 3) { this.au(p[i], p[i + 1], p[i + 2], u); const q = this.screen(u[0], u[1], u[2]); if (p[i + 2] >= 0) { if (up) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); up = true; } else { if (up) c.lineTo(q[0], q[1]); up = false; } } c.lineWidth = 2.2; c.stroke(); }
    const hot = this.dots.find((d) => hover === `body2:${d.id}` && d !== main); if (hot && valid(hot)) { c.strokeStyle = ink[COLOR[hot.kind]]; c.globalAlpha = 0.7; c.lineWidth = 1.2; this.trace(this.line(hot, day)); c.stroke(); c.globalAlpha = 1; }
    this.lineOfSight(min);
    const names = this.planets();
    for (const d of this.dots) {
      if (!valid(d)) continue; along(d.els, day, u); const r = Math.hypot(u[0], u[1], u[2]); this.au(u[0], u[1], u[2], u); const z0 = [u[0], u[1]], q = this.screen(u[0], u[1], u[2]), x = q[0], y = q[1]; if (x < -20 || y < -20 || x > this.w + 20 || y > this.h + 20) continue;
      if (d === main && Math.abs(u[2]) * this.cam.z > 6) { const f = this.screen(z0[0], z0[1], 0); c.strokeStyle = ink.sel; c.lineWidth = 1; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(x, y); c.lineTo(f[0], f[1]); c.stroke(); c.setLineDash([]); }
      if (d.kind === 'comet' && r < 4) this.tail(x, y, sx, sy, r, d === main);
      here.push({ d, x, y, r });
    }
    here.sort((a, b) => Number(a.d === main) - Number(b.d === main) || Number(!!a.d.major) - Number(!!b.d.major));
    for (const a of here) { const on = a.d === main, top = on || !!a.d.major || hover === `body2:${a.d.id}`; if (!top) { c.fillStyle = ink[COLOR[a.d.kind]]; c.globalAlpha = main ? 0.55 : 0.95; c.beginPath(); c.arc(a.x, a.y, this.w < 560 ? 1.6 : 2, 0, 7); c.fill(); c.globalAlpha = 1; this.hits.push({ x: a.x, y: a.y, r: 2, pick: { kind: 'body2', id: a.d.id } }); continue; } if (on) { c.strokeStyle = ink.sel; c.globalAlpha = 0.5; c.lineWidth = 1.5; c.beginPath(); c.arc(a.x, a.y, 11, 0, 7); c.stroke(); c.globalAlpha = 1; } this.dot({ kind: 'body2', id: a.d.id }, a.x, a.y, on ? ink.sel : ink[COLOR[a.d.kind]], on ? 5 : hover === `body2:${a.d.id}` ? 4.5 : a.d.major ? 3 : 2.3); }
    for (const a of here) if (a.d === main || hover === `body2:${a.d.id}`) this.label(a.d.name, a.x, a.y, { bold: true, size: 13, gap: 12, must: true });
    const aim = this.s.sight?.to ?? [];
    for (const b of names.sort((a, b) => Number(aim.includes(b.k)) - Number(aim.includes(a.k)))) if (b.k !== 'pluto' || (this.w > 560 && main?.id !== '134340')) this.label(this.s.name(b.k), b.x, b.y, { gap: b.r + (b.k === 'saturn' ? 9 : 5), bold: aim.includes(b.k), must: hover === `body:${b.k}` || aim.includes(b.k) });
    this.rings();
    let left = this.w < 560 ? 12 : 60; if (!film) for (const a of here) if (a.d !== main && hover !== `body2:${a.d.id}` && (a.d.major || here.length < 40) && left-- > 0) this.label(a.d.name, a.x, a.y, { size: 11, gap: 7, color: ink.muted });
  }
  /** Only a sign that this is a comet: away from the Sun, longer when nearer. */
  private tail(x: number, y: number, sx: number, sy: number, r: number, big: boolean) {
    const c = this.x, l = Math.hypot(x - sx, y - sy) || 1, n = Math.min(big ? 46 : 28, (big ? 30 : 18) / Math.sqrt(Math.max(0.2, r))), ex = x + (x - sx) / l * n, ey = y + (y - sy) / l * n, g = c.createLinearGradient(x, y, ex, ey); g.addColorStop(0, this.ink.comets); g.addColorStop(1, `${this.ink.comets}00`);
    c.strokeStyle = g; c.lineWidth = big ? 4 : 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
  }
  private lineOfSight(min: number) {
    const s = this.s.sight; if (!s) return; const c = this.x, u: Vec = [0, 0, 0], pos = (b: string) => { this.unit(b === 'sun' ? [0, 0, 0] : bodyAt(this.wide, b, min, 'sun'), min, u); const q = this.screen(u[0], u[1], u[2]); return [q[0], q[1]]; };
    const e = bodyAt(this.wide, 'earth', min, 'sun'), col = this.ink.sel; c.lineCap = 'round';
    for (const b of [...s.to, ...(s.sun ? ['sun'] : [])]) {
      const p = b === 'sun' ? [0, 0, 0] : bodyAt(this.wide, b, min, 'sun'), v: Vec = [0, 0, 0]; c.strokeStyle = b === 'sun' ? this.ink.sun : col; c.lineWidth = b === 'sun' ? 1.2 : 1.6; c.setLineDash(b === 'sun' ? [3, 5] : []); c.globalAlpha = b === 'sun' ? 0.9 : 0.75; c.beginPath();
      // in the squeezed scale a straight line of sight is a curve
      for (let i = 0; i <= 40; i++) { const f = (i / 40) ** 2; for (let k = 0; k < 3; k++) v[k] = e[k] + (p[k] - e[k]) * f; this.unit(v, min, v); const q = this.screen(v[0], v[1], v[2]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); } const q = pos(b); c.lineTo(q[0], q[1]); c.stroke();
    }
    c.setLineDash([]); c.globalAlpha = 1;
  }

  /* ---------- Earth and Moon ---------- */
  private paintEarth() {
    const c = this.x, ink = this.ink, { t } = this.s, min = tdb(t), u: Vec = [0, 0, 0], z = this.cam.z, e = this.screen(0, 0, 0), ex = e[0], ey = e[1], p = this.pass;
    const sun = bodyAt(this.wide, 'sun', min, 'earth'), sq = this.turn(sun[0], sun[1], sun[2]), light: [number, number] = [sq[0], sq[1]];
    c.strokeStyle = ink.orbit; c.lineWidth = 1.2; c.beginPath(); for (let i = 0; i <= 100; i++) { const x = min + (i / 50 - 1) * 13.66 * 1440; this.unit(bodyAt(this.wide, 'moon', x, 'earth'), x, u); const q = this.screen(u[0], u[1], u[2]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); } c.stroke();
    // the ring of television satellites lies in the plane of the equator
    const E = 23.4393 * R; c.setLineDash([2, 4]); c.beginPath(); for (let i = 0; i <= 72; i++) { const a = i * 5 * R, q = this.screen(0.42164 * Math.cos(a), 0.42164 * Math.sin(a) * Math.cos(E), -0.42164 * Math.sin(a) * Math.sin(E)); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); } c.stroke(); c.setLineDash([]);
    if (0.42164 * z > 34) { const q = this.screen(0, -0.42164 * Math.cos(E), 0.42164 * Math.sin(E)); this.label(this.s.name('geo'), q[0], q[1], { size: 11, color: ink.muted, gap: 5 }); }
    if (p) {
      const n = p.path.t.length, draw = (a: number, b: number) => { if (b <= a) return; c.beginPath(); const N = 160; for (let i = 0; i <= N; i++) { const s = i / N * 2 - 1, mid = Math.max(a, Math.min(b, p.t)), x = s < 0 ? mid + (mid - a) * (s * s * -1) : mid + (b - mid) * s * s, j = Math.min(n - 2, seek(p.path.t, x)); between(p.path, j, j + 1, x, u); this.unit(u, x, u); const q = this.screen(u[0], u[1], u[2]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); } c.stroke(); };
      const a = p.path.t[0], b = p.path.t[n - 1]; c.strokeStyle = ink.sel; c.lineCap = 'round'; c.lineWidth = 1.6; c.globalAlpha = 0.45; draw(a, b); c.globalAlpha = 1; c.lineWidth = 2.4; draw(a, Math.min(b, min));
    }
    const re = Math.max(5, RADIUS.earth / K1 * z); this.ball('earth', ex, ey, re, light); this.boxes.push({ x: ex - re, y: ey - re, w: 2 * re, h: 2 * re });
    this.unit(bodyAt(this.wide, 'moon', min, 'earth'), min, u); const m = this.screen(u[0], u[1], u[2]), mx = m[0], my = m[1], rm = Math.max(3.6, RADIUS.moon / K1 * z); this.ball('moon', mx, my, rm, light); this.boxes.push({ x: mx - rm, y: my - rm, w: 2 * rm, h: 2 * rm });
    if (p) {
      const n = p.path.t.length; if (min >= p.path.t[0] && min <= p.path.t[n - 1]) { const j = Math.min(n - 2, seek(p.path.t, min)); between(p.path, j, j + 1, min, u); this.unit(u, min, u); const q = this.screen(u[0], u[1], u[2]), x = q[0], y = q[1]; this.dot({ kind: 'body2', id: this.s.sel }, x, y, ink.sel, 5); this.label(this.s.name('sel'), x, y, { bold: true, size: 13, gap: 12, must: true }); }
      if (!p.hit) { const j = Math.min(n - 2, seek(p.path.t, p.t)); between(p.path, j, j + 1, p.t, u); this.unit(u, p.t, u); const q = this.screen(u[0], u[1], u[2]), x = q[0], y = q[1]; c.strokeStyle = ink.muted; c.lineWidth = 1; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(ex, ey); c.lineTo(x, y); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(x, y, 3, 0, 7); c.stroke(); this.label(this.s.name('closest'), x, y, { size: 11.5, gap: 9, color: ink.ink }); }
    }
    this.label(this.s.name('earth'), ex, ey, { gap: re + 6, bold: true }); this.label(this.s.name('moon'), mx, my, { gap: rm + 6 });
    this.bar(K1);
  }
  /** Position of the passing body seen from the Earth, km. */
  passAt(ms: number): { km: number; kms: number } | null { const p = this.pass, min = tdb(ms); if (!p || min < p.path.t[0] || min > p.path.t[p.path.t.length - 1]) return null; const v: Vec = [0, 0, 0], u: Vec = [0, 0, 0], j = Math.min(p.path.t.length - 2, seek(p.path.t, min)); between(p.path, j, j + 1, min, u, v); return { km: Math.hypot(...u), kms: Math.hypot(...v) }; }

  /* ---------- a planet and its moons ---------- */
  private paintMoons() {
    const c = this.x, ink = this.ink, b = this.planet, min = tdb(this.s.t), u: Vec = [0, 0, 0], z = this.cam.z, e = this.screen(0, 0, 0), x = e[0], y = e[1], r = Math.max(4, RADIUS[b] / K2 * z), p = bodyAt(this.wide, b, min, 'sun'), q0 = this.turn(-p[0], -p[1], -p[2]), light: [number, number] = [q0[0], q0[1]];
    const deep = (v: Vec) => -(v[0] * Math.sin(this.cam.yaw) + v[1] * Math.cos(this.cam.yaw)) * Math.cos(this.cam.pitch) + v[2] * Math.sin(this.cam.pitch), tops: { id: string; x: number; y: number }[] = [];
    const half = (front: boolean) => { for (const m of this.moons) { c.strokeStyle = ink.orbit; c.lineWidth = 1.2; c.beginPath(); let open = false, px = 0, py = 0; for (let i = 0; i <= 120; i++) { m.at(min + i / 120 * m.lap * 1440, u); const f = deep(u) > 0, s = this.screen(u[0] / K2, u[1] / K2, u[2] / K2); if (f === front) { if (!open) c.moveTo(i ? px : s[0], i ? py : s[1]); c.lineTo(s[0], s[1]); open = true; } else open = false; px = s[0]; py = s[1]; } c.stroke(); } };
    const rings = (front: boolean) => { const n = this.ringPole; if (b !== 'saturn' || !n) return; const a = Math.hypot(n[0], n[1]), X = [-n[1] / a, n[0] / a, 0], Y = [-n[2] * X[1], n[2] * X[0], n[0] * X[1] - n[1] * X[0]]; for (const [r0, r1, al] of [[74658, 91980, 0.35], [91980, 117580, 0.85], [122170, 136775, 0.6]]) { const rm = (r0 + r1) / 2; c.strokeStyle = ink.saturn; c.globalAlpha = al; c.lineWidth = Math.max(0.8, (r1 - r0) / K2 * z * 0.5); c.beginPath(); let open = false; for (let i = 0; i <= 90; i++) { const w = i * 4 * R; for (let k = 0; k < 3; k++) u[k] = rm * (Math.cos(w) * X[k] + Math.sin(w) * Y[k]); if ((deep(u) > 0) === front) { const s = this.screen(u[0] / K2, u[1] / K2, u[2] / K2); if (open) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); open = true; } else open = false; } c.stroke(); } c.globalAlpha = 1; };
    const dot = (front: boolean) => { for (const m of this.moons) { m.at(min, u); if (deep(u) > 0 !== front) continue; const s = this.screen(u[0] / K2, u[1] / K2, u[2] / K2); this.dot({ kind: 'moon', id: m.id }, s[0], s[1], ink.moon, 3.6); tops.push({ id: m.id, x: s[0], y: s[1] }); } };
    half(false); dot(false); rings(false); c.fillStyle = ink[b]; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); const a = Math.atan2(light[1], light[0]); c.fillStyle = 'rgba(0,0,0,.34)'; c.beginPath(); c.arc(x, y, r, a + Math.PI / 2, a - Math.PI / 2); c.fill(); rings(true); half(true); dot(true);
    this.boxes.push({ x: x - r, y: y - r, w: 2 * r, h: 2 * r }); for (const m of tops) this.label(this.s.name(m.id), m.x, m.y, { gap: 8, must: this.s.hover === `moon:${m.id}` }); this.label(this.s.name(b), x, y, { gap: r + 6, bold: true }); this.bar(K2);
  }
  /** How many of the crowd were known at the moment shown. */
  knownAt(ms: number) { const now = (tdb(ms) / 1440 - D1800) / HALF, out: Partial<Record<Layer, number>> = {}; for (const [k, c] of this.crowds) { let n = 0; for (let i = 0; i < c.n; i++) if (c.found[i] <= now) n++; out[k] = n; } return out; }
}
export { elOf };
