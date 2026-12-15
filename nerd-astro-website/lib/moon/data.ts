// Names of the Moon (IAU/USGS gazetteer), search with small mistakes allowed, and what it takes to see a feature.
import { asset } from './asset';
import { sunAtHeight, nextDarkView, type Site } from './astro';
import { SITES } from './sites';
import type { Lang } from '../site';

export type Feature = { i: number; name: string; lat: number; lon: number; /** km, 0 = not given */ km: number; /** m, 0 = not measured */ depth: number; type: string; age: string; year: number; id: number; local: string; small?: boolean };
export type Names = { list: Feature[]; updated: string };
const json = async <T,>(n: string): Promise<T> => { const r = await fetch(asset(n)); if (!r.ok) throw new Error(`${r.status} ${n}`); return r.json(); };
const once = <T,>(f: () => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= f().catch((e) => { p = null; throw e; })); };

const cache: Partial<Record<Lang, () => Promise<Names>>> = {};
export const loadNames = (lang: Lang) => (cache[lang] ??= once(async () => {
  const d = await json<{ updated: string; types: string[]; rows: [string, number, number, number, number, number, string, number, number, string, string][] }>('names-v1.json');
  return { updated: d.updated, list: d.rows.map((r, i) => ({ i, name: r[0], lat: r[1], lon: r[2], km: r[3], depth: r[4], type: d.types[r[5]], age: r[6], year: r[7], id: r[8], local: lang === 'pl' ? r[9] : lang === 'de' ? r[10] : '' })) };
}))();
export const loadSmall = once(async () => (await json<{ rows: [string, number, number, number, number][] }>('small-v1.json')).rows.map((r, i): Feature => ({ i, name: r[0], lat: r[1], lon: r[2], km: r[3], depth: r[4], type: 'SF', age: '', year: 0, id: 0, local: '', small: true })));
const origins: Partial<Record<Lang, () => Promise<string[]>>> = {};
export const loadOrigins = (lang: Lang) => (origins[lang] ??= once(() => json<string[]>(`origin-${lang}-v1.json`)))();
export type City = [string, string, string, number, number, string];
export const loadCities = once(async () => (await json<{ rows: City[] }>('cities-v1.json')).rows);

/* ---------- search ---------- */
export const plain = (s: string) => s.toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'`"„”“.]/g, '').replace(/[^a-z0-9а-я]+/g, ' ').trim();
/** Names used in Polish, German and English for people whose crater carries the Latin form. */
const ALSO: Record<string, string> = {
  Copernicus: 'Kopernik|Kopernikus', Plato: 'Platon', Aristarchus: 'Arystarch|Aristarch', Ptolemaeus: 'Ptolemeusz|Ptolemäus|Ptolemy', Aristoteles: 'Arystoteles|Aristotle', Theophilus: 'Teofil', Cyrillus: 'Cyryl|Cyril', Catharina: 'Katarzyna|Catherine', Archimedes: 'Archimed', Eratosthenes: 'Eratostenes', Posidonius: 'Posejdonios', Kepler: 'Keppler', Tycho: 'Tycho Brahe',
  Clavius: 'Klawiusz', Hevelius: 'Heweliusz|Hewelius', Galilaei: 'Galileusz|Galileo|Galilei', Hipparchus: 'Hipparch', Euclides: 'Euklides|Euklid|Euclid', Pythagoras: 'Pitagoras', Newton: 'Niuton', Tsiolkovskiy: 'Ciołkowski|Ziolkowski|Tsiolkovsky', Korolev: 'Korolow|Koroljow', Mendeleev: 'Mendelejew|Mendeleyev', Gagarin: 'Gagarin Jurij', Julius: 'Cezar',
  'Julius Caesar': 'Juliusz Cezar|Julius Cäsar', Vitello: 'Witelon|Witelo', 'Vallis Alpes': 'Dolina Alpejska|Alpine Valley|Alpental|Alpenquertal', 'Rupes Recta': 'Prosta Ściana|Straight Wall|Lange Wand|Gerade Wand', 'Vallis Schröteri': 'Dolina Schrötera|Schröters Valley|Schröter-Tal|Schrötertal', 'Sinus Iridum': 'Złoty uchwyt|Golden handle|Goldener Henkel', Sklodowska: 'Skłodowska-Curie|Curie-Skłodowska',
};
export type Entry = { key: string; label: string; sub: string; f?: Feature; site?: string; words: string[]; w: number };
export function entries(n: Names, small: Feature[] | null, origin: string[] | null, typeName: (t: string) => string): Entry[] {
  const out: Entry[] = SITES.map((s) => ({ key: `s:${s.id}`, label: s.name, sub: s.date.slice(0, 4), site: s.id, words: [plain(s.name), ...s.name.split(',').map(plain), plain(s.find)], w: 400 }));
  for (const f of n.list) {
    const quoted = origin && !['AA', 'SF', 'LF'].includes(f.type) ? /^[„“"]([^”“"]+)[”“"]/.exec(origin[f.i]) : null;
    out.push({ key: `n:${f.i}`, label: f.name, sub: f.local || typeName(f.type), f, words: [f.name, f.local, quoted?.[1] ?? '', ...(ALSO[f.name]?.split('|') ?? [])].filter(Boolean).map(plain), w: f.km });
  }
  for (const f of small ?? []) out.push({ key: `m:${f.i}`, label: f.name, sub: typeName('SF'), f, words: [plain(f.name)], w: f.km * 0.2 });
  return out;
}
/** Edit distance with swapped neighbours, given up above max. */
function far(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2: number[] = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      low = Math.min(low, c[j]);
    }
    if (low > max) return max + 1;
    p2 = p; p = c;
  }
  return p[b.length];
}
export function search(all: Entry[], text: string, limit = 9): { list: Entry[]; fuzzy: boolean } {
  const q = plain(text);
  if (!q) return { list: [], fuzzy: false };
  const hit: [number, Entry][] = [];
  for (const e of all) {
    let s = 9;
    for (const w of e.words) s = Math.min(s, w === q ? 0 : w.startsWith(q) ? 1 : w.includes(` ${q}`) ? 2 : q.length > 2 && w.includes(q) ? 3 : 9);
    if (s < 9) hit.push([s, e]);
  }
  let fuzzy = false;
  if (!hit.length && q.length > 3) {
    const max = q.length > 7 ? 2 : 1; fuzzy = true;
    for (const e of all) {
      let s = 99;
      for (const w of e.words) for (const part of [w, ...(w.includes(' ') ? w.split(' ') : [])]) if (part.length > 3) s = Math.min(s, far(q, part, max), part.length > q.length + 1 ? far(q, part.slice(0, q.length), max) + 0.5 : 99);
      if (s <= max + 0.5) hit.push([s, e]);
    }
  }
  return { list: hit.sort((a, b) => a[0] - b[0] || b[1].w - a[1].w).slice(0, limit).map((x) => x[1]), fuzzy };
}
export function findCity(list: City[], text: string, limit = 7) {
  const q = plain(text), hit: [number, number][] = [];
  if (q.length < 2) return [];
  list.forEach((c, i) => { const w = c.slice(0, 3).filter(Boolean).map((x) => plain(x as string)), s = w.some((x) => x === q) ? 0 : w.some((x) => x.startsWith(q)) ? 1 : w.some((x) => x.includes(` ${q}`)) ? 2 : 9; if (s < 9) hit.push([s, i]); });
  if (!hit.length && q.length > 3) list.forEach((c, i) => { if (c.slice(0, 3).some((x) => x && far(q, plain(x as string), q.length > 7 ? 2 : 1) <= (q.length > 7 ? 2 : 1))) hit.push([3, i]); });
  return hit.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, limit).map((x) => list[x[1]]);
}

/* ---------- seeing it from the Earth ---------- */
export type Zone = 'near' | 'edge' | 'libration' | 'far';
const RAD = Math.PI / 180;
export function zone(lat: number, lon: number): Zone {
  const a = Math.acos(Math.cos(lat * RAD) * Math.cos(lon * RAD)) / RAD;
  return a < 75 ? 'near' : a <= 90 ? 'edge' : a <= 98 ? 'libration' : 'far';
}
/** Smallest usual equipment. A rule of thumb from the apparent size (1 km on the Moon is about 0.54 arcseconds), not a measurement. */
export type Gear = 'eye' | 'binoculars' | 'small' | 'medium' | 'large' | 'none' | 'thin' | 'orbit';
const PLAINS = ['ME', 'OC', 'SI', 'LC', 'PA', 'AL'], LONG = ['RI', 'RU', 'DO', 'CA', 'VA', 'MO', 'PR'];
export function gear(f: { km: number; type: string; lat: number; lon: number }): Gear {
  if (zone(f.lat, f.lon) === 'far') return 'none';
  if (['RI', 'RU', 'DO', 'CA'].includes(f.type)) return 'thin';
  if (f.km <= 0 || ['ST', 'LF'].includes(f.type)) return 'orbit';
  if (PLAINS.includes(f.type)) return f.km >= 300 ? 'eye' : f.km >= 60 ? 'binoculars' : 'small';
  return f.km >= 45 ? 'binoculars' : f.km >= 8 ? 'small' : f.km >= 4 ? 'medium' : f.km >= 1.2 ? 'large' : 'orbit';
}
export const isLong = (t: string) => LONG.includes(t);
export const isPlain = (t: string) => PLAINS.includes(t);
export type Best = { morning: number | null; evening: number | null; /** dark hours with the Moon up at the visitor's place in that morning */ see: [number, number] | null };
export function best(f: { lat: number; lon: number }, site: Site | null, from: number): Best {
  const morning = sunAtHeight(f.lat, f.lon, 8, true, from), evening = sunAtHeight(f.lat, f.lon, 8, false, from);
  const see = site && morning ? nextDarkView(site, Math.max(from, morning - 8 * 36e5), morning + 30 * 36e5) : null;
  return { morning, evening, see };
}
