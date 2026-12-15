// The globe of the Moon: real elevation, true sunlight with shadows near the terminator, finer tiles only where you look.
// World axes are fixed in the Moon: X = 90 E, Y = north, Z = 0 N 0 E (facing the Earth). Unit = 1737.4 km.
import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Line, LineBasicMaterial, DataTexture, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Mesh, NoColorSpace, PerspectiveCamera, RedFormat, RepeatWrapping, RGBAFormat, Scene,
  ShaderMaterial, Texture, Vector3, WebGLRenderer, type IUniform,
} from 'three';
import { LIGHT, bitmap, half, heightAt, unpack, type Grid } from './relief';
import { Walk, type Patch } from './walk';
import type { V3 } from './astro';

export type Quality = 'high' | 'light';
export type View = { lat: number; lon: number; /** distance from the point looked at, Moon radii */ range: number; /** 0 = straight down */ tilt: number; heading: number; roll: number };
export type Mark = { id: string; lat: number; lon: number; /** metres over the ground */ up?: number; /** distance from the centre in Moon radii, for things in orbit (then lat, lon and up are not used) */ r?: number; /** with r: position in world axes */ at?: [number, number, number] };
/** A path in orbit, points in world axes (Moon radii), drawn as a thin line hidden by the Moon. */
export type Path = { id: string; pts: Float32Array; color: number; strong?: boolean };
export type Placed = { id: string; x: number; y: number; visible: boolean };
export type Options = {
  canvas: HTMLCanvasElement; asset: (name: string) => string; quality: Quality; still: boolean; saveData: boolean;
  onFrame: (marks: Placed[]) => void; onView: (v: View) => void; onPick: (lat: number, lon: number, reach: number) => void; /** a tap at a pixel; true when it was used (on a label), then onPick is not called */ onTap?: (x: number, y: number) => boolean; onMove: (byHand: boolean) => void; onLoading: (n: number) => void; onLost: (lost: boolean) => void; onMissing: () => void;
};
const RAD = Math.PI / 180, RM = 1737.4, FOV = 30;
export const MIN_RANGE = 0.035, MAX_RANGE = 40;   // far enough for the high orbits of ARTEMIS
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
export const dir = (lat: number, lon: number, out = new Vector3()) => out.set(Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD));
export const maxTilt = (range: number) => 78 * clamp((1.1 - range) / 0.9, 0, 1);

const VERT = /* glsl */`
  uniform sampler2D uHeight; uniform float uUp;
  in vec2 ll; out vec3 vDir; out vec3 vPos; out vec2 vUv;
  void main() {
    vUv = vec2(ll.x / 6.28318531 + 0.5, 0.5 - ll.y / 3.14159265);
    vDir = vec3(cos(ll.y) * sin(ll.x), sin(ll.y), cos(ll.y) * cos(ll.x));
    vPos = vDir * (1.0 + textureLod(uHeight, vUv, 0.0).r / 1737.4 * uUp);
    gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  }`;
const FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D uColor, uEast, uNorth, uHeight, uTileColor, uTileEast, uTileNorth;
  uniform vec3 uSun, uEye, uEarth, uSel; uniform vec2 uSelR; uniform vec4 uTile; uniform float uMix, uUp, uGlow, uReady, uGain; uniform int uSteps;
  in vec3 vDir; in vec3 vPos; in vec2 vUv; out vec4 color;
  ${LIGHT}
  float shade(vec3 up) {
    float el = dot(up, uSun);
    if (el > 0.3) return 1.0;
    if (el < -0.11 || uReady < 0.5) return smoothstep(-0.005, 0.005, el);
    vec3 p = up * (1.0 + (texture(uHeight, vUv).r + 0.25) / 1737.4);
    float s = 0.0016, lit = 1.0, grow = uSteps > 12 ? 1.22 : 1.42;
    for (int i = 0; i < 26; i++) {
      if (i >= uSteps) break;
      vec3 q = p + uSun * s; float r = length(q); q /= r;
      float h = textureLod(uHeight, vec2(atan(q.x, q.z) / 6.28318531 + 0.5, 0.5 - asin(clamp(q.y, -1.0, 1.0)) / 3.14159265), 0.0).r / 1737.4;
      lit = min(lit, 0.5 + (r - 1.0 - h) / (s * 0.022 + 0.0002));
      if (lit < 0.0 || r > 1.0062) break;
      s *= grow;
    }
    return clamp(lit, 0.0, 1.0) * smoothstep(-0.11, -0.09, el);
  }
  void main() {
    vec3 up = normalize(vDir);
    vec3 alb = texture(uColor, vUv).rgb; vec2 s = vec2(texture(uEast, vUv).r, texture(uNorth, vUv).r);
    if (uMix > 0.0) {
      vec2 t = (vUv * vec2(8.0, 4.0) - uTile.xy) * (1024.0 / 1040.0) + 8.0 / 1040.0;
      alb = mix(alb, texture(uTileColor, t).rgb, uMix); s = mix(s, vec2(texture(uTileEast, t).r, texture(uTileNorth, t).r), uMix);
    }
    alb = toLinear(alb);
    vec3 e = normalize(vec3(up.z, 0.0, -up.x) + vec3(1e-6, 0.0, 0.0)), n = cross(up, e);
    vec3 nrm = normalize(up - uUp * (e * slope(s.x) + n * slope(s.y)));
    vec3 v = normalize(uEye - vPos);
    vec3 c = alb * lunar(nrm, uSun, v) * shade(up) * uGain;
    c += alb * vec3(0.55, 0.72, 1.0) * uGlow * max(dot(nrm, uEarth), 0.0) + alb * 0.0035;
    c = toScreen(c);
    if (uSelR.x > 0.0) {                                             // ring around the chosen feature
      float a = acos(clamp(dot(up, uSel), -1.0, 1.0)), w = fwidth(a) * 1.3;
      float k = 1.0 - smoothstep(0.0, w, abs(a - uSelR.x) - w * 0.6);
      c = mix(c, vec3(1.0, 0.74, 0.25), k * 0.95);
    }
    color = vec4(c, 1.0);
  }`;

type Tile = { mesh: Mesh; mat: ShaderMaterial; x: number; y: number; centre: Vector3; state: 'none' | 'busy' | 'ready' | 'failed'; used: number; tex: Texture[]; ctl?: AbortController };

export class MoonScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private cam = new PerspectiveCamera(FOV, 1, 0.01, 30);
  private tiles: Tile[] = [];
  private shared: Record<string, IUniform>;
  private grid: Grid | null = null;
  private view: View = { lat: 0, lon: 0, range: 3.4, tilt: 0, heading: 0, roll: 0 };
  private w = 1; private h = 1; private dpr = 1;
  private dirty = true; private raf = 0; private dead = false; private last = 0; private busy = 0; private anyFade = false;
  private marks: Mark[] = []; private markPos: Vector3[] = []; private paths = new Map<string, Line>();
  private flight: { from: View; to: View; t0: number; ms: number; hop: number; done?: () => void } | null = null;
  private spin: { lat: number; lon: number } | null = null;
  private off: (() => void)[] = [];
  private baseReady = false;
  walk: Walk | null = null;
  /** free part of the frame on the right and at the bottom, CSS pixels (panels cover the rest) */
  private inset = { right: 0, bottom: 0 };

  constructor(private o: Options) {
    this.renderer = new WebGLRenderer({ canvas: o.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(0x000000, 1);
    const one = (v: number[], f: typeof RGBAFormat | typeof RedFormat = RGBAFormat) => { const t = new DataTexture(new Uint8Array(v), 1, 1, f); t.needsUpdate = true; return t; };
    const flat = one([128], RedFormat), zero = new DataTexture(new Uint16Array([0]), 1, 1, RedFormat, HalfFloatType);
    zero.needsUpdate = true;
    this.shared = {
      uColor: { value: one([90, 88, 86, 255]) }, uEast: { value: flat }, uNorth: { value: flat }, uHeight: { value: zero }, uSun: { value: new Vector3(0, 0, 1) }, uEarth: { value: new Vector3(0, 0, 1) }, uEye: { value: new Vector3() },
      uSel: { value: new Vector3() }, uSelR: { value: { x: 0, y: 0 } }, uUp: { value: 1 }, uGlow: { value: 0.01 }, uGain: { value: 1.55 }, uReady: { value: 0 }, uSteps: { value: o.quality === 'high' ? 26 : 12 },
    };
    const N = o.quality === 'high' ? 80 : 44, index: number[] = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; index.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
    const idx = new BufferAttribute(new Uint16Array(index), 1);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
      const ll = new Float32Array((N + 1) ** 2 * 2);
      for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++) { ll[k++] = ((x + i / N) / 8 * 360 - 180) * RAD; ll[k++] = (90 - (y + j / N) / 4 * 180) * RAD; }
      const g = new BufferGeometry();
      g.setAttribute('ll', new BufferAttribute(ll, 2)); g.setIndex(idx);
      const mat = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...this.shared, uTileColor: { value: null }, uTileEast: { value: null }, uTileNorth: { value: null }, uTile: { value: { x, y, z: 0, w: 0 } }, uMix: { value: 0 } } });
      const mesh = new Mesh(g, mat);
      mesh.frustumCulled = false; this.scene.add(mesh);
      this.tiles.push({ mesh, mat, x, y, centre: dir(90 - (y + 0.5) * 45, (x + 0.5) * 45 - 180), state: 'none', used: 0, tex: [] });
    }
    this.listen();
    this.loadBase();
    this.raf = requestAnimationFrame(this.tick);
  }

  /* ---------- pictures ---------- */
  private texture(b: ImageBitmap | null, red: boolean, wrap = false) {
    const t = new Texture(b as unknown as HTMLImageElement);
    t.flipY = false; t.colorSpace = NoColorSpace; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.premultiplyAlpha = false;
    t.wrapS = wrap ? RepeatWrapping : ClampToEdgeWrapping; t.anisotropy = Math.min(this.o.quality === 'high' ? 8 : 4, this.renderer.capabilities.getMaxAnisotropy());
    if (red) t.format = RedFormat;
    t.onUpdate = () => { b?.close(); t.onUpdate = null; };       // the graphics card has its own copy now
    t.needsUpdate = true;
    return t;
  }
  private count(n: number) { this.busy += n; this.o.onLoading(this.busy); }
  private async loadBase() {
    this.count(1);
    const relief = async (name: string) => {
      const [e, n] = await bitmap(this.o.asset(name));
      if (this.dead) return;
      const a = [this.shared.uEast.value, this.shared.uNorth.value] as Texture[];
      this.shared.uEast.value = this.texture(e, true, true); this.shared.uNorth.value = this.texture(n, true, true);
      a.forEach((t) => t.dispose()); this.dirty = true;
    };
    try {
      await Promise.all([
        bitmap(this.o.asset('base-color-v1.webp')).then(([b]) => { if (!this.dead) { this.shared.uColor.value = this.texture(b, false, true); this.dirty = true; } }),
        relief('base-relief-1k-v1.webp'),
      ]);
      this.baseReady = true;
    } catch { if (!this.dead) this.o.onMissing(); } // the files of the map, not the graphics card
    this.count(-1);
    if (this.dead) return;
    // second step: elevation (shape, shadows, heights) and finer slopes
    this.count(1);
    await Promise.allSettled([this.heights(), this.o.saveData ? null : relief('base-relief-v1.webp')]);
    this.count(-1);
  }
  private gridWait: Promise<Grid | null> | null = null;
  heights() {
    return (this.gridWait ??= fetch(this.o.asset('height-v1.bin')).then((r) => unpack(r, 1440, 720, 5)).then((g) => {
      if (this.dead) return null;
      const d = new Uint16Array(g.m.length);
      for (let i = 0; i < d.length; i++) d[i] = half(g.m[i] / 1000);
      const t = new DataTexture(d, g.w, g.h, RedFormat, HalfFloatType);
      t.wrapS = RepeatWrapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true;
      this.shared.uHeight.value = t; this.shared.uReady.value = 1; this.grid = g; this.placeMarks(); this.dirty = true;
      return g;
    }).catch(() => { this.gridWait = null; return null; }));
  }
  /** Elevation in metres over the 1737.4 km sphere, null until the grid is loaded. */
  elevation(lat: number, lon: number) { return this.grid ? heightAt(this.grid, lat, lon) : null; }

  private wantTiles(now: number) {
    const px = this.h / 2 / Math.tan(FOV / 2 * RAD) * this.dpr;                           // device pixels per radian at distance 1
    const need = !this.walk && px / Math.max(0.05, this.view.range) > 1500 && !this.o.saveData && this.baseReady;
    const limit = this.o.quality === 'high' ? 20 : 9, eye = this.cam.position, look = dir(this.view.lat, this.view.lon);
    const p = new Vector3();
    const seen = need ? this.tiles.filter((t) => {
      // a tile counts when its nearest corner region may be in view
      const a = t.centre.angleTo(look), horizon = Math.acos(clamp(1 / eye.length(), -1, 1));
      if (t.centre.angleTo(eye) > horizon + 0.5) return false;
      return a < 0.5 || [[0, 0], [-.35, -.35], [.35, .35], [-.35, .35], [.35, -.35], [0, .35], [.35, 0], [0, -.35], [-.35, 0]].some(([u, v]) => {
        dir(clamp(90 - (t.y + 0.5 + v) * 45, -89, 89), (t.x + 0.5 + u) * 45 - 180, p);
        if (p.dot(eye) < 1) return false;
        p.project(this.cam);
        return Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.15;
      });
    }).sort((a, b) => a.centre.angleTo(look) - b.centre.angleTo(look)).slice(0, limit) : [];
    for (const t of seen) t.used = now;
    let running = this.tiles.filter((t) => t.state === 'busy').length;
    for (const t of seen) if (t.state === 'none' && running < 3) { running++; this.loadTile(t); }
    for (const t of this.tiles) if (t.state === 'busy' && !seen.includes(t) && now - t.used > 1500) t.ctl?.abort();
    const ready = this.tiles.filter((t) => t.state === 'ready').sort((a, b) => a.used - b.used);
    while (ready.length > limit) { const t = ready.shift()!; if (t.used === now) break; t.tex.forEach((x) => x.dispose()); t.tex = []; t.state = 'none'; t.mat.uniforms.uMix.value = 0; t.mat.uniforms.uTileColor.value = t.mat.uniforms.uTileEast.value = t.mat.uniforms.uTileNorth.value = null; this.dirty = true; }
  }
  private async loadTile(t: Tile) {
    t.state = 'busy'; t.ctl = new AbortController(); this.count(1);
    try {
      const [[c], [e, n]] = await Promise.all(['c', 'r'].map((k) => bitmap(this.o.asset(`t/${k}-${t.x}-${t.y}-v1.webp`), t.ctl!.signal)));
      if (this.dead) return;
      t.tex = [this.texture(c, false), this.texture(e, true), this.texture(n, true)];
      [t.mat.uniforms.uTileColor.value, t.mat.uniforms.uTileEast.value, t.mat.uniforms.uTileNorth.value] = t.tex;
      t.state = 'ready'; this.dirty = this.anyFade = true;
    } catch (x) { t.state = (x as Error).name === 'AbortError' ? 'none' : 'failed'; if (t.state === 'failed') setTimeout(() => { if (t.state === 'failed') t.state = 'none'; this.dirty = true; }, 15000); }
    this.count(-1);
  }

  /* ---------- what is shown ---------- */
  setLight(sun: V3, earth: V3, glow: number) {
    (this.shared.uSun.value as Vector3).set(...sun).normalize(); (this.shared.uEarth.value as Vector3).set(...earth).normalize(); this.shared.uGlow.value = 0.028 * glow;
    this.walk?.setLight(sun, earth); this.dirty = true;
  }
  select(p: { lat: number; lon: number; km: number } | null) {
    if (p) dir(p.lat, p.lon, this.shared.uSel.value as Vector3);
    (this.shared.uSelR.value as { x: number }).x = p ? Math.max(p.km / 2, 6) / RM : 0; this.dirty = true;
  }
  setMarks(m: Mark[]) { this.marks = m; this.placeMarks(); this.walk?.setMarks(m); this.dirty = true; }
  private placeMarks() { this.markPos = this.marks.map((m) => (m.at ? new Vector3(...m.at) : dir(m.lat, m.lon).multiplyScalar(1 + ((this.grid ? heightAt(this.grid, m.lat, m.lon) : 0) + (m.up ?? 0)) / 1e3 / RM + 0.0005))); }
  /** Orbits: replaces all paths. */
  setPaths(list: Path[]) {
    const keep = new Set(list.map((p) => p.id));
    for (const [id, l] of this.paths) if (!keep.has(id)) { this.scene.remove(l); l.geometry.dispose(); (l.material as LineBasicMaterial).dispose(); this.paths.delete(id); }
    for (const p of list) {
      let l = this.paths.get(p.id);
      if (!l) { l = new Line(new BufferGeometry(), new LineBasicMaterial({ transparent: true, depthWrite: false })); l.frustumCulled = false; this.scene.add(l); this.paths.set(p.id, l); }
      const g = l.geometry, a = g.getAttribute('position') as BufferAttribute | undefined;
      if (a && a.array.length === p.pts.length) { (a.array as Float32Array).set(p.pts); a.needsUpdate = true; } else g.setAttribute('position', new BufferAttribute(p.pts, 3));
      const m = l.material as LineBasicMaterial; m.color.setHex(p.color); m.opacity = p.strong ? 1 : 0.6;
    }
    this.dirty = true;
  }
  setInset(right: number, bottom: number) { if (right !== this.inset.right || bottom !== this.inset.bottom) { this.inset = { right, bottom }; this.resizeNow(); } }
  getView(): View { return { ...this.view }; }
  setView(v: Partial<View>) { this.flight = null; this.spin = null; Object.assign(this.view, v); this.clampView(); this.dirty = true; }
  fly(to: Partial<View>, done?: () => void) {
    if (this.walk) this.leaveWalk();
    const from = { ...this.view }, t: View = { ...from, ...to }, a = dir(from.lat, from.lon).angleTo(dir(t.lat, t.lon));
    this.spin = null;
    t.range = clamp(t.range, MIN_RANGE, MAX_RANGE); t.tilt = Math.min(t.tilt, maxTilt(t.range));
    for (const k of ['heading', 'roll'] as const) { const d = ((t[k] - from[k] + 540) % 360 + 360) % 360 - 180; from[k] = t[k] - d; }
    if (this.o.still) { this.view = t; this.clampView(); this.dirty = true; this.flight = null; done?.(); return; }
    const zoom = Math.abs(Math.log(t.range / from.range));
    this.flight = { from, to: t, t0: performance.now(), ms: clamp(900 + a * 1300 + zoom * 500, 900, a > 2.9 ? 2600 : 4200), hop: a > 2.9 && from.range > 3 ? 0 : Math.max(0, a * 0.9 - Math.max(from.range, t.range) * 0.6), done };
    this.dirty = true;
  }
  zoom(f: number) { this.setView({ range: this.view.range * f }); this.o.onMove(true); }
  get moving() { return !!this.flight; }
  setPaused(p: boolean) { if (p) { cancelAnimationFrame(this.raf); this.raf = 0; } else if (!this.raf && !this.dead) { this.dirty = true; this.last = 0; this.raf = requestAnimationFrame(this.tick); } }

  /* ---------- walk ---------- */
  async enterWalk(p: Patch, start: { lat: number; lon: number } | null) {
    const g = await this.heights();
    if (this.dead || !g) throw new Error('no elevation');
    const w = await Walk.load(p, g, this.o.asset, this.o.quality, this.shared.uColor.value as Texture, this.o.still);
    if (this.dead) { w.dispose(); return; }
    this.walk?.dispose(); this.flight = null;
    this.walk = w; w.resize(this.w, this.h); w.setMarks(this.marks); if (start) w.place(start.lat, start.lon);
    this.dirty = true;
    return w;
  }
  leaveWalk() { if (!this.walk) return; const p = this.walk.where(); this.walk.dispose(); this.walk = null; this.view = { ...this.view, lat: p.lat, lon: p.lon, range: Math.max(0.12, this.view.range), roll: 0 }; this.dirty = true; }

  /* ---------- camera ---------- */
  private clampView() {
    const v = this.view;
    v.range = clamp(v.range, MIN_RANGE, MAX_RANGE); v.lat = clamp(v.lat, -90, 90); v.lon = ((v.lon + 540) % 360 + 360) % 360 - 180; v.tilt = clamp(v.tilt, 0, maxTilt(v.range)); v.heading = (v.heading % 360 + 360) % 360;
  }
  private aim() {
    const v = this.view, up = dir(v.lat, v.lon), a = v.lon * RAD, e = new Vector3(Math.cos(a), 0, -Math.sin(a)), n = new Vector3().crossVectors(up, e);
    const H = v.heading * RAD, T = v.tilt * RAD, f = n.clone().multiplyScalar(Math.cos(H)).addScaledVector(e, Math.sin(H));
    const ground = 1 + (this.grid ? heightAt(this.grid, v.lat, v.lon) / 1e3 / RM : 0), target = up.clone().multiplyScalar(ground);
    const pos = target.clone().addScaledVector(up, Math.cos(T) * v.range).addScaledVector(f, -Math.sin(T) * v.range);
    const p = pos.clone().normalize(), la = Math.asin(p.y) / RAD, lo = Math.atan2(p.x, p.z) / RAD, floor = 1 + ((this.grid ? heightAt(this.grid, la, lo) : 0) / 1e3 + 4) / RM;
    if (pos.length() < floor) pos.setLength(floor);                                                     // never under the mountains
    this.cam.position.copy(pos);
    this.cam.up.copy(f).multiplyScalar(Math.cos(T)).addScaledVector(up, Math.sin(T)).applyAxisAngle(target.clone().sub(pos).normalize(), v.roll * RAD);
    this.cam.lookAt(target);
    const alt = pos.length() - 1; this.cam.near = Math.max(0.0008, alt * 0.12); this.cam.far = alt + (this.paths.size ? 50 : 3); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    (this.shared.uEye.value as Vector3).copy(pos);
    // close to the ground the eye gets used to a low Sun
    const low = clamp(1 - up.dot(this.shared.uSun.value as Vector3) / 0.5, 0, 1), near = clamp((1.2 - v.range) / 0.8, 0, 1);
    this.shared.uGain.value = 1.55 * (1 + 1.1 * low * near);
  }
  private tick = (now: number) => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.016; this.last = now;
    if (this.walk) { if (this.walk.step(dt) || this.dirty) { this.dirty = false; this.walk.render(this.renderer); this.o.onFrame(this.walk.placed()); } return; }
    if (this.flight) {
      const f = this.flight, k = clamp((now - f.t0) / f.ms, 0, 1), s = ease(k), a = dir(f.from.lat, f.from.lon), b = dir(f.to.lat, f.to.lon), w = a.angleTo(b);
      const p = w < 1e-5 ? b : w > 2.9 ? dir(f.from.lat + (f.to.lat - f.from.lat) * s, f.from.lon + (((f.to.lon - f.from.lon + 540) % 360 + 360) % 360 - 180) * s) : a.multiplyScalar(Math.sin((1 - s) * w) / Math.sin(w)).addScaledVector(b, Math.sin(s * w) / Math.sin(w));
      const mix = (x: number, y: number) => x + (y - x) * s;
      this.view = { lat: Math.asin(clamp(p.y, -1, 1)) / RAD, lon: Math.atan2(p.x, p.z) / RAD, range: Math.exp(mix(Math.log(f.from.range), Math.log(f.to.range))) + f.hop * Math.sin(Math.PI * s), tilt: 0, heading: mix(f.from.heading, f.to.heading), roll: mix(f.from.roll, f.to.roll) };
      this.view.tilt = Math.min(mix(f.from.tilt, f.to.tilt), maxTilt(this.view.range));
      this.dirty = true;
      if (k >= 1) { this.flight = null; this.view = { ...f.to }; this.clampView(); f.done?.(); }
    } else if (this.spin) {
      this.pan(this.spin.lon * dt, this.spin.lat * dt); const d = Math.exp(-4 * dt); this.spin.lat *= d; this.spin.lon *= d;
      if (Math.hypot(this.spin.lat, this.spin.lon) < 4) this.spin = null;
    }
    if (this.anyFade) {
      this.anyFade = false;
      for (const t of this.tiles) if (t.state === 'ready') { const m = t.mat.uniforms.uMix; if (m.value < 1) { m.value = this.o.still ? 1 : Math.min(1, m.value + dt * 3); this.anyFade = this.dirty = true; } }
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.aim(); this.wantTiles(now);
    this.renderer.render(this.scene, this.cam);
    const eye = this.cam.position, q = new Vector3();
    this.o.onFrame(this.marks.map((m, i) => { const p = this.markPos[i]; q.copy(eye).sub(p); const face = m.r ? !this.behind(eye, p) : q.dot(p) > 0; q.copy(p).project(this.cam); return { id: m.id, x: (q.x + 1) / 2 * this.w, y: (1 - q.y) / 2 * this.h, visible: face && q.z < 1 && Math.abs(q.x) < 1.05 && Math.abs(q.y) < 1.05 }; }));
    this.o.onView({ ...this.view });
  };
  /** Is the point hidden by the sphere of the Moon? */
  private behind(eye: Vector3, p: Vector3) {
    const d = p.clone().sub(eye), a = d.lengthSq(), b = eye.dot(d), c = eye.lengthSq() - 1, q = b * b - a * c;
    if (q < 0) return false;
    const s = (-b - Math.sqrt(q)) / a;
    return s > 0 && s < 1;
  }
  resize(w: number, h: number) { this.w = Math.max(1, w); this.h = Math.max(1, h); this.resizeNow(); }
  private resizeNow() {
    this.dpr = Math.min(window.devicePixelRatio || 1, this.o.quality === 'high' ? 2 : 1.75);
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(this.w, this.h, false);
    this.cam.aspect = this.w / this.h;
    // narrow frames: keep the whole width in view; panels: move the centre to the free part
    this.cam.fov = this.cam.aspect >= 1 ? FOV : 2 * Math.atan(Math.tan(FOV / 2 * RAD) / this.cam.aspect) / RAD;
    if (this.inset.right || this.inset.bottom) this.cam.setViewOffset(this.w, this.h, this.inset.right / 2, this.inset.bottom / 2, this.w, this.h); else this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix(); this.walk?.resize(this.w, this.h); this.dirty = true;
  }

  /* ---------- input ---------- */
  private pan(dx: number, dy: number) {                  // pixels
    const v = this.view, deg = 2 * Math.tan(this.cam.fov / 2 * RAD) * v.range / this.h / RAD, k = Math.min(deg, 0.6), H = (v.heading + v.roll) * RAD;
    const x = -(dx * Math.cos(H) - dy * Math.sin(H)) * k, y = (dy * Math.cos(H) + dx * Math.sin(H)) * k;
    v.lat = clamp(v.lat + y, -90, 90); v.lon += x / Math.max(0.12, Math.cos(v.lat * RAD)); this.clampView(); this.dirty = true;
  }
  /** Point of the surface under a pixel. */
  hit(x: number, y: number) {
    const o = this.cam.position, d = new Vector3(x / this.w * 2 - 1, 1 - y / this.h * 2, 0.5).unproject(this.cam).sub(o).normalize(), b = o.dot(d), c = o.lengthSq() - 1, q = b * b - c;
    if (q < 0) return null;
    const p = o.clone().addScaledVector(d, -b - Math.sqrt(q));
    return { lat: Math.asin(clamp(p.y / p.length(), -1, 1)) / RAD, lon: Math.atan2(p.x, p.z) / RAD, reach: 2 * Math.tan(this.cam.fov / 2 * RAD) * o.distanceTo(p) / this.h * RM };
  }
  private listen() {
    const c = this.o.canvas, on = <K extends keyof HTMLElementEventMap>(n: K, f: (e: HTMLElementEventMap[K]) => void, opt?: AddEventListenerOptions) => { c.addEventListener(n, f as EventListener, opt); this.off.push(() => c.removeEventListener(n, f as EventListener)); };
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch = 0, mid = { x: 0, y: 0 }, ang = 0, vel = { x: 0, y: 0, t: 0 }, right = false;
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: Math.atan2(b.y - a.y, b.x - a.x) / RAD }; };
    on('pointerdown', (e) => {
      try { c.setPointerCapture(e.pointerId); } catch { /* Safari can refuse (NotFoundError): go on without capture */ } pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); this.spin = null; vel = { x: 0, y: 0, t: e.timeStamp };
      if (pts.size === 1) { moved = 0; right = e.button === 2 || e.ctrlKey || e.shiftKey; } else { moved = 99; const t = two(); pinch = t.d; mid = t; ang = t.a; }
    });
    on('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.offsetX - p.x, dy = e.offsetY - p.y;
      p.x = e.offsetX; p.y = e.offsetY; moved += Math.hypot(dx, dy);
      if (moved < 5) return;
      if (this.flight) { this.flight = null; }
      if (pts.size === 1) {
        if (this.walk) { this.walk.look(dx, dy); this.o.onMove(true); return; }
        if (right) { this.setView({ heading: this.view.heading - dx * 0.35, tilt: this.view.tilt - dy * 0.3 }); this.o.onMove(true); return; }
        this.pan(dx, dy); this.o.onMove(true);
        const ms = Math.max(1, e.timeStamp - vel.t), q = Math.min(1, ms / 60);
        vel = { x: vel.x * (1 - q) + dx / ms * 1000 * q, y: vel.y * (1 - q) + dy / ms * 1000 * q, t: e.timeStamp };
      } else if (pts.size === 2) {
        const t = two(), f = pinch / Math.max(20, t.d);
        if (this.walk) this.walk.rise(f);
        else {
          let da = t.a - ang; if (da > 180) da -= 360; if (da < -180) da += 360;
          const low = maxTilt(this.view.range) > 0;
          this.setView({ range: this.view.range * f, ...(low ? { heading: this.view.heading - da, tilt: this.view.tilt - (t.y - mid.y) * 0.25 } : {}) });
          if (!low) this.pan(t.x - mid.x, t.y - mid.y);
        }
        pinch = t.d; mid = t; ang = t.a; this.o.onMove(true);
      }
    });
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size === 0 && e.type === 'pointerup') {
        if (moved < 5 && !right && this.o.onTap?.(e.offsetX, e.offsetY)) { /* a label took it */ }
        else if (moved < 5 && !right && !this.walk) { const h = this.hit(e.offsetX, e.offsetY); if (h) this.o.onPick(h.lat, h.lon, h.reach * 14); }
        else if (moved < 5 && this.walk) { const h = this.walk.hit(e.offsetX, e.offsetY); if (h) this.o.onPick(h.lat, h.lon, h.reach * 14); }
        else if (!this.walk && !right && !this.o.still && moved < 99999 && e.timeStamp - vel.t < 60 && Math.hypot(vel.x, vel.y) > 120) this.spin = { lon: vel.x, lat: vel.y };
      }
    };
    on('pointerup', up); on('pointercancel', up); on('contextmenu', (e) => e.preventDefault());
    // Safari on iPhone: a pinch on the globe must not zoom the page
    for (const g of ['gesturestart', 'gesturechange']) on(g as keyof HTMLElementEventMap, (e) => e.preventDefault(), { passive: false });
    on('wheel', (e) => {
      // a page must scroll past the globe: the wheel zooms only after the globe was used, or with Ctrl / a trackpad pinch
      if (!e.ctrlKey && document.activeElement !== c) return;
      e.preventDefault(); const f = Math.exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.0022));
      if (this.walk) this.walk.rise(f); else this.setView({ range: this.view.range * f });
      this.o.onMove(true);
    }, { passive: false });
    const keys = (e: KeyboardEvent) => {
      if (this.walk) { if (this.walk.key(e.code, e.type === 'keydown', e.shiftKey)) e.preventDefault(); return; }
      if (e.type !== 'keydown' || e.altKey || e.metaKey) return;
      const s = e.shiftKey ? 20 : 60, v = this.view, act: Record<string, () => void> = {
        ArrowLeft: () => this.pan(s, 0), ArrowRight: () => this.pan(-s, 0), ArrowUp: () => this.pan(0, s), ArrowDown: () => this.pan(0, -s), '+': () => this.setView({ range: v.range / 1.2 }), '=': () => this.setView({ range: v.range / 1.2 }), '-': () => this.setView({ range: v.range * 1.2 }),
        '[': () => this.setView({ tilt: v.tilt - 6 }), ']': () => this.setView({ tilt: v.tilt + 6 }), ',': () => this.setView({ heading: v.heading - 10 }), '.': () => this.setView({ heading: v.heading + 10 }),
        Enter: () => { const h = this.hit(this.w / 2 - this.inset.right / 2, this.h / 2 - this.inset.bottom / 2); if (h) this.o.onPick(h.lat, h.lon, h.reach * 40); },
      };
      if (act[e.key]) { e.preventDefault(); this.flight = null; act[e.key](); this.o.onMove(true); }
    };
    on('keydown', keys); on('keyup', keys); on('blur', () => this.walk?.release());
    on('webglcontextlost' as keyof HTMLElementEventMap, (e) => { e.preventDefault(); this.o.onLost(true); });
    on('webglcontextrestored' as keyof HTMLElementEventMap, () => this.o.onLost(false));
  }
  dispose() {
    this.dead = true; cancelAnimationFrame(this.raf); this.off.forEach((f) => f()); this.walk?.dispose();
    for (const t of this.tiles) { t.ctl?.abort(); t.tex.forEach((x) => x.dispose()); t.mesh.geometry.dispose(); t.mat.dispose(); }
    for (const l of this.paths.values()) { l.geometry.dispose(); (l.material as LineBasicMaterial).dispose(); }
    for (const k of ['uColor', 'uEast', 'uNorth', 'uHeight']) (this.shared[k].value as Texture).dispose();
    // Safari frees a WebGL context only on GC: release it now, or page hops pile up live contexts
    this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}
