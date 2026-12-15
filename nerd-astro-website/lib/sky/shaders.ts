// WebGL2 programs of the sky map. Every vertex goes the same way: J2000 direction -> horizon -> refraction -> view -> stereographic projection.
export const VIEW = `
uniform mat3 uHor; uniform mat3 uView; uniform vec2 uScale; uniform float uAir; uniform vec3 uAb; uniform float uCam;
vec3 toHor(vec3 p) {
  vec3 h = uHor * normalize(p + uAb);
  if (uAir > .5) {
    float a = degrees(asin(clamp(h.z, -1., 1.))), b = max(a, -1.), r = 1.02 / tan(radians(b + 10.3 / (b + 5.11))) / 60.;
    if (a < -1.) r *= clamp((a + 90.) / 89., 0., 1.);
    float t = radians(a + r), c = length(h.xy);
    if (c > 1e-6) h = vec3(h.xy * cos(t) / c, sin(t));
  }
  return h;
}
vec3 flat2(vec3 h) {   // xy in clip units, z: cosine of the distance from the centre (-1: not drawn)
  vec3 v = uView * h;
  if (uCam > .5) return vec3(v.xy / max(v.z, .08) * uScale, v.z < .08 ? -1. : v.z);   // camera view: gnomonic, like a lens
  return vec3(v.xy * (2. / max(1. + v.z, .05)) * uScale, v.z);
}
`;
const HEAD = '#version 300 es\nprecision highp float;\n';

export const STAR_V = `${HEAD}${VIEW}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aPm; layout(location=2) in float aMag; layout(location=3) in float aCi;
uniform float uYears, uLim, uPx, uExt, uBoost;
out vec3 vCol; out float vA, vR;
vec3 tint(float c) {
  if (c != c) return vec3(.93, .95, 1.);
  c = clamp(c, -.35, 2.);
  vec3 a = vec3(.66, .77, 1.), b = vec3(.97, .97, 1.), d = vec3(1., .92, .74), e = vec3(1., .74, .45), f = vec3(1., .5, .27);
  return c < .15 ? mix(a, b, (c + .35) / .5) : c < .65 ? mix(b, d, (c - .15) / .5) : c < 1.35 ? mix(d, e, (c - .65) / .7) : mix(e, f, (c - 1.35) / .65);
}
void main() {
  vec3 h = toHor(aPos + aPm * uYears), p = flat2(h);
  float m = aMag;
  if (uExt > 0. && h.z > -.05) m += uExt * (1. / (max(h.z, 0.) + .025 * exp(-11. * max(h.z, 0.))) - 1.);
  float x = uLim - m;
  if (p.z < -.6 || x < -.4 || (uCam > .5 && h.z < -.01)) { gl_Position = vec4(3., 3., 0., 1.); gl_PointSize = 0.; return; }
  gl_Position = vec4(p.xy, 0., 1.);
  float s = clamp(x + .4, 0., 12.), r = .74 + .27 * s + .026 * s * s;      // core radius in css px
  vR = r * uBoost; vA = clamp(.26 + s * .3, 0., 1.);
  vCol = mix(vec3(1.), tint(aCi), clamp(.35 + s * .12, 0., 1.));
  gl_PointSize = (vR * 4.6 + 2.) * uPx;
}`;
export const STAR_F = `${HEAD}
in vec3 vCol; in float vA, vR; out vec4 o; uniform float uPx, uCam;
void main() {
  float d = length(gl_PointCoord - .5) * (vR * 4.6 + 2.), q = d / vR;
  float core = exp(-q * q * 1.5), halo = .2 * exp(-q * 1.4) * smoothstep(1.2, 3., vR), a = (core + halo) * smoothstep(vR * 2.3 + 1., vR * 1.7, d) * vA;
  o = vec4(mix(vCol, vec3(1.), core * core * .55) * a, 0.);
  if (uCam > .5) o.a = max(o.a, max(o.r, max(o.g, o.b)));
}`;

export const LINE_V = `${HEAD}${VIEW}
layout(location=0) in vec2 aQ; layout(location=1) in vec3 aA; layout(location=2) in vec3 aB; layout(location=3) in vec2 aTrim;
uniform vec2 uPxSize; uniform float uWidth, uPx; out float vD, vL;
void main() {
  vec3 a = flat2(toHor(aA)), b = flat2(toHor(aB));
  gl_Position = vec4(3., 3., 0., 1.); vD = 0.; vL = 0.;
  if (a.z < -.55 || b.z < -.55) return;
  vec2 p = a.xy * uPxSize, q = b.xy * uPxSize, d = q - p; float l = length(d); if (l < .01) return; d /= l;
  float cut = min(5. * uPx, l * .3); p += d * cut * aTrim.x; q -= d * cut * aTrim.y;
  float w = uWidth * uPx * .5 + 1.; vec2 n = vec2(-d.y, d.x);
  gl_Position = vec4((mix(p, q, aQ.x) + n * aQ.y * w) / uPxSize, 0., 1.); vD = aQ.y * w; vL = aQ.x * l;
}`;
export const LINE_F = `${HEAD}
in float vD, vL; uniform vec4 uCol; uniform float uWidth, uPx, uDash, uCam; out vec4 o;
void main() { float a = uCol.a * clamp(uWidth * uPx * .5 + .5 - abs(vD), 0., 1.); if (uDash > 0. && fract(vL / (uDash * uPx)) > .5) discard; o = vec4(uCol.rgb * a, a * .6);
  if (uCam > .5) o.a = max(o.a, max(o.r, max(o.g, o.b)));
}`;

// Deep-sky objects: kind 0 galaxy, 1 open cluster, 2 globular, 3 nebula, 4 planetary, 5 dark nebula / rest, 6 supernova remnant
// Symbols as on printed star charts: galaxy an ellipse turned by its position angle, open cluster a dashed circle, globular a circle with a cross,
// bright nebula a rounded square, planetary nebula a circle with four spokes, dark nebula a dotted circle, supernova remnant a dashed rounded square.
export const DSO_V = `${HEAD}${VIEW}
layout(location=0) in vec2 aQ; layout(location=1) in vec3 aPos; layout(location=2) in vec3 aSize; layout(location=3) in vec3 aKind;
uniform vec2 uPxSize; uniform float uPx, uRad, uLim; uniform int uMask; out vec2 vP, vS; out vec3 vK; out float vA;
void main() {
  float m = aKind.y; gl_Position = vec4(3., 3., 0., 1.);
  if (((uMask >> int(aKind.x + .5)) & 1) == 0) return;
  vec3 h = toHor(aPos), c = flat2(h); if (c.z < -.5 || m > uLim + .5) return;
  vec3 e = normalize(vec3(-aPos.y, aPos.x, 1e-9)), n = cross(aPos, e);
  vec2 u = flat2(toHor(aPos + n * 2e-3)).xy * uPxSize - c.xy * uPxSize; float s = length(u) / 2e-3; u = normalize(u);
  vec2 r = normalize(flat2(toHor(aPos + e * 2e-3)).xy * uPxSize - c.xy * uPxSize), maj = normalize(u * cos(aSize.z) + r * sin(aSize.z)), mn = vec2(-maj.y, maj.x);   // position angle: north through east
  vec2 half2 = max(aSize.xy * s * .5, vec2(4.2 * uPx)); if (aSize.x * s * .5 > 4.2 * uPx) half2.y = max(aSize.y * s * .5, half2.x * .18);
  vec2 q = aQ * (half2.yx + 5. * uPx);
  gl_Position = vec4(c.xy + (mn * q.x + maj * q.y) / uPxSize, 0., 1.); vP = q; vS = vec2(half2.y, half2.x); vK = aKind; vA = smoothstep(uLim + .5, uLim - .5, m);
}`;
export const DSO_F = `${HEAD}
in vec2 vP, vS; in vec3 vK; in float vA; uniform float uPx, uGlow, uCam; out vec4 o;
float ell(vec2 p, vec2 s) { float k = length(p / s); return (k - 1.) * length(p) / max(k * length(p / s) , 1e-4) * k; }
void main() {
  float k = vK.x, g = 0., w = 1.15 * uPx; vec2 p = vP, s = vS; float d = ell(p, s), q = length(p / s), l = 0.;
  vec3 col = k < .5 ? vec3(1., .62, .55) : k < 1.5 ? vec3(1., .88, .5) : k < 2.5 ? vec3(1., .74, .38) : k < 3.5 ? vec3(.5, .9, .72) : k < 4.5 ? vec3(.42, .82, 1.) : k < 5.5 ? vec3(.68, .7, .76) : vec3(1., .58, .78);
  float ring = smoothstep(w, 0., abs(d) - w * .35), ang = atan(p.y / s.y, p.x / s.x) / 6.2831853;
  if (k < .5) { l = ring; g = exp(-q * q * 3.2); }
  else if (k < 1.5) l = ring * step(.42, fract(ang * clamp(floor(max(s.x, s.y) / uPx * .8), 8., 72.)));
  else if (k < 2.5) { l = max(ring, smoothstep(w, 0., min(abs(p.x), abs(p.y)) - w * .2) * step(q, 1.) * step(max(s.x, s.y), 14. * uPx)); g = exp(-q * q * 4.); }
  else if (k < 3.5) { vec2 b = abs(p) - s * .86 + min(s.x, s.y) * .3; float r = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - min(s.x, s.y) * .3; l = smoothstep(w, 0., abs(r) - w * .35); g = exp(-q * q * 2.2); }
  else if (k < 4.5) { l = max(ring, step(max(s.x, s.y), 9. * uPx) * smoothstep(w, 0., min(abs(p.x), abs(p.y)) - w * .2) * step(1., q) * step(q, 1.75)); g = exp(-pow(q - .55, 2.) * 12.) * .8; }
  else if (k < 5.5) l = ring * step(.5, fract(ang * 16.));
  else { vec2 b = abs(p) - s * .86 + min(s.x, s.y) * .3; float r = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - min(s.x, s.y) * .3; l = smoothstep(w, 0., abs(r) - w * .35) * step(.45, fract(ang * 12.)); g = exp(-q * q * 2.2) * .6; }
  float big = smoothstep(10. * uPx, 60. * uPx, max(s.x, s.y)), a = (l * mix(.85, .4, big) + g * uGlow * vK.z * smoothstep(5. * uPx, 24. * uPx, max(s.x, s.y))) * vA;
  o = vec4(col * a, a * .25);
  if (uCam > .5) o.a = max(o.a, max(o.r, max(o.g, o.b)));
}`;

// Sun, Moon and planets as real spheres: e1, e2 point east and north, so the picture is right for any place and view.
export const DISC_V = `${HEAD}${VIEW}
layout(location=0) in vec2 aQ; uniform vec3 uDir, uE, uN; uniform float uR, uPad; out vec2 vP;
void main() { vP = aQ * uPad; vec3 p = flat2(toHor(uDir + (uE * vP.x + uN * vP.y) * uR)); gl_Position = p.z < -.5 ? vec4(3., 3., 0., 1.) : vec4(p.xy, 0., 1.); }`;
export const DISC_F = `${HEAD}
in vec2 vP; uniform vec3 uDir, uE, uN, uSun, uPole, uTint; uniform mat3 uAxis; uniform sampler2D uTex, uRingTex; uniform float uFlat, uPxR, uKind, uHasTex, uRing, uDay, uCam; uniform vec4 uShade; out vec4 o;
// uKind 0 planet, 1 Sun, 2 Moon; uShade: centre (x, y) of the shadow of the Earth in Moon radii, radius of umbra and penumbra
void main() {
  vec3 w = uE * vP.x + uN * vP.y; float edge = 1.5 / max(uPxR, 1.); vec4 c = vec4(0.);
  // flattened body: stretch along the pole
  vec2 pole = vec2(dot(uPole, uE), dot(uPole, uN)); float pl = length(pole); vec2 pd = pl > 1e-4 ? pole / pl : vec2(0., 1.); vec2 q = vP + pd * dot(vP, pd) * (1. / (1. - uFlat * pl * pl) - 1.);
  float r = length(q), a = smoothstep(1. + edge * .5, 1. - edge * .5, r);
  if (a > 0.) {
    vec2 k = q / max(1., r * 1.0001); vec3 n = uE * k.x + uN * k.y - uDir * sqrt(max(0., 1. - dot(k, k))), b = uAxis * n;
    vec2 uv = vec2(.5 + atan(b.y, b.x) / 6.2831853, .5 - asin(clamp(b.z, -1., 1.)) / 3.14159265);
    vec3 t = uHasTex > .5 ? textureLod(uTex, uv, max(0., log2(float(textureSize(uTex, 0).x) / max(uPxR * 6., 1.)))).rgb : uTint;
    if (uKind > .5 && uKind < 1.5) { float mu = sqrt(max(0., 1. - r * r)); c = vec4(mix(vec3(1., .93, .78), t * vec3(1.35, 1.2, 1.05), .35) * (.42 + .58 * mu), 1.); }
    else {
      float l = dot(n, uSun), lit = uKind > 1.5 ? smoothstep(-.02, .09, l) * (.72 + .28 * sqrt(max(l, 0.))) : sqrt(max(l, 0.)) * .97 + .03 * step(0., l);
      vec3 base = t * (uKind > 1.5 ? 1.5 : 1.25); c = vec4(base * lit + t * (uKind > 1.5 ? .022 : .012), 1.);
      if (uShade.w > 0.) { float d = length(vP - uShade.xy), pen = smoothstep(uShade.w, uShade.z, d), um = smoothstep(uShade.z + .03, uShade.z - .03, d); c.rgb = mix(c.rgb * (1. - .6 * pen), base * lit * vec3(.42, .13, .06) * (.55 + .6 * smoothstep(0., uShade.z, d)), um); }
      if (uRing > .5) { vec3 s = uSun; float t2 = -dot(n, uPole) / dot(s, uPole); if (t2 > 0.) { float rr = length(n + s * t2); if (rr > 1.24 && rr < 2.27) c.rgb *= 1. - .75 * texture(uRingTex, vec2((rr - 1.24) / 1.03, .5)).a; } }
    }
    c *= a;
  }
  if (uRing > .5) {                                                    // ring plane through the planet, seen from far away
    float dn = dot(uDir, uPole); if (abs(dn) > 1e-4) {
      float z = -dot(w, uPole) / dn; vec3 p = w + uDir * z; float rr = length(p);
      if (rr > 1.24 && rr < 2.27) { vec4 g = texture(uRingTex, vec2((rr - 1.24) / 1.03, .5)); bool front = z < 0.; float al = dot(p, uSun); if (al < 0. && length(p - uSun * al) < 1.) g.rgb *= .12; g.a *= .95; if (front || a < 1.) { float ga = g.a * (front ? 1. : 1. - a); c = vec4(g.rgb * 1.15 * ga, ga) + c * (1. - ga); } }
    }
  }
  o = vec4(c.rgb * (1. - uDay * .35), c.a * (1. - uDay));                 // by day the light of the sky lies over the dark parts
  if (uCam > .5) o.a = max(o.a, max(o.r, max(o.g, o.b)));
}`;

export const SKY_V = `${HEAD}const vec2 P[3] = vec2[3](vec2(-1., -1.), vec2(3., -1.), vec2(-1., 3.)); out vec2 vN; void main() { vN = P[gl_VertexID]; gl_Position = vec4(vN, 0., 1.); }`;
// Background: air glow and twilight, Milky Way, light pollution, glow of the Sun and the Moon. Our own simple model, not a physical simulation.
export const SKY_F = `${HEAD}
in vec2 vN; uniform mat3 uHor, uView; uniform vec2 uScale; uniform vec3 uSunH, uMoonH; uniform float uSunAlt, uMoonL, uGlow, uMw, uAir, uPol, uDim; uniform sampler2D uMilky; out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 q = vN / uScale; float k = 4. / (4. + dot(q, q)); vec3 v = vec3(q * k, 2. * k - 1.), h = v * uView;          // inverse of the projection
  float alt = h.z, up = max(alt, 0.), low = pow(1. - up, 5.); vec3 c = uAir > .5 ? vec3(.011, .018, .036) * (.75 + 1.1 * low) : vec3(.0065, .0085, .0155);
  if (uMw > 0.) { vec3 e = h * uHor; vec2 uv = vec2(.5 - atan(e.y, e.x) / 6.2831853, .5 - asin(clamp(e.z, -1., 1.)) / 3.14159265); vec3 t = textureGrad(uMilky, uv, dFdx(e.xy) * .16, dFdy(e.xy) * .16).rgb; t = max(t - .13, 0.); c += (t * t * vec3(.80, .86, 1.08) * 1.9 + t * .09) * uMw * (uAir > .5 ? smoothstep(-.02, .35, alt) : 1.); }
  c += vec3(.062, .049, .038) * uPol * (.28 + 1.9 * low) ;
  if (uAir > .5) {
    float s = uSunAlt, g = max(dot(h, uSunH), -1.), az = dot(normalize(h.xy + 1e-5), normalize(uSunH.xy + 1e-5)) * .5 + .5;
    float day = smoothstep(-3., 12., s), civ = smoothstep(-9., -1., s) * (1. - day), nau = smoothstep(-18., -5., s) * (1. - day);
    vec3 dayC = mix(vec3(.10, .27, .58), vec3(.50, .68, .86), pow(1. - up, 3.2)) + vec3(1., .9, .7) * (pow(max(g, 0.), 350.) * .7 + pow(max(g, 0.), 9.) * .16);
    c += dayC * day * uDim;
    c += (vec3(.035, .075, .19) * (.6 + .5 * low) + mix(vec3(.13, .09, .16), vec3(.62, .30, .12), az * az) * pow(1. - up, 9.) * (.35 + .9 * az * az)) * civ * 1.25 * uDim;
    c += (vec3(.012, .026, .07) * (.7 + .4 * low) + vec3(.16, .10, .07) * pow(1. - up, 14.) * pow(az, 5.)) * nau * uDim;
    float mg = max(dot(h, uMoonH), 0.); c += vec3(.035, .05, .085) * uMoonL * (.32 + .5 * low + .9 * pow(mg, 14.)) + vec3(.35, .38, .42) * uMoonL * pow(mg, 900.) * .5;
  }
  c += (hash(gl_FragCoord.xy) - .5) / 255.; o = vec4(c, 1.);
}`;

// Ground: skyline from a texture (degrees of altitude for every azimuth), drawn over the stars.
export const LAND_F = `${HEAD}
in vec2 vN; uniform mat3 uView; uniform vec2 uScale; uniform sampler2D uLine; uniform float uLight, uAlpha, uPx; uniform vec3 uWarm; out vec4 o;
float hash(float p) { return fract(sin(p * 127.1) * 43758.5453); }
void main() {
  vec2 q = vN / uScale; float k = 4. / (4. + dot(q, q)); vec3 h = vec3(q * k, 2. * k - 1.) * uView; float alt = degrees(asin(clamp(h.z, -1., 1.))), w = fwidth(alt) * .8 + 1e-4;
  float az = fract(atan(-h.y, h.x) / 6.2831853 + 1.); vec2 l = textureLod(uLine, vec2(az, .5), 0.).rg;
  float near = smoothstep(l.r + w, l.r - w, alt), far = smoothstep(l.g + w, l.g - w, alt); if (max(near, far) < .002) discard;
  float depth = clamp((l.r - alt) / 30., 0., 1.); vec3 nc = mix(vec3(.010, .013, .016), vec3(.019, .022, .025), depth), fc = vec3(.015, .021, .031);
  nc += (vec3(.12, .13, .10) * mix(1., .55, depth)) * uLight; fc += vec3(.25, .30, .35) * uLight; nc += uWarm * .25 * (1. - depth); fc += uWarm * .6;
  float a = max(near, far) * uAlpha; o = vec4(mix(fc, nc, near) * a, a);
}`;
