// Satellites for the sky map, from the orbital data the Live orbit page already uses. The small file (stations and telescopes) comes first, the whole catalogue only for the layer.
import type { SatRec } from 'satellite.js';
import { u } from '../site';
import { satrecOf, unpack, type Catalog } from '../orbit/catalog';
import { RAD, findPasses, gmst, stateAt, sunDir, sunlit, type Pass } from '../orbit/astro';
import { loadData } from '../orbit/paths';
import { once } from './data';
import type { SatDot, SatSource } from './engine';
import type { Frame, Place } from './ephem';
import type { V } from './vec';

const LIVE = process.env.NEXT_PUBLIC_ORBIT_DATA || '';
export const MAIN = [25544, 48274, 20580];                        // ISS, Tiangong, Hubble
export const GOOD_DAYS = 10;                                        // how far from its epoch an element set is still used
export const loadStations = () => once('sat-small', async () => (await loadData(LIVE.replace(/catalog(\.json\.gz)$/, 'telescopes$1'), u('/orbit/telescopes-snapshot.json.gz'))).cat);
const loadAll = () => once('sat-all', async () => { const get = async (url: string) => { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return unpack(await r.arrayBuffer()); }; if (LIVE) try { return await get(LIVE); } catch { /* the saved copy below */ } return get(u('/orbit/catalog-snapshot.json.gz')); });

const A = 6378.137, E2 = 0.00669437999;
type One = { id: number; name: string; rec: SatRec | null; i: number };
export class Sats implements SatSource {
  private cat: Catalog | null = null; private list: One[] = []; private byId = new Map<number, One>(); private p = new Float64Array(0); private v = new Float64Array(0); private t = new Float64Array(0); private next = 0;
  stale = false; big = false;
  async small() { this.use(await loadStations(), false); }
  async all() { if (this.big) return; this.use(await loadAll(), true); }
  private use(c: Catalog, big: boolean) {
    const keep = this.cat && big ? this.cat : null, L: One[] = []; const seen = new Set<number>();
    const push = (k: Catalog) => { for (let i = 0; i < k.n; i++) if (!seen.has(k.id[i]) && (big ? k.cat[i] < 8 : true)) { seen.add(k.id[i]); L.push({ id: k.id[i], name: k.name[i] === 'ISS (ZARYA)' ? 'ISS' : k.name[i] === 'CSS (TIANHE)' ? 'Tiangong' : k.name[i], rec: null, i }); cats.push(k); } }; const cats: Catalog[] = [];
    if (keep) push(keep); push(c); this.cat = c; this.big = big; this.cats = cats; this.list = L; this.byId = new Map(L.map((x) => [x.id, x])); this.p = new Float64Array(L.length * 3); this.v = new Float64Array(L.length * 3); this.t = new Float64Array(L.length).fill(NaN); this.idx = new Map(L.map((x, i) => [x.id, i])); this.next = 0;
  }
  private cats: Catalog[] = []; private idx = new Map<number, number>();
  rec(id: number): SatRec | null { const i = this.idx.get(id); return i === undefined ? null : this.recAt(i); }
  private recAt(i: number) { const o = this.list[i]; return (o.rec ??= satrecOf(this.cats[i], o.i)); }
  has(id: number) { return this.byId.has(id); }
  private site(pl: Place, ms: number) { const la = pl.lat * RAD, lo = pl.lon * RAD + gmst(ms), n = A / Math.sqrt(1 - E2 * Math.sin(la) ** 2), h = (pl.alt || 0) / 1000; return { sl: Math.sin(la), cl: Math.cos(la), so: Math.sin(lo), co: Math.cos(lo), x: (n + h) * Math.cos(la) * Math.cos(lo), y: (n + h) * Math.cos(la) * Math.sin(lo), z: (n * (1 - E2) + h) * Math.sin(la) }; }
  private h(s: ReturnType<Sats['site']>, x: number, y: number, z: number): { v: V; d: number } { const a = x - s.x, b = y - s.y, c = z - s.z, d = Math.hypot(a, b, c), e = -s.so * a + s.co * b, n = -s.sl * s.co * a - s.sl * s.so * b + s.cl * c, up = s.cl * s.co * a + s.cl * s.so * b + s.sl * c; return { v: [n / d, -e / d, up / d], d }; }
  /** Height km and distance km too, for the information panel. */
  detail(f: Frame, id: number): (SatDot & { dist: number; height: number }) | null {
    const i = this.idx.get(id); if (i === undefined) return null; const r = this.recAt(i); if (Math.abs(f.ms / 864e5 + 2440587.5 - r.jdsatepoch) > GOOD_DAYS) return null; const st = stateAt(r, f.ms); if (!st) return null; const p = st.position, q = this.h(this.site(f.place, f.ms), p.x, p.y, p.z);
    return { id, name: this.list[i].name, h: q.v, lit: sunlit(p, sunDir(f.ms)), main: MAIN.includes(id), dist: q.d, height: Math.hypot(p.x, p.y, p.z) - 6371 };
  }
  one(f: Frame, id: number) { return this.detail(f, id); }
  /** A few thousand orbits per picture are calculated exactly, the rest goes on along the last known curve for at most a minute. */
  at(f: Frame): SatDot[] {
    const out: SatDot[] = [], n = this.list.length; if (!n) return out; const jd = f.ms / 864e5 + 2440587.5, s = this.site(f.place, f.ms), sun = sunDir(f.ms), P = this.p, W = this.v, T = this.t; let work = 0; const budget = Math.max(400, Math.ceil(n / 40)); this.stale = false;
    const exact = (i: number) => { T[i] = f.ms; const r = this.recAt(i); if (Math.abs(jd - r.jdsatepoch) > GOOD_DAYS) { P[i * 3] = NaN; if (MAIN.includes(this.list[i].id)) this.stale = true; return; } const st = stateAt(r, f.ms); if (!st) { P[i * 3] = NaN; return; } P.set([st.position.x, st.position.y, st.position.z], i * 3); W.set([st.velocity.x, st.velocity.y, st.velocity.z], i * 3); };
    for (let k = 0; k < n && work < budget; k++) { const i = this.next; this.next = (i + 1) % n; if (T[i] !== f.ms) { exact(i); work++; } }
    for (let i = 0; i < n; i++) {
      const main = MAIN.includes(this.list[i].id); if (main && T[i] !== f.ms) exact(i); const dt = (f.ms - T[i]) / 1000; if (!(Math.abs(dt) < 90)) continue; const j = i * 3; if (!(P[j] === P[j])) continue;
      const r2 = P[j] * P[j] + P[j + 1] * P[j + 1] + P[j + 2] * P[j + 2], g = 1 - 398600.44 / (r2 * Math.sqrt(r2)) * dt * dt / 2, x = P[j] * g + W[j] * dt, y = P[j + 1] * g + W[j + 1] * dt, z = P[j + 2] * g + W[j + 2] * dt;
      if ((x - s.x) * s.cl * s.co + (y - s.y) * s.cl * s.so + (z - s.z) * s.sl < 0) continue; const q = this.h(s, x, y, z); out.push({ id: this.list[i].id, name: this.list[i].name, h: q.v, lit: sunlit({ x, y, z }, sun), main });
    }
    return out;
  }
}
/** Visible passes of a station in the coming days. */
export async function passes(id: number, p: Place, from: number, days: number): Promise<Pass[] | null> {
  const c = await loadStations(), i = c.id.indexOf(id); if (i < 0) return null; const r = satrecOf(c, i), a = from / 864e5 + 2440587.5 - r.jdsatepoch; if (a < -GOOD_DAYS || a + days > GOOD_DAYS + 3) return null;
  const q = findPasses(r, from, { lat: p.lat, lon: p.lon, alt: (p.alt || 0) / 1000 }, days, 60); return q.kind === 'list' ? q.passes.filter((x) => x.visible === 'yes' || x.visible === 'part') : [];
}
