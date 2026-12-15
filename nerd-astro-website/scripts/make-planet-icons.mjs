// Pictures of the planets made from their global maps (public/planets/*.webp, public/orbit/earth-day-2k-v1.webp, public/moon/base-color-v1.webp):
//   public/planets/icon/<body>-v1.webp   128 px, lit from the upper left, Saturn with its rings: lists and panels (components/solar/PlanetIcon.tsx)
//   public/planets/disc/<body>-v1.webp    64 px, the whole face without light: the canvas maps add the light of the Sun themselves (lib/trajectory/look.ts)
//   public/img/jupiter-v2.webp           512 px, Jupiter fully lit, like in a telescope at opposition: the drawn planet of the plugin demos (components/Planet.tsx)
// Plain Node, no packages. The maps are read as BMP; on macOS: sips -s format bmp <map> --out <dir>/<body>.bmp (ring: saturn-ring.bmp), then
//   node scripts/make-planet-icons.mjs <dir with bmp files> && for f in <out>/*.png; do cwebp -q 86 -alpha_q 92 "$f" -o "${f%.png}.webp"; done
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const [, , dir = '.', out = '.icons'] = process.argv;
const R = Math.PI / 180;
function bmp(file) {
  const b = readFileSync(file), off = b.readUInt32LE(10), w = b.readInt32LE(18), h0 = b.readInt32LE(22), bpp = b.readUInt16LE(28), h = Math.abs(h0), step = bpp / 8, row = Math.ceil(w * step / 4) * 4, px = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) { const sy = h0 > 0 ? h - 1 - y : y; for (let x = 0; x < w; x++) { const o = off + sy * row + x * step, i = (y * w + x) * 4; px[i] = b[o + 2] / 255; px[i + 1] = b[o + 1] / 255; px[i + 2] = b[o] / 255; px[i + 3] = step === 4 ? b[o + 3] / 255 : 1; } }
  return { w, h, px };
}
/** linear light <-> sRGB, so that the shading is right */
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
function sample(t, u, v) { // bilinear, u wraps
  const x = ((u % 1) + 1) % 1 * t.w - 0.5, y = Math.min(t.h - 1.001, Math.max(0, v * t.h - 0.5)), x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, o = [0, 0, 0, 0];
  for (const [dx, dy, f] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) { const i = ((y0 + dy) * t.w + ((x0 + dx) % t.w + t.w) % t.w) * 4; for (let k = 0; k < 4; k++) o[k] += t.px[i + k] * f; }
  return o;
}
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** rotate a vector around the x axis (tilt towards the viewer) and the y axis (turn) */
const rotX = (v, a) => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
const rotY = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
const rotZ = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
const AIR = { venus: [1, 0.93, 0.8, 0.5], earth: [0.55, 0.75, 1, 0.6], mars: [1, 0.75, 0.6, 0.25], jupiter: [1, 0.9, 0.78, 0.3], saturn: [1, 0.92, 0.75, 0.3], uranus: [0.7, 0.95, 1, 0.45], neptune: [0.55, 0.7, 1, 0.45] };
const RING = [74658 / 60268, 136775 / 60268];
/**
 * size: pixels; scale: radius of the ball in units of half the picture; light: direction (x right, y up, z to the viewer), null = no light;
 * view: [tilt of the pole towards the viewer, turn of the map, roll of the pole in the picture] in degrees.
 */
function render(tex, k, size, { scale = 0.9, light = norm([-0.62, 0.42, 0.66]), view = [-18, 0, -12], ring = null, limb = 0.35, ss = 3 } = {}) {
  const img = new Uint8Array(size * size * 4), air = AIR[k];
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const acc = [0, 0, 0, 0];
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const x = ((px + (sx + 0.5) / ss) / size * 2 - 1) / scale, y = -((py + (sy + 0.5) / ss) / size * 2 - 1) / scale, rr = x * x + y * y; let c = [0, 0, 0, 0], zs = -Infinity;
      if (rr <= 1) {
        const z = Math.sqrt(1 - rr), n = [x, y, z]; zs = z;
        // into the frame of the planet: undo the roll, the tilt and the turn
        const b = rotY(rotX(rotZ(n, -view[2] * R), view[0] * R), view[1] * R), lat = Math.asin(Math.max(-1, Math.min(1, b[1]))), lon = Math.atan2(b[0], b[2]);
        const t = sample(tex, 0.5 + lon / (2 * Math.PI), 0.5 - lat / Math.PI); let f = 1;
        if (light) { const d = Math.max(0, Math.min(1, (dot(n, light) + 0.04) / 1.04)); f = 0.02 + 0.98 * d ** 0.85; }   // a slightly soft terminator
        f *= 1 - limb + limb * Math.pow(z, 0.45);
        // shadow of the rings on the ball
        if (ring && light) { const N = ring.n, s = -dot(n, N) / dot(light, N); if (s > 0) { const p = n.map((v, i) => v + light[i] * s), r = Math.hypot(...p); if (r > RING[0] && r < RING[1]) f *= 1 - 0.8 * sample(ring.tex, (r - RING[0]) / (RING[1] - RING[0]), 0.5)[3]; } }
        c = [lin(t[0]) * f, lin(t[1]) * f, lin(t[2]) * f, 1];
        if (air && light) { const rim = Math.pow(1 - z, 3) * air[3] * Math.max(0, dot(n, light) + 0.3); for (let i = 0; i < 3; i++) c[i] += lin(air[i]) * rim; }
      } else if (air && light && rr < 1.1 * 1.1) { // a thin glow of air outside the edge, on the day side
        const e = (Math.sqrt(rr) - 1) / 0.1, side = Math.max(0, dot(norm([x, y, 0]), light) + 0.35), a = (1 - e) ** 2 * air[3] * 0.55 * side; c = [lin(air[0]) * a, lin(air[1]) * a, lin(air[2]) * a, a];
      }
      if (ring) { // the plane of the rings: in front of the ball or where there is no ball
        const N = ring.n, t = -(x * N[0] + y * N[1]) / N[2], r = Math.hypot(x, y, t);
        if (r > RING[0] && r < RING[1] && t > zs) {
          const q = sample(ring.tex, (r - RING[0]) / (RING[1] - RING[0]), 0.5); let f = light ? 0.35 + 0.65 * Math.abs(dot(N, light)) ** 0.4 : 1;
          if (light) { const p = [x, y, t], bq = dot(p, light), cq = dot(p, p) - 1; if (bq < 0 && bq * bq - cq > 0) f *= 0.12; } // in the shadow of the ball
          const a = q[3]; c = [lin(q[0]) * f * a + c[0] * (1 - a), lin(q[1]) * f * a + c[1] * (1 - a), lin(q[2]) * f * a + c[2] * (1 - a), a + c[3] * (1 - a)];
        }
      }
      for (let i = 0; i < 4; i++) acc[i] += c[i];
    }
    const n = ss * ss, a = acc[3] / n, o = (py * size + px) * 4;
    img[o + 3] = Math.round(Math.min(1, a) * 255); for (let i = 0; i < 3; i++) img[o + i] = a > 0 ? Math.round(Math.min(1, srgb(Math.min(1, acc[i] / n / a))) * 255) : 0;
  }
  return img;
}
function png(file, size, rgba) {
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc(size * (size * 4 + 1)); for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(size, 0); ih.writeUInt32BE(size, 4); ih[8] = 8; ih[9] = 6;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

mkdirSync(`${out}/icon`, { recursive: true }); mkdirSync(`${out}/disc`, { recursive: true });
// seen from 18° north of the equator, the pole leaning 12° to the right; the pole of the rings in the picture follows from that
const TILT = -18, ROLL = -12, ringTex = bmp(`${dir}/saturn-ring.bmp`), ringN = norm(rotZ(rotX([0, 1, 0], -TILT * R), ROLL * R));
for (const k of ['mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']) {
  const t = bmp(`${dir}/${k}.bmp`), sat = k === 'saturn', turn = { earth: 20, moon: 0, mars: 300, jupiter: 0 }[k] ?? 0;
  png(`${out}/icon/${k}-v1.png`, 128, render(t, k, 128, { scale: sat ? 0.42 : 0.86, view: [TILT, turn, ROLL], ring: sat ? { n: ringN, tex: ringTex } : null }));
  png(`${out}/disc/${k}-v1.png`, 64, render(t, k, 64, { scale: 1, light: null, view: [-12, turn, 0], limb: 0.45, ss: 3 }));
  console.log(k);
}
png(`${out}/jupiter-v2.png`, 512, render(bmp(`${dir}/jupiter.bmp`), 'none', 512, { scale: 0.98, light: [0, 0, 1], view: [-3, 40, 0], limb: 0.55, ss: 2 }));
