// The drawing of the solar system page: one canvas, no library. Draws only when something changes or the clock runs.
// Views: 'sun' (around the Sun, squeezed or true distances), 'earth' (Earth, Moon, L1 and L2, true scale) and close-ups of a planet or the Moon with real orbits.
import { AU, between, seek, type Elements, type Path, type Vec } from './path.mjs';
import { PLANETS, RADIUS, bodyAt, flying, isHost, known, legAt, onGround, orbitAt, orbitDay, pathOf, tdb, utc, whereIs, yearOf, type Center, type Host, type Mission, type Orbit, type World } from './data';
import { onOrbit } from './path.mjs';

export type View = 'sun' | 'earth' | Host;
export type Frame = 'stars' | 'sun' | 'moon';
export interface Pick { kind: 'craft' | 'body'; id: string }
export interface SceneState {
  view: View; squeezed: boolean; frame: Frame; sel: string[]; follow: boolean; /** the craft to follow */ lead?: string; t: number; hover: string | null; /** the film of the whole history: the camera widens as the probes get farther */ film?: boolean;
  /** names in the language of the page */
  name: (body: string) => string; au: string; toSun: string; day: (ms: number) => string;
}
interface Line { id: string; calc: boolean; t: Float64Array; p: Float32Array; a: number; b: number }
interface Hit { x: number; y: number; r: number; pick: Pick }
interface Box { x: number; y: number; w: number; h: number }

export const GAMMA = 0.32;
const DAY = 864e5, R = Math.PI / 180, SIZE: Record<string, number> = { sun: 9, mercury: 3.4, venus: 4.8, earth: 5.2, mars: 4.2, jupiter: 9, saturn: 7.4, uranus: 6, neptune: 6, pluto: 2.6, moon: 4 };
const RINGS = [0.5, 1, 2, 5, 10, 20, 50, 100, 200];
const INK = ['bg', 'grid', 'ink', 'muted', 'orbit', 'craft', 's0', 's1', 's2', 's3', 's4', 's5', 'sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'moon', 'small', 'star'] as const;

export class Scene {
  s: SceneState;
  onTime: (t: number, ended: boolean) => void = () => {};
  onPick: (p: Pick | null) => void = () => {};
  onHover: (id: string | null) => void = () => {};
  onFollowEnd: () => void = () => {};
  /** speed in ms of flight time per second; 0 = standing still */
  speed = 0; range: [number, number] = [0, 0]; live = false; still = false;
  private x: CanvasRenderingContext2D; private w = 0; private h = 0; private dpr = 1;
  private cam = { x: 0, y: 0, z: 100, yaw: -0.5, pitch: 0.95 }; private goal: { x: number; y: number; z: number; pitch: number; from: { x: number; y: number; z: number; pitch: number }; at: number } | null = null;
  private g = GAMMA; private gTo = GAMMA; private lines: Line[] = []; private built = ''; private ink: Record<string, string> = {};
  private hits: Hit[] = []; private boxes: Box[] = []; private dirty = true; private raf = 0; private last = 0; private told = 0; private fitted = false; private auto = true;
  private orbits = new Map<string, { at: number; p: Float64Array }>(); private gone = false; private ro: ResizeObserver; private mo: MutationObserver; private stars: number[] = [];
  /** corners covered by buttons: no names there */ taken: Box[] = [];
  private o: Vec = [0, 0, 0]; private q: [number, number] = [0, 0];

  constructor(private c: HTMLCanvasElement, private world: World, state: SceneState) {
    this.s = state; this.x = c.getContext('2d')!;
    if (!state.squeezed) this.g = this.gTo = 1;
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 170; i++) this.stars.push(rnd(), rnd(), rnd());
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(c);
    this.mo = new MutationObserver(() => { this.colours(); this.dirty = true; }); this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    this.colours(); this.resize(); this.pointers();
    this.raf = requestAnimationFrame(this.loop);
  }
  destroy() { this.gone = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.mo.disconnect(); this.off.forEach((f) => f()); }
  private colours() { const s = getComputedStyle(this.c); for (const k of INK) this.ink[k] = s.getPropertyValue(`--tj-${k}`).trim() || '#888'; }
  private resize() {
    const b = this.c.getBoundingClientRect(); if (!b.width || !b.height) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1); this.w = b.width; this.h = b.height;
    this.c.width = Math.round(b.width * this.dpr); this.c.height = Math.round(b.height * this.dpr); this.dirty = true;
    if (!this.fitted || this.auto) { this.fitted = true; this.fit(false); }
  }

  /* ---------- changes from outside ---------- */
  set(next: Partial<SceneState>, refit?: boolean) {
    const o = this.s, n = { ...o, ...next }; this.s = n; this.dirty = true;
    if (n.squeezed !== o.squeezed) { this.gTo = n.squeezed ? GAMMA : 1; if (this.still) this.g = this.gTo; refit = true; }
    if (n.view !== o.view || n.frame !== o.frame) { refit = true; if (n.view !== o.view) { this.built = ''; this.goal = null; this.fit(false); return; } }
    if (refit ?? n.sel.join() !== o.sel.join()) this.fit(true);
  }
  refresh() { this.built = ''; this.dirty = true; }
  private get center(): Center { return this.s.view === 'sun' || this.s.view === 'earth' ? this.s.view : 'sun'; }
  /** km around the Sun or the Earth -> units of the drawing */
  private unit(p: Vec, t: number, out: Vec) {
    if (this.s.view === 'sun') { const r = Math.hypot(p[0], p[1], p[2]) / AU, f = r > 1e-9 ? Math.pow(r, this.g - 1) / AU : 0; out[0] = p[0] * f; out[1] = p[1] * f; out[2] = p[2] * f; return out; }
    if (this.s.view === 'earth' && this.s.frame !== 'stars') {
      const b = bodyAt(this.world, this.s.frame === 'sun' ? 'sun' : 'moon', t, 'earth', this.o), a = Math.PI - Math.atan2(b[1], b[0]) - this.cam.yaw * (this.s.frame === 'sun' ? 1 : 1), c = Math.cos(a), s = Math.sin(a), x = p[0], y = p[1];
      out[0] = (x * c - y * s) / 1e5; out[1] = (x * s + y * c) / 1e5; out[2] = p[2] / 1e5; return out;
    }
    const k = this.s.view === 'earth' ? 1e5 : 1e4; out[0] = p[0] / k; out[1] = p[1] / k; out[2] = p[2] / k; return out;
  }
  private turn(x: number, y: number, z: number): [number, number] {
    const c = Math.cos(this.cam.yaw), s = Math.sin(this.cam.yaw); this.q[0] = x * c - y * s; this.q[1] = -((x * s + y * c) * Math.sin(this.cam.pitch) + z * Math.cos(this.cam.pitch)); return this.q;
  }
  private screen(x: number, y: number, z: number): [number, number] { const q = this.turn(x, y, z); q[0] = (q[0] - this.cam.x) * this.cam.z + this.w / 2; q[1] = (q[1] - this.cam.y) * this.cam.z + this.h / 2; return q; }

  /* ---------- camera ---------- */
  private to(x: number, y: number, z: number, smooth: boolean, pitch = this.goal?.pitch ?? this.cam.pitch) {
    if (!smooth || this.still) { Object.assign(this.cam, { x, y, z, pitch }); this.goal = null; } else this.goal = { x, y, z, pitch, from: { ...this.cam }, at: performance.now() };
    this.dirty = true;
  }
  /** Shows everything that matters in this view: the chosen flights, or all of them. */
  fit(smooth = true) {
    if (!this.w) return;
    this.auto = true;
    const box = [Infinity, Infinity, -Infinity, -Infinity], g = this.g; this.g = this.gTo;
    const add = (u: Vec, m = 0) => { const q = this.turn(u[0], u[1], u[2]); box[0] = Math.min(box[0], q[0] - m); box[1] = Math.min(box[1], q[1] - m); box[2] = Math.max(box[2], q[0] + m); box[3] = Math.max(box[3], q[1] + m); };
    const ball = (r: number) => { for (let i = 0; i < 24; i++) add([r * Math.cos(i * 15 * R), r * Math.sin(i * 15 * R), 0]); };
    const { view, sel, t } = this.s, min = tdb(t), u: Vec = [0, 0, 0];
    if (view === 'sun') {
      const sun = sel.map((id) => this.world.by.get(id)!).filter((m) => m && m.f.view !== 'earth');
      add([0, 0, 0]);
      let any = false;
      for (const m of sun) {
        const p = pathOf(this.world, m.id);
        if (p) { any = true; const stop = Math.max(min, tdb(Date.now())); for (let i = 0; i < p.t.length; i++) if (p.t[i] <= stop || m.legs.length) add(this.unit([p.p[3 * i], p.p[3 * i + 1], p.p[3 * i + 2]], p.t[i], u)); const w = whereIs(this.world, m, t); if (w?.center === 'sun') add(this.unit(w.pos, min, u)); }
        for (const l of m.legs) { any = true; for (let i = 0; i <= 20; i++) { const x = l[0] + (l[1] - l[0]) * i / 20; add(this.unit(legAt(l, x), x, u)); } }
      }
      if (any) { add(this.unit(bodyAt(this.world, 'earth', min, 'sun'), min, u)); ball(Math.pow(1.05, this.g)); }
      else if (!this.s.squeezed) ball(Math.pow(5.6, this.g));
      else { ball(Math.pow(31, this.g)); for (const m of this.world.missions) if (flying(m, t) && m.f.view === 'sun') { const w = whereIs(this.world, m, t); if (w?.center === 'sun') add(this.unit(w.pos, min, u)); } }
    } else if (view === 'earth') {
      const list = sel.map((id) => this.world.by.get(id)!).filter((m) => m && (m.f.view === 'earth' || m.dest === 'moon'));
      if (!list.length || list.some((m) => !m.f.view)) ball(4.3);
      let long = !list.length;
      this.build();
      for (const l of this.lines) for (let i = 0, n = l.t.length - 1; i <= n; i = i < n ? Math.min(n, i + 3) : n + 1) add([l.p[3 * i], l.p[3 * i + 1], l.p[3 * i + 2]]);
      if (list.some((m) => m.dest === 'moon')) add(this.unit(bodyAt(this.world, 'moon', min, 'earth'), min, u));
      if (list.length) add([0, 0, 0], 0.2);
      for (const m of list) if (['space', 'sun'].includes(m.dest) && m.end - m.launch > 200 * DAY) long = true;
      if (long) { for (const m of this.world.missions) if (!list.length && m.f.view === 'earth' && flying(m, t)) { const w = whereIs(this.world, m, t); if (w?.center === 'earth') add(this.unit(w.pos, min, u)); } for (const x of [-15.6, 15.6]) { const c = Math.cos(-this.cam.yaw), s = Math.sin(-this.cam.yaw); if (this.s.frame === 'sun') add([x * c, x * s, 0]); } }
    } else {
      const k = 1e4, r = RADIUS[view] / k; ball(r * 1.6);
      const all = this.closeup().orbits.map((x) => x.orbit[1] * (1 + x.orbit[2]) / k).sort((a, b) => a - b);
      if (all.length) ball(Math.min(all[all.length - 1], Math.max(all[Math.floor(all.length * 0.6)] * 1.15, r * 5)));
    }
    this.g = g;
    const bw = Math.max(1e-6, box[2] - box[0]), bh = Math.max(1e-6, box[3] - box[1]), [l, rt, tp, bt] = this.w < 560 ? [22, 60, view === 'sun' ? 52 : 24, 40] : [46, 70, view === 'sun' ? 40 : 34, 40];   // buttons lie at the top and on the right
    const z = Math.min((this.w - l - rt) / bw, (this.h - tp - bt) / bh);
    this.to((box[0] + box[2]) / 2 + (rt - l) / 2 / z, (box[1] + box[3]) / 2 + (bt - tp) / 2 / z, z, smooth);
  }
  get angle() { return this.cam.pitch; }
  zoom(f: number, px = this.w / 2, py = this.h / 2, smooth = false) {
    const c = this.goal && smooth ? this.goal : this.cam, z = Math.max(this.s.view === 'sun' ? 3 : 1e-3, Math.min(this.s.view === 'sun' ? 3e7 : 3e5, c.z * f));
    const k = 1 / c.z - 1 / z; this.auto = false;
    if (this.s.follow) { px = this.w / 2; py = this.h / 2; }
    this.to(c.x + (px - this.w / 2) * k, c.y + (py - this.h / 2) * k, z, smooth);
  }
  pan(dx: number, dy: number) { this.auto = false; this.goal = null; if (this.s.follow) { this.s = { ...this.s, follow: false }; this.onFollowEnd(); } this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; this.dirty = true; }
  /** Turns and tilts around the middle of the picture. */
  rotate(yaw: number, pitch: number) {
    const c = this.cam, sp = Math.max(0.12, Math.sin(c.pitch)), y0 = -c.y / sp, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), X = c.x * cs + y0 * sn, Y = -c.x * sn + y0 * cs;
    c.yaw += yaw; c.pitch = Math.max(0.12, Math.min(Math.PI / 2, c.pitch + pitch)); this.goal = null; this.auto = false;
    const q = this.turn(X, Y, 0); c.x = q[0]; c.y = q[1]; if (this.s.view === 'earth') this.built = ''; this.dirty = true;
  }
  tilt() { const p = this.cam.pitch > 1.3 ? 0.6 : Math.PI / 2; const sp = Math.max(0.12, Math.sin(this.cam.pitch)); this.to(this.cam.x, this.cam.y * Math.sin(p) / sp, this.cam.z, true, p); }

  /* ---------- pointer ---------- */
  private off: (() => void)[] = [];
  private pointers() {
    const c = this.c, pts = new Map<number, { x: number; y: number }>(); let moved = 0, start = 0, right = false;
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { c.addEventListener(k, f, o); this.off.push(() => c.removeEventListener(k, f, o)); };
    const at = (e: MouseEvent) => { const b = c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    on('pointerdown', (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); if (pts.size === 1) { moved = 0; start = performance.now(); right = e.button === 2 || e.shiftKey; } });
    on('pointermove', (e) => {
      const p = pts.get(e.pointerId), n = at(e);
      if (!p) { if (e.pointerType === 'mouse') this.hover(n.x, n.y); return; }
      if (pts.size === 1) { const dx = n.x - p.x, dy = n.y - p.y; moved += Math.hypot(dx, dy); if (moved > 4) { if (right) this.rotate(dx * 0.006, dy * 0.005); else this.pan(dx, dy); } } else {
        const o = [...pts.entries()].find(([id]) => id !== e.pointerId)![1], d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(n.x - o.x, n.y - o.y), a = Math.atan2(n.y - o.y, n.x - o.x) - Math.atan2(p.y - o.y, p.x - o.x);
        moved += 9; if (d0 > 10) this.zoom(d1 / d0, (n.x + o.x) / 2, (n.y + o.y) / 2);
        if (!this.s.follow) { this.cam.x -= (n.x - p.x) / 2 / this.cam.z; this.cam.y -= (n.y - p.y) / 2 / this.cam.z; }
        if (Math.abs(a) < 0.5) this.rotate(-a, 0);
      }
      pts.set(e.pointerId, n);
    });
    const up = (e: PointerEvent) => { const one = pts.size === 1; pts.delete(e.pointerId); if (one && moved <= 6 && performance.now() - start < 700 && e.type === 'pointerup') { const n = at(e); this.onPick(this.near(n.x, n.y, e.pointerType === 'mouse' ? 14 : 24)); } };
    on('pointerup', up); on('pointercancel', up); on('pointerleave', () => { if (!pts.size) this.hover(-99, -99); }); on('contextmenu', (e) => e.preventDefault());
    // the page itself must still scroll with the wheel: the map takes it only with ctrl/cmd (also a trackpad pinch), after a click, or in full screen
    on('wheel', (e) => { if (!(e.ctrlKey || e.metaKey || document.fullscreenElement || document.activeElement === c)) return; e.preventDefault(); const n = at(e); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016) * (e.deltaMode ? 16 : 1)), n.x, n.y); }, { passive: false });
    on('dblclick', (e) => { const n = at(e); this.zoom(2, n.x, n.y, true); });
  }
  private near(x: number, y: number, reach: number): Pick | null { let best: Pick | null = null, d = Infinity; for (const h of this.hits) { const q = Math.hypot(h.x - x, h.y - y) - h.r; if (q < reach && q < d) { d = q; best = h.pick; } } return best; }
  private hover(x: number, y: number) { const p = this.near(x, y, 10), id = p ? `${p.kind}:${p.id}` : null; this.c.style.cursor = p ? 'pointer' : ''; if (id !== this.s.hover) { this.s = { ...this.s, hover: id }; this.dirty = true; this.onHover(id); } }

  /* ---------- clock ---------- */
  private loop = (now: number) => {
    if (this.gone) return;
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0); this.last = now;
    if (this.speed) {
      let t = this.s.t + this.speed * dt, ended = false;
      if (this.speed > 0 && t >= this.range[1]) { t = this.range[1]; ended = true; } else if (this.speed < 0 && t <= this.range[0]) { t = this.range[0]; ended = true; }
      this.s = { ...this.s, t }; if (ended) this.speed = 0;
      if (ended || now - this.told > 90) { this.told = now; this.onTime(t, ended); }
      this.dirty = true;
    } else if (this.live && now - this.told > 1000) { this.told = now; this.s = { ...this.s, t: Date.now() }; this.onTime(this.s.t, false); this.dirty = true; }
    if (this.g !== this.gTo) { const d = this.gTo - this.g; this.g = Math.abs(d) < 0.004 ? this.gTo : this.g + d * Math.min(1, dt * 7); this.dirty = true; this.built = ''; }
    if (this.goal) {
      const k = Math.min(1, (now - this.goal.at) / 620), e = k < 0.5 ? 4 * k ** 3 : 1 - Math.pow(-2 * k + 2, 3) / 2, f = this.goal.from;
      this.cam.z = f.z * Math.pow(this.goal.z / f.z, e); const m = Math.abs(this.goal.z - f.z) < f.z * 1e-3 ? e : (1 / f.z - 1 / this.cam.z) / (1 / f.z - 1 / this.goal.z);
      this.cam.x = f.x + (this.goal.x - f.x) * m; this.cam.y = f.y + (this.goal.y - f.y) * m; this.cam.pitch = f.pitch + (this.goal.pitch - f.pitch) * e;
      if (k >= 1) this.goal = null; this.dirty = true;
    }
    if (this.s.film && this.auto && this.s.view === 'sun' && this.w) {
      let r = 1.35; const t = this.s.t; for (const m of this.moving(t)) { const w = m.f.view === 'sun' || m.legs.length ? whereIs(this.world, m, t) : null; if (w?.center === 'sun') r = Math.max(r, Math.hypot(w.pos[0], w.pos[1], w.pos[2]) / AU * 1.15); }
      const z = (Math.min(this.w, this.h * 1.2) / 2 - 24) / Math.pow(r, this.g), k = Math.min(1, dt * 1.6); if (Math.abs(z / this.cam.z - 1) > 1e-3 || Math.hypot(this.cam.x, this.cam.y) * this.cam.z > 1) { this.goal = null; this.cam.z *= Math.pow(z / this.cam.z, k); this.cam.x *= 1 - k; this.cam.y *= 1 - k; this.dirty = true; }
    }
    if (this.dirty && this.w) { this.dirty = false; this.draw(); }
    this.raf = requestAnimationFrame(this.loop);
  };

  /* ---------- paths of the chosen flights ---------- */
  private build() {
    const { view, sel, frame, t } = this.s, min = tdb(t), part = view === 'earth' ? Math.round(min / 1440 / 15) : 0;
    const key = [view, frame, view === 'sun' ? this.g : this.cam.yaw.toFixed(3), sel.map((id) => id + (this.world.fine.has(id) ? '+' : '')).join(), part].join('|');
    if (key === this.built) return; this.built = key; this.lines = [];
    if (view !== 'sun' && view !== 'earth') return;
    const u: Vec = [0, 0, 0], o: Vec = [0, 0, 0];
    for (const id of sel) {
      const m = this.world.by.get(id); if (!m) continue;
      const p = pathOf(this.world, id);
      if (p && m.f.view === view) {
        let i0 = 0, i1 = p.t.length - 1, a = p.t[0], b = p.t[i1];
        if (view === 'earth' && b - a > 500 * 1440) { a = Math.max(a, min - 200 * 1440); b = Math.min(b, min + 200 * 1440); if (b <= a) continue; i0 = seek(p.t, a); i1 = Math.min(p.t.length - 1, seek(p.t, b) + 1); }
        const ts: number[] = [], ps: number[] = [], put = (i: number, x: number) => { between(p, i, i + 1, x, o); this.unit(o, x, u); ts.push(x); ps.push(u[0], u[1], u[2]); };
        for (let i = i0; i < i1; i++) { const t0 = Math.max(a, p.t[i]), t1 = Math.min(b, p.t[i + 1]); if (t1 <= t0) continue; const n = Math.min(160, this.parts(p, i, view === 'earth' && frame !== 'stars' ? (t1 - t0) / (frame === 'moon' ? 500 : 2500) : 1)); for (let k = 0; k < n; k++) put(i, t0 + (t1 - t0) * k / n); if (i === i1 - 1) put(i, t1); }
        this.lines.push({ id, calc: false, t: Float64Array.from(ts), p: Float32Array.from(ps), a, b });
      }
      if (view === 'sun') for (const l of m.legs) {
        const n = 120, ts = new Float64Array(n + 1), ps = new Float32Array(3 * n + 3);
        for (let i = 0; i <= n; i++) { ts[i] = l[0] + (l[1] - l[0]) * i / n; this.unit(legAt(l, ts[i], o), ts[i], u); ps.set(u, 3 * i); }
        this.lines.push({ id, calc: true, t: ts, p: ps, a: l[0], b: l[1] });
      }
    }
  }
  /** Into how many straight pieces one curve between two points has to be cut to look round. */
  private parts(p: Path, i: number, least: number) {
    const a = 3 * i, b = a + 3, P = p.p, V = p.v, ang = (x: Float64Array) => { const l = Math.hypot(x[a], x[a + 1], x[a + 2]) * Math.hypot(x[b], x[b + 1], x[b + 2]); return l ? Math.acos(Math.max(-1, Math.min(1, (x[a] * x[b] + x[a + 1] * x[b + 1] + x[a + 2] * x[b + 2]) / l))) : 0; };
    const r0 = Math.hypot(P[a], P[a + 1], P[a + 2]), r1 = Math.hypot(P[b], P[b + 1], P[b + 2]);
    return Math.max(1, Math.ceil(Math.max(ang(V) / (3.5 * R), ang(P) / (3 * R), Math.abs(Math.log(r1 / r0)) / 0.06, least)));
  }
  /** Crafts at a planet or the Moon: with a known orbit, on the ground, in an unpublished orbit. */
  closeup(): { orbits: { m: Mission; orbit: Orbit }[]; ground: Mission[]; blind: Mission[] } {
    const { view, t } = this.s, out = { orbits: [] as { m: Mission; orbit: Orbit }[], ground: [] as Mission[], blind: [] as Mission[] };
    if (!isHost(view)) return out;
    return atBody(this.world, view, t);
  }

  /* ---------- drawing ---------- */
  private label(text: string, x: number, y: number, o: { color?: string; bold?: boolean; size?: number; gap?: number; must?: boolean; pill?: string } = {}) {
    const c = this.x, size = o.size ?? 12; c.font = `${o.bold ? 600 : 500} ${size}px Geist, system-ui, sans-serif`;
    const w = c.measureText(text).width + (o.pill ? c.measureText(o.pill).width + 16 : 0), gap = o.gap ?? 8;
    const at = [[x + gap, y - size / 2], [x - gap - w, y - size / 2], [x - w / 2, y - gap - size], [x - w / 2, y + gap], [x + gap * 0.7, y - gap * 0.7 - size], [x + gap * 0.7, y + gap * 0.7], [x - gap * 0.7 - w, y - gap * 0.7 - size], [x - gap * 0.7 - w, y + gap * 0.7], [x - w / 2, y - gap - 2.1 * size], [x - w / 2, y + gap + 1.1 * size]];
    for (let i = 0; i < at.length; i++) {
      const [bx, by] = at[i];
      const b = { x: bx - 2, y: by - 1, w: w + 4, h: size + 2 };
      if (b.x < 2 || b.x + b.w > this.w - 2 || b.y < 2 || b.y + b.h > this.h - 2) continue;
      if (this.boxes.some((k) => b.x < k.x + k.w && b.x + b.w > k.x && b.y < k.y + k.h && b.y + b.h > k.y)) continue;
      if (i > 7) { c.strokeStyle = this.ink.muted; c.lineWidth = 1; c.beginPath(); c.moveTo(x, i === 8 ? y - gap + 3 : y + gap - 3); c.lineTo(x, i === 8 ? by + size : by); c.stroke(); }
      this.boxes.push(b); c.textBaseline = 'top'; c.textAlign = 'left'; c.lineJoin = 'round'; c.strokeStyle = this.ink.bg; c.lineWidth = 3.5; c.strokeText(text, bx, by); c.fillStyle = o.color ?? this.ink.ink; c.fillText(text, bx, by);
      if (o.pill) { const pw = c.measureText(o.pill).width + 10, px = bx + w - pw; c.fillStyle = this.ink.craft; c.beginPath(); c.roundRect(px, by - 2, pw, size + 4, 8); c.fill(); c.fillStyle = this.ink.bg; c.fillText(o.pill, px + 5, by + 0.5); }
      return;
    }
    if (o.must) { this.boxes.push({ x: x + gap, y: y - size / 2, w, h: size }); c.textBaseline = 'top'; c.strokeStyle = this.ink.bg; c.lineWidth = 3.5; c.strokeText(text, Math.min(x + gap, this.w - w - 4), y - size / 2); c.fillStyle = o.color ?? this.ink.ink; c.fillText(text, Math.min(x + gap, this.w - w - 4), y - size / 2); }
  }
  private ball(k: string, x: number, y: number, r: number, sun?: [number, number]) {
    const c = this.x; c.fillStyle = this.ink[k] ?? this.ink.small; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    if (k === 'saturn') { c.strokeStyle = this.ink.saturn; c.lineWidth = Math.max(1.2, r * 0.28); c.beginPath(); c.ellipse(x, y, r * 1.95, r * Math.max(0.25, 0.75 * Math.sin(this.cam.pitch)), -0.15, 0, 7); c.stroke(); }
    if (sun && r > 2) { const a = Math.atan2(sun[1], sun[0]); c.fillStyle = 'rgba(0,0,0,.34)'; c.beginPath(); c.arc(x, y, r, a + Math.PI / 2, a - Math.PI / 2); c.fill(); }
  }
  private stroke(l: Line, from: number, to: number) {
    const c = this.x, n = l.t.length; let i = from <= l.t[0] ? 0 : seek(l.t, from); const e = to >= l.t[n - 1] ? n - 1 : seek(l.t, to);
    if (to <= from || to < l.t[0] || from > l.t[n - 1]) return;
    c.beginPath(); let first = true;
    const mix = (x: number) => { const j = Math.min(n - 2, seek(l.t, x)), f = (x - l.t[j]) / (l.t[j + 1] - l.t[j] || 1); return this.screen(l.p[3 * j] + (l.p[3 * j + 3] - l.p[3 * j]) * f, l.p[3 * j + 1] + (l.p[3 * j + 4] - l.p[3 * j + 1]) * f, l.p[3 * j + 2] + (l.p[3 * j + 5] - l.p[3 * j + 2]) * f); };
    if (from > l.t[0]) { const q = mix(from); c.moveTo(q[0], q[1]); first = false; i++; }
    for (; i <= e; i++) { const q = this.screen(l.p[3 * i], l.p[3 * i + 1], l.p[3 * i + 2]); if (first) { c.moveTo(q[0], q[1]); first = false; } else c.lineTo(q[0], q[1]); }
    if (to < l.t[n - 1]) { const q = mix(to); c.lineTo(q[0], q[1]); }
    c.stroke();
  }
  private draw() {
    const c = this.x, ink = this.ink, { view } = this.s;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.fillStyle = ink.bg; c.fillRect(0, 0, this.w, this.h); this.hits = []; this.boxes = this.taken.slice();
    if (ink.star !== 'none') { c.fillStyle = ink.star; for (let i = 0; i < this.stars.length; i += 3) { c.globalAlpha = 0.15 + this.stars[i + 2] * 0.5; const r = this.stars[i + 2] > 0.85 ? 1.5 : 1; c.fillRect(this.stars[i] * this.w, this.stars[i + 1] * this.h, r, r); } c.globalAlpha = 1; } else {
      c.strokeStyle = ink.grid; c.lineWidth = 1; c.beginPath(); for (let x = 0.5; x < this.w; x += 16) { c.moveTo(x, 0); c.lineTo(x, this.h); } for (let y = 0.5; y < this.h; y += 16) { c.moveTo(0, y); c.lineTo(this.w, y); } c.stroke();
    }
    if (view === 'sun' || view === 'earth') { this.build(); this.followCam(); if (view === 'sun') this.drawSun(); else this.drawEarth(); } else this.drawHost(view);
  }
  private followCam() {
    if (!this.s.follow) return;
    const m = this.world.by.get(this.s.lead ?? ''); if (!m) return;
    const w = whereIs(this.world, m, this.s.t), v = this.s.view as Center;
    if (!w || w.center !== v) return;
    const u = this.unit(w.pos, tdb(this.s.t), [0, 0, 0]), q = this.turn(u[0], u[1], u[2]);
    if (this.goal) { this.goal.x = q[0]; this.goal.y = q[1]; } else { this.cam.x = q[0]; this.cam.y = q[1]; }
  }
  private paths() {
    const c = this.x, min = tdb(this.s.t), now = tdb(Date.now());
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const l of this.lines) {
      c.strokeStyle = this.ink[`s${this.s.sel.indexOf(l.id)}`];
      if (l.calc) { c.lineWidth = 2; c.setLineDash([2, 6]); c.globalAlpha = 1; this.stroke(l, l.a, min); c.globalAlpha = 0.45; this.stroke(l, Math.max(min, l.a), l.b); } else {
        c.lineWidth = 2.2; c.globalAlpha = 1; c.setLineDash([]); this.stroke(l, l.a, Math.min(min, now)); c.setLineDash([8, 5]); this.stroke(l, Math.max(l.a, now), min);
        c.globalAlpha = 0.42; c.setLineDash([]); c.lineWidth = 1.8; this.stroke(l, Math.max(l.a, min), now); c.setLineDash([6, 6]); this.stroke(l, Math.max(l.a, min, now), l.b);
      }
      c.globalAlpha = 1; c.setLineDash([]);
    }
  }
  private craft(m: Mission, x: number, y: number, calc: boolean) {
    const c = this.x, k = this.s.sel.indexOf(m.id), on = k >= 0, hot = this.s.hover === `craft:${m.id}`, col = on ? this.ink[`s${k}`] : this.ink.craft, r = on ? 5.5 : hot ? 4.5 : 3;
    if (on) { c.strokeStyle = col; c.globalAlpha = 0.4; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 11, 0, 7); c.stroke(); c.globalAlpha = 1; }
    c.fillStyle = this.ink.bg; c.beginPath(); c.arc(x, y, r + 1.8, 0, 7); c.fill();
    c.beginPath(); c.arc(x, y, r, 0, 7); if (calc) { c.strokeStyle = col; c.lineWidth = 1.8; c.stroke(); } else { c.fillStyle = col; c.fill(); }
    this.hits.push({ x, y, r, pick: { kind: 'craft', id: m.id } });
  }
  private ring(r: number, label: string) {
    const c = this.x, o = this.screen(0, 0, 0), ox = o[0], oy = o[1], R0 = r * this.cam.z, sp = Math.sin(this.cam.pitch); if (R0 > 2e4) return;
    c.strokeStyle = this.ink.grid; c.lineWidth = 1; c.setLineDash([1, 5]); c.lineCap = 'round'; c.strokeStyle = this.ink.orbit; c.beginPath(); c.ellipse(ox, oy, R0, R0 * sp, 0, 0, 7); c.stroke(); c.setLineDash([]);
    c.font = '500 11px Geist, system-ui, sans-serif'; const w = c.measureText(label).width;
    for (const a of [250, 290, 110, 70, 200, 340]) { const x = ox + R0 * Math.cos(a * R), y = oy + R0 * sp * Math.sin(a * R), b = { x: x - w / 2 - 3, y: y - 7, w: w + 6, h: 14 }; if (b.x < 4 || b.y < 4 || b.x + b.w > this.w - 4 || b.y + b.h > this.h - 4 || this.boxes.some((k) => b.x < k.x + k.w && b.x + b.w > k.x && b.y < k.y + k.h && b.y + b.h > k.y)) continue; this.boxes.push(b); c.fillStyle = this.ink.bg; c.fillRect(b.x, b.y, b.w, b.h); c.fillStyle = this.ink.muted; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText(label, x, y + 0.5); c.textAlign = 'left'; return; }
  }
  private drawSun() {
    const c = this.x, w = this.world, { t, sel, hover } = this.s, min = tdb(t), u: Vec = [0, 0, 0], ink = this.ink, z = this.cam.z;
    const origin = this.screen(0, 0, 0), sx = origin[0], sy = origin[1], chosen = sel.map((id) => w.by.get(id)!).filter(Boolean);
    // orbits of the planets, one lap around this moment
    for (const k of PLANETS) {
      const year = yearOf(k); let o = this.orbits.get(k);
      const step = year > 3e4 ? 0 : Math.round(min / 1440 / (year / 2));
      if (!o && year > 3e4) { o = { at: 0, p: this.ellipse(k) }; this.orbits.set(k, o); }
      if (!o || o.at !== step) { const n = 180, p = new Float64Array(3 * n + 3), mid = step * year / 2 * 1440, lo = tdb(w.from) + 1440, hi = tdb(w.to) - 1440; for (let i = 0; i <= n; i++) { const x = Math.max(lo, Math.min(hi, mid + (i / n - 0.5) * year * 1440)); p.set(bodyAt(w, k, x, 'sun'), 3 * i); } o = { at: step, p }; this.orbits.set(k, o); }
      c.strokeStyle = ink.orbit; c.lineWidth = 1; c.beginPath(); let started = false, lx = 0, ly = 0, lz = 0;
      for (let i = 0; i < o.p.length; i += 3) { if (started && o.p[i] === lx && o.p[i + 1] === ly && o.p[i + 2] === lz) continue; lx = o.p[i]; ly = o.p[i + 1]; lz = o.p[i + 2]; this.unit([lx, ly, lz], 0, u); const q = this.screen(u[0], u[1], u[2]); if (started) c.lineTo(q[0], q[1]); else { c.moveTo(q[0], q[1]); started = true; } }
      c.stroke();
    }
    // small bodies the chosen flights visit
    const small = new Set<string>(); for (const m of chosen) { for (const x of m.moments) if (x.body && w.small[x.body]) small.add(x.body); }
    for (const k of small) { const el = w.small[k].el as Elements; c.strokeStyle = ink.small; c.globalAlpha = 0.45; c.lineWidth = 1; c.setLineDash([1, 4]); c.beginPath(); for (let i = 0; i <= 120; i++) { this.unit(onOrbit(el, i * 3 * R, u), 0, u); const q = this.screen(u[0], u[1], u[2]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); } c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    // the Sun
    const glow = c.createRadialGradient(sx, sy, 2, sx, sy, 34); glow.addColorStop(0, ink.sun); glow.addColorStop(0.3, `${ink.sun}55`); glow.addColorStop(1, `${ink.sun}00`); c.fillStyle = glow; c.beginPath(); c.arc(sx, sy, 34, 0, 7); c.fill();
    const rs = this.s.squeezed ? SIZE.sun : Math.max(SIZE.sun, RADIUS.sun / AU * z); this.ball('sun', sx, sy, rs); this.boxes.push({ x: sx - 10, y: sy - 10, w: 20, h: 20 }); this.hits.push({ x: sx, y: sy, r: rs, pick: { kind: 'body', id: 'sun' } });
    this.paths();
    // every other flight under way: a short trail and a dot
    const now = this.moving(t), dots: { m: Mission; x: number; y: number; calc: boolean }[] = [], at = new Map<string, number>();
    for (const m of now) {
      const p = whereIs(w, m, t);
      if (!p || (p.center === 'earth' && p.how !== 'body')) { if (p) at.set('earth', (at.get('earth') ?? 0) + 1); continue; }
      if (p.how === 'body') { const b = p.body === 'moon' ? 'earth' : p.body!; at.set(b, (at.get(b) ?? 0) + 1); if (w.small[b]) { this.unit(p.pos, min, u); const q = this.screen(u[0], u[1], u[2]); dots.push({ m, x: q[0], y: q[1], calc: false }); } continue; }
      this.unit(p.pos, min, u); const q = this.screen(u[0], u[1], u[2]), x = q[0], y = q[1]; dots.push({ m, x, y, calc: p.how === 'calc' });
      const path = sel.includes(m.id) ? null : pathOf(w, m.id);
      if (path && p.how === 'path') { c.strokeStyle = ink.craft; c.lineWidth = 1.3; const from = Math.max(path.t[0], min - Math.min(300, 95 * Math.pow(Math.hypot(p.pos[0], p.pos[1], p.pos[2]) / AU, 1.5)) * 1440), o: Vec = [0, 0, 0]; let lx = 0, ly = 0, first = true;
        const put = (j: number, x1: number) => { between(path, j, j + 1, x1, o); this.unit(o, x1, u); const r = this.screen(u[0], u[1], u[2]); if (!first) { c.globalAlpha = 0.04 + 0.42 * (x1 - from) / (min - from || 1); c.beginPath(); c.moveTo(lx, ly); c.lineTo(r[0], r[1]); c.stroke(); } first = false; lx = r[0]; ly = r[1]; };
        for (let j = seek(path.t, from); j < path.t.length - 1 && path.t[j] < min; j++) { const a = Math.max(from, path.t[j]), b = Math.min(min, path.t[j + 1]), n = Math.min(60, Math.max(2, Math.ceil(this.parts(path, j, 1) / 2))); for (let i = 0; i < n; i++) put(j, a + (b - a) * i / n); if (b === min) put(j, min); }
        c.globalAlpha = 1; }
    }
    // planets
    const bodies: { k: string; x: number; y: number; r: number }[] = [];
    for (const k of [...PLANETS, ...small]) { if (!known(w, k)) continue; this.unit(bodyAt(w, k, min, 'sun'), min, u); const q = this.screen(u[0], u[1], u[2]), x = q[0], y = q[1]; if (x < -40 || y < -40 || x > this.w + 40 || y > this.h + 40) continue; const r = w.small[k] ? 2.6 : Math.max(SIZE[k] * (this.w < 560 ? 0.85 : 1), this.s.squeezed ? 0 : RADIUS[k] / AU * z); this.ball(k, x, y, r, w.small[k] ? undefined : [sx - x, sy - y]); bodies.push({ k, x, y, r }); this.boxes.push({ x: x - r, y: y - r, w: 2 * r, h: 2 * r }); this.hits.push({ x, y, r, pick: { kind: 'body', id: k } }); }
    dots.sort((a, b) => Number(sel.includes(a.m.id)) - Number(sel.includes(b.m.id)));
    for (const d of dots) { if (d.x > -20 && d.y > -20 && d.x < this.w + 20 && d.y < this.h + 20) { this.craft(d.m, d.x, d.y, d.calc); this.boxes.push({ x: d.x - 4, y: d.y - 4, w: 8, h: 8 }); } }
    for (const d of dots) if (sel.includes(d.m.id) || hover === `craft:${d.m.id}`) this.label(d.m.name, d.x, d.y, { bold: true, size: 13, gap: 13, must: true });
    for (const b of bodies) { const n = at.get(b.k) ?? 0, main = b.k !== 'pluto' || this.w > 560 || z > 120; if (main) this.label(this.s.name(b.k), b.x, b.y, { gap: b.r + (b.k === 'saturn' ? 9 : 5), color: ink.ink, bold: !!n, pill: n > 0 && !w.small[b.k] ? String(n) : undefined, must: hover === `body:${b.k}` }); }
    for (const r of RINGS) { const R0 = Math.pow(r, this.g) * z; if (R0 > 46 && R0 < Math.max(this.w, this.h) * 4) this.ring(Math.pow(r, this.g), `${r.toLocaleString(document.documentElement.lang || 'en')} ${this.s.au}`); }
    if (!sel.length || this.w > 700) for (const d of dots) if (!sel.includes(d.m.id) && hover !== `craft:${d.m.id}`) this.label(d.m.name.replace(/ \(.*/, '').replace('Nancy Grace ', ''), d.x, d.y, { size: 11, gap: 7, color: ink.muted });
  }
  /** The whole orbit of a planet whose year is longer than the data: the ellipse around the Sun through three known places. */
  private ellipse(k: string) {
    const w = this.world, [a, b, c] = [0.02, 0.5, 0.98].map((f) => [...bodyAt(w, k, tdb(w.from + (w.to - w.from) * f), 'sun')]), len = (v: Vec) => Math.hypot(v[0], v[1], v[2]), dot = (u: Vec, v: Vec) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const X = a.map((v) => v / len(a)), q = dot(c, X), y = c.map((v, i) => v - q * X[i]), Y = y.map((v) => v / len(y));
    // r = p - g * x - h * y holds for every point of an orbit with the Sun in the focus
    const row = (v: Vec) => [1, -dot(v, X), -dot(v, Y), len(v)], m = [row(a), row(b), row(c)];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== j) { const f = m[j][i] / m[i][i]; for (let n = 0; n < 4; n++) m[j][n] -= f * m[i][n]; }
    const [P, g, h] = m.map((v, i) => v[3] / v[i]), out = new Float64Array(3 * 181);
    for (let i = 0; i <= 180; i++) { const t = i * 2 * R, d = P / (1 + g * Math.cos(t) + h * Math.sin(t)); for (let n = 0; n < 3; n++) out[3 * i + n] = d * (Math.cos(t) * X[n] + Math.sin(t) * Y[n]); }
    return out;
  }
  private cache: { day: number; list: Mission[] } = { day: -1, list: [] };
  private moving(t: number) { const day = Math.floor(t / 36e5) + this.s.sel.join().length / 1e3; if (this.cache.day !== day) this.cache = { day, list: this.world.missions.filter((m) => flying(m, t) || (this.s.sel.includes(m.id) && m.result !== 'fail' && m.result !== 'stuck')) }; return this.cache.list; }
  private drawEarth() {
    const c = this.x, w = this.world, { t, sel, hover, frame } = this.s, min = tdb(t), u: Vec = [0, 0, 0], ink = this.ink, z = this.cam.z;
    const e = this.screen(0, 0, 0), ex = e[0], ey = e[1], sunP = bodyAt(w, 'sun', min, 'earth'), su = this.unit(sunP, min, [0, 0, 0]), d = Math.hypot(su[0], su[1], su[2]), L = d * 0.010037;
    // direction of the Sun and the points L1 and L2
    const dir = [su[0] / d, su[1] / d, su[2] / d], far = this.screen(dir[0] * 40, dir[1] * 40, dir[2] * 40), fx = far[0], fy = far[1];
    c.strokeStyle = ink.sun; c.globalAlpha = 0.5; c.lineWidth = 1; c.setLineDash([4, 5]); c.beginPath(); c.moveTo(ex, ey); c.lineTo(fx, fy); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    // orbit of the Moon over the 28 days around this moment
    c.strokeStyle = ink.orbit; c.lineWidth = 1.2; c.beginPath(); const half = frame === 'sun' ? 14.77 : 13.66; for (let i = 0; i <= 100; i++) { const x = min + (i / 50 - 1) * half * 1440; this.unit(bodyAt(w, 'moon', x, 'earth'), x, u); const q = this.screen(u[0], u[1], u[2]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); } c.stroke();
    this.paths();
    const sun2: [number, number] = [fx - ex, fy - ey], re = Math.max(5, RADIUS.earth / 1e5 * z); this.ball('earth', ex, ey, re, sun2); this.boxes.push({ x: ex - re, y: ey - re, w: 2 * re, h: 2 * re }); this.hits.push({ x: ex, y: ey, r: re, pick: { kind: 'body', id: 'earth' } });
    this.unit(bodyAt(w, 'moon', min, 'earth'), min, u); const mq = this.screen(u[0], u[1], u[2]), mx = mq[0], my = mq[1], rm = Math.max(3.6, RADIUS.moon / 1e5 * z); this.ball('moon', mx, my, rm, sun2); this.boxes.push({ x: mx - rm, y: my - rm, w: 2 * rm, h: 2 * rm }); this.hits.push({ x: mx, y: my, r: rm, pick: { kind: 'body', id: 'moon' } });
    const dots: { m: Mission; x: number; y: number }[] = []; let n = 0;
    for (const m of this.moving(t)) { const p = whereIs(w, m, t); if (p?.center !== 'earth') continue; if (p.how === 'body') { n++; continue; } this.unit(p.pos, min, u); const q = this.screen(u[0], u[1], u[2]); dots.push({ m, x: q[0], y: q[1] }); }
    dots.sort((a, b) => Number(sel.includes(a.m.id)) - Number(sel.includes(b.m.id)));
    for (const x of dots) { this.craft(x.m, x.x, x.y, false); this.boxes.push({ x: x.x - 4, y: x.y - 4, w: 8, h: 8 }); }
    for (const x of dots) if (sel.includes(x.m.id) || hover === `craft:${x.m.id}`) this.label(x.m.name, x.x, x.y, { bold: true, size: 13, gap: 13, must: true });
    this.label(this.s.name('earth'), ex, ey, { gap: re + 6, bold: true }); this.label(this.s.name('moon'), mx, my, { gap: rm + 6, bold: n > 0, pill: n ? String(n) : undefined, must: hover === 'body:moon' });
    if (L * z > 60) for (const [k, s] of [['L1', 1], ['L2', -1]] as const) { const q = this.screen(dir[0] * L * s, dir[1] * L * s, dir[2] * L * s), x = q[0], y = q[1]; c.strokeStyle = ink.muted; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x + 5, y); c.moveTo(x, y - 5); c.lineTo(x, y + 5); c.stroke(); this.label(k, x, y, { color: ink.muted, gap: 8, bold: true }); }
    const len = Math.hypot(fx - ex, fy - ey) || 1;
    { // the note "to the Sun" where the line leaves the picture
      const dx = (fx - ex) / len, dy = (fy - ey) / len, k = Math.min(dx ? ((dx > 0 ? this.w - 16 : 16) - ex) / dx : 1e9, dy ? ((dy > 0 ? this.h - 16 : 16) - ey) / dy : 1e9); if (k > 0) this.label(`☉ ${this.s.toSun}`, ex + dx * k, ey + dy * k, { color: ink.muted, gap: 6, size: 11 }); }
    for (const x of dots) if (!sel.includes(x.m.id) && hover !== `craft:${x.m.id}`) this.label(x.m.name.replace(/ \(.*/, '').replace('Nancy Grace ', '').replace('James ', ''), x.x, x.y, { size: 11, gap: 7, color: ink.muted });
    this.bar(1e5);
  }
  private drawHost(view: Host) {
    const c = this.x, k = 1e4, ink = this.ink, r = RADIUS[view] / k, { sel, hover, t } = this.s, e = this.screen(0, 0, 0), x = e[0], y = e[1], R0 = Math.max(3, r * this.cam.z), list = this.closeup().orbits;
    const p = bodyAt(this.world, view, tdb(t), 'sun'), q = this.turn(-p[0], -p[1], -p[2]), light: [number, number] = [q[0], q[1]], u: Vec = [0, 0, 0], tops: { m: Mission; x: number; y: number; o: Orbit }[] = [];
    const half = (front: boolean) => { for (const { m, orbit } of list) {
      const i = sel.indexOf(m.id), hot = hover === `craft:${m.id}`, el = orbit.slice(1) as unknown as Elements; c.strokeStyle = i >= 0 ? ink[`s${i}`] : ink.craft; c.globalAlpha = i >= 0 || hot ? 1 : 0.55; c.lineWidth = i >= 0 ? 2.4 : 1.3;
      c.beginPath(); let open = false, px = 0, py = 0; const cs = Math.cos(this.cam.yaw), sn = Math.sin(this.cam.yaw);
      for (let a = 0; a <= 180; a++) { onOrbit(el, a * 2 * R, u); const f = -(u[0] * sn + u[1] * cs) * Math.cos(this.cam.pitch) + u[2] * Math.sin(this.cam.pitch); const s = this.screen(u[0] / k, u[1] / k, u[2] / k), x1 = s[0], y1 = s[1]; if ((f > 0) === front) { if (!open) c.moveTo(a ? px : x1, a ? py : y1); c.lineTo(x1, y1); open = true; } else open = false; px = x1; py = y1; }
      c.stroke(); c.globalAlpha = 1;
      if (front) for (const a of [180, 150, 210, 120, 240, 90, 270, 60, 300]) { // the name stands at the far end of the orbit, or where the orbit is in the picture
        onOrbit(el, a * R, u); const s = this.screen(u[0] / k, u[1] / k, u[2] / k), px = s[0], py = s[1];
        if (a !== 300 && (px < 20 || py < 20 || px > this.w - 130 || py > this.h - 30 || Math.hypot(px - x, py - y) < R0 + 3 || tops.some((b) => Math.hypot(b.x - px, b.y - py) < 24))) continue;
        tops.push({ m, x: px, y: py, o: orbit }); break;
      }
    } };
    half(false); this.ball(view, x, y, R0, light); this.boxes.push({ x: x - R0, y: y - R0, w: 2 * R0, h: 2 * R0 }); half(true);
    tops.sort((a, b) => Number(sel.includes(b.m.id)) - Number(sel.includes(a.m.id)));
    for (const a of tops) { const on = sel.includes(a.m.id) || hover === `craft:${a.m.id}`; this.hits.push({ x: a.x, y: a.y, r: 6, pick: { kind: 'craft', id: a.m.id } }); this.label(a.m.name.replace(/ \(.*/, ''), a.x, a.y, { size: on ? 13 : 11.5, bold: on, gap: 6, must: on }); }
    this.bar(1e4);
  }
  /** Length bar for the views in true scale. */
  private bar(k: number) {
    const c = this.x, max = Math.min(150, this.w * 0.3) / this.cam.z * k, p = Math.pow(10, Math.floor(Math.log10(max))), km = [5, 2, 1].map((x) => x * p).find((x) => x <= max) ?? p, w = km / k * this.cam.z, x = 16, y = this.h - 18;
    c.strokeStyle = this.ink.muted; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y - 4); c.stroke(); c.font = '500 11px Geist, system-ui, sans-serif'; c.textBaseline = 'bottom'; c.textAlign = 'left'; c.fillStyle = this.ink.muted; c.strokeStyle = this.ink.bg; c.lineWidth = 3; const s = `${km.toLocaleString(document.documentElement.lang || 'en')} km`; c.strokeText(s, x, y - 6); c.fillText(s, x, y - 6);
  }
}

/** Crafts at a planet or the Moon at a moment. */
export function atBody(w: World, host: Host, t: number) {
  const out = { orbits: [] as { m: Mission; orbit: Orbit }[], ground: [] as Mission[], blind: [] as Mission[] };
  for (const m of w.missions) {
    if (!flying(m, t) || !m.stays.some((s) => s.body === host && t >= s.from && t <= s.to)) continue;
    const o = orbitAt(m, t), down = onGround(m, host, t);
    if (o && Math.abs(orbitDay(o) - t) < 900 * DAY) out.orbits.push({ m, orbit: o });
    if (down) out.ground.push(m); else if (!o || Math.abs(orbitDay(o) - t) >= 900 * DAY) out.blind.push(m);
  }
  return out;
}
export { utc };
