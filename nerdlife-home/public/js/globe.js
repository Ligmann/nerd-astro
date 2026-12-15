// First view: an engraved Earth with the real day and night, and every tracked object around it. The graphics card calculates the orbits.
import { R, equatorial, gmst, sun } from './astro.js';

const COMMON = `#version 300 es
precision highp float;`;
const BALL_V = `${COMMON}
in vec2 p; uniform vec2 mid, half_; uniform float rad; out vec2 q;
void main() { q = p * 1.06; gl_Position = vec4((mid + q * rad) / half_, 0., 1.); }`;
const BALL_F = `${COMMON}
in vec2 q; out vec4 o; uniform mat3 cam; uniform float turn, rad, dark, red; uniform vec3 sunv, bg, ink, now; uniform sampler2D map;
void main() {
  float r = length(q), aa = 1.2 / rad; if (r > 1. + aa) discard;
  vec3 v = vec3(q, sqrt(max(0., 1. - r * r))), n = cam * v;
  float lat = asin(clamp(n.z, -1., 1.)), lon = atan(n.y, n.x) - turn;
  vec3 m = texture(map, vec2(fract(lon / 6.2831853 + .5), .5 - lat / 3.14159265)).rgb;
  float land = smoothstep(.42, .58, m.r), s = dot(n, sunv), day = smoothstep(-.1, .22, s);
  // hatching along the parallels: thicker line = more light (dark page) or more ink (light page)
  float lines = clamp(rad / 1.65, 44., 190.), t = lat * lines / 3.14159265, f = abs(fract(t) - .5) * 2., w = lines / 3.14159265 / rad / max(.12, sqrt(max(0., 1. - n.z * n.z)) * .0 + abs(cam[1].z) ) * 1.;
  float limb = .55 + .45 * v.z;
  float lit = mix(.13, .5 + .42 * max(s, 0.), land) * day * limb + (1. - day) * mix(.0, .2, land);
  float inked = mix(mix(.07, .40, land), mix(.50, .80, land), 1. - day) + (1. - limb) * .18;
  float k = mix(inked, lit, dark), e = clamp(w * 1.1, .02, .6);
  float a = smoothstep(1. - k - e, 1. - k + e, f) * smoothstep(0., .05, k);
  // at small sizes lines melt into a tone
  vec3 c = mix(bg, ink, a * .95);
  float city = smoothstep(.07, .42, m.g) * (1. - smoothstep(-.18, .02, s));
  c = mix(c, now, city * mix(.95, 1., dark) * (.35 + .65 * v.z));
  float edge = fwidth(m.r) * .9 + .02, coast = 1. - smoothstep(0., edge, abs(m.r - .5)); c = mix(c, ink, coast * (.35 + .4 * mix(1. - day, day, dark)) * v.z);
  float rim = smoothstep(1. - 2.2 * aa, 1. - aa, r); c = mix(c, ink, rim * mix(.75, .35 + .5 * day, dark));
  o = vec4(c, 1.) * (1. - smoothstep(1. - aa * .5, 1. + aa * .5, r));
}`;
const DOT_V = `${COMMON}
in vec4 a, b; uniform mat3 cam; uniform vec2 mid, half_; uniform float rad, dt, px, show, reveal, small_; uniform vec3 ink, dim, blue, now; out vec4 col;
void main() {
  float ax = a.x, e = a.y, i = a.z, g = a.w, ci = cos(i), p = ax * (1. - e * e), k = .001623991 / (p * p) * b.w;
  float M = b.z + b.w * dt, E = M + e * sin(M); for (int j = 0; j < 4; j++) E -= (E - e * sin(E) - M) / (1. - e * cos(E));
  float N = b.x - k * ci * dt, w = b.y + k * (2. - 2.5 * (1. - ci * ci)) * dt, r = ax * (1. - e * cos(E)), u = atan(sqrt(1. - e * e) * sin(E), cos(E) - e) + w;
  float x = cos(u), y = sin(u) * ci; vec3 v = r * vec3(x * cos(N) - y * sin(N), x * sin(N) + y * cos(N), sin(u) * sin(i)), s = v * cam;
  bool junk = g > 6.5, gone = (show > .5 && show < 1.5 && junk) || (show > 1.5 && !junk) || r > reveal || (s.z < 0. && dot(s.xy, s.xy) < 1.) || r > 14.;
  float far = smoothstep(1.6, 4., r), depth = clamp(.5 + s.z / r * .5, 0., 1.);
  vec3 c = g < .5 ? now : g < 1.5 ? blue : junk ? dim : ink; float al = mix(mix(.34, .85, depth) * mix(1., .62, small_), mix(.5, .95, depth), far);
  if (g < .5) al = 1.; if (show > 1.5) al = min(1., al * 1.25);
  col = vec4(c, 1.) * al; gl_PointSize = gone ? 0. : px * (g < .5 ? 2.3 : mix(1., 1.45, far)) * mix(1., .8, small_);
  gl_Position = gone ? vec4(2., 2., 2., 1.) : vec4((mid + s.xy * rad) / half_, 0., 1.);
}`;
const DOT_F = `${COMMON}
in vec4 col; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.; o = col * (1. - smoothstep(.62, 1., d)); }`;

const LINE_V = `${COMMON}
in vec2 p; uniform mat3 cam; uniform vec2 mid, half_; uniform float rad, reveal; out float z; void main() { vec3 s = vec3(p, 0.) * cam; z = s.z / 6.61; gl_Position = (s.z < 0. && dot(s.xy, s.xy) < 1.) || reveal < 6.61 ? vec4(2., 2., 2., 1.) : vec4((mid + s.xy * rad) / half_, 0., 1.); }`;
const LINE_F = `${COMMON}
in float z; out vec4 o; uniform vec3 ink; void main() { o = vec4(ink, 1.) * (.16 + .2 * (z * .5 + .5)); }`;

export function makeGlobe(canvas, { theme, texture, calm, onTime }) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const S = { lam: 0, phi: 19 * R, show: 0, speed: 1, sim: Date.now(), t0: 0, n: 0, reveal: 1, mid: [0, 0], rad: 100, w: 1, h: 1, dpr: 1, on: true, spin: 0, shot: null };
  let ball, dots, line, quad, ring, vao, tex, raf = 0, last = 0, slow = 0, frames = 0, worn = 1, keep = null, lost = false;
  const prog = (v, f) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader'); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; };
  function build() {
    ball = prog(BALL_V, BALL_F); dots = prog(DOT_V, DOT_F); line = prog(LINE_V, LINE_F);
    ring = gl.createVertexArray(); gl.bindVertexArray(ring); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: 720 }, (_, i) => 6.61 * (i % 2 ? Math.sin : Math.cos)((i >> 1) * Math.PI / 180)), gl.STATIC_DRAW); { const l = gl.getAttribLocation(line.p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); }
    quad = gl.createVertexArray(); gl.bindVertexArray(quad); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(ball.p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0]));
    if (texture.done) image(); if (keep) load(keep);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  function image() {
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, texture.img);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  function load(d) {
    keep = d; vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d.f, gl.STATIC_DRAW);
    ['a', 'b'].forEach((k, i) => { const l = gl.getAttribLocation(dots.p, k); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, i * 16); }); S.n = d.n; S.t0 = d.t0;
  }
  const cam = () => { const a = Math.cos(S.lam), b = Math.sin(S.lam), c = Math.cos(S.phi), d = Math.sin(S.phi); return [-b, a, 0, -d * a, -d * b, c, c * a, c * b, d]; };
  /** Where a point (Earth radii, equator of date) is on the canvas, in CSS pixels. */
  S.project = (v) => { const m = cam(), f = (k) => v[0] * m[k] + v[1] * m[k + 1] + v[2] * m[k + 2]; return [(S.w / 2 + S.mid[0] + f(0) * S.rad), (S.h / 2 - S.mid[1] - f(3) * S.rad), f(6)]; };
  function size() {
    const r = canvas.getBoundingClientRect(); if (!r.width) return; S.w = r.width; S.h = r.height; S.dpr = Math.min(devicePixelRatio || 1, 2) * worn; canvas.width = Math.round(S.w * S.dpr); canvas.height = Math.round(S.h * S.dpr);
    const wide = innerWidth >= 900; S.rad = wide ? Math.min(S.w * .116, S.h * .2) : Math.min(S.w * .235, S.h * .31); S.mid = wide ? [S.w * .215, S.h * .05] : [0, 0]; draw();
  }
  function draw() {
    if (lost) return; const c = theme.now, m = cam(), q = sun(S.sim), [ra, de] = equatorial(q.lon, 0, S.sim), u = (p, k, f, ...v) => p.u[k] && gl[f](p.u[k], ...v), rad = S.rad;
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const back = (p) => { u(p, 'mid', 'uniform2f', ...S.mid); u(p, 'half_', 'uniform2f', S.w / 2, S.h / 2); u(p, 'cam', 'uniformMatrix3fv', false, m); u(p, 'ink', 'uniform3fv', c.ink); u(p, 'now', 'uniform3fv', c.now); };
    gl.useProgram(ball.p); back(ball); u(ball, 'rad', 'uniform1f', rad); gl.uniform1f(ball.u.rad, rad * S.dpr); u(ball, 'turn', 'uniform1f', (gmst(S.sim) % 360) * R); u(ball, 'dark', 'uniform1f', c.dark ? 1 : 0); u(ball, 'bg', 'uniform3fv', c.bg); u(ball, 'sunv', 'uniform3f', Math.cos(de * R) * Math.cos(ra * R), Math.cos(de * R) * Math.sin(ra * R), Math.sin(de * R));
    u(ball, 'mid', 'uniform2f', S.mid[0] * S.dpr, S.mid[1] * S.dpr); u(ball, 'half_', 'uniform2f', canvas.width / 2, canvas.height / 2);
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (S.n) { gl.useProgram(line.p); back(line); u(line, 'rad', 'uniform1f', rad); u(line, 'reveal', 'uniform1f', S.reveal); gl.bindVertexArray(ring); gl.drawArrays(gl.LINE_LOOP, 0, 360); }
    if (S.n) { gl.useProgram(dots.p); back(dots); u(dots, 'rad', 'uniform1f', rad); u(dots, 'dim', 'uniform3fv', c.dim); u(dots, 'blue', 'uniform3fv', c.blue); u(dots, 'dt', 'uniform1f', (S.sim - S.t0) / 1000); u(dots, 'px', 'uniform1f', 1.75 * S.dpr); u(dots, 'small_', 'uniform1f', S.w < 700 ? 1 : 0); u(dots, 'show', 'uniform1f', S.show); u(dots, 'reveal', 'uniform1f', S.reveal); gl.bindVertexArray(vao); gl.drawArrays(gl.POINTS, 0, S.n); }
  }
  // the last 90 minutes in a few seconds, up to this moment
  let intro = 0, nap = 0; const FILM = 7000, BACK = 92 * 6e4;
  function frame(t) {
    raf = 0; if (!S.on || document.hidden) return; const dt = Math.min(100, t - (last || t)); last = t;
    if (intro) { const x = Math.min(1, (t - intro) / FILM), y = 1 - (1 - x) ** 3; S.sim = Date.now() - BACK * (1 - y); S.reveal = 1 + 13.5 * Math.min(1, x * 2.2) ** 2; if (x === 1) intro = 0; }
    else if (S.speed > 1) S.sim += dt * S.speed; else S.sim += Math.max(-9e5, Math.min(9e5, (Date.now() - S.sim) * .08)); // glides back to the real time
    if (!S.held) { S.lam += (S.spin + (calm() ? 0 : -.000012)) * dt; S.spin *= .95; }
    draw(); onTime(S);
    // an old phone: fewer pixels instead of fewer frames
    frames++; if (dt > 24) slow++; if (frames === 90) { if (slow > 45 && worn > .5) { worn *= .75; size(); } frames = slow = 0; }
    if (calm() && !S.held && Math.abs(S.spin) < 1e-5 && S.speed === 1 && !intro) { clearTimeout(nap); nap = setTimeout(go, 1e4); } else go(); // still for reduced motion: a new position every 10 s
  }
  const go = () => { if (!raf && S.on && !document.hidden && !lost) raf = requestAnimationFrame(frame); }; S.go = () => { clearTimeout(nap); go(); };
  S.load = (d) => { load(d); if (calm()) { S.reveal = 15; S.sim = Date.now(); draw(); onTime(S); } else intro = performance.now(); go(); };
  S.image = () => { image(); draw(); }; S.draw = draw; S.go = go; S.run = (on) => { S.on = on; last = 0; go(); };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }); canvas.addEventListener('webglcontextrestored', () => { lost = false; build(); size(); go(); });
  try { build(); } catch (e) { console.warn(e.message); return null; }
  // start: the meridian of the visitor's time zone a little to the left, so that the edge of the night is in sight
  S.lam = (gmst(Date.now()) - new Date().getTimezoneOffset() / 4 + 22) * R; new ResizeObserver(size).observe(canvas); size(); document.addEventListener('visibilitychange', () => { last = 0; go(); });
  const box = canvas.parentElement; let x0 = 0, y0 = 0;
  box.addEventListener('pointerdown', (e) => { if (e.button) return; S.held = true; x0 = e.clientX; y0 = e.clientY; box.setPointerCapture(e.pointerId); box.classList.add('is-held'); clearTimeout(nap); go(); });
  box.addEventListener('pointermove', (e) => { if (!S.held) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = e.clientX; y0 = e.clientY; S.lam -= dx / S.rad * .5; S.spin = -dx / S.rad * .5 / 16; if (e.pointerType === 'mouse') S.phi = Math.max(-1.3, Math.min(1.3, S.phi + dy / S.rad * .5)); if (calm()) { S.spin = 0; draw(); onTime(S); } });
  for (const k of ['pointerup', 'pointercancel']) box.addEventListener(k, () => { S.held = false; if (calm()) S.spin = 0; box.classList.remove('is-held'); });
  go(); return S;
}
