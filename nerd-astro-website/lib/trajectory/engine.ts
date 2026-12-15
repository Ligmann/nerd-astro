// The map of the solar system as a drawing engine: one canvas, no library, nothing about spacecraft. Used by the page of the probes (scene.ts)
// and free for other pages (asteroids, comets, a map of the planets alone).
//
//   const sky = await loadSky();                                   // planets and the Moon, 1957-2040 (sky.ts)
//   const map = new Space(canvas, sky, { view: 'sun', squeezed: true, follow: false, t: Date.now(), hover: null, name, au: 'au' });
//   map.start();                                                   // after the constructor, so that a class made from it is complete
//   map.set({ squeezed: false }); map.set({ t });                  // scale (true or squeezed, with a smooth change), time; draws only when needed
//   map.range = [from, to]; map.speed = 365 * 864e5;               // film: ms of sky time per second, negative = backwards, 0 = stop
//   map.live = true;                                               // the clock of today, when speed is 0
//   map.onTime / onPick / onHover / onFollowEnd                    // what the page has to know; pick = { kind, id }
//   map.zoom(f), pan(dx, dy), rotate(yaw, pitch), tilt(), fit()    // the pointer, touch and the wheel are handled here, keys belong to the page
//   map.still = true;                                              // reduced motion: the camera jumps
//   map.taken = [{ x, y, w, h }];                                  // areas under buttons: no names there
//   map.destroy();
//
// On its own it draws the Sun, the planets with orbits and the rings of distance. To add things, extend the class and override:
//   paint()          the picture; call sunBack(), then your lines, then planets(), then your names, then rings()
//   extent(add)      what "show everything" has to contain; add(point in units, margin)
//   target()         the place the camera follows, in units, or null
//   tick(dt)         runs in every frame, before drawing
// Tools for that: unit(km, t, out) -> units of the drawing, screen(x, y, z) -> pixels, orbit(elements, ...), dot(), label() (keeps names apart), ring(), bar(), ball().
// Places are km in the ecliptic J2000, time is ms UTC outside and minutes TDB (tdb(ms)) inside. Colours come from the CSS variables --tj-*
// of the element around the canvas (trajectory.css). The time bar with play, speed and events is components/trajectory/Player.tsx: it knows nothing about this
// class, its state comes in as props. The tabs between the views are components/orbit/OrbitTabs.tsx.
import { AU, onOrbit, type Elements, type Vec } from './path.mjs';
import { PLANETS, RADIUS, bodyAt, tdb, yearOf, type Sky } from './sky';
import { BELT, GAPS, KUIPER, beltDust, deep, drawBody, flat, type Dust } from './look';

export interface Pick { kind: string; id: string }
export interface SpaceState {
  /** 'sun' = the map of the solar system (squeezed or true); any other word = a view of your own in true scale, see unit() */
  view: string; squeezed: boolean; follow: boolean; t: number; hover: string | null;
  /** names of the bodies and of the unit in the language of the page */
  name: (body: string) => string; au: string;
}
export interface Hit { x: number; y: number; r: number; pick: Pick }
export interface Box { x: number; y: number; w: number; h: number }
export type Add = (u: Vec, margin?: number) => void;

export const GAMMA = 0.32;
const R = Math.PI / 180, SIZE: Record<string, number> = { sun: 9, mercury: 3.6, venus: 5, earth: 5.4, mars: 4.4, jupiter: 10, saturn: 8.2, uranus: 6.6, neptune: 6.4, pluto: 2.6, moon: 4 };
const RINGS = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];
const INK = ['belt', 'kuiper', 'bg', 'grid', 'ink', 'muted', 'orbit', 'craft', 's0', 's1', 's2', 's3', 's4', 's5', 'sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'moon', 'small', 'star'] as const;

export class Space<S extends SpaceState = SpaceState> {
  s: S;
  /** now and then while the clock runs; ended = the film reached the end of its range */
  onTime: (t: number, ended: boolean) => void = () => {};
  onPick: (p: Pick | null) => void = () => {};
  onHover: (id: string | null) => void = () => {};
  onFollowEnd: () => void = () => {};
  speed = 0; range: [number, number] = [0, 0]; live = false; still = false; taken: Box[] = [];
  protected x: CanvasRenderingContext2D; protected w = 0; protected h = 0; protected dpr = 1;
  protected cam = { x: 0, y: 0, z: 100, yaw: -0.5, pitch: 0.95 }; protected goal: { x: number; y: number; z: number; pitch: number; from: { x: number; y: number; z: number; pitch: number }; at: number } | null = null;
  protected g = GAMMA; protected gTo = GAMMA; protected ink: Record<string, string> = {};
  protected hits: Hit[] = []; protected boxes: Box[] = []; protected dirty = true; protected raf = 0; protected last = 0; protected told = 0; protected fitted = false; protected auto = true;
  protected orbits = new Map<string, { at: number; p: Float64Array }>(); protected gone = false; protected ro: ResizeObserver; protected mo: MutationObserver; protected stars: number[] = [];
  protected o: Vec = [0, 0, 0]; protected q: [number, number] = [0, 0];

  constructor(protected c: HTMLCanvasElement, protected sky: Sky, state: S) {
    this.s = state; this.x = c.getContext('2d')!;
    if (!state.squeezed) this.g = this.gTo = 1;
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 170; i++) this.stars.push(rnd(), rnd(), rnd());
    this.ro = new ResizeObserver(() => this.resize());
    this.mo = new MutationObserver(() => { this.colours(); this.dirty = true; });
  }
  start() {
    this.ro.observe(this.c); this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-night'] });
    this.colours(); this.resize(); this.pointers(); this.loadFaces(); this.raf = requestAnimationFrame(this.loop); return this;
  }
  destroy() { this.gone = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.mo.disconnect(); this.off.forEach((f) => f()); }
  protected colours() { const s = getComputedStyle(this.c); for (const k of INK) this.ink[k] = s.getPropertyValue(`--tj-${k}`).trim() || '#888'; }
  protected resize() {
    const b = this.c.getBoundingClientRect(); if (!b.width || !b.height) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1); this.w = b.width; this.h = b.height;
    this.c.width = Math.round(b.width * this.dpr); this.c.height = Math.round(b.height * this.dpr); this.dirty = true;
    if (!this.fitted || this.auto) { this.fitted = true; this.fit(false); }
  }

  /* ---------- changes from outside ---------- */
  /** refit: true = show everything again, false = leave the camera alone; left out, the camera moves only when it has to. */
  set(next: Partial<S>, refit?: boolean) {
    const o = this.s, n = { ...o, ...next }; this.s = n; this.dirty = true;
    if (n.squeezed !== o.squeezed) { this.gTo = n.squeezed ? GAMMA : 1; if (this.still) this.g = this.gTo; refit = true; }
    if (n.view !== o.view) { this.refresh(); this.goal = null; this.fit(false); return; }
    if (refit ?? this.moved(o, n)) this.fit(true);
  }
  /** Does this change of state need another look at the map? */
  protected moved(_o: S, _n: S) { return false; }
  /** Draw again; a class that keeps finished lines throws them away here. */
  refresh() { this.dirty = true; }
  /** km around the Sun at a moment (minutes TDB) -> units of the drawing: au raised to the power of the scale. Another view needs its own rule. */
  protected unit(p: Vec, _t: number, out: Vec): Vec { const r = Math.hypot(p[0], p[1], p[2]) / AU, f = r > 1e-9 ? Math.pow(r, this.g - 1) / AU : 0; out[0] = p[0] * f; out[1] = p[1] * f; out[2] = p[2] * f; return out; }
  protected turn(x: number, y: number, z: number): [number, number] {
    const c = Math.cos(this.cam.yaw), s = Math.sin(this.cam.yaw); this.q[0] = x * c - y * s; this.q[1] = -((x * s + y * c) * Math.sin(this.cam.pitch) + z * Math.cos(this.cam.pitch)); return this.q;
  }
  protected screen(x: number, y: number, z: number): [number, number] { const q = this.turn(x, y, z); q[0] = (q[0] - this.cam.x) * this.cam.z + this.w / 2; q[1] = (q[1] - this.cam.y) * this.cam.z + this.h / 2; return q; }

  /* ---------- camera ---------- */
  protected to(x: number, y: number, z: number, smooth: boolean, pitch = this.goal?.pitch ?? this.cam.pitch) {
    if (!smooth || this.still) { Object.assign(this.cam, { x, y, z, pitch }); this.goal = null; } else this.goal = { x, y, z, pitch, from: { ...this.cam }, at: performance.now() };
    this.dirty = true;
  }
  /** Everything that "show everything" has to contain. Alone: the orbit of Pluto, or Jupiter in true scale. */
  protected extent(add: Add) { this.circle(add, Math.pow(this.s.squeezed ? 42 : 5.6, this.g)); }
  protected circle(add: Add, r: number) { for (let i = 0; i < 24; i++) add([r * Math.cos(i * 15 * R), r * Math.sin(i * 15 * R), 0]); }
  fit(smooth = true) {
    if (!this.w) return;
    this.auto = true;
    const box = [Infinity, Infinity, -Infinity, -Infinity], g = this.g; this.g = this.gTo;
    this.extent((u, m = 0) => { const q = this.turn(u[0], u[1], u[2]); box[0] = Math.min(box[0], q[0] - m); box[1] = Math.min(box[1], q[1] - m); box[2] = Math.max(box[2], q[0] + m); box[3] = Math.max(box[3], q[1] + m); });
    this.g = g;
    const bw = Math.max(1e-6, box[2] - box[0]), bh = Math.max(1e-6, box[3] - box[1]), [l, rt, tp, bt] = this.w < 560 ? [22, 60, this.s.view === 'sun' ? 52 : 24, 40] : [46, 70, this.s.view === 'sun' ? 40 : 34, 40];   // buttons lie at the top and on the right
    const z = Math.min((this.w - l - rt) / bw, (this.h - tp - bt) / bh);
    if (!(z > 0 && Number.isFinite(z))) return;   // hidden canvas (1×1 px): no room, keep the camera (a negative zoom turns it into NaN)
    this.to((box[0] + box[2]) / 2 + (rt - l) / 2 / z, (box[1] + box[3]) / 2 + (bt - tp) / 2 / z, z, smooth);
  }
  get angle() { return this.cam.pitch; }
  zoom(f: number, px = this.w / 2, py = this.h / 2, smooth = false) {
    const c = this.goal && smooth ? this.goal : this.cam, z = Math.max(this.s.view === 'sun' ? (this.gTo < 1 ? 3 : 0.25) : 1e-3, Math.min(this.s.view === 'sun' ? 3e7 : 3e5, c.z * f));
    const k = 1 / c.z - 1 / z; this.auto = false;
    if (this.s.follow) { px = this.w / 2; py = this.h / 2; }
    this.to(c.x + (px - this.w / 2) * k, c.y + (py - this.h / 2) * k, z, smooth);
  }
  pan(dx: number, dy: number) { this.auto = false; this.goal = null; if (this.s.follow) { this.s = { ...this.s, follow: false }; this.onFollowEnd(); } this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z; this.dirty = true; }
  /** Turns and tilts around the middle of the picture. */
  rotate(yaw: number, pitch: number) {
    const c = this.cam, sp = Math.max(0.12, Math.sin(c.pitch)), y0 = -c.y / sp, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), X = c.x * cs + y0 * sn, Y = -c.x * sn + y0 * cs;
    c.yaw += yaw; c.pitch = Math.max(0.12, Math.min(Math.PI / 2, c.pitch + pitch)); this.goal = null; this.auto = false;
    const q = this.turn(X, Y, 0); c.x = q[0]; c.y = q[1]; this.refresh();
  }
  tilt() { const p = this.cam.pitch > 1.3 ? 0.6 : Math.PI / 2; const sp = Math.max(0.12, Math.sin(this.cam.pitch)); this.to(this.cam.x, this.cam.y * Math.sin(p) / sp, this.cam.z, true, p); }

  /* ---------- pointer ---------- */
  protected off: (() => void)[] = [];
  protected pointers() {
    const c = this.c, pts = new Map<number, { x: number; y: number }>(); let moved = 0, start = 0, right = false;
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { c.addEventListener(k, f, o); this.off.push(() => c.removeEventListener(k, f, o)); };
    const at = (e: MouseEvent) => { const b = c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    on('pointerdown', (e) => { try { c.setPointerCapture(e.pointerId); } catch { /* Safari can refuse (NotFoundError): go on without capture */ } pts.set(e.pointerId, at(e)); if (pts.size === 1) { moved = 0; start = performance.now(); right = e.button === 2 || e.shiftKey; } });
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
  protected near(x: number, y: number, reach: number): Pick | null { let best: Pick | null = null, d = Infinity; for (const h of this.hits) { const q = Math.hypot(h.x - x, h.y - y) - h.r; if (q < reach && q < d) { d = q; best = h.pick; } } return best; }
  protected hover(x: number, y: number) { const p = this.near(x, y, 10), id = p ? `${p.kind}:${p.id}` : null; this.c.style.cursor = p ? 'pointer' : ''; if (id !== this.s.hover) { this.s = { ...this.s, hover: id }; this.dirty = true; this.onHover(id); } }

  /* ---------- clock ---------- */
  protected loop = (now: number) => {
    if (this.gone) return;
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0); this.last = now;
    if (this.speed) {
      let t = this.s.t + this.speed * dt, ended = false;
      if (this.speed > 0 && t >= this.range[1]) { t = this.range[1]; ended = true; } else if (this.speed < 0 && t <= this.range[0]) { t = this.range[0]; ended = true; }
      this.s = { ...this.s, t }; if (ended) this.speed = 0;
      if (ended || now - this.told > 90) { this.told = now; this.onTime(t, ended); }
      this.dirty = true;
    } else if (this.live && now - this.told > 1000) { this.told = now; this.s = { ...this.s, t: Date.now() }; this.onTime(this.s.t, false); this.dirty = true; }
    if (this.g !== this.gTo) { const d = this.gTo - this.g; this.g = Math.abs(d) < 0.004 ? this.gTo : this.g + d * Math.min(1, dt * 7); this.refresh(); }
    if (this.goal) {
      const k = Math.min(1, (now - this.goal.at) / 620), e = k < 0.5 ? 4 * k ** 3 : 1 - Math.pow(-2 * k + 2, 3) / 2, f = this.goal.from;
      this.cam.z = f.z * Math.pow(this.goal.z / f.z, e); const m = Math.abs(this.goal.z - f.z) < f.z * 1e-3 ? e : (1 / f.z - 1 / this.cam.z) / (1 / f.z - 1 / this.goal.z);
      this.cam.x = f.x + (this.goal.x - f.x) * m; this.cam.y = f.y + (this.goal.y - f.y) * m; this.cam.pitch = f.pitch + (this.goal.pitch - f.pitch) * e;
      if (k >= 1) this.goal = null; this.dirty = true;
    }
    this.tick(dt);
    if (this.dirty && this.w) { this.dirty = false; this.draw(); }
    this.raf = requestAnimationFrame(this.loop);
  };
  protected tick(_dt: number) {}
  protected target(): Vec | null { return null; }

  /* ---------- drawing ---------- */
  protected label(text: string, x: number, y: number, o: { color?: string; bold?: boolean; size?: number; gap?: number; must?: boolean; pill?: string } = {}) {
    const c = this.x, size = o.size ?? 12; c.font = `${o.bold ? 600 : 500} ${size}px "Nerdlife Sans", system-ui, sans-serif`;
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
  /** A body as a shaded ball: sun = direction to the Sun, [x, y] in the picture or [x, y, z] with z towards the viewer (look.ts). */
  protected ball(k: string, x: number, y: number, r: number, sun?: readonly number[], o?: { rings?: boolean; pole?: Vec | null }) { const img = this.faces.get(k); drawBody(this.x, this.ink, k, x, y, r, this.cam, sun, { ...o, img: img?.complete && img.naturalWidth ? img : null }); }
  /** Faces of the planets made from their maps (scripts/make-planet-icons.mjs), a few kB each; until they come the balls are only shaded colour. */
  protected faces = new Map<string, HTMLImageElement>();
  protected loadFaces() { if (typeof Image === 'undefined') return; for (const k of ['mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']) { const i = new Image(); i.decoding = 'async'; i.onload = () => { this.dirty = true; }; i.src = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/planets/disc/${k}-v1.webp`; this.faces.set(k, i); } }

  protected draw() {
    const c = this.x, ink = this.ink;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.fillStyle = ink.bg; c.fillRect(0, 0, this.w, this.h); this.hits = []; this.boxes = this.taken.slice();
    if (ink.star !== 'none') { c.fillStyle = ink.star; for (let i = 0; i < this.stars.length; i += 3) { c.globalAlpha = 0.15 + this.stars[i + 2] * 0.5; const r = this.stars[i + 2] > 0.85 ? 1.5 : 1; c.fillRect(this.stars[i] * this.w, this.stars[i + 1] * this.h, r, r); } c.globalAlpha = 1; } else {
      c.strokeStyle = ink.grid; c.lineWidth = 1; c.beginPath(); for (let x = 0.5; x < this.w; x += 16) { c.moveTo(x, 0); c.lineTo(x, this.h); } for (let y = 0.5; y < this.h; y += 16) { c.moveTo(0, y); c.lineTo(this.w, y); } c.stroke();
    }
    if (this.s.follow) { const u = this.target(); if (u) { const q = this.turn(u[0], u[1], u[2]); if (this.goal) { this.goal.x = q[0]; this.goal.y = q[1]; } else { this.cam.x = q[0]; this.cam.y = q[1]; } } }
    this.paint();
  }
  /** The picture. Alone: the Sun, the planets and the rings of distance. */
  protected paint() { this.sunBack(); this.planets((b) => this.label(this.s.name(b.k), b.x, b.y, { gap: b.r + (b.k === 'saturn' ? 9 : 5), must: this.s.hover === `body:${b.k}` })); this.rings(); }
  /** Orbits of the planets (one lap around this moment) and the Sun. */
  protected sunBack() {
    const c = this.x, w = this.sky, min = tdb(this.s.t), u: Vec = [0, 0, 0], ink = this.ink, z = this.cam.z, origin = this.screen(0, 0, 0), sx = origin[0], sy = origin[1];
    for (const k of PLANETS) {
      const year = yearOf(k); let o = this.orbits.get(k);
      const step = year > 3e4 ? 0 : Math.round(min / 1440 / (year / 2));
      if (!o && year > 3e4) { o = { at: 0, p: this.ellipse(k) }; this.orbits.set(k, o); }
      if (!o || o.at !== step) { const n = 180, p = new Float64Array(3 * n + 3), mid = step * year / 2 * 1440, lo = tdb(w.from) + 1440, hi = tdb(w.to) - 1440; for (let i = 0; i <= n; i++) { const x = Math.max(lo, Math.min(hi, mid + (i / n - 0.5) * year * 1440)); p.set(bodyAt(w, k, x, 'sun'), 3 * i); } o = { at: step, p }; this.orbits.set(k, o); }
      c.strokeStyle = ink.orbit; c.lineWidth = 1; c.beginPath(); let started = false, lx = 0, ly = 0, lz = 0;
      for (let i = 0; i < o.p.length; i += 3) { if (started && o.p[i] === lx && o.p[i + 1] === ly && o.p[i + 2] === lz) continue; lx = o.p[i]; ly = o.p[i + 1]; lz = o.p[i + 2]; this.unit([lx, ly, lz], 0, u); const q = this.screen(u[0], u[1], u[2]); if (started) c.lineTo(q[0], q[1]); else { c.moveTo(q[0], q[1]); started = true; } }
      c.stroke();
    }
    this.belts();
    // the Sun
    const glow = c.createRadialGradient(sx, sy, 2, sx, sy, 34); glow.addColorStop(0, ink.sun); glow.addColorStop(0.3, `${ink.sun}55`); glow.addColorStop(1, `${ink.sun}00`); c.fillStyle = glow; c.beginPath(); c.arc(sx, sy, 34, 0, 7); c.fill();
    const rs = this.s.squeezed ? SIZE.sun : Math.max(SIZE.sun, RADIUS.sun / AU * z); this.ball('sun', sx, sy, rs); this.boxes.push({ x: sx - 10, y: sy - 10, w: 20, h: 20 }); this.hits.push({ x: sx, y: sy, r: rs, pick: { kind: 'body', id: 'sun' } });
  }
  /** An orbit from its elements (dotted). */
  protected orbit(el: Elements, color = this.ink.small, width = 1, dash = [1, 4], alpha = 0.45) {
    const c = this.x, u: Vec = [0, 0, 0]; c.strokeStyle = color; c.globalAlpha = alpha; c.lineWidth = width; c.lineCap = 'round'; c.setLineDash(dash); c.beginPath();
    for (let i = 0; i <= 180; i++) { this.unit(onOrbit(el, i * 2 * R, u), 0, u); const q = this.screen(u[0], u[1], u[2]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }
    c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
  }
  /** A point that can be picked, with a ring in the colour of the paper. */
  protected dot(pick: Pick, x: number, y: number, color: string, r = 3, hollow = false) {
    const c = this.x; c.fillStyle = this.ink.bg; c.beginPath(); c.arc(x, y, r + 1.8, 0, 7); c.fill(); c.beginPath(); c.arc(x, y, r, 0, 7);
    if (hollow) { c.strokeStyle = color; c.lineWidth = 1.8; c.stroke(); } else { c.fillStyle = color; c.fill(); }
    this.hits.push({ x, y, r, pick }); this.boxes.push({ x: x - 4, y: y - 4, w: 8, h: 8 });
  }
  /** The planets, and small bodies of the sky by their keys. name is called for each when all have their place; without it, write the names from the returned list. */
  protected planets(name?: (b: { k: string; x: number; y: number; r: number }) => void, also: Iterable<string> = []) {
    const w = this.sky, min = tdb(this.s.t), u: Vec = [0, 0, 0], z = this.cam.z;
    const bodies: { k: string; x: number; y: number; r: number }[] = [];
    for (const k of [...PLANETS, ...also]) { this.unit(bodyAt(w, k, min, 'sun'), min, u); const q = this.screen(u[0], u[1], u[2]), x = q[0], y = q[1]; if (x < -40 || y < -40 || x > this.w + 40 || y > this.h + 40) continue; const r = w.small[k] ? 2.6 : Math.max(SIZE[k] * (this.w < 560 ? 0.9 : 1), this.s.squeezed ? 0 : RADIUS[k] / AU * z), back: Vec = [-u[0], -u[1], -u[2]], f = flat(back, this.cam); this.ball(k, x, y, r, w.small[k] ? undefined : [f[0], f[1], deep(back, this.cam)]); bodies.push({ k, x, y, r }); this.boxes.push({ x: x - r, y: y - r, w: 2 * r, h: 2 * r }); this.hits.push({ x, y, r, pick: { kind: 'body', id: k } }); }
    if (name) bodies.forEach(name);
    return bodies;
  }
  protected rings() {
    const z = this.cam.z; for (const r of RINGS) { const R0 = Math.pow(r, this.g) * z; if (R0 > 46 && R0 < Math.max(this.w, this.h) * 4) this.ring(Math.pow(r, this.g), `${r.toLocaleString(document.documentElement.lang || 'en')} ${this.s.au}`); }
    if (this.s.view === 'sun') for (const [k, b, a] of [['belt', BELT, [270, 300, 240, 330, 210, 90, 60, 120, 30, 150]], ['kuiper', KUIPER, [235, 305, 125, 55, 270, 90]]] as const) { const m = Math.pow((b.from + b.to) / 2, this.g), R0 = m * z, wd = (Math.pow(b.to, this.g) - Math.pow(b.from, this.g)) * z; if (wd > 5 && R0 < Math.max(this.w, this.h) * 3) this.beltName(this.s.name(k), m, a, this.ink[k]); }
  }
  /** The name of a belt inside its band, where there is room. */
  protected beltName(text: string, r: number, angles: readonly number[], color: string) {
    const c = this.x, o = this.screen(0, 0, 0), R0 = r * this.cam.z, sp = Math.sin(this.cam.pitch); c.font = 'italic 500 11.5px "Nerdlife Sans", system-ui, sans-serif'; const w = c.measureText(text).width;
    for (const a of angles) { const x = o[0] + R0 * Math.cos(a * R), y = o[1] + R0 * sp * Math.sin(a * R), b = { x: x - w / 2 - 3, y: y - 8, w: w + 6, h: 16 }; if (b.x < 4 || b.y < 4 || b.x + b.w > this.w - 4 || b.y + b.h > this.h - 4 || this.boxes.some((k) => b.x < k.x + k.w && b.x + b.w > k.x && b.y < k.y + k.h && b.y + b.h > k.y)) continue; this.boxes.push(b); c.textBaseline = 'middle'; c.textAlign = 'center'; c.lineJoin = 'round'; c.strokeStyle = this.ink.bg; c.lineWidth = 3.5; c.strokeText(text, x, y + 0.5); c.fillStyle = color; c.fillText(text, x, y + 0.5); c.textAlign = 'left'; return; }
  }
  /** Draw the dots of this belt? A page that shows the real bodies can say no (the faint band and the name stay). */
  protected dustOn(_k: 'belt' | 'kuiper') { return true; }
  /** The main asteroid belt (with the Kirkwood gaps) and the Kuiper belt: a faint band and dots that go round with Kepler's third law. */
  protected belts() {
    const c = this.x, o = this.screen(0, 0, 0), ox = o[0], oy = o[1], z = this.cam.z, sp = Math.sin(this.cam.pitch), day = tdb(this.s.t) / 1440, g = this.g, D = beltDust(), cam = this.cam;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sz = this.w < 560 ? 1.1 : 1.3;
    const band = (from: number, to: number, color: string, alpha: number) => { const a = Math.pow(from, g) * z, b = Math.pow(to, g) * z; if (b < 3 || a > 2e4) return; c.beginPath(); c.ellipse(ox, oy, b, b * sp, 0, 0, 7); c.ellipse(ox, oy, a, a * sp, 0, 7, 0, true); c.fillStyle = color; c.globalAlpha = alpha; c.fill(); c.globalAlpha = 1; };
    const dots = (d: Dust, color: string, alpha: number) => {
      c.beginPath(); for (let k = 0; k < d.n; k++) {
        const a = d.a[k], l = d.l[k] + 2 * Math.PI * day / (365.25 * a * Math.sqrt(a)), s = Math.sin(l - d.node[k]) * Math.sin(d.i[k]), f = Math.pow(a, g - 1), X = a * Math.cos(l) * f, Y = a * Math.sin(l) * f, Z = a * s * f;
        const x = ((X * cy - Y * sy) - cam.x) * z + this.w / 2, y = (-((X * sy + Y * cy) * sp + Z * cp) - cam.y) * z + this.h / 2; if (x < 0 || y < 0 || x > this.w || y > this.h) continue; c.rect(x, y, sz, sz);
      } c.fillStyle = color; c.globalAlpha = alpha; c.fill(); c.globalAlpha = 1;
    };
    // the band of the main belt with its gaps left open
    const edges = [BELT.from, ...GAPS.filter((q) => q.a < BELT.to).flatMap((q) => [q.a - 0.022, q.a + 0.022]), BELT.to];
    for (let i = 0; i < edges.length; i += 2) band(edges[i], edges[i + 1], this.ink.belt, 0.1);
    band(KUIPER.from, KUIPER.to, this.ink.kuiper, 0.07);
    if (this.dustOn('belt')) dots(D.belt, this.ink.belt, 0.55); if (this.dustOn('kuiper')) dots(D.kuiper, this.ink.kuiper, 0.38);
  }
  protected ring(r: number, label: string, color?: string) {
    const c = this.x, o = this.screen(0, 0, 0), ox = o[0], oy = o[1], R0 = r * this.cam.z, sp = Math.sin(this.cam.pitch); if (R0 > 2e4) return;
    c.lineWidth = color ? 1.4 : 1; c.setLineDash(color ? [6, 6] : [1, 5]); c.lineCap = 'round'; c.strokeStyle = color ?? this.ink.orbit; c.globalAlpha = color ? 0.7 : 1; c.beginPath(); c.ellipse(ox, oy, R0, R0 * sp, 0, 0, 7); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    c.font = '500 11px "Nerdlife Sans", system-ui, sans-serif'; const w = c.measureText(label).width;
    for (const a of [250, 290, 110, 70, 200, 340]) { const x = ox + R0 * Math.cos(a * R), y = oy + R0 * sp * Math.sin(a * R), b = { x: x - w / 2 - 3, y: y - 7, w: w + 6, h: 14 }; if (b.x < 4 || b.y < 4 || b.x + b.w > this.w - 4 || b.y + b.h > this.h - 4 || this.boxes.some((k) => b.x < k.x + k.w && b.x + b.w > k.x && b.y < k.y + k.h && b.y + b.h > k.y)) continue; this.boxes.push(b); c.fillStyle = this.ink.bg; c.fillRect(b.x, b.y, b.w, b.h); c.fillStyle = this.ink.muted; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText(label, x, y + 0.5); c.textAlign = 'left'; return; }
  }
  /** The whole orbit of a planet whose year is longer than the data: the ellipse around the Sun through three known places. */
  protected ellipse(k: string) {
    const w = this.sky, [a, b, c] = [0.02, 0.5, 0.98].map((f) => [...bodyAt(w, k, tdb(w.from + (w.to - w.from) * f), 'sun')]), len = (v: Vec) => Math.hypot(v[0], v[1], v[2]), dot = (u: Vec, v: Vec) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const X = a.map((v) => v / len(a)), q = dot(c, X), y = c.map((v, i) => v - q * X[i]), Y = y.map((v) => v / len(y));
    // r = p - g * x - h * y holds for every point of an orbit with the Sun in the focus
    const row = (v: Vec) => [1, -dot(v, X), -dot(v, Y), len(v)], m = [row(a), row(b), row(c)];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== j) { const f = m[j][i] / m[i][i]; for (let n = 0; n < 4; n++) m[j][n] -= f * m[i][n]; }
    const [P, g, h] = m.map((v, i) => v[3] / v[i]), out = new Float64Array(3 * 181);
    for (let i = 0; i <= 180; i++) { const t = i * 2 * R, d = P / (1 + g * Math.cos(t) + h * Math.sin(t)); for (let n = 0; n < 3; n++) out[3 * i + n] = d * (Math.cos(t) * X[n] + Math.sin(t) * Y[n]); }
    return out;
  }
  /** Length bar for the views in true scale. */
  protected bar(k: number) {
    const c = this.x, max = Math.min(150, this.w * 0.3) / this.cam.z * k, p = Math.pow(10, Math.floor(Math.log10(max))), km = [5, 2, 1].map((x) => x * p).find((x) => x <= max) ?? p, w = km / k * this.cam.z, x = 16, y = this.h - 18;
    c.strokeStyle = this.ink.muted; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y - 4); c.stroke(); c.font = '500 11px "Nerdlife Sans", system-ui, sans-serif'; c.textBaseline = 'bottom'; c.textAlign = 'left'; c.fillStyle = this.ink.muted; c.strokeStyle = this.ink.bg; c.lineWidth = 3; const s = `${km.toLocaleString(document.documentElement.lang || 'en')} km`; c.strokeText(s, x, y - 6); c.fillText(s, x, y - 6);
  }
}
