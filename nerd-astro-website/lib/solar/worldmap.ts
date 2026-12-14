// A flat map of the Earth with marks, on the same engine as the maps of the sky: drag, pinch, wheel and buttons work alike.
import { Space, type Add, type SpaceState } from '../trajectory/engine';
import type { WideSky } from './sky';

export interface Mark { id: string; lat: number; lon: number; /** radius in pixels */ r: number; kind: 'fire' | 'fall' | 'place'; name?: string }
export interface WorldState extends SpaceState { marks: Mark[]; sel: string }
/** 1 unit = 10 degrees */
const U = 10;
export class WorldMap extends Space<WorldState> {
  private img: HTMLImageElement | null = null;
  constructor(c: HTMLCanvasElement, sky: WideSky, state: WorldState, src: string) { super(c, sky, state); this.stars = []; const i = new Image(); i.onload = () => { this.img = i; this.dirty = true; }; i.src = src; this.start(); }
  protected colours() { super.colours(); const s = getComputedStyle(this.c); for (const k of ['fire', 'fall', 'place', 'sel']) this.ink[k] = s.getPropertyValue(`--so-${k}`).trim() || '#888'; }
  protected turn(x: number, y: number): [number, number] { this.q[0] = x; this.q[1] = -y; return this.q; }
  rotate() { /* north is up */ } tilt() { /* and flat */ }
  protected moved(o: WorldState, n: WorldState) { return o.sel !== n.sel && !!this.chosen(n); }
  private chosen(s = this.s) { return s.marks.find((m) => m.id === s.sel); }
  protected extent(add: Add) { const m = this.chosen(); if (m) { add([m.lon / U - 4, m.lat / U - 2.2, 0]); add([m.lon / U + 4, m.lat / U + 2.2, 0]); return; } if (this.w > 620) { add([-18, -9, 0]); add([18, 9, 0]); } else { add([-9, -6, 0]); add([9, 8, 0]); } }
  /** never smaller than the width, never dragged out of the picture */
  private limit() { const g = this.goal ?? this.cam, min = this.w / 36; if (g.z < min) g.z = min; const x = Math.max(0, 18 - this.w / 2 / g.z), y = Math.max(0, 9 - this.h / 2 / g.z); g.x = Math.max(-x, Math.min(x, g.x)); g.y = Math.max(-y, Math.min(y, g.y)); }
  fit(smooth = true) { super.fit(smooth); this.limit(); } zoom(f: number, px?: number, py?: number, smooth?: boolean) { super.zoom(f, px, py, smooth); this.limit(); } pan(dx: number, dy: number) { super.pan(dx, dy); this.limit(); }
  protected paint() {
    const c = this.x, { marks, sel, hover } = this.s, z = this.cam.z, a = this.screen(-18, 9, 0), x0 = a[0], y0 = a[1];
    if (this.img) { c.imageSmoothingQuality = 'high'; c.drawImage(this.img, x0, y0, 36 * z, 18 * z); c.fillStyle = 'rgba(6,12,24,.42)'; c.fillRect(x0, y0, 36 * z, 18 * z); } else { c.fillStyle = '#0c1a2c'; c.fillRect(x0, y0, 36 * z, 18 * z); }
    c.strokeStyle = 'rgba(255,255,255,.09)'; c.lineWidth = 1; c.beginPath(); for (let i = -15; i < 18; i += 3) { const q = this.screen(i, 0, 0)[0]; c.moveTo(q, y0); c.lineTo(q, y0 + 18 * z); } for (let i = -6; i < 9; i += 3) { const q = this.screen(0, i, 0)[1]; c.moveTo(x0, q); c.lineTo(x0 + 36 * z, q); } c.stroke();
    let on = null as { m: Mark; x: number; y: number } | null; const named: { m: Mark; x: number; y: number }[] = [], grow = Math.min(1.6, Math.max(this.w < 620 ? 0.55 : 1, z / 40));
    for (const m of marks) {
      const q = this.screen(m.lon / U, m.lat / U, 0), x = q[0], y = q[1], r = m.r * grow; if (x < -r || y < -r || x > this.w + r || y > this.h + r) continue;
      if (m.id === sel) on = { m, x, y };
      c.fillStyle = this.ink[m.kind]; c.globalAlpha = m.kind === 'fire' ? 0.5 : m.kind === 'fall' ? 0.7 : 1; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.globalAlpha = 1;
      if (m.kind !== 'fall') { c.strokeStyle = m.kind === 'fire' ? this.ink.fire : '#0b0b0d'; c.lineWidth = m.kind === 'fire' ? 0.8 : 1.5; c.stroke(); }
      this.hits.push({ x, y, r, pick: { kind: m.kind, id: m.id } }); if (m.name && (m.kind === 'place' || hover === `${m.kind}:${m.id}`)) named.push({ m, x, y });
    }
    // light letters on a dark map in every theme
    const keep = { bg: this.ink.bg, ink: this.ink.ink, muted: this.ink.muted }; Object.assign(this.ink, { bg: '#0b1220', ink: '#f3f5f9', muted: '#cdd5e1' });
    if (on) { c.strokeStyle = this.ink.sel; c.lineWidth = 2.5; c.beginPath(); c.arc(on.x, on.y, on.m.r * grow + 6, 0, 7); c.stroke(); if (on.m.name) this.label(on.m.name, on.x, on.y, { bold: true, size: 13, gap: on.m.r * grow + 10, must: true }); }
    for (const p of named) if (p.m.id !== sel) this.label(p.m.name!, p.x, p.y, { gap: p.m.r * grow + 4, must: hover === `${p.m.kind}:${p.m.id}`, size: 12 });
    Object.assign(this.ink, keep);
  }
}
