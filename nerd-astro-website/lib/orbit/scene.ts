// The globe: Earth, stars, all objects (one draw call), orbit and ground track of the selected object, camera.
// World axes are inertial (TEME, z = north, unit = Earth radius); the Earth turns inside by sidereal time.
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, CustomBlending, DynamicDrawUsage, GreaterDepth, Group, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, MaxEquation, Mesh,
  NoColorSpace, OneFactor, PerspectiveCamera, Points, Scene, ShaderMaterial, SphereGeometry, Texture, TextureLoader, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import type { SatRec } from 'satellite.js';
import { CATS, CAT_COLOR, type Catalog } from './catalog';
import { RAD, RE, geodetic, gmst, orbitOffsets, stateAt, sunDir, surface, wrap } from './astro';
import type { Clock } from './clock';
import type { FromWorker, ToWorker } from './protocol';

type Key = { t: number; pos: BufferAttribute; vel: BufferAttribute };
export type Quality = 'high' | 'light';
export type Overlay = { id: string; x: number; y: number; visible: boolean };
/** Where the shown objects are right now, seen from the camera. The four numbers add up to everything that is shown. */
export type Where = { visible: number; behind: number; outside: number; lost: number };
/** A craft beyond the catalogue (lib/orbit/far.ts): position in km from the centre of the Earth, equator frame, or null when unknown. */
export type FarDot = { id: string; color: string; at: (ms: number) => [number, number, number] | null; /** days of path drawn on each side when chosen */ span: number };
export type SceneOptions = {
  canvas: HTMLCanvasElement; clock: Clock; quality: Quality; still: boolean;
  asset: (name: string) => string;
  onFrame: (marks: Overlay[], fps: number) => void;
  onPick: (index: number) => void;
  onHover: (index: number, x: number, y: number) => void;
  onLost: (lost: boolean) => void;
};

const SIZE: Record<string, number> = { station: 8, science: 6, nav: 5, earth: 4.2, constellation: 3.8, active: 3.8, starlink: 3.3, inactive: 3.2, rocket: 3, debris: 2.5 };
const FOV = 38;
const MIN_D = 1.25, MAX_D = 260, FAR_D = 2400;       // radii of the Earth; FAR_D with the craft near L1 and L2 shown
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const HERMITE = /* glsl */`
  vec3 hermite(vec3 a, vec3 va, vec3 b, vec3 vb, float s, float h) {
    float s2 = s * s, s3 = s2 * s;
    return (2.0 * s3 - 3.0 * s2 + 1.0) * a + (s3 - 2.0 * s2 + s) * h * va + (3.0 * s2 - 2.0 * s3) * b + (s3 - s2) * h * vb;
  }`;

/** A polyline whose vertices are rewritten in place (the brighter pixel wins, so black = transparent). */
class Trail {
  readonly line: LineSegments2;
  private geo = new LineSegmentsGeometry();
  private mat: LineMaterial;
  constructor(readonly n: number, width: number) {
    this.geo.setPositions(new Float32Array(n * 6));
    this.geo.setColors(new Float32Array(n * 6));
    this.mat = new LineMaterial({ linewidth: width, vertexColors: true, transparent: true, depthWrite: false,
      blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor });     // max: overlapping joints do not add up to bright dots
    this.line = new LineSegments2(this.geo, this.mat);
    this.line.frustumCulled = false;
    this.line.visible = false;
  }
  resolution(w: number, h: number) { this.mat.resolution.set(w, h); }
  /** pts: (n+1) points; color(i): rgb multiplier 0..1 at point i, negative = gap. */
  set(pts: Float32Array, rgb: Color, level: (i: number) => number) {
    const p = (this.geo.attributes.instanceStart as unknown as { data: { array: Float32Array; needsUpdate: boolean } }).data;
    const c = (this.geo.attributes.instanceColorStart as unknown as { data: { array: Float32Array; needsUpdate: boolean } }).data;
    for (let i = 0; i < this.n; i++) {
      p.array.set(pts.subarray(i * 3, i * 3 + 6), i * 6);
      const a = level(i), b = level(i + 1), gap = a < 0 || b < 0 || !Number.isFinite(pts[i * 3]) || !Number.isFinite(pts[i * 3 + 3]);
      const x = gap ? 0 : a, y = gap ? 0 : b;
      c.array.set([rgb.r * x, rgb.g * x, rgb.b * x, rgb.r * y, rgb.g * y, rgb.b * y], i * 6);
      if (gap) p.array.fill(0, i * 6, i * 6 + 6);
    }
    p.needsUpdate = true; c.needsUpdate = true;
    this.line.visible = true;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

export class OrbitScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private cam = new PerspectiveCamera(FOV, 1, 0.01, 400);
  private earth = new Group();
  private earthMat!: ShaderMaterial;
  private airMat!: ShaderMaterial;
  private starMat!: ShaderMaterial;
  private sun!: Mesh;
  private pts: Points | null = null;
  private ptsMat: ShaderMaterial;
  /** The same points drawn faintly where the Earth covers them. */
  private ghost: Points | null = null; private ghostMat: ShaderMaterial; private ghostOn = false;
  private orbit = new Trail(360, 2.2);
  private track = new Trail(480, 2);
  private foot = new Trail(96, 1.4);
  private nadir = new Trail(1, 1.4);
  private c: Catalog | null = null;
  private worker: Worker | null = null;
  // key frames: positions are interpolated between A and B, C is the one after B
  private A: Key | null = null; private B: Key | null = null; private C: Key | null = null;
  private spare: Key[] = []; private pending: Key | null = null;
  private queue: number[] = []; private restart: Key[] = []; private restarting = false;
  private busy = false; private gen = 0; private cost = 60;
  private mask: Uint8Array | null = null; private wantFit = 0;
  // camera
  private az = 0; private el = 0.35; private dist = 3.6;
  private tAz = 0; private tEl = 0.35; private tDist = 3.6;
  private vAz = 0; private vEl = 0;
  private started = false;
  private follow = false; private lastSat: [number, number] | null = null;
  private inset = { l: 0, r: 0, t: 0, b: 0 }; private insetNow = { l: 0, r: 0, t: 0, b: 0 };
  private w = 1; private h = 1;
  // selection
  private sel = -1; private rec: SatRec | null = null; private trailAt = NaN; private trailReal = 0; private selPos: Vector3 | null = null;
  private labels: { id: string; i: number }[] = [];
  private site: { lat: number; lon: number } | null = null;
  // craft beyond the catalogue: dots, the Moon, the path of the chosen one
  private far: FarDot[] = []; private farSel = ''; private farPts: Points | null = null; private farPos: (Vector3 | null)[] = [];
  private farTrail = new Trail(300, 2); private farTrailAt = NaN; private farTrailReal = 0;
  private moon: Mesh | null = null; private moonAt: ((ms: number) => [number, number, number]) | null = null;
  private maxD = MAX_D;
  private raf = 0; private visible = true; private onScreen = true; private last = 0; private fpsT = 0; private fpsN = 0; fps = 0;
  private cleanup: (() => void)[] = [];
  private v = new Vector3();

  constructor(private o: SceneOptions) {
    this.renderer = new WebGLRenderer({ canvas: o.canvas, antialias: o.quality === 'high', powerPreference: 'high-performance', alpha: false });
    this.renderer.setClearColor(new Color().setStyle('#05070c', NoColorSpace));
    this.renderer.outputColorSpace = LinearSRGBColorSpace;          // shaders write display values directly
    this.cam.up.set(0, 0, 1);
    this.ptsMat = this.pointsMaterial();
    // shares the uniforms, has its own strength
    this.ghostMat = this.pointsMaterial();
    this.ghostMat.uniforms = { ...this.ptsMat.uniforms, alpha: { value: 0.3 } };
    this.ghostMat.depthFunc = GreaterDepth;
    this.buildEarth();
    this.buildSky();
    this.scene.add(this.earth, this.orbit.line, this.foot.line, this.nadir.line, this.farTrail.line);
    this.farTrail.line.renderOrder = 3;
    this.earth.add(this.track.line);
    this.orbit.line.renderOrder = 3; this.track.line.renderOrder = 2; this.foot.line.renderOrder = 2; this.nadir.line.renderOrder = 3;

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(o.canvas);
    const io = new IntersectionObserver((e) => { this.onScreen = e[e.length - 1].isIntersecting; this.wake(); });
    io.observe(o.canvas);
    const vis = () => { this.visible = !document.hidden; this.wake(); };
    document.addEventListener('visibilitychange', vis);
    const lost = (e: Event) => { e.preventDefault(); o.onLost(true); };
    const back = () => o.onLost(false);
    o.canvas.addEventListener('webglcontextlost', lost);
    o.canvas.addEventListener('webglcontextrestored', back);
    this.cleanup.push(() => ro.disconnect(), () => io.disconnect(), () => document.removeEventListener('visibilitychange', vis),
      () => o.canvas.removeEventListener('webglcontextlost', lost), () => o.canvas.removeEventListener('webglcontextrestored', back));
    this.bindInput();
    // start over the day side, a little off so that the terminator is in view
    const s = sunDir(o.clock.now());
    this.az = this.tAz = Math.atan2(s.y, s.x) + 0.75;
    this.resize();
    this.wake();
  }

  /* ---------- building blocks ---------- */

  private buildEarth() {
    // WGS84 ellipsoid with geodetic latitudes, so that map textures line up with coordinates
    const W = this.o.quality === 'high' ? 160 : 96, H = W / 2;
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], ix: number[] = [];
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
      const lat = 90 - (j / H) * 180, lon = (i / W) * 360 - 180;
      pos.push(...surface(lat, lon));
      nor.push(Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD));
      uv.push(i / W, 1 - j / H);
      if (i < W && j < H) { const a = j * (W + 1) + i, b = a + W + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(ix);
    const loader = new TextureLoader();
    const empty = new Texture();
    this.earthMat = new ShaderMaterial({
      uniforms: { day: { value: empty }, night: { value: empty }, sun: { value: new Vector3(1, 0, 0) }, ready: { value: 0 }, eye: { value: new Vector3() } },
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vN; varying vec3 vP;
        void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: /* glsl */`
        uniform sampler2D day, night; uniform vec3 sun, eye; uniform float ready; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
        void main() {
          vec3 n = normalize(vN), v = normalize(eye - vP);
          float c = dot(n, sun);
          vec3 d = texture2D(day, vUv).rgb, k = texture2D(night, vUv).rgb;
          d = mix(vec3(0.03, 0.07, 0.14), d, ready); k *= ready;
          float light = smoothstep(-0.10, 0.22, c);                       // civil twilight blends into day
          vec3 lit = pow(d, vec3(0.88)) * (0.30 + 0.95 * max(c, 0.0)) ;
          float sea = smoothstep(0.02, 0.16, d.b - d.r) * (1.0 - smoothstep(0.35, 0.6, d.r));
          vec3 hv = normalize(sun + v);
          lit += sea * pow(max(dot(n, hv), 0.0), 110.0) * vec3(0.42, 0.39, 0.33) * smoothstep(0.0, 0.2, c);
          lit *= mix(vec3(1.25, 0.82, 0.6), vec3(1.0), smoothstep(0.0, 0.35, c));   // warm light near the terminator
          vec3 dark = k * vec3(0.66, 0.76, 0.68) + k * 1.25 * smoothstep(0.24, 0.7, k.r) + vec3(0.006, 0.010, 0.020);   // quiet land, bright cities
          vec3 col = mix(dark, lit, light);
          float rim = pow(1.0 - max(dot(n, v), 0.0), 3.2);
          col += rim * vec3(0.28, 0.56, 1.0) * (0.10 + 0.85 * smoothstep(-0.25, 0.4, c));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const mesh = new Mesh(g, this.earthMat);
    this.earth.add(mesh);

    const size = this.o.quality === 'high' && this.renderer.capabilities.maxTextureSize >= 4096 ? '4k' : '2k';
    const prep = (t: Texture) => { t.colorSpace = NoColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy()); return t; };
    const get = (n: string) => loader.loadAsync(this.o.asset(n)).then(prep);
    // small maps first, sharp ones afterwards
    const show = (d: Texture, n: Texture) => {
      if (this.dead) { d.dispose(); n.dispose(); return; }
      const u = this.earthMat.uniforms, o1 = u.day.value as Texture, o2 = u.night.value as Texture;
      u.day.value = d; u.night.value = n; u.ready.value = 1; o1.dispose(); o2.dispose(); this.wake();
    };
    Promise.all([get('earth-day-2k-v1.webp'), get('earth-night-2k-v1.webp')]).then(([d, n]) => {
      show(d, n);
      if (size === '4k') return Promise.all([get('earth-day-4k-v1.webp'), get('earth-night-4k-v1.webp')]).then(([a, b]) => show(a, b));
    }).catch(() => { /* the globe stays plain blue, everything else works */ });

    // atmosphere: glow outside the limb
    this.airMat = new ShaderMaterial({
      side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { sun: this.earthMat.uniforms.sun, eye: this.earthMat.uniforms.eye },
      vertexShader: /* glsl */`varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position * 1.09, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: /* glsl */`
        uniform vec3 sun, eye; varying vec3 vP;
        void main() {
          vec3 d = normalize(vP - eye);
          float t = -dot(eye, d); vec3 q = eye + d * t;                  // closest point of the view ray to the centre
          float h = length(q) - 1.0;
          float a = exp(-max(h, 0.0) / 0.018) * smoothstep(0.085, 0.03, h);
          float l = smoothstep(-0.35, 0.45, dot(normalize(q), sun));
          gl_FragColor = vec4(mix(vec3(0.16, 0.36, 0.9), vec3(0.42, 0.72, 1.0), l) * a * (0.06 + 0.85 * l), 1.0);
        }`,
    });
    const air = new Mesh(g, this.airMat);
    air.renderOrder = 1;
    this.earth.add(air);
  }

  private buildSky() {
    this.starMat = new ShaderMaterial({
      depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { px: { value: 1 } },
      vertexShader: /* glsl */`
        attribute float mag; attribute vec3 tint; uniform float px; varying vec3 vC;
        void main() {
          vC = tint * clamp(1.25 * pow(10.0, -0.13 * (mag - 1.2)), 0.16, 1.0);
          gl_PointSize = px * clamp(4.0 - 0.42 * mag, 1.5, 4.8);
          gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0)).xyww;
        }`,
      fragmentShader: /* glsl */`varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * smoothstep(1.0, 0.25, r), 1.0); }`,
    });
    fetch(this.o.asset('stars-v1.bin')).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((b) => {
      if (this.dead) return;
      const d = new DataView(b), n = b.byteLength / 8, pos = new Float32Array(n * 3), mag = new Float32Array(n), tint = new Float32Array(n * 3), col = new Color();
      for (let i = 0; i < n; i++) {
        const ra = (d.getUint16(i * 8, true) / 65536) * 2 * Math.PI, de = (d.getInt16(i * 8 + 2, true) / 32767) * (Math.PI / 2), bv = d.getUint16(i * 8 + 6, true) / 100 - 1;
        pos.set([Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)], i * 3);
        mag[i] = d.getInt16(i * 8 + 4, true) / 100;
        const k = clamp((bv + 0.2) / 1.8, 0, 1);
        col.setRGB(0.72 + 0.28 * Math.min(1, k * 2.2), 0.82 + 0.1 * Math.min(1, k * 2) - 0.2 * Math.max(0, k - 0.5), 1 - 0.55 * k);
        tint.set([col.r, col.g, col.b], i * 3);
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('mag', new BufferAttribute(mag, 1)); g.setAttribute('tint', new BufferAttribute(tint, 3));
      const p = new Points(g, this.starMat);
      p.frustumCulled = false; p.renderOrder = -2;
      this.scene.add(p);
    }).catch(() => { /* no stars */ });

    // Sun: a glow in its true direction
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.sun = new Mesh(g, new ShaderMaterial({
      depthWrite: false, depthTest: false, blending: AdditiveBlending,
      uniforms: { sun: this.earthMat.uniforms.sun, size: { value: new Vector2(0.5, 0.5) } },
      vertexShader: /* glsl */`uniform vec3 sun; uniform vec2 size; varying vec2 q;
        void main() { q = position.xy; vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * sun, 1.0); gl_Position = c.w > 0.0 ? vec4(c.xy + position.xy * size * c.w, c.w, c.w) : vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: /* glsl */`varying vec2 q; void main() { float r = length(q); float a = smoothstep(0.05, 0.035, r) + 0.45 * exp(-r * 9.0) + 0.12 * exp(-r * 3.2); a *= smoothstep(1.0, 0.6, r); gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * a, 1.0); }`,
    }));
    this.sun.frustumCulled = false; this.sun.renderOrder = -1;
    this.scene.add(this.sun);
  }

  private pointsMaterial() {
    return new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        s: { value: 0 }, h: { value: 1 }, px: { value: 1 }, sun: { value: new Vector3(1, 0, 0) }, dist: { value: 3 },
        color: { value: CATS.map((k) => { const c = new Color().setStyle(CAT_COLOR[k], NoColorSpace); return new Vector3(c.r, c.g, c.b); }) },
        size: { value: CATS.map((k) => SIZE[k]) }, boost: { value: 1 }, least: { value: 0 }, alpha: { value: 0.92 },
      },
      vertexShader: /* glsl */`
        attribute vec3 v0, p1, v1; attribute float cat, show;
        uniform float s, h, px, dist, boost, least, alpha; uniform vec3 sun; uniform vec3 color[${CATS.length}]; uniform float size[${CATS.length}];
        varying vec4 vC; ${HERMITE}
        void main() {
          int k = int(cat + 0.5);
          vec3 p = hermite(position, v0, p1, v1, s, h);
          float r2 = dot(p, p);
          if (show < 0.5 || r2 < 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0); return; }
          vec4 e = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * e;
          float a = dot(p, sun), dark = a < 0.0 && r2 - a * a < 1.0 ? 0.42 : 1.0;       // in the Earth's shadow
          gl_PointSize = px * max(least, boost * size[k] * clamp(0.55 + 0.5 * dist / -e.z, 0.7, 1.9) * clamp(3.4 / dist, 0.72, 1.35));
          vC = vec4(color[k] * dark, alpha);
        }`,
      fragmentShader: /* glsl */`varying vec4 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.55, r); if (a < 0.02) discard; gl_FragColor = vec4(vC.rgb * (1.0 + 0.35 * smoothstep(0.5, 0.0, r)), vC.a * a); }`,
    });
  }

  /* ---------- data ---------- */

  setCatalog(c: Catalog, worker: Worker) {
    this.c = c; this.worker = worker;
    const g = new BufferGeometry(), n = c.n;
    const mk = (): Key => {
      const a = new BufferAttribute(new Float32Array(n * 3), 3), b = new BufferAttribute(new Float32Array(n * 3), 3);
      a.setUsage(DynamicDrawUsage); b.setUsage(DynamicDrawUsage);
      return { t: 0, pos: a, vel: b };
    };
    this.spare = [mk(), mk(), mk(), mk()];
    g.setAttribute('cat', new BufferAttribute(Float32Array.from(c.cat), 1));
    g.setAttribute('show', new BufferAttribute(new Float32Array(n).fill(1), 1));
    g.setDrawRange(0, n);
    this.pts = new Points(g, this.ptsMat);
    this.pts.frustumCulled = false; this.pts.renderOrder = 4; this.pts.visible = false;
    this.ghost = new Points(g, this.ghostMat);
    this.ghost.frustumCulled = false; this.ghost.renderOrder = 4; this.ghost.visible = false;
    this.scene.add(this.pts, this.ghost);
    this.setMask(this.mask);
    this.wake();
  }

  /** Show only these objects (null = all). Small groups get larger dots. */
  setMask(m: Uint8Array | null) {
    this.mask = m;
    const a = this.pts?.geometry.getAttribute('show') as BufferAttribute | undefined;
    let n = 0;
    if (a) { for (let i = 0; i < a.count; i++) n += (a.array as Float32Array)[i] = m ? m[i] : 1; a.needsUpdate = true; }
    this.ptsMat.uniforms.boost.value = n <= 100 ? 1.5 : n <= 400 ? 1.3 : n <= 3000 ? 1.15 : 1;
    this.ptsMat.uniforms.least.value = n <= 100 ? 4.5 : n <= 400 ? 3.6 : n <= 3000 ? 2.8 : n < (this.c?.n ?? 0) / 2 ? 2 : 0;      // pixels, also from far away
    this.ghostMat.uniforms.alpha.value = clamp(0.6 - 0.11 * Math.log10(n + 1), 0.14, 0.45);
    this.wake();
  }
  setGhost(on: boolean) { this.ghostOn = on; if (this.ghost && this.pts) this.ghost.visible = on && this.pts.visible; this.wake(); }
  /** Names over objects: `id` comes back in onFrame. */
  setLabels(l: { id: string; i: number }[]) { this.labels = l; this.wake(); }
  where(): Where {
    const w: Where = { visible: 0, behind: 0, outside: 0, lost: 0 };
    if (!this.c || !this.A) return w;
    const { s, h } = this.mixing(this.o.clock.now()), v = this.v;
    for (let i = 0; i < this.c.n; i++) {
      if (this.mask && !this.mask[i]) continue;
      if (!this.at(i, s, h, v)) { w.lost++; continue; }
      const q = this.project(v);
      if (!q || q.x < 0 || q.y < 0 || q.x > this.w || q.y > this.h) w.outside++; else if (this.hidden(v)) w.behind++; else w.visible++;
    }
    return w;
  }
  /** Moves the camera back (or closer) until the shown objects fit. `part`: 1 = really all, less = without the few farthest. */
  fitShown(part: number) {
    if (!this.c || !this.A || !this.pts?.visible) { this.wantFit = part; return; }
    const { s, h } = this.mixing(this.o.clock.now()), r: number[] = [];
    for (let i = 0; i < this.c.n; i++) if ((!this.mask || this.mask[i]) && this.at(i, s, h, this.v)) r.push(this.v.length());
    this.wantFit = 0; this.vAz = this.vEl = 0;
    if (!r.length) { this.overview(); return; }
    r.sort((a, b) => a - b);
    // a ball of this radius fits into the field of view from 1 / sin(half angle) radii
    const far = r[Math.min(r.length - 1, Math.ceil(r.length * part) - 1)];
    this.tDist = clamp((far * 1.04 / Math.sin((FOV / 2) * RAD)) * this.fit(), 3.7, MAX_D - 10);      // a few objects fly almost as far as the Moon
    if (this.o.still) this.dist = this.tDist;
    this.wake();
  }
  setSite(s: { lat: number; lon: number } | null) { this.site = s; }

  onWorker(m: Extract<FromWorker, { type: 'key' }>) {
    this.busy = false;
    this.cost = this.cost * 0.6 + m.ms * 0.4;
    const k = this.pending!;
    this.pending = null;
    (k.pos as { array: Float32Array }).array = m.pos; (k.vel as { array: Float32Array }).array = m.vel;
    k.t = m.t; k.pos.needsUpdate = true; k.vel.needsUpdate = true;
    if (m.gen !== this.gen) { this.spare.push(k); return; }
    if (this.restarting) {
      this.restart.push(k);
      if (this.restart.length === 2) {
        for (const o of [this.A, this.B, this.C]) if (o) this.spare.push(o);
        [this.A, this.B] = this.restart; this.C = null; this.restart = []; this.restarting = false;
        this.bind();
      }
    } else if (!this.C) this.C = k; else this.spare.push(k);
    this.wake();
  }
  private bind() {
    if (!this.pts || !this.A || !this.B) return;
    const g = this.pts.geometry;
    g.setAttribute('position', this.A.pos); g.setAttribute('v0', this.A.vel); g.setAttribute('p1', this.B.pos); g.setAttribute('v1', this.B.vel);
    this.pts.visible = true; if (this.ghost) this.ghost.visible = this.ghostOn;
    if (this.wantFit) this.fitShown(this.wantFit);
  }
  private request(t: number) {
    if (!this.worker || this.busy) return;
    const k = this.spare.pop();
    if (!k) return;
    this.pending = k;
    // arrays travel to the worker and come back filled
    const pos = k.pos.array as Float32Array, vel = k.vel.array as Float32Array, own = pos.byteLength > 0;
    this.busy = true;
    const msg: ToWorker = own ? { type: 'key', gen: this.gen, t, pos, vel } : { type: 'key', gen: this.gen, t };
    this.worker.postMessage(msg, own ? [pos.buffer, vel.buffer] : []);
  }
  /** Keeps key frames around the simulated time `t` (ms). */
  private feed(t: number) {
    if (!this.c || !this.worker) return;
    const sp = this.o.clock.live ? 1 : this.o.clock.speed, dir = sp < 0 ? -1 : 1;
    const step = clamp(Math.abs(sp) * Math.max(250, 3 * this.cost), 20e3, 900e3) * dir;
    if (this.restarting) {
      if (!this.busy && this.queue.length) this.request(this.queue.shift()!);
      return;
    }
    let { A, B } = this;
    const within = (k1: Key, k2: Key) => (t - k1.t) * (t - k2.t) <= 0;
    if (A && B && this.C && !within(A, B) && within(B, this.C)) { this.spare.push(A); this.A = A = B; this.B = B = this.C; this.C = null; this.bind(); }
    const late = A && B && Math.abs(t - A.t) < Math.abs(sp) * 4 * this.cost + 50 && (A.t - t) * dir > 0;    // keys start slightly ahead after a restart
    if (A && B && (within(A, B) || late)) {
      if ((B.t - A.t) * dir < 0) { this.A = B; this.B = A; if (this.C) { this.spare.push(this.C); this.C = null; } this.gen++; this.bind(); }
      if (!this.C && !this.busy && sp !== 0) this.request(this.B!.t + step);
      return;
    }
    if (this.busy) { this.gen++; return; }
    this.gen++;
    const t0 = t + sp * 2 * this.cost * (Math.abs(sp) > 60 ? 1 : 0);
    for (const k of this.restart) this.spare.push(k);
    if (this.C) { this.spare.push(this.C); this.C = null; }
    this.restart = []; this.restarting = true; this.queue = [t0, t0 + step];
    this.request(this.queue.shift()!);
  }
  private mixing(t: number) {
    const { A, B } = this;
    if (!A || !B) return { s: 0, h: 1 };
    return { s: clamp((t - A.t) / (B.t - A.t), -0.3, 1.3), h: (B.t - A.t) / 1000 };
  }
  /** Interpolated position of object i, as drawn. */
  private at(i: number, s: number, h: number, out: Vector3): boolean {
    const { A, B } = this;
    if (!A || !B) return false;
    const a = A.pos.array, va = A.vel.array, b = B.pos.array, vb = B.vel.array, s2 = s * s, s3 = s2 * s, j = i * 3;
    const c1 = 2 * s3 - 3 * s2 + 1, c2 = (s3 - 2 * s2 + s) * h, c3 = 3 * s2 - 2 * s3, c4 = (s3 - s2) * h;
    out.set(c1 * a[j] + c2 * va[j] + c3 * b[j] + c4 * vb[j], c1 * a[j + 1] + c2 * va[j + 1] + c3 * b[j + 1] + c4 * vb[j + 1], c1 * a[j + 2] + c2 * va[j + 2] + c3 * b[j + 2] + c4 * vb[j + 2]);
    return out.lengthSq() >= 1;
  }

  /* ---------- craft beyond the catalogue ---------- */

  /** Shows craft near L1, L2 and in high orbits with the Moon (null: hides them). The camera may then go out to FAR_D. */
  setFar(dots: FarDot[] | null, moon: ((ms: number) => [number, number, number]) | null) {
    this.far = dots ?? []; this.moonAt = dots ? moon : null; this.farPos = this.far.map(() => null);
    if (this.farPts) { this.scene.remove(this.farPts); this.farPts.geometry.dispose(); this.farPts = null; }
    if (this.far.length) {
      const g = new BufferGeometry(), col = new Float32Array(this.far.length * 3), c = new Color();
      this.far.forEach((d, i) => { c.setStyle(d.color, NoColorSpace); col.set([c.r, c.g, c.b], i * 3); });
      g.setAttribute('position', new BufferAttribute(new Float32Array(this.far.length * 3), 3));
      g.setAttribute('color', new BufferAttribute(col, 3));
      g.setAttribute('show', new BufferAttribute(new Float32Array(this.far.length), 1));
      this.farPts = new Points(g, this.farMat ??= new ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { px: { value: 1 } },
        vertexShader: /* glsl */`attribute vec3 color; attribute float show; uniform float px; varying vec3 vC;
          void main() { vC = color; gl_Position = show > 0.5 ? projectionMatrix * viewMatrix * vec4(position, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = show > 0.5 ? px * 9.0 : 0.0; }`,
        fragmentShader: /* glsl */`varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(mix(vec3(0.02, 0.03, 0.05), vC, smoothstep(1.0, 0.75, r)), 1.0); }`,
      }));
      this.farMat.uniforms.px.value = this.ptsMat.uniforms.px.value;
      this.farPts.frustumCulled = false; this.farPts.renderOrder = 5;
      this.scene.add(this.farPts);
    }
    if (this.moonAt && !this.moon) {
      this.moon = new Mesh(new SphereGeometry(1737.4 / RE, 48, 24), new ShaderMaterial({
        uniforms: { sun: this.earthMat.uniforms.sun },
        vertexShader: /* glsl */`varying vec3 vN; void main() { vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */`uniform vec3 sun; varying vec3 vN; void main() { float l = max(dot(normalize(vN), sun), 0.0); gl_FragColor = vec4(vec3(0.05) + vec3(0.72, 0.71, 0.68) * l, 1.0); }`,
      }));
      this.scene.add(this.moon);
    }
    if (this.moon) this.moon.visible = !!this.moonAt;
    this.maxD = this.far.length ? FAR_D : MAX_D;
    if (!this.far.length) { this.farSel = ''; this.farTrail.line.visible = false; if (this.tDist > MAX_D) this.overview(); }
    this.wake();
  }
  private farMat: ShaderMaterial | null = null;
  /** Chooses one of the far craft (empty: none); fly: turns the camera to it, with the Earth still in the picture. */
  selectFar(id: string, fly: boolean, moon = false) {
    this.farSel = id; this.farTrailAt = NaN; this.farTrail.line.visible = false;
    const d = this.far.find((x) => x.id === id), now = this.o.clock.now(), p = d ? d.at(now) : moon && this.moonAt ? this.moonAt(now) : null;   // craft at the Moon: the camera turns to the Moon
    if (p && fly) {
      const r = Math.hypot(p[0], p[1], p[2]) / RE;
      this.az = wrap(this.az);
      this.tAz = this.az + wrap(Math.atan2(p[1], p[0]) + 0.5 - this.az); this.tEl = clamp(Math.asin(p[2] / (r * RE)) * 0.8 + 0.25, -1.35, 1.35);
      this.tDist = clamp((r * 1.15 / Math.sin((FOV / 2) * RAD)) * this.fit(), 3.7, this.maxD); this.vAz = this.vEl = 0; this.follow = false;
      if (this.o.still) { this.az = this.tAz; this.el = this.tEl; this.dist = this.tDist; }
    }
    this.wake();
  }
  /** Camera far enough out for every far craft that has a position now. */
  fitFar() {
    const t = this.o.clock.now(); let r = 61;     // at least the Moon
    for (const d of this.far) { const p = d.at(t); if (p) r = Math.max(r, Math.hypot(p[0], p[1], p[2]) / RE); }
    this.tDist = clamp((r * 1.08 / Math.sin((FOV / 2) * RAD)) * this.fit(), 3.7, this.maxD); this.vAz = this.vEl = 0;
    if (this.o.still) this.dist = this.tDist;
    this.wake();
  }
  private drawFar(t: number, now: number) {
    if (this.moon && this.moonAt) { const m = this.moonAt(t); this.moon.position.set(m[0] / RE, m[1] / RE, m[2] / RE); }
    if (!this.farPts) return;
    const pos = this.farPts.geometry.getAttribute('position') as BufferAttribute, show = this.farPts.geometry.getAttribute('show') as BufferAttribute;
    this.far.forEach((d, i) => {
      const p = d.at(t);
      if (p) { (this.farPos[i] ??= new Vector3()).set(p[0] / RE, p[1] / RE, p[2] / RE); pos.setXYZ(i, p[0] / RE, p[1] / RE, p[2] / RE); } else this.farPos[i] = null;
      show.setX(i, p ? 1 : 0);
    });
    pos.needsUpdate = true; show.needsUpdate = true;
    const k = this.far.findIndex((d) => d.id === this.farSel);
    if (k < 0) { this.farTrail.line.visible = false; return; }
    const d = this.far[k], span = d.span * 864e5;
    if (Number.isNaN(this.farTrailAt) || (Math.abs(t - this.farTrailAt) > span / 300 && now - this.farTrailReal > 120)) {
      this.farTrailAt = t; this.farTrailReal = now;
      const n = this.farTrail.n, a = new Float32Array((n + 1) * 3), col = new Color().setStyle(d.color, NoColorSpace);
      for (let i = 0; i <= n; i++) { const p = d.at(t + (i / n - 0.5) * 2 * span); a.set(p ? [p[0] / RE, p[1] / RE, p[2] / RE] : [NaN, NaN, NaN], i * 3); }
      // past: fading solid line, future (predicted by the mission): dashes
      this.farTrail.set(a, col, (i) => (i <= n / 2 ? 0.08 + 0.6 * (i / (n / 2)) : Math.floor((i - n / 2) / 3) % 2 ? -1 : 0.9 - 0.4 * ((i - n / 2) / (n / 2))));
    }
  }

  /* ---------- selection, camera ---------- */

  select(index: number, rec: SatRec | null, fly: boolean) {
    this.sel = index; this.rec = rec; this.trailAt = NaN; this.lastSat = null; this.selPos = null;
    for (const l of [this.orbit, this.track, this.foot, this.nadir]) l.line.visible = false;
    if (rec && fly) this.flyTo();
    this.wake();
  }
  setFollow(f: boolean) { this.follow = f; this.lastSat = null; if (f) this.flyTo(false); this.wake(); }
  /** Turns the camera so that the selected object is in front, slightly off the centre line. */
  private flyTo(zoom = true) {
    const st = this.rec && stateAt(this.rec, this.o.clock.now());
    if (!st) return;
    const p = st.position, r = Math.hypot(p.x, p.y, p.z) / RE;
    const az = Math.atan2(p.y, p.x), el = Math.asin(p.z / (r * RE));
    this.az = wrap(this.az);
    const sun = sunDir(this.o.clock.now()), side = wrap(Math.atan2(sun.y, sun.x) - az) >= 0 ? 1 : -1;      // lean towards the day side
    this.tAz = this.az + wrap(az + 0.48 * side - this.az);
    this.tEl = clamp(el * 0.8 + (el > 0 ? -0.12 : 0.12), -1.35, 1.35);
    if (zoom) {
      const rec = this.rec!, apo = Math.min(r * 1.05 + (rec.ecco > 0.1 ? r * rec.ecco : 0), 14);
      this.tDist = clamp((r < 1.5 ? 3.35 : apo * 2.5) * this.fit(), 2.2, this.maxD);
    }
    this.vAz = this.vEl = 0;
    if (this.o.still) { this.az = this.tAz; this.el = this.tEl; this.dist = this.tDist; }
  }
  /** > 1 when the free area is narrow (phones). */
  private fit() {
    const w = this.w - this.inset.l - this.inset.r, h = this.h - this.inset.t - this.inset.b;
    return clamp(h / Math.max(w, 1), 1, 2.6) * clamp(this.h / Math.max(h, 1), 1, 1.35);
  }
  overview() { this.tDist = clamp(3.7 * this.fit(), 2, this.maxD); if (this.o.still) this.dist = this.tDist; this.wake(); }
  zoom(k: number) { this.tDist = clamp(this.tDist * k, MIN_D, this.maxD); if (this.o.still) this.dist = this.tDist; this.wake(); }
  rotate(dAz: number, dEl: number) { this.tAz += dAz; this.tEl = clamp(this.tEl + dEl, -1.5, 1.5); if (this.o.still) { this.az = this.tAz; this.el = this.tEl; } this.wake(); }
  setInsets(l: number, r: number, t: number, b: number) {
    this.inset = { l, r, t, b };
    if (!this.started) { this.insetNow = { ...this.inset }; this.dist = this.tDist = clamp(3.5 * this.fit(), 2, this.maxD); }
    this.wake();
  }
  setQuality(q: Quality) { this.o.quality = q; this.resize(); }

  private bindInput() {
    const el = this.o.canvas, ptr = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch = 0, hoverAt = 0, wheelOn = false, lastMove = 0;
    const pos = (e: PointerEvent | MouseEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const gain = () => clamp((this.dist - 0.92) * 0.0032, 0.0009, 0.0062);
    const down = (e: PointerEvent) => {
      if (e.button > 0) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
      ptr.set(e.pointerId, pos(e)); if (ptr.size === 1) moved = 0; pinch = 0; this.vAz = this.vEl = 0; wheelOn = true; this.o.onHover(-1, 0, 0);
    };
    const move = (e: PointerEvent) => {
      const p = pos(e), q = ptr.get(e.pointerId);
      if (!q) {
        if (e.pointerType === 'mouse' && e.timeStamp - hoverAt > 60) {
          hoverAt = e.timeStamp; const i = this.pick(p.x, p.y, 9); el.style.cursor = i >= 0 ? 'pointer' : 'grab'; this.o.onHover(i, p.x, p.y);
        }
        return;
      }
      const dx = p.x - q.x, dy = p.y - q.y;
      ptr.set(e.pointerId, p); moved += Math.abs(dx) + Math.abs(dy); lastMove = e.timeStamp;
      if (ptr.size === 1) {
        if (moved > 4) el.style.cursor = 'grabbing';
        const k = gain();
        this.tAz -= dx * k; this.tEl = clamp(this.tEl + dy * k, -1.5, 1.5);
        this.az = this.tAz; this.el = this.tEl;
        this.vAz = -dx * k; this.vEl = dy * k;
      } else {
        const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) this.tDist = this.dist = clamp((this.dist * pinch) / d, MIN_D, this.maxD);
        pinch = d; moved = 99;
      }
      this.wake();
    };
    const up = (e: PointerEvent) => {
      const had = ptr.delete(e.pointerId); pinch = 0; el.style.cursor = 'grab';
      if (!had) return;
      if (e.timeStamp - lastMove > 60 || this.o.still) this.vAz = this.vEl = 0;
      if (e.type === 'pointerup' && moved < 7 && ptr.size === 0) { const p = pos(e), i = this.pick(p.x, p.y, e.pointerType === 'mouse' ? 12 : 24); if (i >= 0) this.o.onPick(i); }
    };
    // like the spots map: the wheel zooms only after a click, so the page can still be scrolled
    const wheel = (e: WheelEvent) => { if (!wheelOn && !e.ctrlKey) return; e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * (e.ctrlKey ? 0.008 : 0.0018))); };
    const leave = () => { wheelOn = false; this.o.onHover(-1, 0, 0); };
    const key = (e: KeyboardEvent) => {
      const s = 0.14;
      if (e.key === 'ArrowLeft') this.rotate(-s, 0); else if (e.key === 'ArrowRight') this.rotate(s, 0);
      else if (e.key === 'ArrowUp') this.rotate(0, s); else if (e.key === 'ArrowDown') this.rotate(0, -s);
      else if (e.key === '+' || e.key === '=') this.zoom(0.82); else if (e.key === '-') this.zoom(1.22); else return;
      e.preventDefault();
    };
    el.style.touchAction = 'none'; el.style.cursor = 'grab';
    const on: [string, EventListener, AddEventListenerOptions?][] = [
      ['pointerdown', down as EventListener], ['pointermove', move as EventListener], ['pointerup', up as EventListener], ['pointercancel', up as EventListener],
      ['pointerleave', leave], ['keydown', key as EventListener], ['wheel', wheel as EventListener, { passive: false }],
    ];
    for (const [n, f, op] of on) { el.addEventListener(n, f, op); this.cleanup.push(() => el.removeEventListener(n, f)); }
  }

  /** Nearest object within `tol` CSS pixels of x, y. Objects behind the Earth count only when they are drawn and nothing in front is near. */
  private pick(x: number, y: number, tol: number): number {
    if (!this.c || !this.A) return -1;
    const { s, h } = this.mixing(this.o.clock.now()), v = this.v;
    let best = -1, bd = tol * tol, back = -1, kd = bd;
    for (let i = 0; i < this.c.n; i++) {
      if ((this.mask && !this.mask[i]) || !this.at(i, s, h, v)) continue;
      const q = this.project(v);
      if (!q) continue;
      const dx = q.x - x, dy = q.y - y, d = (dx * dx + dy * dy) * (i === this.sel ? 0.5 : 1);
      if (d >= bd && d >= kd) continue;
      if (!this.hidden(v)) { if (d < bd) { bd = d; best = i; } } else if (this.ghostOn && d < kd) { kd = d; back = i; }
    }
    return best >= 0 ? best : back;
  }
  private pr = new Vector3();
  private project(p: Vector3) {
    const q = this.pr.copy(p).project(this.cam);
    return q.z > 1 || q.z < -1 ? null : { x: ((q.x + 1) / 2) * this.w, y: ((1 - q.y) / 2) * this.h };
  }
  private hd = new Vector3();
  /** Behind the Earth, seen from the camera? */
  private hidden(p: Vector3) {
    const c = this.cam.position, d = this.hd.copy(p).sub(c), len = d.length(); d.divideScalar(len);
    const t = -c.dot(d);
    return t > 0 && t < len && c.lengthSq() - t * t < 0.993;
  }

  /* ---------- drawing ---------- */

  private resize() {
    const el = this.o.canvas, w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    this.w = w; this.h = h;
    const dpr = Math.min(window.devicePixelRatio || 1, this.o.quality === 'high' ? 2 : 1);
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.ptsMat.uniforms.px.value = dpr; this.starMat.uniforms.px.value = dpr; if (this.farMat) this.farMat.uniforms.px.value = dpr;
    for (const l of [this.orbit, this.track, this.foot, this.nadir, this.farTrail]) l.resolution(w, h);
    (this.sun.material as ShaderMaterial).uniforms.size.value.set(0.9 * (h / w), 0.9);
    this.wake();
  }

  private dead = false;
  private wake() { if (!this.raf && !this.dead && this.visible && this.onScreen) { this.last = 0; this.raf = requestAnimationFrame(this.frame); } }

  private frame = (now: number) => {
    this.raf = 0;
    if (this.dead || !this.visible || !this.onScreen) return;
    this.raf = requestAnimationFrame(this.frame);
    const slow = this.o.quality === 'light' || this.o.still;
    if (slow && this.last && now - this.last < 30) return;                        // about 30 frames per second in the light mode
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.016;
    this.last = now; this.started = true;
    this.fpsN++; if (now - this.fpsT > 1000) { this.fps = (this.fpsN * 1000) / (now - this.fpsT); this.fpsT = now; this.fpsN = 0; }

    const t = this.o.clock.now();
    this.feed(t);
    const sun = sunDir(t);
    this.earth.rotation.z = gmst(t);
    (this.earthMat.uniforms.sun.value as Vector3).set(sun.x, sun.y, sun.z);
    (this.ptsMat.uniforms.sun.value as Vector3).set(sun.x, sun.y, sun.z);

    // selected object: exact position every frame
    const st = this.rec ? stateAt(this.rec, t) : null;
    this.selPos = st ? (this.selPos ?? new Vector3()).set(st.position.x / RE, st.position.y / RE, st.position.z / RE) : null;
    if (this.selPos) this.drawTrails(t, now);
    if (this.far.length || this.moonAt) this.drawFar(t, now);

    // camera
    if (this.follow && this.selPos) {
      const a = Math.atan2(this.selPos.y, this.selPos.x), e = Math.asin(this.selPos.z / this.selPos.length());
      if (this.lastSat) {
        const da = wrap(a - this.lastSat[0]), de = (e - this.lastSat[1]) * 0.8;
        this.tAz += da; this.tEl = clamp(this.tEl + de, -1.5, 1.5);
        // small steps are followed exactly; after a jump (time shift, flight over a pole) the camera eases to the new place
        if (Math.abs(da) < 0.2) { this.az += da; this.el = clamp(this.el + de, -1.5, 1.5); }
      }
      this.lastSat = [a, e];
    }
    if (Math.abs(this.vAz) + Math.abs(this.vEl) > 1e-5) {
      const k = dt * 60; this.tAz += this.vAz * k; this.tEl = clamp(this.tEl + this.vEl * k, -1.5, 1.5);
      const f = Math.exp(-dt * 4.2); this.vAz *= f; this.vEl *= f; this.az = this.tAz; this.el = this.tEl;
    }
    const ease = this.o.still ? 1 : 1 - Math.exp(-dt * 5);
    this.az += (this.tAz - this.az) * ease; this.el += (this.tEl - this.el) * ease; this.dist += (this.tDist - this.dist) * ease;
    for (const k of ['l', 'r', 't', 'b'] as const) this.insetNow[k] += (this.inset[k] - this.insetNow[k]) * ease;
    const c = this.cam, i = this.insetNow;
    c.position.set(Math.cos(this.el) * Math.cos(this.az), Math.cos(this.el) * Math.sin(this.az), Math.sin(this.el)).multiplyScalar(this.dist);
    c.lookAt(0, 0, 0);
    c.near = Math.max(0.005, (this.dist - 1) * 0.1);
    c.far = Math.max(400, this.dist * 2 + 400);         // the Moon and L2 lie far behind the Earth when the camera is far out
    c.setViewOffset(this.w, this.h, (i.r - i.l) / 2, (i.b - i.t) / 2, this.w, this.h);
    c.updateMatrixWorld();
    (this.earthMat.uniforms.eye.value as Vector3).copy(c.position);

    const m = this.mixing(t), u = this.ptsMat.uniforms;
    u.s.value = m.s; u.h.value = m.h; u.dist.value = this.dist;
    this.renderer.render(this.scene, c);
    this.o.onFrame(this.marks(m), this.fps);
  };

  private drawTrails(t: number, now: number) {
    const rec = this.rec!, p = this.selPos!, r = p.length();
    const col = new Color().setStyle(CAT_COLOR[CATS[this.c!.cat[this.sel]]], NoColorSpace);
    const period = (2 * Math.PI / rec.no) * 60e3;
    if (!(Math.abs(t - this.trailAt) < Math.min(period / 400, 15e3)) && (Number.isNaN(this.trailAt) || now - this.trailReal > 40)) {
      this.trailAt = t; this.trailReal = now;
      const n = this.orbit.n, a = new Float32Array((n + 1) * 3), off = orbitOffsets(rec, t, n);
      off.forEach((d, i) => { const s = stateAt(rec, t + d); a.set(s ? [s.position.x / RE, s.position.y / RE, s.position.z / RE] : [NaN, NaN, NaN], i * 3); });
      // past half fades out, future half stays bright
      this.orbit.set(a, col, (i) => (i <= n / 2 ? 0.06 + 0.5 * (i / (n / 2)) ** 2 : 1 - 0.35 * ((i - n / 2) / (n / 2))));
      const k = this.track.n, b = new Float32Array((k + 1) * 3);
      orbitOffsets(rec, t, k, 1).forEach((d, i) => {
        const s = stateAt(rec, t + d);
        if (!s) { b.fill(NaN, i * 3, i * 3 + 3); return; }
        const g = geodetic(s.position, t + d);
        b.set(surface(g.lat, g.lon, 25), i * 3);
      });
      // past: thin solid line, future: dashes
      this.track.set(b, new Color(1, 1, 1), (i) => (i < k / 2 ? 0.04 + 0.3 * (i / (k / 2)) : i === k / 2 ? 0.5 : Math.floor((i - k / 2) / 2) % 2 ? -1 : 0.85 - 0.5 * ((i - k / 2) / (k / 2))));
    }
    // straight down to the ground and the area from which the object is above the horizon
    const u = this.v.copy(p).normalize();
    this.nadir.set(Float32Array.of(u.x, u.y, u.z, p.x, p.y, p.z), col, () => 0.45);
    const ang = Math.acos(Math.min(1, 1 / r)), e1 = new Vector3(-u.y, u.x, 0);
    if (e1.lengthSq() < 1e-9) e1.set(1, 0, 0);
    e1.normalize();
    const e2 = new Vector3().crossVectors(u, e1), n = this.foot.n, f = new Float32Array((n + 1) * 3), ca = Math.cos(ang) * 1.004, sa = Math.sin(ang) * 1.004;
    for (let i = 0; i <= n; i++) { const x = (i / n) * 2 * Math.PI, cx = Math.cos(x) * sa, sx = Math.sin(x) * sa; f.set([u.x * ca + e1.x * cx + e2.x * sx, u.y * ca + e1.y * cx + e2.y * sx, u.z * ca + e1.z * cx + e2.z * sx], i * 3); }
    this.foot.set(f, col, () => 0.4);
  }

  private marks(m: { s: number; h: number }): Overlay[] {
    const out: Overlay[] = [], v = new Vector3();
    const add = (id: string, p: Vector3, show: boolean) => { const q = show ? this.project(p) : null; out.push({ id, x: q?.x ?? 0, y: q?.y ?? 0, visible: !!q && !this.hidden(p) }); };
    if (this.selPos) add('sel', this.selPos, true);
    for (const l of this.labels) add(l.id, v, this.at(l.i, m.s, m.h, v));
    this.far.forEach((d, i) => { const p = this.farPos[i]; add(`f:${d.id}`, p ?? v, !!p); });
    if (this.moon?.visible) add('f:moon', this.moon.position, true);
    if (this.site) {
      const [x, y, z] = surface(this.site.lat, this.site.lon, 5), g = this.earth.rotation.z;
      v.set(x * Math.cos(g) - y * Math.sin(g), x * Math.sin(g) + y * Math.cos(g), z);
      add('site', v, true);
    }
    return out;
  }

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    for (const l of [this.orbit, this.track, this.foot, this.nadir, this.farTrail]) l.dispose();
    this.farMat?.dispose(); (this.moon?.material as ShaderMaterial | undefined)?.dispose();
    this.scene.traverse((o) => { const x = o as Mesh; x.geometry?.dispose(); });
    for (const k of ['day', 'night']) (this.earthMat.uniforms[k].value as Texture).dispose();
    for (const k of [this.earthMat, this.airMat, this.starMat, this.ptsMat, this.ghostMat]) k.dispose();
    // Safari frees a WebGL context only on GC: release it now, or page hops pile up live contexts
    this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}
