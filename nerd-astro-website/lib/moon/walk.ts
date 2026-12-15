// The walk: a piece of measured terrain (513 x 513 points) on the curved Moon, with the land around it from the global grid,
// shadows computed from the same heights, and the Earth and the Sun where they really stand. Units: km; X east, Y up, Z south.
import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, PerspectiveCamera, RedFormat, RepeatWrapping, RGFormat, Scene, ShaderMaterial, SphereGeometry, PlaneGeometry,
  Texture, Vector2, Vector3, type IUniform, type WebGLRenderer,
} from 'three';
import { LIGHT, bitmap, half, heightAt, unpack, type Grid } from './relief';
import type { Mark, Placed, Quality } from './scene';
import type { V3 } from './astro';

export type Patch = { name: string; lat: number; lon: number; /** km */ w: number; /** height step, m */ q: number; src: string };
const RAD = Math.PI / 180, RM = 1737.4, N = 513;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const VERT = /* glsl */`
  in vec2 xy; out vec3 vPos; out vec2 vXY; out vec3 vN; in vec2 ll; out vec2 vLL; in vec3 nor;
  void main() { vPos = position; vXY = xy; vLL = ll; vN = nor; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D uColor, uSlope, uHeight; uniform vec3 uSun, uEye, uEarth; uniform float uW, uGlow, uGain; uniform int uSteps; uniform bool uPatch;
  in vec3 vPos; in vec2 vXY; in vec3 vN; in vec2 vLL; out vec4 color;
  ${LIGHT}
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float shade() {
    if (!uPatch) return smoothstep(-0.02, 0.02, dot(vN, uSun));
    float tanS = uSun.y / max(length(uSun.xz), 1e-4); vec2 d = normalize(vec2(uSun.x, -uSun.z) + 1e-6);
    if (tanS > 1.2) return 1.0;
    float h0 = texture(uHeight, vXY / uW + 0.5).r, s = uW / 400.0, lit = 1.0; h0 += s * 0.03;
    for (int i = 0; i < 72; i++) {
      if (i >= uSteps) break;
      vec2 q = (vXY + d * s) / uW + 0.5;
      if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) break;
      float up = h0 + s * tanS + s * s / 3474.8 - texture(uHeight, q).r;
      lit = min(lit, 0.5 + up / (s * 0.012 + uW / 6000.0));
      if (lit < 0.0) break;
      s *= uSteps > 40 ? 1.085 : 1.16;
    }
    return clamp(lit, 0.0, 1.0);
  }
  void main() {
    vec3 n = normalize(vN), alb;
    if (uPatch) {
      vec2 uv = vXY / uW + 0.5, s = texture(uSlope, uv).rg;
      alb = texture(uColor, vec2(uv.x, 1.0 - uv.y)).rgb;
      vec3 up = normalize(vec3(vPos.x, vPos.y + 1737.4, vPos.z));
      // drawn grain, only close to the eye: finer than the measurements
      float px = max(length(dFdx(vXY)), length(dFdy(vXY))), f = 45.0; vec2 g = vec2(0.0);
      if (px * f < 0.6) { vec2 p = vXY * f;
        for (int o = 0; o < 3; o++) {   // every octave fades out before it gets finer than a pixel
          float k = 1.0 - smoothstep(0.15, 0.5, px * f), a = noise(p), b = noise(p + vec2(0.5, 0)), c = noise(p + vec2(0, 0.5));
          g += vec2(b - a, c - a) * 0.17 * k; alb *= 1.0 + (a - 0.5) * 0.06 * k; p = p * 3.7 + 11.3; f *= 3.7; } }
      n = normalize(vec3(-s.x - g.x, 1.0, s.y + g.y)); n = normalize(n + vec3(up.x, 0.0, up.z));
    } else alb = texture(uColor, vLL).rgb;
    alb = toLinear(alb);
    vec3 v = normalize(uEye - vPos);
    vec3 c = alb * lunar(n, uSun, v) * shade() * uGain;
    float day = smoothstep(-0.05, 0.12, uSun.y);
    c += alb * vec3(0.55, 0.72, 1.0) * uGlow * max(dot(n, uEarth), 0.0) + alb * mix(0.004, 0.02, day) * (0.6 + 0.4 * n.y);
    color = vec4(toScreen(c), 1.0);
  }`;

export class Walk {
  private scene = new Scene();
  private cam = new PerspectiveCamera(60, 1, 0.005, 4000);
  private shared: Record<string, IUniform>;
  private pos = { x: 0, y: 0, alt: 0 };
  yaw = 0; pitch = -8;
  private held = new Set<string>();
  private stick = new Vector2();
  private vel = new Vector3();
  private w = 1; private h = 1;
  private marks: { m: Mark; p: Vector3 }[] = [];
  private earth: Mesh; private sunMesh: Mesh;
  private trash: { dispose: () => void }[] = [];
  readonly maxAlt: number; readonly minAlt = 0.03;

  static async load(p: Patch, g: Grid, asset: (n: string) => string, quality: Quality, base: Texture, still: boolean) {
    const [grid, [img]] = await Promise.all([fetch(asset(`p/${p.name}-v1.bin`)).then((r) => unpack(r, N, N, p.q)), bitmap(asset(`p/${p.name}-v1.webp`))]);
    return new Walk(p, grid, g, img, asset, quality, base, still);
  }

  private east: V3; private north: V3; private centre: V3; private h0: number;
  private constructor(readonly patch: Patch, private grid: Grid, private globe: Grid, img: ImageBitmap, asset: (n: string) => string, quality: Quality, base: Texture, private still: boolean) {
    const a = patch.lat * RAD, o = patch.lon * RAD, W = patch.w, M = grid.m;
    this.centre = [Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)]; this.east = [-Math.sin(o), Math.cos(o), 0]; this.north = [-Math.sin(a) * Math.cos(o), -Math.sin(a) * Math.sin(o), Math.cos(a)];
    this.maxAlt = clamp(W / 5, 8, 60);
    // the outer 8 % melts into the global grid, so the piece has no visible edge
    for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
      const e = Math.min(k, j, N - 1 - k, N - 1 - j) / (N - 1);
      if (e < 0.08) { const q = this.toLatLon((k / (N - 1) - 0.5) * W, (j / (N - 1) - 0.5) * W), t = smooth(0, 0.08, e); M[i] = M[i] * t + heightAt(globe, q.lat, q.lon) * (1 - t); }
    }
    this.h0 = M[(N * N - 1) / 2] / 1000;
    const step = W / (N - 1), hh = new Uint16Array(N * N), sl = new Uint16Array(N * N * 2);
    for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
      const l = i - (k ? 1 : 0), r = i + (k < N - 1 ? 1 : 0), d = i - (j ? N : 0), u = i + (j < N - 1 ? N : 0);
      hh[i] = half(M[i] / 1000 - this.h0); sl[i * 2] = half((M[r] - M[l]) / 1000 / (step * (r - l))); sl[i * 2 + 1] = half((M[u] - M[d]) / 1000 / (step * (u - d) / N));
    }
    const data = (d: Uint16Array, f: typeof RedFormat | typeof RGFormat) => { const t = new DataTexture(d, N, N, f, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.wrapS = t.wrapT = ClampToEdgeWrapping; t.needsUpdate = true; this.trash.push(t); return t; };
    const pic = new Texture(img as unknown as HTMLImageElement); pic.flipY = false; pic.colorSpace = NoColorSpace; pic.minFilter = LinearMipmapLinearFilter; pic.anisotropy = 4; pic.onUpdate = () => { img.close(); pic.onUpdate = null; }; pic.needsUpdate = true; this.trash.push(pic);
    base.wrapS = RepeatWrapping;
    this.shared = { uSun: { value: new Vector3(1, 1, 0) }, uEye: { value: new Vector3() }, uEarth: { value: new Vector3(0, 1, 0) }, uGlow: { value: 0 }, uW: { value: W }, uSlope: { value: data(sl, RGFormat) }, uHeight: { value: data(hh, RedFormat) }, uSteps: { value: quality === 'high' ? 72 : 34 }, uGain: { value: 1.75 } };
    const mat = (patchOn: boolean, map: Texture) => { const m = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...this.shared, uPatch: { value: patchOn }, uColor: { value: map } } }); this.trash.push(m); return m; };

    // the piece itself
    const S = quality === 'high' ? 1 : 2, n = (N - 1) / S + 1, pos = new Float32Array(n * n * 3), xy = new Float32Array(n * n * 2), ix = new Uint32Array((n - 1) * (n - 1) * 6);
    for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) { const x = (k / (n - 1) - 0.5) * W, y = (j / (n - 1) - 0.5) * W; this.point(x, y, M[j * S * N + k * S] / 1000, pos, i * 3); xy[i * 2] = x; xy[i * 2 + 1] = y; }
    for (let j = 0, t = 0; j < n - 1; j++) for (let k = 0; k < n - 1; k++) { const v = j * n + k; ix[t++] = v; ix[t++] = v + 1; ix[t++] = v + n; ix[t++] = v + 1; ix[t++] = v + n + 1; ix[t++] = v + n; }
    this.add(pos, xy, null, ix, mat(true, pic), 0);

    // the land around it: rings of squares, each wider than the one before
    const L = quality === 'high' ? 44 : 26, K = quality === 'high' ? 256 : 128, out = clamp(700 / W, 3, 18), rp: number[] = [], rl: number[] = [], rx: number[] = [], lon0 = patch.lon;
    for (let l = 0; l <= L; l++) {
      const s = (l < 2 ? 1 : Math.exp(Math.log(out) * ((l - 1) / (L - 1)) ** 1.25)) * W / 2;
      for (let k = 0; k <= K; k++) {
        const t = (k % K) / K * 4, side = Math.floor(t), f = (t - side) * 2 - 1, [x, y] = [[f, -1], [1, f], [-f, 1], [-1, -f]][side].map((v) => v * s);
        const q = this.toLatLon(x, y), v = [0, 0, 0] as number[]; this.point(x, y, heightAt(globe, q.lat, q.lon) / 1000 - (l === 0 ? W * 0.01 : 0), v, 0);
        const dl = ((q.lon - lon0 + 540) % 360 + 360) % 360 - 180;
        rp.push(...v); rl.push((lon0 + dl) / 360 + 0.5, 0.5 - q.lat / 180); rx.push(x, y);
      }
    }
    const ri: number[] = [];
    for (let l = 0; l < L; l++) for (let k = 0; k < K; k++) { const v = l * (K + 1) + k; ri.push(v, v + K + 1, v + 1, v + 1, v + K + 1, v + K + 2); }
    this.add(new Float32Array(rp), new Float32Array(rx), new Float32Array(rl), new Uint32Array(ri), mat(false, base), K);

    // Earth and Sun, far away, at their true size
    const sky = (frag: string, uniforms: Record<string, IUniform>, geo: BufferGeometry) => {
      const m = new ShaderMaterial({ glslVersion: GLSL3, depthWrite: false, depthTest: true, transparent: true, uniforms: { ...this.shared, ...uniforms }, fragmentShader: frag,
        vertexShader: `out vec3 vL; out vec2 vU; void main() { vL = normalize(position); vU = uv; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * modelMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }` });
      const mesh = new Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = -1; this.scene.add(mesh); this.trash.push(m, geo); return mesh;
    };
    const dot = new DataTexture(new Uint8Array([70, 100, 150, 255]), 1, 1); dot.needsUpdate = true; this.trash.push(dot);
    const ball = new SphereGeometry(1, 48, 32);
    this.earth = sky(`precision highp float; uniform sampler2D uMap; uniform vec3 uSun; in vec3 vL; in vec2 vU; out vec4 color; uniform mat4 modelMatrix;
      void main() { vec3 n = normalize(mat3(modelMatrix) * vL); float d = dot(n, uSun); color = vec4(pow(pow(texture(uMap, vU).rgb, vec3(2.2)) * (max(d, 0.0) * 1.5 + 0.002) + vec3(0.02, 0.05, 0.12) * smoothstep(-0.1, 0.5, d), vec3(1.0 / 2.2)), 1.0); }`, { uMap: { value: dot } }, ball);
    this.sunMesh = sky(`precision highp float; in vec2 vU; out vec4 color; void main() { float r = length(vU - 0.5) * 2.0 * 9.0; float d = smoothstep(1.06, 0.94, r); float g = exp(-r * 0.75) * 0.55 * smoothstep(9.0, 4.0, r); color = vec4(vec3(1.0, 0.98, 0.94), max(d, g)); }`, {}, new PlaneGeometry(2, 2));
    this.loadEarth(asset('../orbit/earth-day-2k-v1.webp'));
    this.place(patch.lat, patch.lon);
  }
  private async loadEarth(url: string) {
    try {
      const r = await fetch(url), b = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY' }), t = new Texture(b as unknown as HTMLImageElement);
      t.flipY = false; t.colorSpace = NoColorSpace; t.minFilter = LinearMipmapLinearFilter; t.needsUpdate = true; this.trash.push(t);
      (this.earth.material as ShaderMaterial).uniforms.uMap.value = t; this.moved = true;
    } catch { /* a plain blue Earth stays */ }
  }
  private add(pos: Float32Array, xy: Float32Array, ll: Float32Array | null, index: Uint32Array, mat: ShaderMaterial, skirt: number) {
    const normals = skirt > 0;
    const g = new BufferGeometry(), n = pos.length / 3;
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('xy', new BufferAttribute(xy, 2)); g.setAttribute('ll', new BufferAttribute(ll ?? new Float32Array(n * 2), 2)); g.setIndex(new BufferAttribute(index, 1));
    if (normals) {
      // the first ring is a skirt under the edge: it takes the normals of the ring above it
      g.setIndex(new BufferAttribute(index.slice(skirt * 6), 1)); g.computeVertexNormals(); g.setIndex(new BufferAttribute(index, 1));
      const a = g.getAttribute('normal').array as Float32Array; a.copyWithin(0, (skirt + 1) * 3, (skirt + 1) * 6); for (let l = 1; l * (skirt + 1) < n; l++) { const i = l * (skirt + 1) * 3, e = i + skirt * 3; for (let c = 0; c < 3; c++) a[i + c] = a[e + c] = (a[i + c] + a[e + c]) / 2; }
      g.setAttribute('nor', g.getAttribute('normal')); g.deleteAttribute('normal'); } else { const u = new Float32Array(n * 3); for (let i = 1; i < u.length; i += 3) u[i] = 1; g.setAttribute('nor', new BufferAttribute(u, 3)); }
    const m = new Mesh(g, mat); m.frustumCulled = false; this.scene.add(m); this.trash.push(g);
  }

  /* ---------- geometry ---------- */
  private toLatLon(x: number, y: number) {
    const d = Math.hypot(x, y) / RM, k = d > 1e-9 ? Math.sin(d) / d / RM : 1 / RM, c = Math.cos(d), p = [0, 1, 2].map((i) => c * this.centre[i] + k * (x * this.east[i] + y * this.north[i]));
    return { lat: Math.asin(clamp(p[2], -1, 1)) / RAD, lon: Math.atan2(p[1], p[0]) / RAD };
  }
  private toXY(lat: number, lon: number) {
    const a = lat * RAD, o = lon * RAD, p = [Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)], dot = (v: V3) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
    const c = clamp(dot(this.centre), -1, 1), d = Math.acos(c), e = dot(this.east), n = dot(this.north), s = Math.hypot(e, n), k = s > 1e-9 ? d * RM / s : RM;
    return { x: e * k, y: n * k, d: d * RM };
  }
  /** Position of a point with height h (km) in the local frame; the origin is the ground in the middle of the piece. */
  private point(x: number, y: number, h: number, out: ArrayLike<number> & { [i: number]: number }, at: number) {
    const d = Math.hypot(x, y) / RM, k = d > 1e-9 ? Math.sin(d) / d / RM : 1 / RM, r = RM + h;
    // cos(d) - 1 without losing digits
    out[at] = r * k * x; out[at + 1] = (h - this.h0) - 2 * Math.sin(d / 2) ** 2 * r; out[at + 2] = -r * k * y;
  }
  private ground(x: number, y: number) {
    const W = this.patch.w, u = clamp((x / W + 0.5) * (N - 1), 0, N - 1.001), v = clamp((y / W + 0.5) * (N - 1), 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, m = this.grid.m, o = j * N + i;
    return ((m[o] * (1 - a) + m[o + 1] * a) * (1 - b) + (m[o + N] * (1 - a) + m[o + N + 1] * a) * b) / 1000;
  }
  place(lat: number, lon: number) {
    const p = this.toXY(lat, lon), r = this.patch.w * 0.46;
    this.pos.x = clamp(p.x, -r, r); this.pos.y = clamp(p.y, -r, r);
    this.pos.alt = clamp(this.patch.w * 0.012, 0.35, 6); this.moved = true;
  }
  /** Stand back from a point and look at it. */
  view(lat: number, lon: number, away: number, from: number) {
    const p = this.toXY(lat, lon), a = from * RAD;
    const x = p.x + Math.sin(a) * away, y = p.y + Math.cos(a) * away, r = this.patch.w * 0.46;
    this.pos.x = clamp(x, -r, r); this.pos.y = clamp(y, -r, r); this.pos.alt = clamp(away * 0.22, 0.2, this.maxAlt);
    this.yaw = Math.atan2(p.x - this.pos.x, p.y - this.pos.y) / RAD; this.pitch = -11; this.moved = true;
  }
  where() { const q = this.toLatLon(this.pos.x, this.pos.y), g = this.ground(this.pos.x, this.pos.y); return { ...q, height: g * 1000, alt: this.pos.alt * 1000, heading: (this.yaw % 360 + 360) % 360 }; }
  /** Turns to the Earth; false when it is under the horizon. */
  faceEarth() {
    const e = this.shared.uEarth.value as Vector3, h = Math.asin(clamp(e.y, -1, 1)) / RAD;
    if (h < -1) return false;
    this.yaw = Math.atan2(e.x, -e.z) / RAD; this.pitch = clamp(h - this.cam.fov * 0.2, -20, 80); this.moved = true;
    return true;
  }
  setLight(sun: V3, earth: V3) {
    const local = (v: V3) => { const m: V3 = [v[2], v[0], v[1]], d = (u: V3) => m[0] * u[0] + m[1] * u[1] + m[2] * u[2]; return new Vector3(d(this.east), d(this.centre), -d(this.north)); };   // world -> Moon axes -> local
    const s = local(sun).normalize(), e = local(earth), far = e.length() * RM;
    (this.shared.uSun.value as Vector3).copy(s); e.normalize(); (this.shared.uEarth.value as Vector3).copy(e); this.shared.uGlow.value = 0.03; this.shared.uGain.value = 1.8 + 1.3 * (1 - clamp(s.y, 0, 0.6) / 0.6);   // the eye gets used to a low Sun
    const D = 100; this.earth.position.copy(e).multiplyScalar(D); this.earth.scale.setScalar(D * 6371 / far); this.earth.lookAt(0, 0, 0); this.earth.rotateY(-Math.PI / 2);
    this.sunMesh.position.copy(s).multiplyScalar(D); this.sunMesh.scale.setScalar(D * 0.00465 * 9); this.sunMesh.lookAt(0, 0, 0); this.moved = true;
  }
  setMarks(m: Mark[]) {
    this.marks = m.flatMap((k) => { if (k.r) return []; if (k.id === 'earth') return [{ m: k, p: new Vector3() }]; const p = this.toXY(k.lat, k.lon); if (p.d > this.patch.w * 0.75) return []; const v = [0, 0, 0]; this.point(p.x, p.y, this.ground(p.x, p.y) + (k.up ?? 0) / 1000 + 0.02, v, 0); return [{ m: k, p: new Vector3(v[0], v[1], v[2]) }]; });
    this.moved = true;
  }

  /* ---------- moving ---------- */
  private moved = true;
  look(dx: number, dy: number) { this.yaw -= dx * this.cam.fov / this.h; this.pitch = clamp(this.pitch + dy * this.cam.fov / this.h, -85, 85); this.moved = true; }
  rise(f: number) { this.pos.alt = clamp(this.pos.alt * f, this.minAlt, this.maxAlt); this.moved = true; }
  setStick(x: number, y: number) { this.stick.set(x, y); }
  release() { this.held.clear(); this.stick.set(0, 0); }
  key(code: string, down: boolean, shift: boolean) {
    const k = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr', KeyQ: 'dn', KeyE: 'up', PageDown: 'dn', PageUp: 'up' }[code];
    if (code.startsWith('Shift')) { if (down) this.held.add('fast'); else this.held.delete('fast'); return false; }
    if (!k) return false;
    if (shift) this.held.add('fast'); else this.held.delete('fast');
    if (down) this.held.add(k); else this.held.delete(k);
    return true;
  }
  /** Moves the visitor; returns true when a new picture is needed. */
  step(dt: number) {
    const H = this.held, has = (k: string) => (H.has(k) ? 1 : 0), turn = has('tr') - has('tl');
    const tx = clamp(this.stick.x + has('r') - has('l'), -1, 1), ty = clamp(this.stick.y + has('f') - has('b'), -1, 1), tz = has('up') - has('dn'), k = this.still ? 1 : 1 - Math.exp(-6 * dt);
    this.vel.x += (tx - this.vel.x) * k; this.vel.y += (ty - this.vel.y) * k; this.vel.z += (tz - this.vel.z) * k;
    if (turn) { this.yaw += turn * 55 * dt; this.moved = true; }
    const still = Math.abs(this.vel.x) + Math.abs(this.vel.y) + Math.abs(this.vel.z) < 0.004;
    if (still) this.vel.set(0, 0, 0);
    else {
      const speed = (0.12 + this.pos.alt * 0.9) * (H.has('fast') ? 3 : 1) * dt, a = this.yaw * RAD, r = this.patch.w * 0.47;
      this.pos.x = clamp(this.pos.x + (Math.sin(a) * this.vel.y + Math.cos(a) * this.vel.x) * speed, -r, r); this.pos.y = clamp(this.pos.y + (Math.cos(a) * this.vel.y - Math.sin(a) * this.vel.x) * speed, -r, r);
      this.pos.alt = clamp(this.pos.alt * Math.exp(this.vel.z * 1.1 * dt), this.minAlt, this.maxAlt); this.moved = true;
    }
    const m = this.moved; this.moved = false;
    return m;
  }
  resize(w: number, h: number) { this.w = w; this.h = h; this.cam.aspect = w / h; this.cam.fov = w < h ? 68 : 55; this.cam.updateProjectionMatrix(); this.moved = true; }
  render(r: WebGLRenderer) {
    const v = [0, 0, 0], { x, y, alt } = this.pos;
    // the ground is triangles between points: take the highest of the corners near the feet
    const c = this.patch.w / 512, g = Math.max(this.ground(x, y), ...(alt < c ? [[-c, 0], [c, 0], [0, -c], [0, c]].map(([a, b]) => this.ground(x + a * 0.5, y + b * 0.5)) : []));
    this.point(x, y, g + alt, v, 0);
    this.cam.position.set(v[0], v[1], v[2]);
    const up = new Vector3(v[0], v[1] + RM + this.h0, v[2]).normalize(), a = this.yaw * RAD, p = this.pitch * RAD;
    const f = new Vector3(Math.sin(a), 0, -Math.cos(a)).addScaledVector(up, 0).projectOnPlane(up).normalize(), d = f.clone().multiplyScalar(Math.cos(p)).addScaledVector(up, Math.sin(p));
    this.cam.up.copy(up); this.cam.lookAt(this.cam.position.clone().add(d));
    this.cam.near = Math.max(0.004, alt * 0.08); this.cam.far = 2500; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    (this.shared.uEye.value as Vector3).copy(this.cam.position);
    r.render(this.scene, this.cam);
  }
  placed(): Placed[] {
    const q = new Vector3();
    return this.marks.map(({ m, p }) => { if (m.id === 'earth') p.copy(this.shared.uEarth.value as Vector3).multiplyScalar(this.patch.w * 0.6).add(this.cam.position); q.copy(p).project(this.cam); return { id: m.id, x: (q.x + 1) / 2 * this.w, y: (1 - q.y) / 2 * this.h, visible: q.z < 1 && Math.abs(q.x) < 1.02 && Math.abs(q.y) < 1.02 && this.clear(p) }; });
  }
  /** Is the line from the eye to the point free of mountains? */
  private clear(p: Vector3) {
    const e = this.cam.position, v = [0, 0, 0];
    for (let i = 1; i < 14; i++) {
      const t = i / 14.5, x = e.x + (p.x - e.x) * t, z = e.z + (p.z - e.z) * t, y = e.y + (p.y - e.y) * t;
      if (Math.max(Math.abs(x), Math.abs(z)) > this.patch.w / 2) continue;
      this.point(x, -z, this.ground(x, -z), v, 0);
      if (v[1] > y + this.patch.w * 0.0012) return false;
    }
    return true;
  }
  hit(px: number, py: number) {
    const d = new Vector3(px / this.w * 2 - 1, 1 - py / this.h * 2, 0.5).unproject(this.cam).sub(this.cam.position).normalize(), e = this.cam.position, v = [0, 0, 0];
    for (let s = this.pos.alt * 0.3; s < this.patch.w; s *= 1.04) {
      const x = e.x + d.x * s, y = e.y + d.y * s, z = e.z + d.z * s;
      if (Math.max(Math.abs(x), Math.abs(z)) > this.patch.w / 2) return null;
      this.point(x, -z, this.ground(x, -z), v, 0);
      if (y <= v[1]) return { ...this.toLatLon(x, -z), reach: s * this.cam.fov * RAD / this.h };
    }
    return null;
  }
  dispose() { this.trash.forEach((t) => t.dispose()); this.scene.clear(); }
}
