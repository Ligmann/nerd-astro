// Categories and sub-groups of the live orbit page. Everything here follows from the catalogue file itself (names, owners, orbits,
// launch dates), so it works with every version of the file. Corrections of the category are listed in `refine`.
import { CATS, type Cat, type Catalog } from './catalog';
import { RE } from './astro';
import { SAME, norm } from './search';

export const ISS = 25544, CSS = 48274;
export type Dim = 'place' | 'role' | 'incl' | 'net' | 'system' | 'series' | 'status' | 'family' | 'type' | 'source' | 'cause' | 'fall' | 'orbit' | 'owner' | 'year' | 'decade' | 'size';

/** The ways to divide a category; the first one is shown first. */
export const DIMS: Record<Cat, Dim[]> = {
  station: ['place', 'role', 'owner'],
  starlink: ['incl', 'orbit', 'year', 'status'],
  constellation: ['net', 'orbit', 'year', 'status'],
  nav: ['system', 'orbit', 'decade', 'status'],
  earth: ['series', 'owner', 'orbit', 'year', 'status'],
  science: ['owner', 'orbit', 'decade', 'status'],
  active: ['owner', 'series', 'orbit', 'year', 'status'],
  inactive: ['status', 'series', 'owner', 'orbit', 'decade', 'size', 'fall'],
  rocket: ['family', 'type', 'owner', 'orbit', 'decade', 'size', 'fall'],
  debris: ['source', 'cause', 'family', 'owner', 'orbit', 'decade', 'size', 'fall'],
};

/* ---------- corrections of the category ---------- */

/** Satellites of these series are on CelesTrak's weather and Earth lists; the rule adds the members missing there. */
const EARTH = /^(GAOFEN|YAOGAN|LEMUR|ICEYE|FLOCK|PELICAN|LEGION|SENTINEL|FENGYUN|HAIYANG|ZIYUAN|ELEKTRO-L|RESURS-P|KOMPSAT|GEO-KOMPSAT|CBERS|GOSAT|THEOS|BEIJING|DEIMOS)\b/;
/** Working telescopes near the Earth from our own page about them (lib/orbit/telescopes.ts, every one checked with a source). */
const SCOPES = new Set([20580, 25867, 25989, 33053, 36395, 38358, 40930, 42758, 44874, 49954, 57800, 58694, 58753, 60089, 63182, 67395]);
const NAV = /^(NAVSTAR|BEIDOU|IRNSS|NVS|QZS)\b/;

/** Corrects categories in place and finds objects that fly joined together. */
export function refine(c: Catalog): Catalog {
  const k = (x: Cat) => CATS.indexOf(x), [station, nav, earth, science, active, rocket, debris] = (['station', 'nav', 'earth', 'science', 'active', 'rocket', 'debris'] as const).map(k);
  // docked ships and modules get the elements of their station in the catalogue: exactly the same numbers mean the same place
  const heads = new Map<string, number>(), same = new Int32Array(c.n).fill(-1);
  for (let i = 0; i < c.n; i++) {
    const key = `${c.epoch[i]},${c.mm[i]},${c.ecc[i]},${c.inc[i]},${c.raan[i]},${c.argp[i]},${c.ma[i]}`, h = heads.get(key);
    if (h === undefined) heads.set(key, i); else same[i] = same[h] = h;
  }
  c.same = same;
  for (let i = 0; i < c.n; i++) {
    const n = c.name[i], now = c.cat[i], head = same[i] < 0 ? 0 : c.id[same[i]];
    if (now === rocket || now === debris) continue;
    if (head === ISS || head === CSS || /^SZ-\d+ MODULE$/.test(n)) c.cat[i] = station;
    else if (now !== active) continue;
    else if (NAV.test(n)) c.cat[i] = nav;
    else if (SCOPES.has(c.id[i])) c.cat[i] = science;
    else if (EARTH.test(n)) c.cat[i] = earth;
  }
  return c;
}

/* ---------- orbits ---------- */

export function heights(c: Catalog, i: number) {
  const a = Math.cbrt(398600.8 / ((c.mm[i] * 2 * Math.PI) / 86400) ** 2);
  return { per: a * (1 - c.ecc[i]) - RE, apo: a * (1 + c.ecc[i]) - RE, mean: a - RE };
}
function orbit(c: Catalog, i: number): string {
  const h = heights(c, i);
  if (c.ecc[i] >= 0.25) return 'ell';
  if (h.apo < 2000) return h.mean < 450 ? 'l1' : h.mean < 700 ? 'l2' : h.mean < 1000 ? 'l3' : 'l4';
  return h.mean < 34000 ? 'mid' : h.mean < 38000 ? 'geo' : 'high';
}
function fall(c: Catalog, i: number): string { const h = heights(c, i); return h.apo < 400 ? 'soon' : h.per < 400 ? 'dips' : 'stays'; }

/* ---------- names ---------- */

/** Name of a piece without "DEB" and similar words: the object it came from. */
export const parentOf = (name: string) => name.replace(/\s*\b(DEB|FUEL CORE|COOLANT)\b.*$/, '').replace(/\s*(R\/B.*|AKM|PKM)$/, '').trim() || name;

const FAMILY: [string, RegExp][] = [
  ['kick', /\b(AKM|PKM|IUS|IABS|MABES)\b|PAM-D|STAR 63|^TOS\b/],
  ['longmarch', /^(CZ|YZ)-/], ['kosmos', /^SL-8\b/], ['proton', /^(SL-12|SL-13|SL-9|BREEZE[- ]M)\b/], ['rokot', /^(SL-19|BREEZE-KM)\b/], ['tsyklon', /^SL-(11|14)\b/],
  ['zenit', /^(SL-16|SL-23|BLOCK DM-SL)\b/], ['fregat', /^FREGAT\b/], ['r7', /^(SL-3|SL-4|SL-6|SL-26|VOLGA)\b/], ['dnepr', /^(SL-24|DNEPR|SS-18)\b/],
  ['ariane', /^ARIANE\b/], ['vega', /^AVUM\b/], ['falcon', /^FALCON (1|9|HEAVY)\b/], ['electron', /^ELECTRON\b/], ['atlas', /^ATLAS\b/], ['titan', /^TITAN\b/], ['delta', /^(THOR(AD)? )?DELTA\b/], ['thor', /^THOR(AD)?\b/],
  ['scout', /^SCOUT\b/], ['pegasus', /^(PEGASUS|TAURUS|MINOTAUR)\b/], ['japan', /^(H-1|H-2A?|H3|N-1|N-2|M-\d\w*|EPSILON)(?![\w-])/], ['india', /^(PSLV|GSLV|LVM3)\b/],
  ['china', /^(LIJIAN|ZK|JIELONG|KZ|ZHUQUE|YINLI|GRAVITY)-/],
];
/** Rocket family of a rocket body, or of a piece of one; '' when the name is not a rocket. */
export const familyOf = (name: string) => FAMILY.find(([, r]) => r.test(name))?.[0] ?? '';
const ROCKETLIKE = /R\/B|^(DIAMANT|KSLV-II|BLACK ARROW|BLOCK DM|SL-\d+|FIREFLY ALPHA)\b/;

const SYSTEM: [string, RegExp][] = [['gps', /^NAVSTAR/], ['glonass', /GLONASS/], ['galileo', /GALILEO/], ['beidou', /^BEIDOU/], ['qzss', /^QZS/], ['navic', /^(IRNSS|NVS)/]];
export const NET = /^(ONEWEB|KUIPER|QIANFAN|HULIANWANG|IRIDIUM|GLOBALSTAR|ORBCOMM|GEESAT|RASSVET|O3B)/;
const CREWED = /^(SOYUZ|SHENZHOU|SZ-\d+$|CREW DRAGON|STARLINER)/, CARGO = /^(PROGRESS|TIANZHOU|CYGNUS|HTV|CARGO DRAGON|DRAGON|DREAM CHASER)/;
const series = (n: string) => n.replace(/\s*[([].*$/, '').replace(/[\s_-]*\d.*$/, '').replace(/ (OBJECT|FM|M)$/, '').trim() || n;

function keyOf(c: Catalog, i: number, dim: Dim): string {
  const n = c.name[i], cat = CATS[c.cat[i]], year = Number.isFinite(c.launch[i]) ? new Date(c.launch[i]).getUTCFullYear() : 0;
  switch (dim) {
    case 'place': { const h = c.same && c.same[i] >= 0 ? c.id[c.same[i]] : c.id[i]; return h === ISS ? 'iss' : h === CSS ? 'css' : 'free'; }
    case 'role': return / MODULE$/.test(n) ? 'left' : CREWED.test(n) ? 'crew' : CARGO.test(n) ? 'cargo' : 'module';
    case 'incl': return String(Math.round(c.inc[i]));
    case 'net': return NET.exec(n)?.[0] ?? '?';
    case 'system': return SYSTEM.find(([, r]) => r.test(n))?.[0] ?? 'sbas';
    case 'series': return series(n);
    case 'status': { const s = c.status?.[i] ?? '?'; return n === 'UNKNOWN' ? 'unid' : s; }
    case 'family': { const f = familyOf(n); return f || (cat === 'rocket' || ROCKETLIKE.test(n) ? 'other' : 'none'); }
    case 'type': return n.replace(/\s*R\/B\s*/, ' ').trim();
    case 'cause': return /FUEL CORE|COOLANT/.test(n) ? 'reactor' : familyOf(n) || ROCKETLIKE.test(n) ? 'rocket' : 'sat';
    // pieces of rockets of one type can come from many flights: the launch tells them apart
    case 'source': { const p = parentOf(n); return familyOf(n) || ROCKETLIKE.test(n) ? `${p} ${c.intl[i].slice(0, 8)}` : p; }
    case 'fall': return fall(c, i);
    case 'orbit': return orbit(c, i);
    case 'owner': { const o = c.owners[c.own[i]]; return !o || o === 'UNK' || o === 'TBD' ? '?' : o; }
    case 'year': return year ? String(year) : '?';
    case 'decade': return year ? `${Math.floor(year / 10)}0` : '?';
    case 'size': { const r = c.rcs[i]; return !(r > 0) ? '?' : r < 0.1 ? 's' : r <= 1 ? 'm' : 'l'; }
  }
}

/** Groups with a natural order; all others are sorted by the number of objects. */
const ORDER: Partial<Record<Dim, string[]>> = {
  place: ['iss', 'css', 'free'], role: ['module', 'crew', 'cargo', 'left'], orbit: ['l1', 'l2', 'l3', 'l4', 'mid', 'geo', 'high', 'ell'], size: ['l', 'm', 's', '?'], fall: ['soon', 'dips', 'stays'],
};
const REST = '~';      // names that occur only once or twice

/** Members and group keys of every category, computed when first needed. */
export class Facets {
  readonly members: number[][] = CATS.map(() => []);
  private cache = new Map<string, Map<number, string>>();
  constructor(readonly c: Catalog) { c.cat.forEach((k, i) => this.members[k].push(i)); }

  dims(cat: number): Dim[] { return DIMS[CATS[cat]].filter((d) => d !== 'status' || !!this.c.status); }
  keys(cat: number, dim: Dim): Map<number, string> {
    const id = `${cat} ${dim}`;
    let m = this.cache.get(id);
    if (!m) {
      m = new Map(this.members[cat].map((i) => [i, keyOf(this.c, i, dim)]));
      if (dim === 'series') {
        const n = new Map<string, number>();
        for (const k of m.values()) n.set(k, (n.get(k) ?? 0) + 1);
        for (const [i, k] of m) if (n.get(k)! < 3) m.set(i, REST);
      }
      this.cache.set(id, m);
    }
    return m;
  }
}

export type Filters = Partial<Record<Dim, string>>;
/** q: the text typed into the list, named: extra words for an object (its family, its owner) in the language of the page. */
export type View = { cat: number; f: Filters; q: string };

export function filterView(x: Facets, names: string[], v: View, named: (i: number) => string, skip?: Dim): number[] {
  const dims = (Object.entries(v.f) as [Dim, string][]).filter(([d]) => d !== skip).map(([d, k]) => [x.keys(v.cat, d), k] as const), c = x.c;
  const words = v.q.trim().split(/\s+/).map((w) => norm(SAME[w.toLowerCase()] ?? w)).filter(Boolean);
  return x.members[v.cat].filter((i) => dims.every(([m, k]) => m.get(i) === k)
    && words.every((w) => names[i].includes(w) || String(c.id[i]).startsWith(w) || norm(c.intl[i]).includes(w) || named(i).includes(w)));
}

export type Group = { key: string; n: number };
export function groupsOf(x: Facets, cat: number, dim: Dim, items: number[]): Group[] {
  const m = x.keys(cat, dim), n = new Map<string, number>(), order = ORDER[dim];
  for (const i of items) { const k = m.get(i)!; n.set(k, (n.get(k) ?? 0) + 1); }
  const list = [...n].map(([key, v]) => ({ key, n: v })), last = (k: string) => Number(k === REST || k === '?' || k === 'other' || k === 'none');
  if (order) return list.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  if (dim === 'year' || dim === 'decade') return list.sort((a, b) => last(a.key) - last(b.key) || Number(b.key) - Number(a.key));
  if (dim === 'incl') return list.sort((a, b) => Number(a.key) - Number(b.key));
  return list.sort((a, b) => last(a.key) - last(b.key) || b.n - a.n || (a.key < b.key ? -1 : 1));
}

export const SORTS = ['name', 'new', 'old', 'low', 'high', 'big', 'id'] as const;
export type Sort = (typeof SORTS)[number];
export function sortItems(c: Catalog, items: number[], by: Sort): number[] {
  const rank = c.rank, num = (f: (i: number) => number, dir: 1 | -1) => {
    const v = new Map(items.map((i) => [i, f(i)]));
    // unknown values go last in both directions
    return (a: number, b: number) => { const x = v.get(a)!, y = v.get(b)!, n = Number(Number.isNaN(x)) - Number(Number.isNaN(y)); return n || (Number.isNaN(x) ? 0 : (x - y) * dir) || a - b; };
  };
  const f = by === 'name' ? (a: number, b: number) => (rank ? rank[a] - rank[b] : 0) || a - b
    : by === 'new' ? num((i) => c.launch[i], -1) : by === 'old' ? num((i) => c.launch[i], 1)
    : by === 'low' ? num((i) => heights(c, i).mean, 1) : by === 'high' ? num((i) => heights(c, i).mean, -1)
    : by === 'big' ? num((i) => (c.rcs[i] > 0 ? c.rcs[i] : NaN), -1) : (a: number, b: number) => a - b;
  return [...items].sort(f);
}

/** Objects that share one dot, as far as they are shown: [index of the first shown member, index of the main object, how many]. */
export function clusters(c: Catalog, mask: Uint8Array): { i: number; head: number; n: number }[] {
  const m = new Map<number, { i: number; head: number; n: number }>();
  c.same?.forEach((h, i) => { if (h < 0 || !mask[i]) return; const x = m.get(h); if (x) x.n++; else m.set(h, { i, head: h, n: 1 }); });
  return [...m.values()].filter((x) => x.n > 1);
}
