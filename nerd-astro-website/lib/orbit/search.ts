// Search by name, catalogue number and international designator; ignores case, hyphens and spaces, forgives small typos.
import { CATS, type Catalog } from './catalog';

/** Names people use -> catalogue number (the catalogue itself says "HST" or "CSS (TIANHE)"). */
const ALIAS: Record<string, number> = {
  iss: 25544, zarya: 25544, internationalspacestation: 25544, miedzynarodowastacjakosmiczna: 25544, internationaleraumstation: 25544,
  hubble: 20580, hst: 20580, hubblespacetelescope: 20580, teleskophubble: 20580, teleskophubblea: 20580,
  tiangong: 48274, css: 48274, tianhe: 48274, chinesespacestation: 48274, chinskastacjakosmiczna: 48274, chinesischeraumstation: 48274,
  chandra: 25867, fermi: 33053, xmmnewton: 25989, nustar: 38358, swift: 28485, tess: 43435,
};
/** Everyday names -> names in the catalogue. */
const SAME: Record<string, string> = { gps: 'navstar', kosmos: 'cosmos' };
const translate = (q: string) => q.replace(/[a-z]+/gi, (w) => SAME[w.toLowerCase()] ?? w);
const norm = (s: string) => s.toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss').normalize('NFKD').replace(/[^a-z0-9]/g, '');
const words = (s: string) => s.toLowerCase().replace(/ł/g, 'l').normalize('NFKD').replace(/[̀-ͯ]/g, '').match(/[a-z]+|\d+/g) ?? [];

export type SearchIndex = { c: Catalog; names: string[]; intl: string[]; vocab: string[]; byId: Map<number, number> };

export function buildIndex(c: Catalog): SearchIndex {
  const vocab = new Set<string>([...Object.keys(ALIAS), ...Object.keys(SAME)]);
  for (const n of c.name) for (const w of words(n)) if (w.length >= 3 && !/\d/.test(w)) vocab.add(w);
  const byId = new Map<number, number>();
  c.id.forEach((id, i) => byId.set(id, i));
  return { c, names: c.name.map(norm), intl: c.intl.map(norm), vocab: [...vocab], byId };
}

/** Damerau-Levenshtein distance, stops above `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2: number[] = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const r = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      r.push(v); if (v < low) low = v;
    }
    if (low > max) return max + 1;
    p2 = p; p = r;
  }
  return p[b.length];
}

function exact(ix: SearchIndex, query: string): [number, number][] {
  const q = norm(query), parts = words(query), out: [number, number][] = [];
  if (!q) return out;
  const known = ALIAS[q] ?? (q.length >= 4 ? ALIAS[Object.keys(ALIAS).find((k) => k.startsWith(q)) ?? ''] : undefined);
  const alias = ix.byId.get(known ?? -1);
  const inName = parts.map((w) => new RegExp(/\d/.test(w) ? `(^|\\D)${w}` : w));      // "1234" must not match "31234"
  const digits = /^\d+$/.test(q);
  const des = /^(19|20)\d{5}[a-z]{0,3}$/.test(q);      // 1998-067A
  const id = digits ? ix.byId.get(Number(q)) : undefined;
  for (let i = 0; i < ix.names.length; i++) {
    const n = ix.names[i];
    let r = -1;
    if (i === alias) r = 0;
    else if (i === id) r = 1;
    else if (n === q) r = 2;
    else if (des && ix.intl[i].startsWith(q)) r = ix.intl[i] === q ? 2 : 3;
    else if (n.startsWith(q)) r = 4;
    else if (n.includes(q)) r = digits ? 7 : 5;
    else if (parts.length > 1 && inName.every((w) => w.test(n))) r = 6;
    else if (digits && q.length >= 3 && String(ix.c.id[i]).startsWith(q)) r = 8;
    if (r >= 0) out.push([r, i]);
  }
  return out;
}

/** near: no object with this number exists in the data, the items are the closest numbers of the same series. */
export type Found = { items: number[]; total: number; corrected: string; near?: boolean };
export function search(ix: SearchIndex, query: string, limit = 30): Found {
  query = translate(query);
  let hits = exact(ix, query), corrected = '';
  if (!hits.length) {
    // replace every unknown word by the closest known one, then search again
    let changed = false;
    const fixed = words(query).map((w) => {
      if (/\d/.test(w) || w.length < 3 || ix.vocab.some((v) => v.startsWith(w))) return w;
      const max = w.length >= 7 ? 2 : 1;
      let best = '', d = max + 1;
      for (const v of ix.vocab) { const x = distance(w, v, max); if (x < d || (x === d && v in ALIAS && !(best in ALIAS))) { d = x; best = v; } }
      if (d > max) return w;
      changed = true;
      return best;
    });
    corrected = fixed.join(' ');
    if (changed) hits = exact(ix, corrected);
  }
  const c = ix.c;
  if (!hits.length) {
    const m = /^([a-z]{3,})(\d{1,6})$/.exec(norm(corrected || query));
    if (m) {
      const near: [number, number][] = [];
      ix.names.forEach((n, i) => { if (n.startsWith(m[1])) { const k = /^\d+/.exec(n.slice(m[1].length)); if (k) near.push([Math.abs(Number(k[0]) - Number(m[2])), i]); } });
      near.sort((a, b) => a[0] - b[0] || c.cat[a[1]] - c.cat[b[1]]);
      if (near.length) return { items: near.slice(0, 6).map((x) => x[1]), total: near.length, corrected: '', near: true };
    }
  }
  hits.sort((a, b) => a[0] - b[0] || c.cat[a[1]] - c.cat[b[1]] || c.name[a[1]].length - c.name[b[1]].length || c.id[a[1]] - c.id[b[1]]);
  return { items: hits.slice(0, limit).map((h) => h[1]), total: hits.length, corrected: hits.length ? corrected : '' };
}

/** Well-known debris clouds: name prefixes as used in the catalogue. */
export const CLOUDS = [
  { key: 'fengyun', test: 'FENGYUN 1C', year: 2007 },
  { key: 'cosmos2251', test: 'COSMOS 2251', year: 2009 },
  { key: 'iridium33', test: 'IRIDIUM 33', year: 2009 },
  { key: 'cosmos1408', test: 'COSMOS 1408', year: 2021 },
] as const;
export function cloudMask(c: Catalog, key: string): Uint8Array {
  const cl = CLOUDS.find((x) => x.key === key), deb = CATS.indexOf('debris'), m = new Uint8Array(c.n);
  if (cl) for (let i = 0; i < c.n; i++) if (c.cat[i] === deb && c.name[i].startsWith(cl.test)) m[i] = 1;
  return m;
}
