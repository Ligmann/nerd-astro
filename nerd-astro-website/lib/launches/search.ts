import type { Launch } from './data.mjs';
import { typeWords } from './i18n';

/**
 * Search over the launch archive, in the browser. Every word of the query must match somewhere (any order);
 * case and diacritics do not matter, word beginnings count, a typo is forgiven when nothing matches exactly,
 * and Polish and German topic words find the English texts of the source.
 */
export const fold = (s: string) => s.toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o').normalize('NFD').replace(/[̀-ͯ]/g, '');
const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);

// beginning of a Polish, German or English word -> words used in the source, best first
const TOPICS: Record<string, string[]> = {
  teleskop: ['telescope', 'observatory', 'astrophysics'], telescop: ['telescope', 'observatory', 'astrophysics'], obserwatori: ['observatory', 'telescope', 'astrophysics'], observatori: ['observatory', 'telescope', 'astrophysics'],
  ksiezyc: ['lunar', 'moon'], mond: ['lunar', 'moon'], moon: ['moon', 'lunar'], slonc: ['sun', 'solar'], slonec: ['solar', 'sun'], sonne: ['sun', 'solar'], planetoid: ['asteroid'], merkur: ['mercury'], jowisz: ['jupiter'], wenus: ['venus'], wenu: ['venus'],
  zalog: ['crew', 'crewed', 'astronauts'], besatzung: ['crew', 'crewed', 'astronauts'], bemannt: ['crew', 'crewed'], astronaut: ['astronaut', 'crew'], kosmonaut: ['cosmonaut', 'crew'], turyst: ['tourism', 'tourist'],
  stacj: ['station'], raumstation: ['station'], kosmiczn: ['space'], weltraum: ['space'], satelit: ['satellite'], zaopatrz: ['resupply', 'cargo'], versorgung: ['resupply', 'cargo'], fracht: ['cargo'],
  lazik: ['rover'], ladownik: ['lander'], lander: ['lander'], sond: ['probe', 'spacecraft'], pogod: ['weather', 'meteorological'], wetter: ['weather', 'meteorological'], meteorologi: ['meteorological', 'weather'],
  nawigac: ['navigation'], lacznos: ['communications'], komunikac: ['communications'], internet: ['internet', 'broadband'], radar: ['radar', 'sar'], szpieg: ['reconnaissance', 'spy'], spionage: ['reconnaissance', 'spy'],
  wojsk: ['military'], militar: ['military'], klimat: ['climate'], klima: ['climate'], ocean: ['ocean'], rentgen: ['ray'], czarn: ['black'], galakty: ['galaxies', 'galaxy'], egzoplanet: ['exoplanet', 'exoplanets'], exoplanet: ['exoplanet', 'exoplanets'],
  polsk: ['polish', 'poland'], polnisch: ['polish', 'poland'], niemie: ['german', 'germany'], europejsk: ['european'], europaisch: ['european'], chinsk: ['chinese', 'china'], chinesisch: ['chinese', 'china'], japonsk: ['japanese', 'japan'], indyjsk: ['indian', 'india'],
  hubble: ['hubble'], jwst: ['webb'], iss: ['iss'], suborbital: ['suborbital'], testow: ['test'],
};
const TOPIC_KEYS = Object.keys(TOPICS);
// words that say nothing in an archive of launches; ignored unless they are the whole query
const FILLER = new Set('a an and the of for with to in on by i w z na do od o ze dla oraz und der die das mit von fur im zu launch launches launched start starty startow starts rakieta rakiety rakiet rocket rockets rakete raketen misja misje mission missions lot loty flug'.split(' '));

type Posting = Map<number, number>;
export type Index = { vocab: Map<string, Posting>; list: string[]; size: number };
const NAME = 5; // weight from which a field counts as a name: part-of-word matches are allowed there

export function buildIndex(launches: Launch[]): Index {
  const vocab = new Map<string, Posting>();
  const add = (doc: number, text: string, weight: number) => {
    if (!text) return;
    const put = (w: string) => {
      let p = vocab.get(w);
      if (!p) vocab.set(w, (p = new Map()));
      if ((p.get(doc) ?? 0) < weight) p.set(doc, weight);
    };
    for (const chunk of fold(text).split(/[^a-z0-9.\-/]+/)) {
      const parts = chunk.split(/[.\-/]+/).filter(Boolean);
      parts.forEach(put);
      if (parts.length > 1 && chunk.length <= 16) put(parts.join('')); // CRS-20 is also crs20
    }
  };
  launches.forEach((l, i) => {
    add(i, l.mission, 10); add(i, l.craft.join(' '), 9); add(i, l.payloads.map((p) => p.name).join(' '), 9);
    add(i, l.rocket.name, 7); add(i, l.agency.name, 6); add(i, l.agency.abbrev, 6); add(i, l.programs.join(' '), 6);
    add(i, typeWords(l.type), 5);
    add(i, `${l.pad.name} ${l.pad.place}`, 3); add(i, l.orbit, 3); add(i, l.crew.join(' '), 4); add(i, String(new Date(l.net * 1000).getUTCFullYear()), 4);
    add(i, l.desc, 2);
  });
  return { vocab, list: [...vocab.keys()], size: launches.length };
}

/** Edit distance with swapped neighbours (starlnik = starlink), stops above `max`. */
function distance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2: number[] = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      low = Math.min(low, c[j]);
    }
    if (low > max) return max + 1;
    p2 = p; p = c;
  }
  return p[b.length];
}

type Hits = { docs: Map<number, number>; words: Set<string> };
function lookup(ix: Index, q: string): Hits {
  const docs = new Map<number, number>(), found = new Set<string>();
  const take = (w: string, quality: number, min = 0) => {
    let any = false;
    for (const [d, weight] of ix.vocab.get(w) ?? []) {
      if (weight < min) continue;
      any = true;
      const s = weight * quality;
      if ((docs.get(d) ?? 0) < s) docs.set(d, s);
    }
    if (any) found.add(w);
  };
  const topics = (key: string, quality: number) => TOPICS[key].forEach((w, i) => take(w, quality * (i ? 0.7 : 1)));

  take(q, q.length === 1 && !/\d/.test(q) ? 0.3 : 1); // "10 x Satellite" is not what a lone x is after
  if (q === 'x') take('spacex', 1); // "dragon x"
  const number = /^\d+$/.test(q);
  if (!number || q.length > 2) for (const w of ix.list) {
    if (w === q) continue;
    if (q.length > 1 && w.startsWith(q)) take(w, 0.8);
    else if (q.length > 2 && w.includes(q)) take(w, 0.5, NAME);
  }
  for (const k of TOPIC_KEYS) if (q.startsWith(k) || (q.length > 4 && k.startsWith(q))) topics(k, 0.95);
  if (docs.size || number || q.length < 4) return { docs, words: found };

  // falcon9, ariane6
  const split = q.match(/[a-z]+|\d+/g) ?? [];
  if (split.length > 1) {
    const parts = split.map((x) => lookup(ix, x));
    for (const [d, s] of parts[0].docs) if (parts.every((p) => p.docs.has(d))) docs.set(d, s);
    if (docs.size) { parts.forEach((p) => p.words.forEach((w) => found.add(w))); return { docs, words: found }; }
  }
  // typos: the closest words only
  for (let max = 1; max <= (q.length >= 7 ? 2 : 1) && !docs.size; max++) {
    for (const w of ix.list) if (w.length > 3 && distance(q, w, max) <= max) take(w, 0.5);
    for (const k of TOPIC_KEYS) if (k.length > (max > 1 ? 6 : 4) && distance(q.slice(0, k.length + 1), k, max) <= max) topics(k, 0.5);
  }
  return { docs, words: found };
}

export type Result = { order: number[]; score: Map<number, number>; words: Set<string>; loose: boolean };

/** null for an empty query. `loose`: nothing matched every word, so the launches matching most words are returned. */
export function search(ix: Index, query: string): Result | null {
  const typed = words(query);
  // "space x": a word and a letter that are one word in the archive
  for (let i = typed.length - 1; i > 0; i--) if (typed[i].length === 1 && typed[i] > '9' && ix.vocab.has(typed[i - 1] + typed[i])) typed.splice(i - 1, 2, typed[i - 1] + typed[i]);
  const all = [...new Set(typed)];
  if (!all.length) return null;
  const useful = all.filter((w) => !FILLER.has(w));
  const q = (useful.length ? useful : all).slice(0, 8);
  const hits = q.map((w) => lookup(ix, w));
  const score = new Map<number, number>(), count = new Map<number, number>();
  for (const h of hits) for (const [d, s] of h.docs) { score.set(d, (score.get(d) ?? 0) + s); count.set(d, (count.get(d) ?? 0) + 1); }
  let best = 0;
  for (const n of count.values()) best = Math.max(best, n);
  const loose = best < q.length;
  for (const [d, n] of count) if (n < best) score.delete(d);
  return { order: [...score.keys()], score, words: new Set(hits.flatMap((h) => [...h.words])), loose: loose && score.size > 0 };
}

/** Splits a text into plain and matching pieces, for highlighting. */
export function mark(text: string, found: Set<string>): [string, boolean][] {
  if (!found.size) return [[text, false]];
  const out: [string, boolean][] = [];
  for (const piece of text.split(/([^\p{L}\p{N}]+)/u)) {
    const hit = !!piece && found.has(fold(piece));
    const last = out[out.length - 1];
    if (last && last[1] === hit) last[0] += piece; else if (piece) out.push([piece, hit]);
  }
  return out;
}

/** The part of a long description around the first matching word. */
export function excerpt(text: string, found: Set<string>, size = 190): string {
  const flat = text.replace(/\s+/g, ' ');
  if (flat.length <= size) return flat;
  let at = 0;
  if (found.size) for (const m of flat.matchAll(/[\p{L}\p{N}]+/gu)) if (found.has(fold(m[0]))) { at = m.index; break; }
  if (at < size - 40) return `${flat.slice(0, size).replace(/\s+\S*$/, '')}…`;
  const from = flat.indexOf(' ', at - 70) + 1;
  return `…${flat.slice(from, from + size).replace(/\s+\S*$/, '')}…`;
}
