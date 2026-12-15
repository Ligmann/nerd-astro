// A globe of another moon: one map, light from beside the viewer, turn and zoom by hand. Axes as in scene.ts:
// X = 0 N 90 E, Y = north, Z = 0 N 0 E (towards the planet for moons that keep one face to it). Unit = mean radius.
import { BufferAttribute, BufferGeometry, GLSL3, LinearMipmapLinearFilter, Mesh, PerspectiveCamera, Scene, ShaderMaterial, SRGBColorSpace, Texture, Vector3, WebGLRenderer } from 'three';
import type { Placed } from './scene';

const RAD = Math.PI / 180, FOV = 30;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export type BodyMark = { id: string; lat: number; lon: number };
export type BodyView = { lat: number; lon: number; range: number };

const VERT = /* glsl */`
  in vec3 pos; in vec2 uv0; in vec3 nrm; out vec2 vUv; out vec3 vN;
  void main() { vUv = uv0; vN = nrm; gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0); }`;
const FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D uMap; uniform vec3 uSun; uniform float uReady;
  in vec2 vUv; in vec3 vN; out vec4 color;
  void main() {
    vec3 c = uReady > 0.5 ? texture(uMap, vUv).rgb : vec3(0.22);
    float l = 0.28 + 0.9 * max(dot(normalize(vN), uSun), 0.0);
    color = vec4(c * l, 1.0);
  }`;

export class BodyScene {
  private r: WebGLRenderer; private scene = new Scene(); private cam = new PerspectiveCamera(FOV, 1, 0.01, 50);
  private mat: ShaderMaterial; private mesh: Mesh; private tex: Texture | null = null;
  private v: BodyView = { lat: 10, lon: 0, range: 4.4 }; private w = 1; private h = 1;
  private abc: [number, number, number] = [1, 1, 1]; private marks: BodyMark[] = []; private markPos: Vector3[] = [];
  private dirty = true; private raf = 0; private dead = false; private off: (() => void)[] = [];
  constructor(private o: { canvas: HTMLCanvasElement; onFrame: (p: Placed[]) => void; onTap: (x: number, y: number, hit: { lat: number; lon: number } | null) => void; onView?: (v: BodyView) => void }) {
    this.r = new WebGLRenderer({ canvas: o.canvas, antialias: true });
    this.r.setClearColor(0x000000, 1);
    this.mat = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { uMap: { value: null }, uSun: { value: new Vector3() }, uReady: { value: 0 } } });
    this.mesh = new Mesh(new BufferGeometry(), this.mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    this.shape([1, 1, 1]);
    this.listen();
    this.raf = requestAnimationFrame(this.tick);
  }
  /** Semi-axes relative to the mean radius: towards lon 0, towards lon 90 E, polar. */
  shape(abc: [number, number, number]) {
    this.abc = abc;
    const N = 96, M = 192, pos = new Float32Array((N + 1) * (M + 1) * 3), uv = new Float32Array((N + 1) * (M + 1) * 2), nrm = new Float32Array(pos.length), idx: number[] = [];
    const [a, b, c] = abc;
    for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= M; i++, k++) {
      const lat = 90 - j / N * 180, lon = i / M * 360 - 180, p = this.surface(lat, lon);
      pos.set([p.x, p.y, p.z], k * 3); uv.set([i / M, j / N], k * 2);
      const n = new Vector3(p.x / (b * b), p.y / (c * c), p.z / (a * a)).normalize(); nrm.set([n.x, n.y, n.z], k * 3);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const q = j * (M + 1) + i; idx.push(q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2); }
    const g = new BufferGeometry();
    g.setAttribute('pos', new BufferAttribute(pos, 3)); g.setAttribute('uv0', new BufferAttribute(uv, 2)); g.setAttribute('nrm', new BufferAttribute(nrm, 3)); g.setIndex(idx);
    this.mesh.geometry.dispose(); this.mesh.geometry = g;
    this.placeMarks(); this.dirty = true;
  }
  /** Point of the ellipsoid in the direction of planetocentric lat, lon. */
  surface(lat: number, lon: number, out = new Vector3()) {
    const [a, b, c] = this.abc, d = out.set(Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD));
    const k = 1 / Math.sqrt((d.x / b) ** 2 + (d.y / c) ** 2 + (d.z / a) ** 2);
    return d.multiplyScalar(k);
  }
  async load(url: string) {
    this.mat.uniforms.uReady.value = 0; this.dirty = true;
    const res = await fetch(url); if (!res.ok) throw new Error(String(res.status));
    const bmp = await createImageBitmap(await res.blob());
    if (this.dead) { bmp.close(); return; }
    const t = new Texture(bmp as unknown as HTMLImageElement);
    t.colorSpace = SRGBColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = Math.min(4, this.r.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
    t.onUpdate = () => { bmp.close(); t.onUpdate = null; };
    this.tex?.dispose(); this.tex = t; this.mat.uniforms.uMap.value = t; this.mat.uniforms.uReady.value = 1; this.dirty = true;
  }
  setMarks(m: BodyMark[]) { this.marks = m; this.placeMarks(); this.dirty = true; }
  private placeMarks() { this.markPos = this.marks.map((m) => this.surface(m.lat, m.lon).multiplyScalar(1.002)); }
  getView() { return { ...this.v }; }
  setView(v: Partial<BodyView>) { Object.assign(this.v, v); this.v.lat = clamp(this.v.lat, -89, 89); this.v.range = clamp(this.v.range, 1.6, 9); this.v.lon = ((this.v.lon + 540) % 360 + 360) % 360 - 180; this.dirty = true; this.o.onView?.(this.getView()); }
  zoom(f: number) { this.setView({ range: this.v.range * f }); }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); this.r.setSize(this.w, this.h, false);
    this.cam.aspect = this.w / this.h; this.cam.fov = this.cam.aspect >= 1 ? FOV : 2 * Math.atan(Math.tan(FOV / 2 * RAD) / this.cam.aspect) / RAD; this.cam.updateProjectionMatrix(); this.dirty = true;
  }
  setPaused(p: boolean) { if (p) { cancelAnimationFrame(this.raf); this.raf = 0; } else if (!this.raf && !this.dead) { this.dirty = true; this.raf = requestAnimationFrame(this.tick); } }
  private tick = () => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.tick);
    if (!this.dirty) return;
    this.dirty = false;
    const { lat, lon, range } = this.v, d = new Vector3(Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD));
    this.cam.position.copy(d).multiplyScalar(range); this.cam.up.set(0, 1, 0); this.cam.lookAt(0, 0, 0); this.cam.updateMatrixWorld();
    // light from the upper left of the viewer
    const right = new Vector3().crossVectors(d, new Vector3(0, 1, 0)).normalize(), up = new Vector3().crossVectors(right, d);
    (this.mat.uniforms.uSun.value as Vector3).copy(d).multiplyScalar(0.75).addScaledVector(right, -0.5).addScaledVector(up, 0.45).normalize();
    this.r.render(this.scene, this.cam);
    const eye = this.cam.position, q = new Vector3();
    this.o.onFrame(this.marks.map((m, i) => { const p = this.markPos[i]; const face = q.copy(eye).sub(p).dot(p) > 0; q.copy(p).project(this.cam); return { id: m.id, x: (q.x + 1) / 2 * this.w, y: (1 - q.y) / 2 * this.h, visible: face && Math.abs(q.x) < 1.05 && Math.abs(q.y) < 1.05 }; }));
  };
  /** Point of the surface under a pixel (the ellipsoid seen as a scaled sphere). */
  hit(x: number, y: number) {
    const [a, b, c] = this.abc, s = new Vector3(b, c, a), o = this.cam.position.clone().divide(s), d = new Vector3(x / this.w * 2 - 1, 1 - y / this.h * 2, 0.5).unproject(this.cam).sub(this.cam.position).divide(s).normalize();
    const B = o.dot(d), C = o.lengthSq() - 1, q = B * B - C;
    if (q < 0) return null;
    const p = o.addScaledVector(d, -B - Math.sqrt(q)).multiply(s);
    return { lat: Math.asin(clamp(p.y / p.length(), -1, 1)) / RAD, lon: Math.atan2(p.x, p.z) / RAD };
  }
  private listen() {
    const c = this.o.canvas, on = <K extends keyof HTMLElementEventMap>(n: K, f: (e: HTMLElementEventMap[K]) => void, opt?: AddEventListenerOptions) => { c.addEventListener(n, f as EventListener, opt); this.off.push(() => c.removeEventListener(n, f as EventListener)); };
    const pts = new Map<number, { x: number; y: number }>(); let moved = 0, pinch = 0;
    const two = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    on('pointerdown', (e) => { try { c.setPointerCapture(e.pointerId); } catch { /* Safari can refuse (NotFoundError): go on without capture */ } pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); if (pts.size === 1) moved = 0; else { moved = 99; pinch = two(); } });
    on('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.offsetX - p.x, dy = e.offsetY - p.y; p.x = e.offsetX; p.y = e.offsetY; moved += Math.hypot(dx, dy);
      if (moved < 5) return;
      if (pts.size === 1) { const k = 2 * Math.tan(this.cam.fov / 2 * RAD) * (this.v.range - 1) / this.h / RAD; this.setView({ lon: this.v.lon - dx * k, lat: this.v.lat + dy * k }); }
      else if (pts.size === 2) { const d = two(); this.zoom(pinch / Math.max(20, d)); pinch = d; }
    });
    const up = (e: PointerEvent) => { if (!pts.delete(e.pointerId)) return; if (pts.size === 0 && e.type === 'pointerup' && moved < 5) this.o.onTap(e.offsetX, e.offsetY, this.hit(e.offsetX, e.offsetY)); };
    on('pointerup', up); on('pointercancel', up);
    // Safari on iPhone: a pinch on the globe must not zoom the page
    for (const g of ['gesturestart', 'gesturechange']) on(g as keyof HTMLElementEventMap, (e) => e.preventDefault(), { passive: false });
    on('wheel', (e) => { if (!e.ctrlKey && document.activeElement !== c) return; e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.0022))); }, { passive: false });
    on('keydown', (e) => {
      const k = 12, act: Record<string, () => void> = { ArrowLeft: () => this.setView({ lon: this.v.lon - k }), ArrowRight: () => this.setView({ lon: this.v.lon + k }), ArrowUp: () => this.setView({ lat: this.v.lat + k }), ArrowDown: () => this.setView({ lat: this.v.lat - k }), '+': () => this.zoom(1 / 1.2), '=': () => this.zoom(1 / 1.2), '-': () => this.zoom(1.2) };
      if (act[e.key]) { e.preventDefault(); act[e.key](); }
    });
  }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.off.forEach((f) => f()); this.tex?.dispose(); this.mesh.geometry.dispose(); this.mat.dispose(); this.r.dispose(); this.r.forceContextLoss(); }
}
