// Loading and unpacking of the files in public/sky/ (made by scripts/sky/). File names carry a version: they are cached for a year.
import { u } from '../site';
import { RAD, sph, type V } from './vec';
import type { Small } from './ephem';

const unzip = async (b: ArrayBuffer): Promise<ArrayBuffer> => {
  const h = new Uint8Array(b);
  return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b;
};
async function load(name: string): Promise<ArrayBuffer> {
  const r = await fetch(u(`/sky/${name}`));
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return unzip(await r.arrayBuffer());
}
export const loadJson = async <T>(name: string): Promise<T> => JSON.parse(new TextDecoder().decode(await load(name))) as T;
const kept = new Map<string, Promise<unknown>>();
/** One request for a file, however many parts of the page ask for it. A failed request can be repeated. */
export function once<T>(key: string, make: () => Promise<T>): Promise<T> {
  let p = kept.get(key) as Promise<T> | undefined;
  if (!p) { p = make(); kept.set(key, p); p.catch(() => kept.delete(key)); }
  return p;
}

/* ---------- stars */
class Col { private o = 0; constructor(private b: Uint8Array, private n: number) {}
  next(bytes: number): Float64Array { const a = new Float64Array(this.n); for (let k = 0; k < bytes; k++) { const w = 256 ** (bytes - 1 - k); for (let i = 0; i < this.n; i++) a[i] += this.b[this.o + i] * w; this.o += this.n; } return a; } }
/** Stars ready for drawing: unit vector at J2000, yearly change of it, magnitude, colour index (NaN = unknown). */
export type Stars = { n: number; pos: Float32Array; pm: Float32Array; mag: Float32Array; ci: Float32Array };
const MAS = RAD / 3600e3;
function build(n: number, ra: Float64Array, de: Float64Array, mag: (i: number) => number, ci: Float64Array, pa: (i: number) => number, pd: (i: number) => number): Stars {
  const pos = new Float32Array(n * 3), pm = new Float32Array(n * 3), m = new Float32Array(n), c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = ra[i] / 16777216 * 2 * Math.PI, d = (de[i] / 16777215 * 180 - 90) * RAD, ca = Math.cos(a), sa = Math.sin(a), cd = Math.cos(d), sd = Math.sin(d), x = pa(i) * MAS, y = pd(i) * MAS;
    pos[i * 3] = cd * ca; pos[i * 3 + 1] = cd * sa; pos[i * 3 + 2] = sd;
    pm[i * 3] = -sa * x - sd * ca * y; pm[i * 3 + 1] = ca * x - sd * sa * y; pm[i * 3 + 2] = cd * y;
    m[i] = mag(i); c[i] = ci[i] ? ci[i] / 64 - 0.5 : NaN;
  }
  return { n, pos, pm, mag: m, ci: c };
}
export const loadBright = () => once('stars', async () => {
  const b = new Uint8Array(await load('stars-v1.bin')), n = b.length / 13, c = new Col(b, n), ra = c.next(3), de = c.next(3), mag = c.next(2), ci = c.next(1), pa = c.next(2), pd = c.next(2);
  return build(n, ra, de, (i) => (mag[i] - 1000) / 100, ci, (i) => pa[i] - 32768, (i) => pd[i] - 32768);
});
export const TIERS = [{ dir: 't2', n: 4, lo: 6.5, hi: 9.5 }, { dir: 't3', n: 8, lo: 9.5, hi: 11 }] as const;
export const loadTile = (tier: number, id: number) => once(`${tier}/${id}`, async () => {
  const t = TIERS[tier], b = new Uint8Array(await load(`${t.dir}/${id}-v1.bin`)), n = b.length / 10, c = new Col(b, n), ra = c.next(3), de = c.next(3), mag = c.next(1), ci = c.next(1), pa = c.next(1), pd = c.next(1);
  return build(n, ra, de, (i) => t.lo + (mag[i] / 255) * (t.hi - t.lo), ci, (i) => (pa[i] - 128) * 8, (i) => (pd[i] - 128) * 8);
});
export const ly = (d: number) => (d ? Math.exp(d / 65535 * Math.log(1e5)) : 0);
export type StarInfo = { id: string; ly: number; sp?: string };
const tycho = (x: number) => (x ? `TYC ${Math.floor(x / 65536)}-${Math.floor((x % 65536) / 4)}-${x % 4}` : '');
export async function starInfo(tier: number, tile: number, i: number): Promise<StarInfo> {
  if (tier < 0) {
    const d = await once('info', () => loadJson<{ hip: number[]; hd: number[]; d: number[]; sp: string }>('star-info-v1.bin').then((x) => ({ ...x, sp: x.sp.split('\n') })));
    return { id: [d.hip[i] && `HIP ${d.hip[i]}`, d.hd[i] && `HD ${d.hd[i]}`].filter(Boolean).join(', '), ly: ly(d.d[i]), sp: d.sp[i] };
  }
  const t = TIERS[tier], b = await once(`${tier}/${tile}i`, async () => { const x = new Uint8Array(await load(`${t.dir}/${tile}i-v1.bin`)), n = x.length / 9, c = new Col(x, n); return [c.next(4), c.next(3), c.next(2)]; });
  return { id: [b[1][i] && `HIP ${b[1][i]}`, tycho(b[0][i])].filter(Boolean).join(', '), ly: ly(b[2][i]) };
}
/** Fainter stars by HIP or HD number (800 kB, only when somebody types such a number). */
export const findHip = async (cat: 'hip' | 'hd', no: number) => {
  const t = await once('hip', async () => { const b = new Uint8Array(await load('hip-v1.bin')), c = new Col(b, b.length / 14); return { hip: c.next(3), ra: c.next(3), de: c.next(3), mag: c.next(2), hd: c.next(3) }; });
  const i = t[cat].indexOf(no);
  return i < 0 ? null : { hip: t.hip[i], hd: t.hd[i], ra: t.ra[i] / 16777216 * 360, de: t.de[i] / 16777215 * 180 - 90, mag: t.mag[i] / 100 };
};

/* ---------- cube-sphere tiles (the same rule as in scripts/sky/make-sky-data.mjs) */
const axis = (f: number, a: number, b: number): V => { const k = f >> 1, v: V = [0, 0, 0]; v[k] = f & 1 ? -1 : 1; v[(k + 1) % 3] = Math.tan(a * Math.PI / 4); v[(k + 2) % 3] = Math.tan(b * Math.PI / 4); const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
/** Centres of all tiles and the cosine-free radius (radians) that covers a tile. */
export function tileCentres(n: number): { c: V[]; r: number } {
  const c: V[] = []; let r = 0;
  for (let f = 0; f < 6; f++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const m = axis(f, (2 * i + 1) / n - 1, (2 * j + 1) / n - 1); c.push(m);
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { const q = axis(f, (2 * (i + a)) / n - 1, (2 * (j + b)) / n - 1); r = Math.max(r, Math.acos(Math.min(1, m[0] * q[0] + m[1] * q[1] + m[2] * q[2]))); }
  }
  return { c, r };
}

/* ---------- names and constellations */
export type Core = { names: [number, string][]; faint: [string, number, number, number, number, number][]; bf: string[]; lines: Record<string, number[][]>; borders: number[][]; p1875: number[] };
export const loadCore = () => once('core', async () => { const c = await loadJson<Omit<Core, 'bf'> & { bf: string }>('core-v1.bin'); return { ...c, bf: c.bf.split('\n') } as Core; });

/* ---------- deep sky */
export type Dso = { id: string; t: string; ra: number; de: number; dir: V; a: number | null; b: number | null; pa: number | null; v: number | null; bm: number | null; sb: number | null; m: number; c: number; n: string; alt: string; z: number | null; px: number | null; h: string };
type DsoCols = { [K in keyof Omit<Dso, 'dir'>]: Dso[K] extends string ? string : Dso[K][] };
const rows = (d: DsoCols): Dso[] => {
  const s = { id: d.id.split('\n'), t: d.t.split('\n'), n: d.n.split('\n'), alt: d.alt.split('\n'), h: (d.h ?? '').split('\n') };
  return d.ra.map((ra, i) => ({ id: s.id[i], t: s.t[i], n: s.n[i], alt: s.alt[i], h: s.h[i] ?? '', ra, de: d.de[i], dir: sph(ra, d.de[i]), a: d.a[i], b: d.b[i], pa: d.pa[i], v: d.v[i], bm: d.bm[i], sb: d.sb[i], m: d.m[i], c: d.c[i], z: d.z[i], px: d.px[i] }));
};
export const loadDso = () => once('dso', async () => rows(await loadJson<DsoCols>('dso-v2.bin')));
export const loadDsoAll = () => once('dsoall', async () => rows(await loadJson<DsoCols>('dso-all-v2.bin')));
/** Magnitude for sorting and limits: V, otherwise B (galaxies are about 0.8 mag brighter in V; not corrected, only marked). */
export const dsoMag = (o: Dso) => o.v ?? o.bm;

/* ---------- comets and asteroids */
export const loadSmall = () => once('small', async () => {
  const d = await loadJson<{ date: string; ast: [number, string, number, number, number, number, number, number, number, number, number, number][]; com: [string, number, number, number, number, number, number, number, number, string][] }>('small-v1.bin');
  const K = 0.01720209895;
  const list: Small[] = [
    ...d.ast.map(([num, name, H, G, ep, e, a, i, om, w, ma, diam]): Small => ({ kind: 'ast', name, num, H, G, ep, e, q: a * (1 - e), i, om, w, tp: ep - ((ma + 180) % 360 - 180) * RAD / (K / a ** 1.5), diam })),
    ...d.com.map(([name, tp, q, e, i, om, w, H, G, ep]): Small => ({ kind: 'com', name, num: 0, H, G, ep: Date.UTC(+ep.slice(0, 4), +ep.slice(4, 6) - 1, +ep.slice(6, 8)) / 864e5 + 2440587.5, e, q, i, om, w, tp, diam: 0 })),
  ];
  return { date: d.date, list };
});
