// The sky map: one WebGL2 canvas for the sky and one 2D canvas on top for names and frames. No React here.
import * as S from './shaders';
import { TIERS, dsoMag, loadBright, loadTile, tileCentres, type Core, type Dso, type Stars } from './data';
import { SOLAR, altaz, apparent, bend, fromAltAz, frame, moonsOf, smallPos, solar, type Frame, type MoonPos, type Place, type Small, type Solar, type SolarName } from './ephem';
import { RAD, add, angle, clamp, cross, dot, eastNorth, lonlat, mm, mul, mulT, norm, smooth, sph, transpose, wrap180, type M3, type V } from './vec';
import { bodyName, conName, designation, starName } from './names';
import { skyline, type Land } from './skyline';
import type { Lang } from '../site';

export type Layers = { lines: boolean; names: boolean; borders: boolean; milky: boolean; dso: boolean; planets: boolean; small: boolean; sats: boolean; meteors: boolean; air: boolean; land: boolean; gridHor: boolean; gridEq: boolean; ecliptic: boolean; meridian: boolean; stars: boolean; dsoG: boolean; dsoOCl: boolean; dsoGCl: boolean; dsoNeb: boolean; dsoPN: boolean };
export const LAYERS: Layers = { lines: true, names: true, borders: false, milky: true, dso: true, planets: true, small: true, sats: false, meteors: true, air: true, land: true, gridHor: false, gridEq: false, ecliptic: false, meridian: false, stars: true, dsoG: true, dsoOCl: true, dsoGCl: true, dsoNeb: true, dsoPN: true };
/** A frame on the sky: circle (eyepiece, finder) or rectangle (camera, with mosaic). Sizes in degrees. */
export type Field = { shape: 'circle'; d: number; label: string } | { shape: 'rect'; w: number; h: number; rot: number; nx: number; ny: number; overlap: number; label: string };
/** What can be selected. dir: J2000 direction, for moving objects see dirOf(). */
export type Target =
  | { kind: 'star'; i: number; tier: number; tile: number; dir: V; mag: number; ci: number; name: string }
  | { kind: 'dso'; o: Dso; dir: V } | { kind: 'solar'; name: SolarName } | { kind: 'moon'; name: string; planet: SolarName } | { kind: 'small'; s: Small }
  | { kind: 'con'; id: string; dir: V } | { kind: 'meteor'; code: string; dir: V } | { kind: 'sat'; id: number; name: string } | { kind: 'point'; dir: V };
export type Radiant = { code: string; name: string; dir: V; active: boolean };
export type SatDot = { id: number; name: string; h: V; lit: boolean; main: boolean };
export interface SatSource { at(f: Frame): SatDot[]; one(f: Frame, id: number): SatDot | null }
export type Snapshot = { ms: number; rate: number; live: boolean; fov: number; az: number; alt: number; lim: number; follow: boolean; compass: boolean; sunAlt: number; pending: number; fl: number };

export const NELM = [8, 7.8, 7.3, 6.8, 6.3, 5.8, 5.3, 4.8, 4.3, 3.9];      // naked-eye limit for Bortle 1-9 (middle of the ranges given by J. Bortle, Sky & Telescope 2001)
export const keyOf = (t: Target): string => t.kind === 'star' ? `star/${t.tier}/${t.tile}/${t.i}` : t.kind === 'dso' ? t.o.id : t.kind === 'small' ? `${t.s.kind}/${t.s.name}` : t.kind === 'con' ? `con/${t.id}` : t.kind === 'meteor' ? `met/${t.code}` : t.kind === 'sat' ? `sat/${t.id}` : t.kind === 'point' ? `at/${t.dir.map((x) => x.toFixed(5)).join()}` : t.name;
const DSO_KIND = (t: string) => (t === 'G' || t === 'GPair' || t === 'GTrpl' || t === 'GGroup' ? 0 : t === 'OCl' || t === '*Ass' ? 1 : t === 'GCl' ? 2 : t === 'PN' ? 4 : t === 'SNR' ? 6 : t === 'DrkN' || t === '*' || t === '**' || t === 'Other' || t === 'Nova' ? 5 : 3);
/** Layer that switches a kind of DSO_KIND on and off: galaxies, open clusters, globulars, nebulae (with dark ones and supernova remnants), planetary nebulae. */
const DSO_LAYER = ['dsoG', 'dsoOCl', 'dsoGCl', 'dsoNeb', 'dsoPN', 'dsoNeb', 'dsoNeb'] as const;

type Prog = { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null };
type Lines = { vao: WebGLVertexArrayObject; buf: WebGLBuffer; n: number };
type Layer = { vao: WebGLVertexArrayObject; n: number; src: Stars };
type Label = { x: number; y: number; s: string; pr: number; c: string; f: string; dx: number; dy: number; mid?: boolean; must?: boolean; key?: string };
const PIC: Partial<Record<SolarName, string>> = { Sun: 'sun', Moon: 'moon', Mercury: 'mercury', Venus: 'venus', Mars: 'mars', Jupiter: 'jupiter', Saturn: 'saturn', Uranus: 'uranus', Neptune: 'neptune' };
const TINT: Record<string, V> = { Sun: [1, 0.95, 0.8], Moon: [0.8, 0.8, 0.78], Mercury: [0.72, 0.68, 0.62], Venus: [0.96, 0.93, 0.82], Mars: [0.86, 0.5, 0.32], Jupiter: [0.86, 0.78, 0.66], Saturn: [0.88, 0.79, 0.6], Uranus: [0.66, 0.85, 0.9], Neptune: [0.42, 0.56, 0.92], Pluto: [0.78, 0.7, 0.62] };
const CI: Partial<Record<SolarName, number>> = { Mercury: 0.9, Venus: 0.6, Mars: 1.5, Jupiter: 0.75, Saturn: 0.95, Uranus: 0.2, Neptune: 0, Moon: 0.6, Sun: 0.6, Pluto: 0.8 };

export class SkyEngine {
  readonly gl: WebGL2RenderingContext; private g: CanvasRenderingContext2D;
  private w = 1; private h = 1; private px = 1;
  private prog: Record<'star' | 'line' | 'dso' | 'disc' | 'sky' | 'land', Prog>;
  private empty: WebGLVertexArrayObject; private quad: WebGLBuffer;
  private bright: Layer | null = null; private tiles: Map<string, Layer>[] = [new Map(), new Map()]; private asked = new Set<string>(); private pending = 0;
  private centres = TIERS.map((t) => tileCentres(t.n));
  private dyn: { vao: WebGLVertexArrayObject; b: WebGLBuffer[] };
  private con: Lines | null = null; private conHi: { id: string; l: Lines } | null = null; private border: Lines | null = null;
  private gridCache = new Map<string, { key: string; l: Lines }>();
  private dsoVao: { vao: WebGLVertexArrayObject; n: number } | null = null; private dsos: Dso[] = [];
  private tex = new Map<string, WebGLTexture | null>(); private landTex: WebGLTexture; private landNow: Float32Array = new Float32Array(0);
  core: Core | null = null; stars: Stars | null = null; private desig: ReturnType<typeof designation>[] = []; private nameOf = new Map<number, string>(); private conMid = new Map<string, V>();
  small: Small[] = []; private smallNow: { t: number; list: { s: Small; dir: V; mag: number }[] } = { t: NaN, list: [] };
  radiants: Radiant[] = []; sats: SatSource | null = null; marks: { dir: V; label: string }[] = [];

  place: Place; lang: Lang = 'en'; layers: Layers = { ...LAYERS }; bortle = 4; fields: Field[] = []; land: Land = { kind: 'hills' }; night = false; eq = false;
  private base = Date.now(); private t0 = 0; rate = 1; live = true;
  private az = 180; private alt = 25; private ra = 0; private de = 0; fov = 75; private cen: { x: number; y: number } = { x: 0, y: 0 };
  sel: Target | null = null; follow = false;
  compass = false; private look: { f: V; up: V } | null = null; compassOff = 0;
  /** Camera view: the sky over the picture of the phone camera. fl: field of view along the long side of the video (degrees), vw × vh: size of the video. Projection gnomonic, as in a camera lens. */
  cam: { fl: number; vw: number; vh: number } | null = null; private fovKeep = 75;
  private fly: { t: number; dur: number; from: V; to: () => V; f0: number; f1: number; then?: () => void } | null = null;
  private spin = { x: 0, y: 0 }; private raf = 0; private dirty = true; private dead = false; private last = 0; private reduced = false;
  f: Frame; solar = new Map<SolarName, Solar>(); private solarAt = NaN; moons: MoonPos[] = []; lim = 6; private viewM: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  private hits: { x: number; y: number; r: number; t: Target; w: number }[] = [];
  onSelect: (t: Target | null) => void = () => {}; private subs = new Set<() => void>(); snap: Snapshot; private snapAt = 0;
  stats = { ms: 0, frames: 0 };

  constructor(private cv: HTMLCanvasElement, private over: HTMLCanvasElement, place: Place) {
    const gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'default', preserveDrawingBuffer: false });
    const g = over.getContext('2d');
    if (!gl || !g) throw new Error('webgl2');
    this.gl = gl; this.g = g; this.place = place; this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.prog = { star: this.make(S.STAR_V, S.STAR_F), line: this.make(S.LINE_V, S.LINE_F), dso: this.make(S.DSO_V, S.DSO_F), disc: this.make(S.DISC_V, S.DISC_F), sky: this.make(S.SKY_V, S.SKY_F), land: this.make(S.SKY_V, S.LAND_F) };
    this.empty = gl.createVertexArray()!; this.quad = this.buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    this.dyn = { vao: gl.createVertexArray()!, b: [0, 1, 2, 3].map(() => gl.createBuffer()!) };
    gl.bindVertexArray(this.dyn.vao); this.dyn.b.forEach((b, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, i < 2 ? 3 : 1, gl.FLOAT, false, 0, 0); });
    this.landTex = gl.createTexture()!;
    this.t0 = performance.now(); this.f = frame(this.base, place);
    this.snap = { ms: this.base, rate: 1, live: true, fov: this.fov, az: this.az, alt: this.alt, lim: 6, follow: false, compass: false, sunAlt: 0, pending: 0, fl: 0 };
    this.bodies(); this.setLand(this.land);
    cv.addEventListener('webglcontextlost', this.lost);
    this.kick();
  }
  private lost = (e: Event) => { e.preventDefault(); this.dead = true; this.onLost(); };
  onLost: () => void = () => {};
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); this.cv.removeEventListener('webglcontextlost', this.lost); this.subs.clear(); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  snapshot = () => this.snap;

  /* ---------- WebGL helpers */
  private make(v: string, f: string): Prog {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`shader: ${gl.getShaderInfoLog(x)}`); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`link: ${gl.getProgramInfoLog(p)}`);
    const c = new Map<string, WebGLUniformLocation | null>(); return { p, u: (n) => { if (!c.has(n)) c.set(n, gl.getUniformLocation(p, n)); return c.get(n)!; } };
  }
  private buf(d: Float32Array, use: number = this.gl.STATIC_DRAW) { const gl = this.gl, b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, use); return b; }
  private layer(s: Stars): Layer { const gl = this.gl, vao = gl.createVertexArray()!; gl.bindVertexArray(vao); ([[s.pos, 3], [s.pm, 3], [s.mag, 1], [s.ci, 1]] as const).forEach(([d, n], i) => { this.buf(d as Float32Array); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); }); return { vao, n: s.n, src: s }; }
  private lines(d: number[], old?: Lines): Lines {                                   // ax ay az bx by bz trimA trimB
    const gl = this.gl, a = new Float32Array(d);
    if (old) { gl.bindBuffer(gl.ARRAY_BUFFER, old.buf); gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW); old.n = d.length / 8; return old; }
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    const q = this.buf(new Float32Array([0, -1, 1, -1, 0, 1, 1, 1])); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const buf = this.buf(a, gl.DYNAMIC_DRAW); ([[3, 0], [3, 12], [2, 24]] as const).forEach(([n, o], i) => { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(i + 1, 1); });
    return { vao, buf, n: d.length / 8 };
  }
  private picture(name: string, mip = true): WebGLTexture | null {
    const t = this.tex.get(name); if (t !== undefined) return t;
    this.tex.set(name, null);
    const img = new Image(), gl = this.gl; img.decoding = 'async';
    img.onload = () => { if (this.dead) return; const x = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mip ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this.tex.set(name, x); this.draw(); };
    img.src = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/sky/${name}-v1.webp`;
    return null;
  }

  /* ---------- data */
  async loadStars() { const s = await loadBright(); if (this.dead) return; this.stars = s; this.bright = this.layer(s); this.buildCon(); this.draw(); }
  setCore(c: Core) { this.core = c; this.nameOf = new Map(c.names); this.desig = c.bf.map(designation); this.buildCon(); this.draw(); }
  /** J2000 direction of a bright star now, proper motion included. */
  starDir(i: number, s = this.stars!): V { const y = this.f.years, p = s.pos, m = s.pm, k = i * 3; return norm([p[k] + m[k] * y, p[k + 1] + m[k + 1] * y, p[k + 2] + m[k + 2] * y]); }
  starTarget(i: number): Target { return { kind: 'star', i, tier: -1, tile: 0, dir: this.starDir(i), mag: this.stars!.mag[i], ci: this.stars!.ci[i], name: this.nameOf.get(i) ?? this.desig[i]?.long ?? '' }; }
  private segs(a: V, b: V, out: number[], step = 5 * RAD, ta = 0, tb = 0) { const n = Math.max(1, Math.ceil(angle(a, b) / step)); let p = a; for (let k = 1; k <= n; k++) { const q = k === n ? b : norm(add(a, add(b, a, -1), k / n)); out.push(...p, ...q, k === 1 ? ta : 0, k === n ? tb : 0); p = q; } }
  private buildCon() {
    if (!this.core || !this.stars) return; const d: number[] = [];
    for (const [id, ls] of Object.entries(this.core.lines)) { let m: V = [0, 0, 0]; for (const l of ls) for (let i = 0; i < l.length; i++) { m = add(m, this.starDir(l[i])); if (i) this.segs(this.starDir(l[i - 1]), this.starDir(l[i]), d, 5 * RAD, 1, 1); } const c = norm(m); this.conMid.set(id, c); }
    this.con = this.lines(d, this.con ?? undefined);
  }
  get conCentres() { return this.conMid; }
  private buildBorders() {
    const c = this.core!, P = c.p1875, d: number[] = [];
    for (const l of c.borders) for (let i = 2; i < l.length; i += 2) { const a0 = l[i - 2], d0 = l[i - 1], a1 = a0 + wrap180(l[i] - a0), d1 = l[i + 1], n = Math.max(1, Math.ceil(Math.max(Math.abs(d1 - d0), Math.abs(a1 - a0) * Math.cos(d0 * RAD)) / 2)); let p = mulT(P, sph(a0, d0)); for (let k = 1; k <= n; k++) { const q = mulT(P, sph(a0 + (a1 - a0) * k / n, d0 + (d1 - d0) * k / n)); d.push(...p, ...q, 0, 0); p = q; } }
    this.border = this.lines(d);
  }
  addDso(list: Dso[]) {
    this.dsos = [...this.dsos, ...list].sort((a, b) => (dsoMag(a) ?? 99) - (dsoMag(b) ?? 99)); const gl = this.gl, d: number[] = [];
    for (const o of this.dsos) { const k = DSO_KIND(o.t); if (o.t === '*' || o.t === 'Other' || (o.t === '**' && !o.m)) continue; d.push(...o.dir, (o.a ?? 0) / 60 * RAD, (o.b ?? o.a ?? 0) / 60 * RAD, (o.pa ?? 0) * RAD, k, this.dsoLimit(o), o.sb ? clamp((26 - o.sb) / 5, 0.25, 0.9) : 0.35); }
    if (this.dsoVao) gl.deleteVertexArray(this.dsoVao.vao);
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); const q = this.buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buf(new Float32Array(d)); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 3, gl.FLOAT, false, 36, i * 12); gl.vertexAttribDivisor(i + 1, 1); }
    this.dsoVao = { vao, n: d.length / 9 }; this.draw();
  }
  /** At which star limit the symbol appears: by magnitude; large nebulae without a magnitude by their size. */
  private dsoLimit(o: Dso) { const m = dsoMag(o) ?? (o.a ? clamp(13.5 - 3 * Math.log10(Math.max(o.a, 1)), 7.6, 13) : 14); return o.m ? Math.min(m, 8) - 2.6 : o.c ? Math.min(m, 9.5) - 1.6 : o.n ? m : m + 0.7; }
  /** Fewer symbols in a wide view, so that the constellations stay readable. */
  /** Deep-sky markers are a chart, not a picture: they follow the darkness of the place at night, not the daylight or the Moon of this moment. */
  private get dsoMax() { const dark = this.layers.air ? Math.min(NELM[this.bortle], 6.5) : 6.4; return dark + (this.fov < 75 ? 4.1 * Math.log10(75 / this.fov) : 0) + 0.6 - 1.2 * smooth(38, 70, this.fov); }
  private get dsoMask() { let m = 0; DSO_LAYER.forEach((k, i) => { if (this.layers[k]) m |= 1 << i; }); return m; }
  get dsoList() { return this.dsos; }
  setLand(l: Land) {
    this.land = l; const d = skyline(l), gl = this.gl; this.landNow = d; gl.bindTexture(gl.TEXTURE_2D, this.landTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, d.length / 2, 1, 0, gl.RG, gl.FLOAT, d);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this.draw();
  }
  /** Altitude of the skyline in an azimuth, degrees. */
  ground(az: number) { const n = this.landNow.length / 2; return this.layers.land ? this.landNow[(Math.round(az / 360 * n) % n + n) % n * 2] : 0; }

  /* ---------- time and place */
  get ms() { return this.live ? Date.now() : this.rate === 0 ? this.base : this.base + (performance.now() - this.t0) * this.rate; }
  setTime(ms: number, rate = this.rate) { this.base = clamp(ms, -5.4e12, 4.1e12); this.t0 = performance.now(); this.rate = rate; this.live = false; this.draw(); }
  setRate(r: number) { this.setTime(this.ms, r); }
  now() { this.live = true; this.rate = 1; this.draw(); }
  setPlace(p: Place) { this.place = p; this.smallNow.t = NaN; this.solarAt = NaN; this.draw(); }
  private bodies() {
    if (this.f.ms === this.solarAt && this.solar.size) return;
    for (const n of SOLAR) this.solar.set(n, solar(this.f, n)); this.solarAt = this.f.ms;
  }

  /* ---------- directions */
  dirOf(t: Target, f = this.f): V | null {
    switch (t.kind) {
      case 'solar': return f === this.f ? this.solar.get(t.name)!.dir : solar(f, t.name, false).dir;
      case 'moon': return moonsOf(f, f === this.f ? this.solar.get(t.planet)! : solar(f, t.planet, false)).find((m) => m.name === t.name)?.dir ?? null;
      case 'small': return smallPos(f, t.s).dir;
      case 'sat': { const s = this.sats?.one(f, t.id); return s ? mulT(f.hor, s.h) : null; }
      case 'con': case 'meteor': case 'star': case 'dso': case 'point': return apparent(f, t.dir);
    }
  }
  private toH(u: V): V { const h = mul(this.f.hor, u); return this.layers.air ? bend(h) : h; }
  /** Screen position in css px of a horizon direction, or null when it is behind. */
  xy(h: V): [number, number, number] | null { const v = mul(this.viewM, h); if (v[2] < (this.cam ? 0.08 : -0.5)) return null; const k = (this.cam ? 1 / v[2] : 2 / (1 + v[2])) * this.scale; return [this.w / 2 + v[0] * k, this.h / 2 - v[1] * k, v[2]]; }
  private get scale() { return this.cam ? this.h / 2 / Math.tan(this.fov * RAD / 2) : this.h / 2 / (2 * Math.tan(this.fov * RAD / 4)); }                         // css px for one unit of the projection
  private ray(x: number, y: number): V { const a = (x - this.w / 2) / this.scale, b = (this.h / 2 - y) / this.scale, k = 4 / (4 + a * a + b * b); if (this.cam) return mulT(this.viewM, norm([a, b, 1])); return mulT(this.viewM, [a * k, b * k, 2 * k - 1]); }
  /** J2000 direction under a point of the screen. */
  under(x: number, y: number): V { const h = this.ray(x, y); let t = h; for (let i = 0; i < 4 && this.layers.air; i++) t = norm(add(t, add(h, bend(t), -1))); return norm(add(mulT(this.f.hor, t), this.f.vel, -1)); }
  private upH(): V { return this.eq ? norm(mulT(transpose(this.f.hor), mulT(this.f.eqd, [0, 0, this.place.lat < 0 ? -1 : 1]))) : [0, 0, 1]; }
  private get centre(): V {                                                                                // horizon frame
    if (this.compass && this.look) return this.look.f;
    if (this.eq) return mul(this.f.hor, mulT(this.f.eqd, sph(this.ra, this.de)));
    return sph(-this.az, this.alt);
  }
  private aim(h: V) {
    const [l, b] = lonlat(h); this.az = (360 - l) % 360; this.alt = clamp(b, -89.9, 89.9);
    const [r, d] = lonlat(mul(this.f.eqd, mulT(this.f.hor, h))); this.ra = r; this.de = clamp(d, -89.9, 89.9);
  }
  setEq(on: boolean) { const c = this.centre; this.eq = on; this.aim(c); this.draw(); }
  lookAt(az: number, alt: number, fov = this.fov) { this.follow = false; this.go(() => sph(-az, alt), fov); }
  setView(az: number, alt: number, fov: number) { this.follow = false; this.fly = null; this.fov = clamp(fov, 0.02, 130); this.aim(sph(-az, alt)); this.draw(); }
  private go(to: () => V, fov: number, then?: () => void) {
    const a = this.centre; this.spin = { x: 0, y: 0 };
    if (this.reduced || this.compass) { if (!this.compass) this.aim(to()); if (!this.cam) this.fov = fov; then?.(); this.draw(); return; }
    this.fly = { t: performance.now(), dur: 500 + 700 * Math.min(1, angle(a, to()) / 1.5 + Math.abs(Math.log(fov / this.fov)) / 6), from: a, to, f0: this.fov, f1: fov, then }; this.draw();
  }
  /** Move to an object and stay on it. */
  goTo(t: Target, fov?: number) { this.sel = t; const at = () => { const u = this.dirOf(t); return u ? this.toH(u) : this.centre; }; this.follow = false; this.go(at, clamp(fov ?? this.fov, 0.02, 130), () => { this.follow = t.kind !== 'con' || !this.eq; this.emit(true); }); }
  select(t: Target | null) { if (!t || !this.sel || keyOf(t) !== keyOf(this.sel)) this.follow = false; this.sel = t; this.draw(); this.emit(true); }
  unfollow() { this.follow = false; this.emit(true); this.draw(); }
  zoom(k: number, x = this.w / 2, y = this.h / 2) {
    if (this.cam) { const c = this.cam, F = this.h / 2 / Math.tan(clamp(this.fov * k, 5, 150) * RAD / 2); c.fl = clamp(2 * Math.atan(this.camHalf() / F) / RAD, 30, 110); this.camFit(); this.emit(true); this.draw(); return; }
    const f = clamp(this.fov * k, 0.02, 130), a = this.ray(x, y); this.fly = null; this.fov = f;
    if (!this.follow && !this.compass && (x !== this.w / 2 || y !== this.h / 2)) { const b = this.ray(x, y); this.shift(a, b); }
    this.draw();
  }
  private shift(a: V, b: V) {                                        // turn the view so that what was at b comes to a
    const p = (v: V): [number, number] => { if (this.eq) return lonlat(mul(this.f.eqd, mulT(this.f.hor, v))); const [l, d] = lonlat(v); return [-l, d]; }, [a0, a1] = p(a), [b0, b1] = p(b), c = this.eq ? this.de : this.alt, lim = 1.5 * this.fov;
    const dl = clamp(wrap180(a0 - b0), -lim / Math.max(0.1, Math.cos(c * RAD)), lim / Math.max(0.1, Math.cos(c * RAD))), db = clamp(a1 - b1, -lim, lim);
    if (this.eq) this.aim(mul(this.f.hor, mulT(this.f.eqd, sph(this.ra + dl, clamp(this.de + db, -89.9, 89.9))))); else this.aim(sph(-(this.az + dl), clamp(this.alt + db, -89.9, 89.9)));
  }
  drag(x0: number, y0: number, x1: number, y1: number) {
    if (this.compass) { const k = 1 / this.scale / RAD; this.compassOff -= (x1 - x0) * k; this.draw(); return; }
    if (this.follow) this.follow = false; this.fly = null; this.setMatrix(); this.shift(this.ray(x0, y0), this.ray(x1, y1)); this.draw();
  }
  fling(vx: number, vy: number) { if (!this.reduced && !this.compass && !this.follow) { this.spin = { x: vx, y: vy }; this.draw(); } }
  stop() { this.spin = { x: 0, y: 0 }; this.fly = null; }
  /** Turns the camera view on (fl in degrees) or off; the map gets back its own field of view. */
  setCam(fl: number | null) { if (fl === null) { if (this.cam) this.fov = this.fovKeep; this.cam = null; } else { if (!this.cam) this.fovKeep = this.fov; this.cam = { fl: clamp(fl, 30, 110), vw: this.cam?.vw ?? 0, vh: this.cam?.vh ?? 0 }; this.camFit(); } this.emit(true); this.draw(); }
  setCamFl(fl: number) { if (!this.cam) return; this.cam.fl = clamp(fl, 30, 110); this.camFit(); this.emit(true); this.draw(); }
  camVideo(vw: number, vh: number) { if (!this.cam || (vw === this.cam.vw && vh === this.cam.vh)) return; this.cam.vw = vw; this.cam.vh = vh; this.camFit(); this.emit(true); this.draw(); }
  /** Half of the long side of the video in css px of the screen; the video covers the stage (object-fit: cover). */
  private camHalf() { const c = this.cam!; return c.vw && c.vh ? Math.max(c.vw, c.vh) / 2 * Math.max(this.w / c.vw, this.h / c.vh) : Math.max(this.w, this.h) / 2; }
  private camFit() { if (this.cam) this.fov = 2 * Math.atan(this.h / 2 * Math.tan(this.cam.fl * RAD / 2) / this.camHalf()) / RAD; }
  setCompass(on: boolean) { this.compass = on; if (!on && this.look) this.aim(this.look.f); this.look = null; this.follow = false; this.emit(true); this.draw(); }
  /** Direction of the back of the phone and of its upper edge: x east, y north, z up. */
  setLook(f: V, up: V) { const o = this.compassOff * RAD, c = Math.cos(o), s = Math.sin(o), r = (v: V): V => { const n = v[1], w = -v[0]; return [n * c + w * s, w * c - n * s, v[2]]; }, a = r(f), b = r(up), k = this.look ? 0.22 : 1; this.look = { f: norm(add(this.look?.f ?? a, add(a, this.look?.f ?? a, -1), k)), up: norm(add(this.look?.up ?? b, add(b, this.look?.up ?? b, -1), k)) }; this.draw(); }
  private setMatrix() { const f = this.centre, up = this.compass && this.look ? this.look.up : this.upH(); let r = cross(f, up); if (Math.hypot(...r) < 1e-4) r = cross(f, sph(-this.az + 180, 0)); r = norm(r); this.viewM = [...r, ...cross(r, f), ...f]; }

  /* ---------- frame */
  resize(w: number, h: number, want: number) { const px = Math.min(want, this.maxPx); this.w = Math.max(1, w); this.h = Math.max(1, h); this.px = px; for (const c of [this.cv, this.over]) { c.width = Math.round(this.w * px); c.height = Math.round(this.h * px); } this.camFit(); this.render(); }
  draw() { this.dirty = true; this.kick(); }
  private kick() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.tick); }
  private emit(now = false) { const t = performance.now(); if (!now && t - this.snapAt < 120) return; this.snapAt = t; const c = this.centre, [l, b] = lonlat(c);
    this.snap = { ms: this.f.ms, rate: this.live ? 1 : this.rate, live: this.live, fov: this.fov, az: (360 - l) % 360, alt: b, lim: this.lim, follow: this.follow, compass: this.compass, sunAlt: altaz(this.f, this.solar.get('Sun')!.dir, false).alt, pending: this.pending, fl: this.cam?.fl ?? 0 }; this.subs.forEach((f) => f()); }
  private tick = (t: number) => {
    this.raf = 0; if (this.dead || document.hidden) return;
    const gap = t - this.last, dt = Math.min(50, gap); this.last = t; let more = false;
    if (Math.hypot(this.spin.x, this.spin.y) > 0.02) { const s = this.spin; this.setMatrix(); this.shift(this.ray(this.w / 2, this.h / 2), this.ray(this.w / 2 + s.x * dt, this.h / 2 + s.y * dt)); const k = Math.exp(-dt / 260); s.x *= k; s.y *= k; more = this.dirty = true; }
    if (this.fly) more = this.dirty = true;
    if (this.rate !== 0 || this.live) {                              // the sky moves: redraw as often as a movement of a third of a pixel needs
      const speed = Math.abs(this.live ? 1 : this.rate) * 15 / 3600 * RAD * this.scale * this.px, wait = clamp(330 / Math.max(speed, 1e-6), 0, 1000);
      if (wait < 17) { more = this.dirty = true; } else { clearTimeout(this.timer); this.timer = setTimeout(() => this.draw(), wait); }
    }
    if (this.dirty) { this.dirty = false; const a = performance.now(); this.render(); this.stats.ms = this.stats.ms * 0.9 + (performance.now() - a) * 0.1; this.stats.frames++; this.gauge(a); }
    if (more) this.kick();
  };
  private slow = 16; private slowN = 0; private maxPx = 9; private fence: WebGLSync | null = null;
  /** Measures when the graphics chip has finished a picture. A weak one gets a coarser picture instead of a jerky one. */
  private gauge(from: number) {
    if (this.fence || this.px <= 1) return; const gl = this.gl, f = (this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)); if (!f) return; gl.flush();
    const look = () => {
      if (this.dead) return; const ms = performance.now() - from; if (gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED && ms < 1000) { setTimeout(look, 4); return; }
      gl.deleteSync(f); this.fence = null; this.slow = this.slow * 0.8 + Math.min(ms, 250) * 0.2; this.slowN = this.slow > 40 ? this.slowN + 1 : 0;
      if (this.slowN > 8) { this.slowN = 0; this.slow = 16; this.maxPx = Math.max(1, this.px * 0.7); this.resize(this.w, this.h, this.maxPx); }
    }; setTimeout(look, 4);
  }
  private timer: ReturnType<typeof setTimeout> | undefined;
  wake = () => { if (!document.hidden) this.draw(); };

  private common(p: Prog, hor: M3, ab: V, air: boolean) { const gl = this.gl; gl.useProgram(p.p); gl.uniformMatrix3fv(p.u('uHor'), true, hor); gl.uniformMatrix3fv(p.u('uView'), true, this.viewM); gl.uniform2f(p.u('uScale'), this.scale * 2 / this.w, this.scale * 2 / this.h); gl.uniform1f(p.u('uAir'), air ? 1 : 0); gl.uniform1f(p.u('uCam'), this.cam ? 1 : 0); gl.uniform3f(p.u('uAb'), ...ab); gl.uniform1f(p.u('uPx'), this.px); gl.uniform2f(p.u('uPxSize'), this.w * this.px / 2, this.h * this.px / 2); }
  private drawLines(l: Lines, hor: M3, ab: V, col: [number, number, number, number], width: number, dash = 0, air = this.layers.air) { if (!l.n) return; const gl = this.gl, p = this.prog.line; this.common(p, hor, ab, air); gl.uniform4f(p.u('uCol'), ...col); gl.uniform1f(p.u('uWidth'), width); gl.uniform1f(p.u('uDash'), dash); gl.bindVertexArray(l.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.n); }
  /** Magnitude of the faintest star to show: darkness of the place, twilight, Moon, and how far the view is zoomed in. */
  private limit(sunAlt: number) {
    const zoomIn = this.fov < 75 ? 4.1 * Math.log10(75 / this.fov) : 0; if (!this.layers.air) return Math.min(6.4 + zoomIn, 12);
    const T = [[-18, 0], [-12, 0.6], [-9, 1.6], [-6, 3.2], [-3, 5.6], [0, 8.2], [6, 10.6]]; let d = 0; if (sunAlt >= 6) d = 10.6; else for (let i = 1; i < T.length; i++) if (sunAlt > T[i - 1][0] && sunAlt <= T[i][0]) d = T[i - 1][1] + (T[i][1] - T[i - 1][1]) * (sunAlt - T[i - 1][0]) / (T[i][0] - T[i - 1][0]);
    const m = this.solar.get('Moon')!, ma = altaz(this.f, m.dir).alt, moon = ma > 0 ? 1.7 * this.moonLight(m) * smooth(0, 35, ma) : 0;
    return Math.min(Math.min(NELM[this.bortle], 6.5) - Math.max(d, moon * (1 - smooth(-9, 0, sunAlt))) + zoomIn, 12);
  }

  /** Light of the Moon, 0..1: by phase, and almost nothing while it stands in the shadow of the Earth. */
  private moonLight(m: Solar) { const s = this.earthShadow(m); return m.frac ** 2 * (s[3] > 0 ? clamp((Math.hypot(s[0], s[1]) - s[2] + 1) / 2, 0.002, 1) : 1); }
  render() {
    if (this.dead || !this.w) return; const gl = this.gl, L = this.layers;
    const ms = this.ms; if (ms !== this.f.ms || this.f.place !== this.place) { this.f = frame(ms, this.place); this.bodies(); }
    const f = this.f;
    if (this.fly) { const F = this.fly, k = clamp((performance.now() - F.t) / F.dur, 0, 1), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, to = F.to(); const w = angle(F.from, to), s = Math.sin(w); const dir = w < 1e-5 ? to : w > 3.1 ? norm(add(F.from, add(to, F.from, -1), e + 0.001)) : norm(add(F.from.map((c) => c * Math.sin((1 - e) * w) / s) as V, to, Math.sin(e * w) / s)); this.aim(dir); this.fov = Math.exp(Math.log(F.f0) + (Math.log(F.f1) - Math.log(F.f0)) * e); if (k >= 1) { this.fly = null; F.then?.(); } }
    else if (this.follow && this.sel && !this.compass) { const u = this.dirOf(this.sel); if (u) this.aim(this.toH(u)); }
    this.setMatrix();
    const sun = this.solar.get('Sun')!, moon = this.solar.get('Moon')!, sunH = this.toH(sun.dir), moonH = this.toH(moon.dir), sunAlt = altaz(f, sun.dir, false).alt, moonAlt = altaz(f, moon.dir).alt;
    // part of the Sun covered by the Moon (by diameter); the day gets darker only close to totality
    const sep = angle(sun.dir, moon.dir), cover = clamp((sun.rad + moon.rad - sep) / (2 * sun.rad), 0, 1), dim = L.air ? 1 - 0.985 * smooth(0.9, 1, cover) - 0.35 * smooth(0.4, 0.95, cover) * (cover < 0.95 ? 1 : 0) * 0.4 : 1, eclipse = smooth(0.985, 1, cover) * (sunAlt > 0 ? 1 : 0);
    this.lim = this.cam ? Math.min(5.2 + (this.fov < 60 ? 4.1 * Math.log10(60 / this.fov) : 0), 8.5) : eclipse > 0 ? this.limit(-7 * eclipse + sunAlt * (1 - eclipse)) : this.limit(sunAlt);   // camera: a chart over the picture, the same by day and by night
    const day = L.air && !this.cam ? smooth(-5, 8, sunAlt) * dim : 0, light = L.air ? Math.max(smooth(-8, 10, sunAlt) * dim, 0.05 * moon.frac * smooth(0, 30, moonAlt)) : 0;
    gl.viewport(0, 0, this.cv.width, this.cv.height); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    if (this.cam) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    else { const p = this.prog.sky, mw = L.milky ? this.picture('milkyway') : null; this.common(p, f.hor, [0, 0, 0], L.air); gl.uniform3f(p.u('uSunH'), ...sunH); gl.uniform3f(p.u('uMoonH'), ...moonH); gl.uniform1f(p.u('uSunAlt'), sunAlt); gl.uniform1f(p.u('uDim'), dim);
      gl.uniform1f(p.u('uMoonL'), moonAlt > -2 ? this.moonLight(moon) * smooth(-2, 12, moonAlt) : 0); const pol = L.air ? [0, 0, 0.03, 0.09, 0.2, 0.36, 0.56, 0.8, 1.1, 1.5][this.bortle] : 0; gl.uniform1f(p.u('uPol'), pol);
      const eye = this.lim - (this.fov < 75 ? 4.1 * Math.log10(75 / this.fov) : 0); gl.uniform1f(p.u('uMw'), mw ? smooth(3.6, 6.5, eye) * (L.air ? [1, 1, 1, 0.9, 0.75, 0.5, 0.3, 0.15, 0.05, 0][this.bortle] : 0.85) : 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, mw); gl.uniform1i(p.u('uMilky'), 0); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const k = this.night ? 0.75 : 1;
    if (L.gridHor) this.grid('hor', [1, 0, 0, 0, 1, 0, 0, 0, 1], [0.42 * k, 0.55 * k, 0.42 * k, 0.34], false);
    if (L.gridEq) this.grid('eq', mm(f.hor, transpose(f.eqd)), [0.4 * k, 0.56 * k, 0.82 * k, 0.36], L.air);
    if (L.ecliptic) this.circle('ecl', mm(f.hor, transpose(f.ect)), [0.95, 0.74, 0.3, 0.6], 7);
    if (L.meridian) this.drawLines(this.meridian(), [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0], [0.55, 0.85, 0.55, 0.5], 1.1, 0, false);
    if (L.borders && this.core) { if (!this.border) this.buildBorders(); this.drawLines(this.border!, f.hor, f.vel, [0.62, 0.46, 0.36, 0.5], 1, 5); }
    const fade = 1 - 0.8 * day;
    if (L.lines && this.con) { if (this.cam) this.drawLines(this.con, f.hor, f.vel, [0.62 * k, 0.78 * k, 1, 0.85], 1); else this.drawLines(this.con, f.hor, f.vel, [0.36 * k, 0.5 * k, 0.72 * k, 0.5 * fade * smooth(0.4, 4, this.fov)], 1.15); }
    if (this.sel?.kind === 'con' && this.core && this.stars) { if (this.conHi?.id !== this.sel.id) { const d: number[] = []; for (const l of this.core.lines[this.sel.id] ?? []) for (let i = 1; i < l.length; i++) this.segs(this.starDir(l[i - 1]), this.starDir(l[i]), d, 5 * RAD, 1, 1); this.conHi = { id: this.sel.id, l: this.lines(d, this.conHi?.l) }; } this.drawLines(this.conHi.l, f.hor, f.vel, [1, 0.62, 0.36, 0.95], 2); }
    if (L.dso && this.dsoVao && this.dsoMask) { const p = this.prog.dso; this.common(p, f.hor, f.vel, L.air); gl.uniform1f(p.u('uLim'), this.dsoMax); gl.uniform1i(p.u('uMask'), this.dsoMask); gl.uniform1f(p.u('uGlow'), 0.8); gl.bindVertexArray(this.dsoVao.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.dsoVao.n); }
    gl.blendFunc(gl.ONE, gl.ONE);
    if (L.stars) { if (this.bright) this.drawStars(this.bright, f.hor, f.vel); this.drawTiles(); }
    this.hits = []; this.drawBodies(day, cover);
    if (this.cam) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.circle('hz', [1, 0, 0, 0, 1, 0, 0, 0, 1], [1, 0.62 * k, 0.4 * k, 0.75], 0); }                 // the real ground is in the picture: only the line of the horizon
    else if (L.land) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const p = this.prog.land; gl.useProgram(p.p); gl.uniformMatrix3fv(p.u('uView'), true, this.viewM); gl.uniform2f(p.u('uScale'), this.scale * 2 / this.w, this.scale * 2 / this.h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.landTex); gl.uniform1i(p.u('uLine'), 0); gl.uniform1f(p.u('uLight'), light); const warm = L.air ? [0, 0, 0.005, 0.01, 0.02, 0.035, 0.05, 0.07, 0.09, 0.11][this.bortle] : 0; gl.uniform3f(p.u('uWarm'), warm, warm * 0.8, warm * 0.62); gl.uniform1f(p.u('uAlpha'), 1); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    this.overlay(day); this.emit();
  }

  private drawStars(l: Layer, hor: M3, ab: V, lim = this.lim, boost = 1) { const gl = this.gl, p = this.prog.star; this.common(p, hor, ab, this.layers.air); gl.uniform1f(p.u('uYears'), this.f.years); gl.uniform1f(p.u('uLim'), lim); gl.uniform1f(p.u('uExt'), this.layers.air ? 0.2 : 0); gl.uniform1f(p.u('uBoost'), boost * (this.h < 700 ? 0.92 : 1) * (this.cam ? 1.4 : 1)); gl.bindVertexArray(l.vao); gl.drawArrays(gl.POINTS, 0, l.n); }
  private drawTiles() {
    const c = norm(add(mulT(this.f.hor, this.centre), this.f.vel, -1)), reach = Math.atan(Math.hypot(this.w, this.h) / 2 / this.scale / 2) * 2;
    TIERS.forEach((t, k) => {
      if (this.lim < t.lo + 0.35) return; const { c: cc, r } = this.centres[k], want: [number, number][] = [];
      cc.forEach((v, i) => { const d = angle(v, c); if (d < r + reach) want.push([d, i]); });
      want.sort((a, b) => a[0] - b[0]);
      for (const [, i] of want) { const l = this.tiles[k].get(String(i)); if (l) this.drawStars(l, this.f.hor, this.f.vel); else if (!this.asked.has(`${k}/${i}`) && this.pending < 8) { this.asked.add(`${k}/${i}`); this.pending++; loadTile(k, i).then((s) => { if (!this.dead) this.tiles[k].set(String(i), this.layer(s)); }).catch(() => { setTimeout(() => this.asked.delete(`${k}/${i}`), 8000); }).finally(() => { this.pending--; this.draw(); }); } }
    });
  }
  private points(d: { v: V; m: number; c: number }[], hor: M3, ab: V, lim = this.lim, air = this.layers.air) {
    if (!d.length) return; const gl = this.gl, n = d.length, A = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n), new Float32Array(n)]; d.forEach((x, i) => { A[0].set(x.v, i * 3); A[2][i] = x.m; A[3][i] = x.c; });
    this.dyn.b.forEach((b, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, A[i], gl.DYNAMIC_DRAW); });
    const keep = this.layers.air; this.layers.air = air; this.drawStars({ vao: this.dyn.vao, n, src: null as unknown as Stars }, hor, ab, lim); this.layers.air = keep;
  }
  private disc(s: { dir: V; rad: number }, o: { kind: number; pic?: string; tint: V; sun: V; pole?: V; axis?: M3; flat?: number; ring?: boolean; shade?: [number, number, number, number]; day: number }) {
    const gl = this.gl, p = this.prog.disc, [e, n] = eastNorth(s.dir), tex = o.pic ? this.picture(o.pic) : null, ring = o.ring ? this.picture('ring', false) : null; gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.common(p, this.f.hor, [0, 0, 0], this.layers.air);
    gl.uniform3f(p.u('uDir'), ...s.dir); gl.uniform3f(p.u('uE'), ...e); gl.uniform3f(p.u('uN'), ...n); gl.uniform3f(p.u('uSun'), ...o.sun); gl.uniform3f(p.u('uPole'), ...(o.pole ?? [0, 0, 1] as V)); gl.uniform3f(p.u('uTint'), ...o.tint); gl.uniformMatrix3fv(p.u('uAxis'), true, o.axis ?? [1, 0, 0, 0, 1, 0, 0, 0, 1]);
    gl.uniform1f(p.u('uR'), Math.tan(s.rad)); gl.uniform1f(p.u('uPad'), ring ? 2.3 : 1.06); gl.uniform1f(p.u('uFlat'), o.flat ?? 0); gl.uniform1f(p.u('uPxR'), s.rad * this.scale * this.px); gl.uniform1f(p.u('uKind'), o.kind); gl.uniform1f(p.u('uHasTex'), tex ? 1 : 0); gl.uniform1f(p.u('uRing'), ring ? 1 : 0); gl.uniform1f(p.u('uDay'), o.day); gl.uniform4f(p.u('uShade'), ...(o.shade ?? [0, 0, 0, 0]));
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ring); gl.uniform1i(p.u('uRingTex'), 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(p.u('uTex'), 0);
    if (!this.discVao) { this.discVao = gl.createVertexArray()!; gl.bindVertexArray(this.discVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
    gl.bindVertexArray(this.discVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  private discVao: WebGLVertexArrayObject | null = null;
  private hit(h: V, r: number, t: Target, w: number) { const p = this.xy(h); if (p && p[0] > -20 && p[1] > -20 && p[0] < this.w + 20 && p[1] < this.h + 20) this.hits.push({ x: p[0], y: p[1], r, t, w }); return p; }
  private drawBodies(day: number, cover: number) {
    const f = this.f, L = this.layers, gl = this.gl; this.labels = []; this.moons = [];
    if (L.small && this.small.length) {
      if (!(Math.abs(f.ms - this.smallNow.t) < 6e5)) this.smallNow = { t: f.ms, list: this.small.map((s) => { const p = smallPos(f, s); return { s, dir: p.dir, mag: p.mag }; }).sort((a, b) => a.mag - b.mag) };
      const now = this.smallNow.list.filter((x) => x.mag < this.lim).map((x) => (this.sel?.kind === 'small' && this.sel.s === x.s ? { ...x, dir: smallPos(f, x.s).dir } : x)); this.points(now.map((x) => ({ v: x.dir, m: x.mag, c: x.s.kind === 'com' ? 0.2 : 0.75 })), f.hor, [0, 0, 0]);
      for (const x of now) { const p = this.hit(this.toH(x.dir), 5, { kind: 'small', s: x.s }, x.mag + 0.5); if (p) this.labels.push({ x: p[0], y: p[1], s: x.s.name, pr: 30 - x.mag, c: x.s.kind === 'com' ? '#8fe3d0' : '#c9b79a', f: '500 12px "Nerdlife Sans", system-ui, sans-serif', dx: 8, dy: 4 }); }
    }
    if (L.planets) {
      const list = SOLAR.map((n) => this.solar.get(n)!).sort((a, b) => b.dist - a.dist);
      for (const s of list) {
        const target: Target = { kind: 'solar', name: s.name }, r = s.rad * this.scale, h = this.toH(s.dir), p = this.xy(h); if (!p) continue;
        const inside = p[0] > -r * 2.4 - 60 && p[1] > -r * 2.4 - 60 && p[0] < this.w + r * 2.4 + 60 && p[1] < this.h + r * 2.4 + 60, lum = s.name === 'Sun' || s.name === 'Moon';
        if (!lum && s.mag > this.lim + 0.3 && r < 2) continue; if (!inside) continue; const under = L.land && r < 20 && h[2] < 0.6 && !(this.sel?.kind === 'solar' && this.sel.name === s.name) && Math.asin(h[2]) / RAD < this.ground((360 - lonlat(h)[0]) % 360) - 0.3; if (under) continue;
        gl.blendFunc(gl.ONE, gl.ONE); if (!lum && r < 7) this.points([{ v: s.dir, m: s.mag - 0.6, c: CI[s.name] ?? 0.6 }], f.hor, [0, 0, 0], this.lim);
        const ms = r > 1.2 ? moonsOf(f, s) : [], show = ms.filter((m) => (m.m < this.lim + 1.5 || r > 12) && m.name !== ''); if (ms.length) this.moons = ms;
        const dots = (front: boolean) => { const d = show.filter((m) => m.front === front && !(m.hidden && !m.front)); gl.blendFunc(gl.ONE, gl.ONE); this.points(d.filter((m) => m.rad * this.scale < 2).map((m) => ({ v: m.dir, m: m.shadow ? m.m + 5 : m.m - 1, c: 0.7 })), f.hor, [0, 0, 0], Math.max(this.lim, 11.5)); for (const m of d) if (m.rad * this.scale >= 2) this.disc(m, { kind: 0, tint: m.shadow ? [0.08, 0.06, 0.05] : [0.8, 0.76, 0.7], sun: s.sun, day: day * 0.9 }); };
        dots(false);
        const size = lum ? Math.max(s.rad, (s.name === 'Sun' ? 7 : 8) / this.scale) : s.rad;       // the Sun and the Moon never get smaller than 8 px: their shape is the message
        if (r > 1.6 || lum) this.disc({ dir: s.dir, rad: size }, { kind: s.name === 'Sun' ? 1 : s.name === 'Moon' ? 2 : 0, pic: PIC[s.name], tint: TINT[s.name], sun: s.sun, pole: s.pole, axis: s.axis, flat: s.name === 'Jupiter' ? 0.0649 : s.name === 'Saturn' ? 0.098 : 0, ring: s.name === 'Saturn', shade: s.name === 'Moon' ? this.earthShadow(s) : undefined, day: s.name === 'Sun' ? 0 : day * 0.9 });
        dots(true);
        const rr = Math.max(size * this.scale, 4); this.hits.push({ x: p[0], y: p[1], r: rr, t: target, w: -8 });
        this.labels.push({ x: p[0], y: p[1], s: bodyName(s.name, this.lang), pr: 100, c: lum ? '#ffe9b8' : '#ffd79a', f: '600 13px "Nerdlife Sans", system-ui, sans-serif', dx: rr * (s.name === 'Saturn' && r > 4 ? 1.9 : 1) + 6, dy: 4, must: true });
        for (const m of show) if (!m.hidden || m.front) { const q = this.hit(this.toH(m.dir), Math.max(3, m.rad * this.scale), { kind: 'moon', name: m.name, planet: s.name }, m.m); if (q && r > 5) this.labels.push({ x: q[0], y: q[1], s: bodyName(m.name, this.lang), pr: 60 - m.m, c: '#cfd6de', f: '500 12px "Nerdlife Sans", system-ui, sans-serif', dx: 7, dy: 4 }); }
      }
    }
    gl.blendFunc(gl.ONE, gl.ONE); void cover;
    if (L.sats && this.sats) { const d = this.sats.at(f).filter((s) => s.h[2] > 0); this.points(d.map((s) => ({ v: s.h, m: (s.main ? this.lim - 6 : this.lim - 2.2) + (s.lit ? 0 : 2), c: s.lit ? 0.5 : 1.6 })), [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0], this.lim, false); for (const s of d) { const p = this.hit(s.h, 4, { kind: 'sat', id: s.id, name: s.name }, 4); if (p && (s.main || this.fov < 25)) this.labels.push({ x: p[0], y: p[1], s: s.name, pr: s.main ? 70 : 8, c: s.lit ? '#9fe6a8' : '#7f9a86', f: '500 12px "Nerdlife Sans", system-ui, sans-serif', dx: 8, dy: 4 }); } }
  }
  /** Shadow of the Earth in the plane of the Moon, in Moon radii (Danjon rule: the atmosphere makes the Earth 1/85 larger for the parallax). */
  private earthShadow(m: Solar): [number, number, number, number] {
    const f = this.f, anti = norm(f.earth), moon = add(m.dir.map((c) => c * m.dist) as V, f.site), dm = Math.hypot(...moon), ds = Math.hypot(...f.earth), pm = Math.asin(6378.137 / 149597870.7 / dm) * (1 + 1 / 85 - 1 / 594), ps = Math.asin(6378.137 / 149597870.7 / ds), ss = Math.asin(695700 / 149597870.7 / ds), rm = Math.asin(1737.4 / 149597870.7 / dm), u = norm(moon);
    if (angle(anti, u) > 3 * RAD) return [0, 0, 0, 0]; const [e, n] = eastNorth(u), d = add(anti, u, -1); return [dot(d, e) / rm, dot(d, n) / rm, (pm + ps - ss) / rm, (pm + ps + ss) / rm];
  }

  /* ---------- grids */
  private gridStep() { for (const s of [30, 15, 10, 5, 2, 1, 0.5, 0.25]) if (s * RAD * this.scale < 190) return s; return 0.25; }
  private grid(id: 'hor' | 'eq', m: M3, col: [number, number, number, number], air: boolean) {
    const c = lonlat(mulT(m, this.centre)), st = this.gridStep(), dl = id === 'eq' ? [30, 15, 10, 5, 2.5, 1.25, 0.625, 0.3125].find((s) => s <= st * 1.3) ?? 0.3125 : st, reach = Math.min(180, this.fov * Math.max(1, this.w / this.h) * 0.75 + st), near = reach < 60, cl = near ? Math.round(c[0] / dl) : 0, cb = near ? Math.round(c[1] / st) : 0, key = `${st}/${cl}/${cb}/${Math.round(Math.log(this.fov) * 4)}`; let g = this.gridCache.get(id);
    if (g?.key !== key) {
      const d: number[] = [], b0 = near ? Math.max(-90, (cb - Math.ceil(reach / st)) * st) : -90, b1 = near ? Math.min(90, (cb + Math.ceil(reach / st)) * st) : 90, wide = near ? reach / Math.max(0.05, Math.cos(Math.min(89, Math.abs(c[1]) + reach / 2) * RAD)) : 180, all = wide >= 180, l0 = all ? 0 : (cl - Math.ceil(wide / dl)) * dl, l1 = all ? 360 - dl : (cl + Math.ceil(wide / dl)) * dl, sub = Math.min(5, st / 2);
      for (let l = l0; l <= l1 + 1e-6; l += dl) { const top = l % 90 === 0 ? 90 : 90 - st; for (let b = Math.max(b0, -top); b < Math.min(b1, top) - 1e-6; b += sub) d.push(...sph(l, b), ...sph(l, Math.min(b + sub, top)), 0, 0); }
      for (let b = b0; b <= b1 + 1e-6; b += st) if (Math.abs(b) < 90) for (let l = l0; l < (all ? 360 : l1) - 1e-6; l += sub) d.push(...sph(l, b), ...sph(l + sub, b), 0, 0);
      g = { key, l: this.lines(d, g?.l) }; this.gridCache.set(id, g);
    }
    this.drawLines(g.l, m, [0, 0, 0], col, 1, 0, air);
  }
  private circle(id: string, m: M3, col: [number, number, number, number], dash: number) { let g = this.gridCache.get(id); if (!g) { const d: number[] = []; for (let l = 0; l < 360; l += 2) d.push(...sph(l, 0), ...sph(l + 2, 0), 0, 0); g = { key: '', l: this.lines(d) }; this.gridCache.set(id, g); } this.drawLines(g.l, m, [0, 0, 0], col, 1.2, dash); }
  private meridian() { let g = this.gridCache.get('mer'); if (!g) { const d: number[] = []; for (let a = 0; a < 180; a += 2) { const p = (x: number): V => [Math.cos(x * RAD), 0, Math.sin(x * RAD)]; d.push(...p(a), ...p(a + 2), 0, 0); } g = { key: '', l: this.lines(d) }; this.gridCache.set('mer', g); } return g.l; }

  /* ---------- names, selection and frames: 2D canvas */
  private labels: Label[] = [];
  private overlay(day: number) {
    const g = this.g, W = this.w, H = this.h, L = this.layers, f = this.f, out = this.labels, font = '"Nerdlife Sans", system-ui, sans-serif'; g.setTransform(this.px, 0, 0, this.px, 0, 0); g.clearRect(0, 0, W, H);
    const inside = (p: [number, number, number] | null): p is [number, number, number] => !!p && p[0] > -10 && p[1] > -10 && p[0] < W + 10 && p[1] < H + 10, hid = (h: V) => this.cam ? h[2] < 0 : L.land && h[2] < 0.6 && Math.asin(h[2]) / RAD < this.ground((360 - lonlat(h)[0]) % 360);
    const discs = this.hits.filter((x) => x.t.kind === 'solar' && x.r > 12), covered = (p: [number, number, number]) => discs.some((x) => Math.hypot(x.x - p[0], x.y - p[1]) < x.r);       // stars behind the Moon or a planet
    if (this.stars && L.stars) {
      const s = this.stars, c = norm(add(mulT(f.hor, this.centre), f.vel, -1)), reach = Math.cos(Math.min(Math.PI, Math.atan(Math.hypot(W, H) / 2 / this.scale / 2) * 2)), max = this.lim, named = clamp(1.9 + (75 - Math.min(75, this.fov)) / 16 + (this.fov < 20 ? (20 - this.fov) / 8 : 0), 0, max - 1.2);
      const scan = (st: Stars, tier: number, tile: number) => { for (let i = 0; i < st.n; i++) { if (st.mag[i] > max) { if (tier < 0 || st.mag[i] > max + 0.1) break; continue; } const k = i * 3; if (st.pos[k] * c[0] + st.pos[k + 1] * c[1] + st.pos[k + 2] * c[2] < reach) continue; const d = this.starDir(i, st), h = this.toH(apparent(f, d)), p = this.xy(h); if (!inside(p) || covered(p)) continue;
        this.hits.push({ x: p[0], y: p[1], r: 1, w: st.mag[i], t: { kind: 'star', i, tier, tile, dir: d, mag: st.mag[i], ci: st.ci[i], name: tier < 0 ? this.nameOf.get(i) ?? this.desig[i]?.long ?? '' : '' } });
        if (tier < 0 && L.names && st.mag[i] < named && !hid(h)) { const n = this.nameOf.get(i), t = n ? starName(n, this.lang) : this.fov < 45 ? this.desig[i]?.short : ''; if (t) out.push({ x: p[0], y: p[1], s: t, pr: 50 - st.mag[i] * 5 + (n ? 4 : -8), c: n ? `rgba(214,222,236,${0.92 - day * 0.5})` : 'rgba(160,176,204,.85)', f: `500 ${n ? 12.5 : 12}px ${font}`, dx: 6 + Math.max(0, (max - st.mag[i]) * 0.55), dy: 4 }); } } };
      scan(s, -1, 0); if (this.fov < 12) this.tiles.forEach((m, k) => m.forEach((l, id) => scan(l.src, k, +id)));
    }
    if (L.dso && this.dsoMask) { const max = this.dsoMax, mask = this.dsoMask, show = clamp(6.3 + (60 - Math.min(60, this.fov)) / 12 + (this.fov < 10 ? 2 : 0), 0, 14); for (const o of this.dsos) { const m = this.dsoLimit(o); if (m > max || !(mask >> DSO_KIND(o.t) & 1)) continue; const h = this.toH(apparent(f, o.dir)), p = this.xy(h); if (!inside(p)) continue; const r = Math.max(5, (o.a ?? 0) / 120 * RAD * this.scale); this.hits.push({ x: p[0], y: p[1], r: Math.min(r, 40), t: { kind: 'dso', o, dir: o.dir }, w: m + 1 }); if (L.names && m < show && !hid(h) && this.fov < 100) out.push({ x: p[0], y: p[1], s: o.m ? `M${o.m}` : o.id.replace(/^NGC /, ''), pr: 36 - m * 2 + (o.m ? 5 : 0), c: 'rgba(150,200,190,.92)', f: `500 11.5px ${font}`, dx: Math.min(r, 60) * 0.75 + 5, dy: -4 }); } }
    if (L.names && L.lines) for (const [id, c] of this.conMid) { const h = this.toH(apparent(f, c)), p = this.xy(h); if (!inside(p) || hid(h)) continue; this.hits.push({ x: p[0], y: p[1], r: 2, t: { kind: 'con', id, dir: c }, w: 9 }); if (this.fov > 12) out.push({ x: p[0], y: p[1], s: conName(id, this.lang), pr: 44, c: `rgba(120,150,200,${0.95 - day * 0.55})`, f: `600 ${this.fov < 60 ? 14 : 12.5}px ${font}`, dx: 0, dy: 0, mid: true }); }
    if (L.meteors && day < 0.02) for (const r of this.radiants) if (r.active) { const h = this.toH(apparent(f, r.dir)), p = this.xy(h); if (!inside(p) || hid(h)) continue; g.strokeStyle = 'rgba(255,196,120,.85)'; g.lineWidth = 1.3; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.moveTo(p[0] + Math.cos(a) * 4, p[1] + Math.sin(a) * 4); g.lineTo(p[0] + Math.cos(a) * 9, p[1] + Math.sin(a) * 9); } g.stroke(); this.hits.push({ x: p[0], y: p[1], r: 9, t: { kind: 'meteor', code: r.code, dir: r.dir }, w: 2 }); out.push({ x: p[0], y: p[1], s: r.name, pr: 47, c: '#ffc478', f: `500 12px ${font}`, dx: 13, dy: 4 }); }
    for (const m of this.marks) { const p = this.xy(this.toH(apparent(f, m.dir))); if (inside(p)) { g.strokeStyle = '#6cb6ff'; g.lineWidth = 1.5; g.beginPath(); g.arc(p[0], p[1], 13, 0, 7); g.stroke(); } }
    // directions on the horizon
    const N = { en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], pl: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], de: ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'] }[this.lang]; N.forEach((s, i) => { const p = this.xy(sph(-i * 45, 0)); if (inside(p) && (i % 2 === 0 || this.fov < 100)) { g.font = `700 ${i % 2 ? 12 : 15}px ${font}`; g.textAlign = 'center'; g.fillStyle = i % 2 ? 'rgba(236,180,150,.8)' : '#ff9d78'; if (this.cam) { g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(s, p[0], p[1] + 18); } g.fillText(s, p[0], p[1] + 18); out.push({ x: p[0], y: p[1] + 14, s: '', pr: 999, c: '', f: g.font, dx: -10, dy: 0, must: true }); } });
    if (L.gridHor || L.gridEq) this.gridNumbers(g, font);
    // names: the most important first, none over another
    out.sort((a, b) => b.pr - a.pr); const C = 22, cols = Math.ceil(W / C) + 2, used = new Uint8Array(cols * (Math.ceil(H / 15) + 3)); g.textAlign = 'left'; let n = 0; const most = W < 600 ? 46 : 110, cam = !!this.cam; if (cam) { g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.72)'; }     // camera: a dark edge keeps names readable on a bright picture
    for (const l of out) { if (n > most && !l.must) break; g.font = l.f; const w = l.s ? this.width(l.s, l.f) : 20, x = l.mid ? l.x - w / 2 : l.x + l.dx, y = l.y + l.dy; if (x > W || x + w < 0 || y < 0 || y > H + 12) continue; const c0 = Math.max(0, Math.floor(x / C)), c1 = Math.min(cols - 1, Math.floor((x + w) / C)), r0 = Math.max(0, Math.floor((y - 10) / 15)), r1 = Math.max(0, Math.floor((y + 1) / 15)); let free = true; for (let r = r0; r <= r1 && free; r++) for (let c = c0; c <= c1; c++) if (used[r * cols + c]) { free = false; break; } if (!free && !l.must) continue; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) used[r * cols + c] = 1; if (l.s) { if (cam) g.strokeText(l.s, x, y); g.fillStyle = l.c; g.fillText(l.s, x, y); n++; } }
    for (const fld of this.fields) this.field(g, fld, font);
    this.mark(g, font);
  }
  private widths = new Map<string, number>();
  private width(s: string, f: string) { const k = f + s; let w = this.widths.get(k); if (w === undefined) { w = this.g.measureText(s).width; if (this.widths.size > 4000) this.widths.clear(); this.widths.set(k, w); } return w; }
  private gridNumbers(g: CanvasRenderingContext2D, font: string) {
    const L = this.layers, id = L.gridHor ? 'hor' : 'eq', m: M3 = id === 'hor' ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : mm(this.f.hor, transpose(this.f.eqd)), st = this.gridStep(), dl = id === 'eq' ? [30, 15, 10, 5, 2.5, 1.25, 0.625, 0.3125].find((s) => s <= st * 1.3) ?? 0.3125 : st, c = lonlat(mulT(m, this.centre)); g.font = `500 11px ${font}`; g.fillStyle = id === 'hor' ? 'rgba(150,200,150,.8)' : 'rgba(140,180,240,.85)'; g.textAlign = 'left';
    const num = (x: number) => (Math.abs(x - Math.round(x)) < 1e-6 ? String(Math.round(x)) : x.toFixed(st < 0.5 ? 2 : 1)), cb = Math.round(c[1] / st) * st, cl = Math.round(c[0] / dl) * dl;
    for (let i = -14; i <= 14; i++) { const b = cb + i * st, l = cl + i * dl; if (Math.abs(b) < 90) { const p = this.xy(mul(m, sph(cl, b))); if (p && p[1] > 60 && p[1] < this.h - 60) g.fillText(`${b > 0 ? '+' : ''}${num(b)}°`.replace('-', '−'), p[0] + 4, p[1] - 4); } if (i && Math.abs(cb) < 88) { const p = this.xy(mul(m, sph(l, cb))); if (p && p[0] > 10 && p[0] < this.w - 40) { const v = ((l % 360) + 360) % 360; g.fillText(id === 'hor' ? `${num((360 - v) % 360)}°` : `${Math.floor(v / 15 + 1e-6)}h${v % 15 > 1e-4 ? ` ${num((v % 15) * 4)}m` : ''}`, p[0] + 4, p[1] + 13); } } }
  }
  /** Centre of the frames: the selected object, otherwise the middle of the view. */
  private field(g: CanvasRenderingContext2D, F: Field, font: string) {
    const u = this.sel ? this.dirOf(this.sel) : null, c = u ?? mulT(this.f.hor, this.centre), [e, n] = eastNorth(c), at = (x: number, y: number) => this.xy(this.toH(norm(add(add(c, e, Math.tan(x * RAD)), n, Math.tan(y * RAD))))); g.strokeStyle = '#ff8a5c'; g.fillStyle = '#ffb394'; g.lineWidth = 1.5; g.font = `600 12px ${font}`; g.textAlign = 'center';
    const path = (P: ([number, number, number] | null)[], close = true) => { if (P.some((p) => !p)) return; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p![0], p![1]) : g.moveTo(p![0], p![1]))); if (close) g.closePath(); g.stroke(); };
    let top: [number, number, number] | null = null;
    if (F.shape === 'circle') { const P = Array.from({ length: 72 }, (_, i) => at(Math.sin(i * 5 * RAD) * F.d / 2, Math.cos(i * 5 * RAD) * F.d / 2)); path(P); top = P.reduce((a, p) => (p && (!a || p[1] < a[1]) ? p : a), null as typeof top); }
    else { const a = F.rot * RAD, rot = (x: number, y: number) => at(x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)), sx = F.w * (1 - F.overlap), sy = F.h * (1 - F.overlap); g.globalAlpha = F.nx * F.ny > 1 ? 0.75 : 1; for (let i = 0; i < F.nx; i++) for (let j = 0; j < F.ny; j++) { const x = (i - (F.nx - 1) / 2) * sx, y = (j - (F.ny - 1) / 2) * sy, P = [rot(x - F.w / 2, y - F.h / 2), rot(x + F.w / 2, y - F.h / 2), rot(x + F.w / 2, y + F.h / 2), rot(x - F.w / 2, y + F.h / 2)]; path(P); for (const p of P) if (p && (!top || p[1] < top[1])) top = p; } g.globalAlpha = 1; const t = rot(0, (sy * (F.ny - 1) + F.h) / 2), t2 = rot(0, (sy * (F.ny - 1) + F.h) / 2 * 1.08); if (t && t2) path([t, t2], false); }
    if (top && top[1] > 14) g.fillText(F.label, top[0], top[1] - 7);
  }
  private mark(g: CanvasRenderingContext2D, font: string) {
    const t = this.sel; if (!t || t.kind === 'con') return; const u = this.dirOf(t); if (!u) return; const h = this.toH(u), p = this.xy(h), m = 34;
    if (p && p[0] > 0 && p[1] > 0 && p[0] < this.w && p[1] < this.h) { let r = 15; if (t.kind === 'solar') r = Math.max(15, this.solar.get(t.name)!.rad * this.scale * (t.name === 'Saturn' ? 2.4 : 1.12) + 5); if (t.kind === 'dso') r = Math.max(15, (t.o.a ?? 0) / 120 * RAD * this.scale + 7); if (r > this.h) return; g.strokeStyle = '#ff8a5c'; g.lineWidth = 1.8; g.beginPath(); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; g.moveTo(p[0] + Math.cos(a - 0.42) * r, p[1] + Math.sin(a - 0.42) * r); g.arc(p[0], p[1], r, a - 0.42, a + 0.42); } g.stroke(); return; }
    // outside of the view: an arrow at the edge shows the shortest way
    const v = mul(this.viewM, h), a = Math.atan2(-v[1], v[0]), k = Math.min((this.w / 2 - m) / Math.abs(Math.cos(a) || 1e-9), (this.h / 2 - m - 70) / Math.abs(Math.sin(a) || 1e-9)), x = this.w / 2 + Math.cos(a) * k, y = this.h / 2 + Math.sin(a) * k; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#ff8a5c'; g.beginPath(); g.moveTo(15, 0); g.lineTo(-7, 9); g.lineTo(-2, 0); g.lineTo(-7, -9); g.fill(); g.restore(); g.font = `600 12px ${font}`; g.textAlign = 'center'; g.fillText(`${Math.round(Math.acos(clamp(v[2], -1, 1)) / RAD)}°`, x - Math.cos(a) * 24, y - Math.sin(a) * 24 + 4);
  }

  /** Best object at a point of the screen. */
  pick(x: number, y: number, touch: boolean): Target | null {
    const R = touch ? 26 : 15; let best: Target | null = null, s = 1e9;
    for (const h of this.hits) { const d = Math.max(0, Math.hypot(h.x - x, h.y - y) - h.r); if (d > R) continue; const q = d * (touch ? 0.35 : 0.6) + h.w; if (q < s) { s = q; best = h.t; } }
    return best;
  }
}
export { fromAltAz };
