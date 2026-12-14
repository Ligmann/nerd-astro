// Elevation grids made by scripts/moon: unpacking and reading heights in metres over a sphere of 1737.4 km.
export type Grid = { w: number; h: number; m: Float32Array };

/** Reverses pack() of make_globe.py: zigzag differences from (left + up - up-left), low bytes then high bytes. */
export async function unpack(res: Response, w: number, h: number, step: number): Promise<Grid> {
  if (!res.ok || !res.body) throw new Error(`height ${res.status}`);
  let raw = new Uint8Array(await res.arrayBuffer());
  // a server may already have unpacked the file (Content-Encoding: gzip)
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const n = w * h, q = new Int32Array(n), m = new Float32Array(n);
  if (raw.length !== n * 2) throw new Error('height size');
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const z = raw[i] | (raw[n + i] << 8), d = z & 1 ? -(z + 1) / 2 : z / 2;
    q[i] = d + (x ? q[i - 1] : 0) + (y ? q[i - w] : 0) - (x && y ? q[i - w - 1] : 0);
    m[i] = q[i] * step;
  }
  return { w, h, m };
}
/** Height in metres from the global grid (row 0 = north, column 0 = 180 W). */
export function heightAt(g: Grid, lat: number, lon: number) {
  const y = Math.min(g.h - 1.001, Math.max(0, (90 - lat) / 180 * g.h - 0.5)), x = ((((lon + 180) / 360) % 1 + 1) % 1) * g.w - 0.5 + g.w;
  const y0 = Math.floor(y), x0 = Math.floor(x), fy = y - y0, fx = x - x0, a = x0 % g.w, b = (x0 + 1) % g.w, r = y0 * g.w, s = r + g.w;
  return (g.m[r + a] * (1 - fx) + g.m[r + b] * fx) * (1 - fy) + (g.m[s + a] * (1 - fx) + g.m[s + b] * fx) * fy;
}
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
/** 16-bit float, enough for heights in km (about 4 m at 8 km). */
export function half(v: number) {
  f32[0] = v;
  const x = u32[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112, f = (x >>> 13) & 1023;
  if (e <= 0) return e < -10 ? s : s | ((f | 1024) >> (1 - e));
  return e >= 31 ? s | 0x7bff : s | (e << 10) | f;
}

/** Splits a picture with the east slopes above the north slopes into two. */
export async function bitmap(url: string, signal?: AbortSignal): Promise<ImageBitmap[]> {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  const b = await r.blob(), o: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  if (!/relief|\/r-/.test(url)) return [await createImageBitmap(b, o)];
  const all = await createImageBitmap(b, o), w = all.width, h = all.height / 2;
  // Firefox cannot send a cropped bitmap to the graphics card, so there each half goes through a canvas
  const half = (y: number) => {
    if (typeof navigator === 'undefined' || !/Firefox/.test(navigator.userAgent)) return createImageBitmap(all, 0, y, w, h, o);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d', { alpha: false })!.drawImage(all, 0, -y);
    return createImageBitmap(c, o);
  };
  const two = await Promise.all([half(0), half(h)]);
  all.close();
  return two;
}

/** How the surface returns light: McEwen's lunar-Lambert function, shared by the globe and the walk. */
export const LIGHT = /* glsl */`
  // n: normal, s: to the Sun, v: to the eye. Near full Moon the disc is flat (Lommel-Seeliger), at large phase angles closer to Lambert.
  float lunar(vec3 n, vec3 s, vec3 v) {
    float m0 = dot(n, s), m = max(dot(n, v), 0.02);
    if (m0 <= 0.0) return 0.0;
    float g = acos(clamp(dot(s, v), -1.0, 1.0)), L = clamp(1.0 - 0.57 * g - 0.04 * g * g + 0.02 * g * g * g, 0.0, 1.0);
    return 2.0 * L * m0 / (m0 + m) + (1.0 - L) * m0;
  }
  vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
  vec3 toScreen(vec3 c) { return pow(c / (1.0 + 0.18 * c), vec3(1.0 / 2.2)); }
  float slope(float v) { float q = (v * 255.0 - 128.0) / 127.0; return q * abs(q); }
`;
