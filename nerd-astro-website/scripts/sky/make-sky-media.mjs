// Makes the pictures of SkyNightStar: node scripts/sky/make-sky-media.mjs <folder with the sources>
// Milky Way: NASA/Goddard Scientific Visualization Studio, Deep Star Maps 2020 (Gaia DR2: ESA/Gaia/DPAC). Planets, Sun, Moon: Solar System Scope (CC BY 4.0).
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { FloatType } from 'three';

const SRC = process.argv[2], OUT = new URL('../../public/sky/', import.meta.url);
const put = (n, b) => { writeFileSync(new URL(n, OUT), b); console.log(n, b.length); };
const ab = readFileSync(`${SRC}/mw4k.exr`);
const img = new EXRLoader().setDataType(FloatType).parse(ab.buffer.slice(ab.byteOffset, ab.byteOffset + ab.length));
const { width: w, height: h, data } = img, ch = data.length / w / h;
const W = 2048, H = 1024, f = w / W, out = Buffer.alloc(W * H * 3);
const lum = new Float32Array(W * H), px = new Float32Array(W * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
  let s = 0; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) s += data[((h - 1 - (y * f + j)) * w + x * f + i) * ch + c];   // the loader returns rows from the bottom
  px[(y * W + x) * 3 + c] = s / f / f; lum[y * W + x] += s / f / f / 3;
}
const sorted = Float32Array.from(lum).sort(), black = sorted[Math.floor(sorted.length * 0.02)], white = sorted[Math.floor(sorted.length * 0.9985)];
for (let i = 0; i < px.length; i++) out[i] = Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, (px[i] - black) / (white - black)))));
console.log('exr', w, h, ch, 'black', black, 'white', white);
const mw = sharp(out, { raw: { width: W, height: H, channels: 3 } }).blur(0.6);
put('milkyway-v1.webp', await mw.clone().webp({ quality: 62, effort: 6 }).toBuffer());
if (process.argv[3]) await mw.clone().png().toFile(process.argv[3]);
for (const [n, width, q] of [['moon', 1536, 74], ['sun', 512, 60], ['mercury', 512, 66], ['venus_atmosphere', 256, 60], ['mars', 1024, 68], ['jupiter', 1024, 70], ['saturn', 512, 70], ['uranus', 128, 60], ['neptune', 256, 60]])
  put(`${n.split('_')[0]}-v1.webp`, await sharp(`${SRC}/tex_${n}.jpg`).resize(width, width / 2).webp({ quality: q, effort: 6 }).toBuffer());
put('ring-v1.webp', await sharp(`${SRC}/tex_ring.png`).resize(512, 4, { fit: 'fill' }).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toBuffer());
