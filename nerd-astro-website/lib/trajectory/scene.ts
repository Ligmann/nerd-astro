// The map of the space probes: the drawing engine (engine.ts) with paths, crafts and close-ups.
// Views: 'sun' (around the Sun, squeezed or true distances), 'earth' (Earth, Moon, L1 and L2, true scale) and close-ups of a planet or the Moon with real orbits.
import { Space, type Add, type Pick, type SpaceState } from './engine';
import { AU, between, onOrbit, seek, type Elements, type Path, type Vec } from './path.mjs';
import { RADIUS, bodyAt, flying, isHost, legAt, onGround, orbitAt, orbitDay, pathOf, tdb, whereIs, type Center, type Host, type Mission, type Orbit, type World } from './data';

export type { Pick } from './engine';
export type View = 'sun' | 'earth' | Host;
export type Frame = 'stars' | 'sun' | 'moon';
export interface SceneState extends SpaceState {
  view: View; frame: Frame; sel: string[]; /** the craft to follow */ lead?: string; toSun: string;
  /** the film of the whole history: the camera widens as the probes get farther */ film?: boolean;
  /** names of the edges of the heliosphere with their distances, see HELIOSPHERE */ edges?: [shock: string, pause: string];
}
interface Line { id: string; calc: boolean; t: Float64Array; p: Float32Array; a: number; b: number }
const DAY = 864e5, R = Math.PI / 180;
/**
 * Edges of the bubble of the solar wind where the Voyagers crossed them, in au from the Sun (https://science.nasa.gov/mission/voyager/interstellar-mission/):
 * termination shock: Voyager 1 at 94 au in December 2004, Voyager 2 at 84 au in August 2007; heliopause: Voyager 1 on 25 August 2012 (NASA: about 122 au,
 * 121.6 au in the Horizons path), Voyager 2 on 5 November 2018 (119.0 au in the Horizons path). The bubble is not round: one circle in the middle of each pair.
 */
export const HELIOSPHERE = { shock: [84, 94], pause: [119, 121.6] } as const;

export class Scene extends Space<SceneState> {
  private lines: Line[] = []; private built = '';
  constructor(c: HTMLCanvasElement, private world: World, state: SceneState) { super(c, world, state); this.start(); }
  refresh() { this.built = ''; super.refresh(); }
  protected moved(o: SceneState, n: SceneState) { return n.frame !== o.frame || n.sel.join() !== o.sel.join(); }
  /** km around the Sun or the Earth -> units of the drawing */
  protected unit(p: Vec, t: number, out: Vec): Vec {
    if (this.s.view === 'sun') return super.unit(p, t, out);
    if (this.s.view === 'earth' && this.s.frame !== 'stars') {
      const b = bodyAt(this.world, this.s.frame === 'sun' ? 'sun' : 'moon', t, 'earth', this.o), a = Math.PI - Math.atan2(b[1], b[0]) - this.cam.yaw * (this.s.frame === 'sun' ? 1 : 1), c = Math.cos(a), s = Math.sin(a), x = p[0], y = p[1];
      out[0] = (x * c - y * s) / 1e5; out[1] = (x * s + y * c) / 1e5; out[2] = p[2] / 1e5; return out;
    }
    const k = this.s.view === 'earth' ? 1e5 : 1e4; out[0] = p[0] / k; out[1] = p[1] / k; out[2] = p[2] / k; return out;
  }
  /** What matters in this view: the chosen flights, or all of them. */
  protected extent(add: Add) {
    const ball = (r: number) => this.circle(add, r);
    const { view, sel, t } = this.s, min = tdb(t), u: Vec = [0, 0, 0];
    if (view === 'sun') {
      const sun = sel.map((id) => this.world.by.get(id)!).filter((m) => m && m.f.view !== 'earth');
      add([0, 0, 0]);
      let any = false;
      for (const m of sun) {
        const p = pathOf(this.world, m.id);
        // the whole path, also the predicted part after today: otherwise the dashed future of a craft leaving the solar system runs off the picture
        if (p) { any = true; for (let i = 0; i < p.t.length; i++) add(this.unit([p.p[3 * i], p.p[3 * i + 1], p.p[3 * i + 2]], p.t[i], u)); const w = whereIs(this.world, m, t); if (w?.center === 'sun') add(this.unit(w.pos, min, u)); }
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
  }
  protected tick(dt: number) {
    if (this.s.film && this.auto && this.s.view === 'sun' && this.w) {
      let r = 1.35; const t = this.s.t; for (const m of this.moving(t)) { const w = m.f.view === 'sun' || m.legs.length ? whereIs(this.world, m, t) : null; if (w?.center === 'sun') r = Math.max(r, Math.hypot(w.pos[0], w.pos[1], w.pos[2]) / AU * 1.15); }
      const z = (Math.min(this.w, this.h * 1.2) / 2 - 24) / Math.pow(r, this.g), k = Math.min(1, dt * 1.6); if (Math.abs(z / this.cam.z - 1) > 1e-3 || Math.hypot(this.cam.x, this.cam.y) * this.cam.z > 1) { this.goal = null; this.cam.z *= Math.pow(z / this.cam.z, k); this.cam.x *= 1 - k; this.cam.y *= 1 - k; this.dirty = true; }
    }
  }
  protected target(): Vec | null {
    const m = this.world.by.get(this.s.lead ?? ''), w = m && whereIs(this.world, m, this.s.t);
    return w && w.center === this.s.view ? this.unit(w.pos, tdb(this.s.t), [0, 0, 0]) : null;
  }
  protected paint() { const { view } = this.s; if (view === 'sun' || view === 'earth') { this.build(); if (view === 'sun') this.drawSun(); else this.drawEarth(); } else this.drawHost(view); }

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
        const first = p.t[0], last = p.t[p.t.length - 1], spans: [number, number][] = [[first, last]];
        // years of loops around L1 or L2 would hide each other: 200 days around the moment, and always the way out from the launch
        if (view === 'earth' && last - first > 500 * 1440) {
          const a = Math.max(first, min - 200 * 1440), b = Math.min(last, min + 200 * 1440), out = Math.min(last, first + 200 * 1440);
          spans.length = 0;
          if (b <= a) spans.push([first, out]); else if (out >= a) spans.push([first, b]); else spans.push([first, out], [a, b]);
        }
        for (const [a, b] of spans) {
          const i0 = seek(p.t, a), i1 = Math.min(p.t.length - 1, seek(p.t, b) + 1);
          const ts: number[] = [], ps: number[] = [], put = (i: number, x: number) => { between(p, i, i + 1, x, o); this.unit(o, x, u); ts.push(x); ps.push(u[0], u[1], u[2]); };
          for (let i = i0; i < i1; i++) { const t0 = Math.max(a, p.t[i]), t1 = Math.min(b, p.t[i + 1]); if (t1 <= t0) continue; const n = Math.min(160, this.parts(p, i, view === 'earth' && frame !== 'stars' ? (t1 - t0) / (frame === 'moon' ? 500 : 2500) : 1)); for (let k = 0; k < n; k++) put(i, t0 + (t1 - t0) * k / n); if (t1 === b || i === i1 - 1) put(i, t1); }
          if (ts.length > 1) this.lines.push({ id, calc: false, t: Float64Array.from(ts), p: Float32Array.from(ps), a, b });
        }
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
    const c = this.x, k = this.s.sel.indexOf(m.id), on = k >= 0, col = on ? this.ink[`s${k}`] : this.ink.craft;
    if (on) { c.strokeStyle = col; c.globalAlpha = 0.4; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 11, 0, 7); c.stroke(); c.globalAlpha = 1; }
    this.dot({ kind: 'craft', id: m.id }, x, y, col, on ? 5.5 : this.s.hover === `craft:${m.id}` ? 4.5 : 3, calc);
  }
  private drawSun() {
    const c = this.x, w = this.world, { t, sel, hover } = this.s, min = tdb(t), u: Vec = [0, 0, 0], ink = this.ink, z = this.cam.z, chosen = sel.map((id) => w.by.get(id)!).filter(Boolean);
    this.sunBack();
    // small bodies the chosen flights visit
    const small = new Set<string>(); for (const m of chosen) { for (const x of m.moments) if (x.body && w.small[x.body]) small.add(x.body); }
    for (const k of small) this.orbit(w.small[k].el as Elements);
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
    const bodies = this.planets(undefined, small);
    dots.sort((a, b) => Number(sel.includes(a.m.id)) - Number(sel.includes(b.m.id)));
    for (const d of dots) { if (d.x > -20 && d.y > -20 && d.x < this.w + 20 && d.y < this.h + 20) this.craft(d.m, d.x, d.y, d.calc); }
    for (const d of dots) if (sel.includes(d.m.id) || hover === `craft:${d.m.id}`) this.label(d.m.name, d.x, d.y, { bold: true, size: 13, gap: 13, must: true });
    for (const b of bodies) { const n = at.get(b.k) ?? 0, main = b.k !== 'pluto' || this.w > 560 || z > 120; if (main) this.label(this.s.name(b.k), b.x, b.y, { gap: b.r + (b.k === 'saturn' ? 9 : 5), color: ink.ink, bold: !!n, pill: n > 0 && !w.small[b.k] ? String(n) : undefined, must: hover === `body:${b.k}` }); }
    this.rings();
    this.heliosphere();
    if (!sel.length || this.w > 700) for (const d of dots) if (!sel.includes(d.m.id) && hover !== `craft:${d.m.id}`) this.label(d.m.name.replace(/ \(.*/, '').replace('Nancy Grace ', ''), d.x, d.y, { size: 11, gap: 7, color: ink.muted });
  }
  /** Termination shock and heliopause as dashed circles, once they are large enough to mean something on the screen. */
  private heliosphere() {
    const e = this.s.edges; if (!e) return;
    for (const [[a, b], label] of [[HELIOSPHERE.shock, e[0]], [HELIOSPHERE.pause, e[1]]] as const) {
      const r = Math.pow((a + b) / 2, this.g), R0 = r * this.cam.z;
      if (R0 > 36 && R0 < Math.max(this.w, this.h) * 4) this.ring(r, label, this.ink.sun);
    }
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
    for (const x of dots) this.craft(x.m, x.x, x.y, false);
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
