// Small bodies on the website: the bundled files of scripts/fetch-smallbodies.mjs and the daily news of fetch-smallbodies-live.mjs.
import type { Group } from '@/data/smallbodies/catalog.mjs';
import { AU, Reader, UNIT, readPath, utc, type Vec } from '../trajectory/path.mjs';
import { plain } from '../trajectory/format';
import { load } from './events';
import type { Dot, Kind, Pass } from './map';
import { along, elOf, kepler, readCrowd, readElements, type Crowd, type El, type Layer } from './orbits';

export const V = '3', D0 = Date.UTC(1950, 0, 1), DAY = 864e5, LD = 384400;
export const LAYERS: Layer[] = ['neo', 'belt', 'trojans', 'tno', 'comets'];
/** ca: close passes of the Earth: day since 1950, distance au, speed km/s, smallest and largest possible distance */
export interface Body {
  id: string; des: string; name: string; full: string; g: Group; cls: string; neo: 0 | 1; pha: 0 | 1; H?: number; M1?: number; K1?: number; rot?: number; alb?: number; d?: number; ds?: number; ext?: string; spec?: string;
  disc?: { t?: string; who?: string; at?: string }; first: string; last: string; n: number; U: number | null; moid: number | null; per: number | null; span: [number, number]; ca?: number[][];
}
export interface PassInfo { des: string; id: string; t: number; km: number; kms: number; hit?: 1; lo?: number; hi?: number }
/** Anything that can be chosen on the page: an entry of our list, one of the crowd or of the news of the day. */
export interface Thing {
  id: string; name: string; kind: Kind; els: El[]; span: [number, number]; found?: number; major?: boolean; body?: Body; near?: Near[]; crowd?: { layer: Layer; i: number };
  H?: number; km?: number; kmErr?: number; kmBy?: string; M1?: number; K1?: number; pha?: boolean; u: number | null; cls: string; ca: number[][]; exact?: boolean; search: string;
}
export interface Near { des: string; name: string; t: number; d: number; lo: number; hi: number; v: number; dt: string; h: number | null; km?: number; kms?: number | null }
export interface Risk { des: string; name: string; years: string; n: number; ip: number; ps: number; ts: number | null; km: number | null; h: number | null; last: string }
export type Fireball = [date: string, energy: number | null, kt: number | null, lat: number | null, lon: number | null, alt: number | null, vel: number | null];
export interface Live {
  made: string; at: Record<string, string>; near: { list: Near[]; orbits: Record<string, (number | string | null)[]> }; passes: { des: string; rows: number[][] }[];
  risk: { count: number; torino: number; list: Risk[] }; comets: { des: string; name: string; el: number[]; cls: string; m: number | null; k: number | null; first: string | null; u: number | null }[]; fireballs: Fireball[];
}
export interface World { made: string; known: { asteroids: number; comets: number; neo: number }; crowd: Record<Layer, [number, number]>; group: number; classes: string[]; things: Thing[]; by: Map<string, Thing>; passes: (PassInfo & Pass)[] }

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2004-Jun-19" or "2004-06-19" -> ms; nothing when the text is something else */
export const dateOf = (s?: string | null): number | undefined => { const m = s ? /^(\d{4})-(\w{2,3})-(\d\d|\?\?)/.exec(s) : null; if (!m) return undefined; const k = MONTH.indexOf(m[2]), mon = k >= 0 ? k : Number(m[2]) - 1; return Number.isFinite(mon) ? Date.UTC(Number(m[1]), mon, Number(m[3]) || 1) : undefined; };
export const toDay = (ms: number) => (ms - D0) / DAY;
export const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ'`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Sizes measured outside of the database of JPL: km, uncertainty, source. Mean diameter. */
const MEASURED: Record<string, [number, number, string]> = {
  '134340': [2376.6, 1.6, 'Stern et al. 2018'], '136199': [2326, 12, 'Sicardy et al. 2011'], '136108': [1544, 40, 'Proudfoot et al. 2026'], '136472': [1430, 14, 'Brown 2013'], '225088': [1230, 50, 'Kiss et al. 2019'], '50000': [1116, 10, 'Margoti et al. 2026'], '90377': [900, 320, 'Lellouch et al. 2013'],
  '90482': [910, 50, 'Brown and Butler 2018'], '120347': [838, 44, 'Kiss et al. 2025'], '307261': [796, 24, 'Rommel et al. 2023'], '174567': [740, 14, 'Souami et al. 2020'], '55565': [802, 80, 'Arimatsu et al. 2026'], '229762': [634, 10, 'Proudfoot et al. 2026'], '28978': [697, 11, 'Kilic et al. 2026'],
  '38628': [406, 16, 'Thirouin et al. 2014'], '55637': [660, 38, 'Brown and Butler 2017'], '20000': [654, 154, 'Lellouch et al. 2017'], '10199': [250, 6, 'Morgado et al. 2021'], '2014-un271': [119, 15, 'Hui et al. 2022'],
};
const MAJOR = new Set('1 134340 136199 136108 136472 90377 486958 2060 4 2 433 99942 101955 162173 65803 16 3i 1p 67p 2014-un271 624'.split(' '));

let world: Promise<World> | null = null;
export const loadWorld = () => (world ??= (async () => {
  const [a, b, c] = await Promise.all([fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/data/smallbodies/bodies.json?v=${V}`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }), load('/data/smallbodies/rough.bin.gz', V), load('/data/smallbodies/passes.bin.gz', V)]);
  const r = new Reader(b), things: Thing[] = (a.bodies as Body[]).map((x) => {
    const t = dateOf(x.disc?.t) ?? dateOf(x.first);
    return { id: x.id, name: x.name, kind: x.g, els: readElements(r), span: x.span, found: x.id === '1p' || t === undefined ? undefined : toDay(t), major: MAJOR.has(x.id), body: x, H: x.H, km: x.d ?? MEASURED[x.id]?.[0], kmErr: x.d ? x.ds : MEASURED[x.id]?.[1], kmBy: x.d ? undefined : MEASURED[x.id]?.[2], M1: x.M1, K1: x.K1, pha: !!x.pha, u: x.U, cls: x.cls, ca: x.ca ?? [], search: plain(`${x.full} ${x.name} ${x.des}`) };
  }), pr = new Reader(c), passes = (a.passes as PassInfo[]).map((p) => ({ ...p, hit: p.hit, path: readPath(pr, UNIT.earth) }));
  return { ...a, things, by: new Map(things.map((t) => [t.id, t])), passes } as World;
})().catch((e) => { world = null; throw e; }));

const fine = new Map<number, Promise<Record<string, string>>>();
/** The exact orbit of one of our list, a few kilobytes. */
export async function exact(w: World, t: Thing): Promise<void> {
  if (t.exact || !t.body) return; const n = Math.floor(w.things.indexOf(t) / w.group); if (n < 0) return;
  if (!fine.has(n)) fine.set(n, load(`/data/smallbodies/fine-${n}.json.gz`, V).then((b) => JSON.parse(new TextDecoder().decode(b))).catch((e) => { fine.delete(n); throw e; }));
  const s = (await fine.get(n)!)[t.id]; t.els = readElements(new Reader(Uint8Array.from(atob(s), (x) => x.charCodeAt(0)))); t.exact = true;
}
const crowds = new Map<Layer, Promise<Crowd>>();
export function loadCrowd(layer: Layer): Promise<Crowd> {
  let p = crowds.get(layer); if (!p) { p = Promise.all([load(`/data/smallbodies/${layer}.bin.gz`, V), load(`/data/smallbodies/${layer}.txt.gz`, V)]).then(([b, n]) => readCrowd(layer, new Reader(b), new TextDecoder().decode(n).split('\n'))).catch((e) => { crowds.delete(layer); throw e; }); crowds.set(layer, p); }
  return p;
}
let cas: Promise<Map<number, number[][]>> | null = null;
/** Close passes of the near-Earth crowd, 1900 to 2100: index -> [day, au, km/s] */
export const loadPasses = () => (cas ??= load('/data/smallbodies/approaches.bin.gz', V).then((b) => { const r = new Reader(b), m = new Map<number, number[][]>(), n = r.int(); let i = 0; for (let k = 0; k < n; k++) { i += r.int(); const c = r.int(), l: number[][] = []; let t = 0; for (let j = 0; j < c; j++) { t += r.int(); l.push([t / 1440, r.int() / 1e6, r.int() / 100]); } m.set(i, l); } return m; }).catch((e) => { cas = null; throw e; }));
const KIND: Record<Layer, Kind> = { neo: 'neo', belt: 'belt', trojans: 'trojan', tno: 'tno', comets: 'comet' };
export function fromCrowd(w: World, c: Crowd, i: number, ca: number[][] = []): Thing {
  const n = c.names[i], mag = c.mag[i], comet = c.layer === 'comets';
  return { id: slug(n), name: n.replace(/^\d+ (?=.)/, ''), kind: KIND[c.layer], els: [elOf(c, i)], span: [-18262, 54788], found: c.found[i] < 0 ? undefined : -54787 + c.found[i] * 365.2425 / 24, crowd: { layer: c.layer, i }, ...(comet ? { M1: mag || undefined, K1: c.k1[i] || undefined } : { H: Number.isFinite(mag) ? mag : undefined }), km: c.km[i] || undefined, pha: !!c.pha[i], u: c.u[i] < 0 ? null : c.u[i], cls: w.classes[c.cls[i]], ca, search: plain(n) };
}

/* ---------- the news of the day ---------- */
const DATA = process.env.NEXT_PUBLIC_ORBIT_DATA ?? '', SERVED = /catalog\.json(\.gz)?$/.test(DATA) ? DATA.replace(/catalog\.json(\.gz)?$/, 'smallbodies.json.gz') : '';
let live: Promise<Live & { old: boolean }> | null = null;
const unpack = async (r: Response) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); const b = new Uint8Array(await r.arrayBuffer()); const t = b[0] === 0x1f && b[1] === 0x8b ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(b), d = JSON.parse(t); if (d.v !== 1 || !d.near?.list || !d.fireballs) throw new Error('unknown format'); return d as Live; };
/** From the server when it is there, else the copy that came with the page (old = true). */
export const loadLive = () => (live ??= (async () => {
  if (SERVED) try { return { ...(await unpack(await fetch(SERVED))), old: false }; } catch { /* the copy below */ }
  return { ...(await unpack(await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/data/smallbodies/live.json.gz?v=${V}`))), old: true };
})().catch((e) => { live = null; throw e; }));
const el6 = (o: (number | string | null)[]): El => ({ t: o[5] as number, q: o[0] as number, e: o[1] as number, i: o[2] as number, o: o[3] as number, w: o[4] as number, tp: o[5] as number });
const bare = (d: string) => d.toLowerCase().replace(/^[a-z]\//, '').replace(/\s/g, '-');
/** Adds comets and passing asteroids that are not in our list. */
export function addNews(w: World, l: Live): Thing[] {
  const add: Thing[] = [], day = toDay(Date.parse(l.made)), seen = new Set<string>();
  for (const n of l.near.list) { const id = bare(n.des), had = w.by.get(id); if (had) { (had.near ??= []).push(n); continue; } const x = add.find((t) => t.id === id); if (x) { x.near!.push(n); continue; } const o = l.near.orbits[n.des]; if (!o) continue;
    add.push({ id, name: n.name, kind: 'neo', els: [el6(o)], span: [day - 3650, day + 3650], H: n.h ?? undefined, km: n.km, kmErr: n.kms ?? undefined, pha: !!o[7], u: o[8] as number | null, cls: String(o[6]), ca: [], near: [n], search: plain(`${n.name} ${n.des}`) }); }
  for (const c of l.comets) { const id = bare(c.des); if (w.by.has(id) || seen.has(id)) continue; seen.add(id); const f = dateOf(c.first); add.push({ id, name: c.name.replace(/^(\d+[PDI]\/.*?)( \([^)]*\))?$/, '$1'), kind: 'comet', els: [el6(c.el)], span: [day - 3650, day + 3650], found: f === undefined ? undefined : toDay(f), M1: c.m ?? undefined, K1: c.k ?? undefined, u: c.u, cls: c.cls, ca: [], search: plain(c.name) }); }
  for (const t of add) { w.by.set(t.id, t); w.things.push(t); }
  for (const p of l.passes) { const id = bare(p.des); if (w.passes.some((q) => q.id === id && Math.abs(q.t - p.rows[0][0]) < 14400)) continue; const n = p.rows.length, path = { t: Float64Array.from(p.rows, (r) => r[0]), p: new Float64Array(3 * n), v: new Float64Array(3 * n) }; p.rows.forEach((r, i) => { path.p.set(r.slice(1, 4), 3 * i); path.v.set(r.slice(4, 7), 3 * i); }); const m = p.rows[Math.floor(n / 2)]; w.passes.push({ des: p.des, id, t: m[0], km: Math.hypot(m[1], m[2], m[3]), kms: Math.hypot(m[4], m[5], m[6]), path }); }
  return add;
}

/* ---------- numbers ---------- */
/** The size for an albedo of 0.25 and of 0.05, km: what astronomers use when only the brightness is known. */
export const guess = (H: number): [number, number] => { const d = 1329 * 10 ** (-H / 5); return [d / 0.5, d / Math.sqrt(0.05)]; };
export interface Now { sun: number; earth: number; kms: number; mag: number | null; inside: boolean }
const p: Vec = [0, 0, 0], v: Vec = [0, 0, 0];
/** Where it is: distances in au, speed around the Sun, expected brightness (asteroids: H and G = 0.15, comets: M1 and K1 of JPL). */
export function nowAt(t: Thing, min: number, earth: Vec): Now {
  const day = min / 1440; along(t.els, day, p, v); const r = Math.hypot(...p), dx = p[0] - earth[0], dy = p[1] - earth[1], dz = p[2] - earth[2], d = Math.hypot(dx, dy, dz), R = Math.hypot(...earth), cosA = (r * r + d * d - R * R) / (2 * r * d), tan = Math.tan(Math.acos(Math.max(-1, Math.min(1, cosA))) / 2);
  let mag: number | null = null; if (t.M1 !== undefined) mag = t.M1 + 5 * Math.log10(d) + (t.K1 ?? 10) * Math.log10(r); else if (t.H !== undefined && cosA > -0.5) mag = t.H + 5 * Math.log10(r * d) - 2.5 * Math.log10(0.85 * Math.exp(-3.33 * tan ** 0.63) + 0.15 * Math.exp(-1.87 * tan ** 1.22));
  return { sun: r, earth: d, kms: Math.hypot(...v) * AU / 86400, mag, inside: day >= t.span[0] - 1 && day <= t.span[1] + 1 };
}
/** The next or last time nearest to the Sun. */
export function perihelion(t: Thing, day: number): number {
  let best = 0, from = day; for (let k = 0; k < 3; k++) { const e = t.els.reduce((a, b) => (Math.abs(b.t - from) < Math.abs(a.t - from) ? b : a)); if (e.e >= 1) return e.tp; const P = (e.q / (1 - e.e)) ** 1.5 * 365.2569; best = e.tp + Math.ceil((day - 2 - e.tp) / P) * P; from = best; }   // again with the orbit of that time
  return best;
}
export const period = (e: El) => (e.e < 1 ? (e.q / (1 - e.e)) ** 1.5 : Infinity);
export const msOf = (day: number) => utc(day * 1440);
export const dotOf = (t: Thing): Dot => t;
export { kepler };
