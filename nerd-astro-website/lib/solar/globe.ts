// A planet up close: a globe with its real map, lit from one side by the Sun, turning with its real period around its tilted axis,
// Saturn with textured rings (and their shadows), Uranus with its faint rings, Earth with city lights on the night side.
// three.js (already used by the Moon and the orbit pages), loaded only when a globe is opened.
//
//   const g = new GlobeView(canvas, { still });   await g.show('saturn', { color, ring });   g.speed = 3600;   g.axis = true;   g.destroy();
// Pointer, touch (one finger turns, two zoom) and wheel are handled here; Safari's own pinch zoom of the page is stopped while the globe is open.
import {
  AdditiveBlending, BackSide, BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Line, LineDashedMaterial, Mesh,
  NoColorSpace, PerspectiveCamera, RingGeometry, Scene, ShaderMaterial, SphereGeometry, Texture, TextureLoader, Vector3, WebGLRenderer,
} from 'three';
import { FACTS, type GlobeBody } from './globe-text';

const R = Math.PI / 180;
/** Rings in radii of the planet (NASA ring fact sheets, see lib/trajectory/look.ts). */
const RING: Partial<Record<GlobeBody, [number, number]>> = { saturn: [74658 / 60268, 136775 / 60268], uranus: [41837 / 25559, 51149 / 25559] };
/** colour of the air at the edge, strength */
const AIR: Partial<Record<GlobeBody, [number, number, number, number]>> = { venus: [1, 0.9, 0.7, 0.55], earth: [0.45, 0.68, 1, 0.8], mars: [1, 0.7, 0.55, 0.3], jupiter: [1, 0.9, 0.75, 0.35], saturn: [1, 0.9, 0.7, 0.35], uranus: [0.6, 0.95, 1, 0.55], neptune: [0.45, 0.65, 1, 0.55] };

// the maps are sRGB: light in linear values, then back
const GAMMA = /* glsl */`vec3 toLin(vec3 c) { return pow(c, vec3(2.2)); } vec3 toOut(vec3 c) { return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }`;
const BALL_V = /* glsl */`
  uniform float uSpin; varying vec2 vUv; varying vec3 vN; varying vec3 vLocal; varying vec3 vView;
  void main() { vUv = uv; vec3 p = normalize(position); float cs = cos(uSpin), sn = sin(uSpin); vLocal = vec3(cs * p.x + sn * p.z, p.y, -sn * p.x + cs * p.z); /* in the frame of the equator, without the turning */ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vView = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`;
const BALL_F = /* glsl */`
  uniform sampler2D uMap, uNight, uRing; uniform vec3 uSun, uSunLocal, uAir; uniform float uAirK, uHasNight, uHasRing; uniform vec2 uRingR;
  varying vec2 vUv; varying vec3 vN; varying vec3 vLocal; varying vec3 vView;
  ${GAMMA}
  void main() {
    vec3 n = normalize(vN); float d = dot(n, uSun), lit = pow(clamp((d + 0.04) / 1.04, 0.0, 1.0), 0.85);
    // shadow of the rings: from this point towards the Sun, where does the ray cross the plane of the rings?
    if (uHasRing > 0.5 && abs(uSunLocal.y) > 1e-4) { float t = -vLocal.y / uSunLocal.y; if (t > 0.0) { vec3 q = vLocal + uSunLocal * t; float r = length(q.xz); if (r > uRingR.x && r < uRingR.y) lit *= 1.0 - 0.85 * texture2D(uRing, vec2((r - uRingR.x) / (uRingR.y - uRingR.x), 0.5)).a; } }
    vec3 c = toLin(texture2D(uMap, vUv).rgb) * (0.015 + lit);
    if (uHasNight > 0.5) c += toLin(texture2D(uNight, vUv).rgb) * 0.9 * smoothstep(0.05, -0.2, d);
    float rim = pow(1.0 - max(dot(n, normalize(vView)), 0.0), 3.0); c += uAir * uAirK * rim * clamp(d + 0.35, 0.0, 1.0);
    gl_FragColor = vec4(toOut(c), 1.0);
  }`;
const HALO_F = /* glsl */`
  uniform vec3 uSun, uAir; uniform float uAirK; varying vec3 vN; varying vec3 vView; varying vec2 vUv; varying vec3 vLocal;
  void main() { vec3 n = normalize(vN); float f = pow(clamp(-dot(n, normalize(vView)) / 0.33, 0.0, 1.0), 2.5), side = clamp(dot(n, uSun) + 0.45, 0.0, 1.0); gl_FragColor = vec4(uAir * uAirK * f * side * 0.8, 1.0); }`;
const RING_V = /* glsl */`varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_F = /* glsl */`
  uniform sampler2D uRing; uniform vec3 uSunLocal; uniform vec2 uRingR; uniform float uTextured; varying vec3 vP;
  ${GAMMA}
  void main() {
    float r = length(vP.xy), u = (r - uRingR.x) / (uRingR.y - uRingR.x); if (u < 0.0 || u > 1.0) discard;
    vec4 t = uTextured > 0.5 ? texture2D(uRing, vec2(u, 0.5)) : vec4(0.75, 0.78, 0.8, 0.05 + 0.5 * smoothstep(0.86, 0.93, u) * (1.0 - smoothstep(0.97, 1.0, u)));
    // the ring lies in the plane xy of its own mesh, turned into the equator: the Sun in the same frame
    vec3 p = vec3(vP.x, 0.0, -vP.y); float b = dot(p, uSunLocal), c = dot(p, p) - 1.0, shade = (b < 0.0 && b * b - c > 0.0) ? 0.08 : 1.0;
    float lit = 0.25 + 0.75 * pow(abs(uSunLocal.y), 0.35);
    gl_FragColor = vec4(toOut(toLin(t.rgb) * lit * shade * 1.15), t.a);
  }`;

export class GlobeView {
  speed = 0; axis = true; onLoad: (ok: boolean) => void = () => {};
  private r: WebGLRenderer; private scene = new Scene(); private cam = new PerspectiveCamera(30, 1, 0.05, 100); private tilt = new Group(); private spin = new Group(); private parts: { dispose: () => void }[] = [];
  yaw = -0.35; pitch = 0.18; dist = 4.2; private near = 1.5; private far = 12; private sim = 0; private last = 0; private raf = 0; private dirty = true; private gone = false; private ro: ResizeObserver; private off: (() => void)[] = [];
  private axisGroup = new Group(); private sun = new Vector3(-0.82, 0.18, 0.55).normalize(); private mats: ShaderMaterial[] = []; private vel = { yaw: 0, pitch: 0 };
  constructor(private c: HTMLCanvasElement, private o: { still: boolean }) {
    this.r = new WebGLRenderer({ canvas: c, antialias: true, alpha: false, powerPreference: 'low-power' }); this.r.outputColorSpace = LinearSRGBColorSpace; this.r.setClearColor(0x04060a, 1);
    this.tilt.add(this.spin); this.scene.add(this.tilt); this.tilt.add(this.axisGroup);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(c); this.resize(); this.pointers();
    this.raf = requestAnimationFrame(this.loop);
  }
  /** Load the maps of a body and build it; resolves when it can be seen. */
  async show(k: GlobeBody, url: { color: string; night?: string; ring?: string }) {
    const load = (u: string) => new Promise<Texture>((ok, no) => new TextureLoader().load(u, (t) => { t.colorSpace = NoColorSpace; t.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy()); t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; ok(t); }, undefined, no));
    const [map, night, ring] = await Promise.all([load(url.color), url.night ? load(url.night) : null, url.ring ? load(url.ring) : null]);
    if (this.gone) { map.dispose(); night?.dispose(); ring?.dispose(); return; }
    this.parts.push(map, ...(night ? [night] : []), ...(ring ? [ring] : []));
    const f = FACTS[k], rr = RING[k], air = AIR[k];
    this.tilt.rotation.set(0, 0, -Math.min(f.tilt, 180) * R);   // the axis leans to the right by the obliquity; Venus (177°) is almost upside down
    const u = { uMap: { value: map }, uNight: { value: night ?? map }, uRing: { value: ring ?? map }, uSun: { value: this.sun.clone() }, uSunLocal: { value: new Vector3() }, uAir: { value: new Vector3(...(air ?? [0, 0, 0]).slice(0, 3) as [number, number, number]) }, uAirK: { value: air ? air[3] : 0 }, uHasNight: { value: night ? 1 : 0 }, uHasRing: { value: ring ? 1 : 0 }, uSpin: { value: 0 }, uRingR: { value: rr ? { x: rr[0], y: rr[1] } : { x: 0, y: 0 } } };
    const ball = new SphereGeometry(1, 96, 64), mat = new ShaderMaterial({ uniforms: u, vertexShader: BALL_V, fragmentShader: BALL_F }); this.spin.add(new Mesh(ball, mat)); this.parts.push(ball, mat); this.mats.push(mat);
    if (air) { const g = new SphereGeometry(1.06, 64, 32), m = new ShaderMaterial({ uniforms: u, vertexShader: BALL_V, fragmentShader: HALO_F, side: BackSide, blending: AdditiveBlending, transparent: true, depthWrite: false }); this.tilt.add(new Mesh(g, m)); this.parts.push(g, m); }
    if (rr) {
      const g = new RingGeometry(rr[0], rr[1], 192, 1), m = new ShaderMaterial({ uniforms: { ...u, uTextured: { value: ring ? 1 : 0 } }, vertexShader: RING_V, fragmentShader: RING_F, side: DoubleSide, transparent: true, depthWrite: false });
      const mesh = new Mesh(g, m); mesh.rotation.x = -Math.PI / 2; this.tilt.add(mesh); this.parts.push(g, m); this.mats.push(m); this.near = 3.4;
    }
    // the axis through the poles, and dashed the perpendicular to the orbit, to see the tilt
    const ax = new CylinderGeometry(0.012, 0.012, 3, 6), axm = new Mesh(ax, new ShaderMaterial({ vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}', fragmentShader: 'void main(){gl_FragColor=vec4(1.0,0.82,0.48,0.9);}' })); this.axisGroup.add(axm); this.parts.push(ax, axm.material as ShaderMaterial);
    const ng = new BufferGeometry(); ng.setAttribute('position', new Float32BufferAttribute([0, -1.6, 0, 0, 1.6, 0], 3)); const nm = new LineDashedMaterial({ color: 0x8aa0b8, dashSize: 0.06, gapSize: 0.05 }), nl = new Line(ng, nm); nl.computeLineDistances(); this.scene.add(nl); this.parts.push(ng, nm); this.normal = nl;
    this.period = f.spin; this.ringed = !!rr; this.reset(); this.dirty = true; this.onLoad(true);
  }
  private normal: Line | null = null;
  zoom(f: number) { this.dist = Math.min(this.far, Math.max(this.near, this.dist / f)); this.dirty = true; }
  turn(dyaw: number, dpitch: number) { this.yaw += dyaw; this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch + dpitch)); this.dirty = true; }
  private ringed = false;
  /** start view: the whole body (with rings) fits also into a tall phone picture */
  reset() { const fit = 1 / Math.min(1, this.cam.aspect || 1); this.yaw = -0.35; this.pitch = this.ringed ? 0.42 : 0.18; this.dist = (this.ringed ? 10.5 : 4.4) * fit; this.far = (this.ringed ? 22 : 10) * fit; this.dirty = true; }
  destroy() {
    this.gone = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.off.forEach((f) => f());
    for (const p of this.parts) p.dispose(); this.r.dispose(); this.r.forceContextLoss();
  }
  private resize() { const b = this.c.getBoundingClientRect(); if (!b.width || !b.height) return; this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); this.r.setSize(b.width, b.height, false); this.cam.aspect = b.width / b.height; this.cam.updateProjectionMatrix(); this.dirty = true; }
  private pointers() {
    const c = this.c, pts = new Map<number, { x: number; y: number }>(); let lastT = 0;
    const on = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void, opt?: AddEventListenerOptions) => { c.addEventListener(t, f, opt); this.off.push(() => c.removeEventListener(t, f, opt)); };
    const k = () => 2.6 / Math.max(240, Math.min(c.clientWidth, c.clientHeight)) * Math.min(1, this.dist / 4);
    on('pointerdown', (e) => { try { c.setPointerCapture(e.pointerId); } catch { /* Safari can refuse (NotFoundError): go on without capture */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.vel = { yaw: 0, pitch: 0 }; lastT = performance.now(); });
    on('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return; const n = { x: e.clientX, y: e.clientY };
      if (pts.size === 1) { const dy = -(n.x - p.x) * k(), dp = (n.y - p.y) * k(), now = performance.now(), dt = Math.max(8, now - lastT); lastT = now; this.turn(dy, dp); this.vel = { yaw: dy / dt * 16, pitch: dp / dt * 16 }; }
      else if (pts.size === 2) { const o = [...pts.entries()].find(([id]) => id !== e.pointerId)![1], d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(n.x - o.x, n.y - o.y); if (d0 > 8) this.zoom(d1 / d0); }
      pts.set(e.pointerId, n);
    });
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); if (pts.size || this.o.still) this.vel = { yaw: 0, pitch: 0 }; };
    on('pointerup', up); on('pointercancel', up);
    on('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015) * (e.deltaMode ? 16 : 1))); }, { passive: false });
    on('dblclick', () => this.zoom(1.5));
    // Safari on iPhone and iPad: its own pinch would zoom the whole page
    const stop = (e: Event) => e.preventDefault(); for (const t of ['gesturestart', 'gesturechange', 'gestureend']) { document.addEventListener(t, stop, { passive: false }); this.off.push(() => document.removeEventListener(t, stop)); }
  }
  private loop = (now: number) => {
    if (this.gone) return; const dt = Math.min(0.1, (now - this.last) / 1000 || 0); this.last = now;
    if (this.speed && this.mats.length) { this.sim += dt * this.speed; this.dirty = true; }
    if (Math.abs(this.vel.yaw) + Math.abs(this.vel.pitch) > 1e-4) { this.turn(this.vel.yaw, this.vel.pitch); this.vel.yaw *= 0.92; this.vel.pitch *= 0.92; }
    if (this.dirty) { this.dirty = false; this.draw(); }
    this.raf = requestAnimationFrame(this.loop);
  };
  private draw() {
    const a = this.sim / 3600 / this.period * 2 * Math.PI; this.spin.rotation.y = a; for (const m of this.mats) if (m.uniforms.uSpin) m.uniforms.uSpin.value = a; this.axisGroup.visible = this.axis; if (this.normal) this.normal.visible = this.axis;
    // the Sun in the frame of the equator, for the shadows of the rings
    this.tilt.updateMatrixWorld(); const inv = this.tilt.matrixWorld.clone().invert(), sl = this.sun.clone().transformDirection(inv); for (const m of this.mats) m.uniforms.uSunLocal.value.copy(sl);
    const cp = Math.cos(this.pitch); this.cam.position.set(this.dist * cp * Math.sin(this.yaw), this.dist * Math.sin(this.pitch), this.dist * cp * Math.cos(this.yaw)); this.cam.lookAt(0, 0, 0);
    this.r.render(this.scene, this.cam);
  }
  /** hours of one turn, minus = backwards */
  period = 24;
}
