import { SPELLINGS, fold, wordsOf, yearOf, type Launch, type PackedWords } from './data.mjs';
import { typeWords } from './i18n';

/**
 * Search over the launch archive, in the browser. Every word of the query must match somewhere (any order);
 * case and diacritics do not matter, word beginnings count, a typo is forgiven when nothing matches exactly,
 * and Polish and German topic words find the English texts of the source.
 */
const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean).map((w) => SPELLINGS[w] ?? w);
const SPELLED = Object.keys(SPELLINGS);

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
  wahadlow: ['shuttle'], raumfahre: ['shuttle'], czlowiek: ['human', 'crewed'], mensch: ['human', 'crewed'], jwst: ['webb'], iss: ['iss'], suborbital: ['suborbital'], testow: ['test'],
};
const TOPIC_KEYS = Object.keys(TOPICS);
// words that say nothing in an archive of launches; ignored unless they are the whole query
const FILLER = new Set('a an and the of for with to in on by i w z na do od o ze dla oraz und der die das mit von fur im zu launch launches launched start starty startow starts rakieta rakiety rakiet rocket rockets rakete raketen misja misje mission missions lot loty flug'.split(' '));

/** A posting is launch * 16 + weight in one number; a launch may occur more than once, the highest weight counts. */
export type Index = { vocab: Map<string, number[]>; list: string[]; texts: { words: string[]; at: string[]; pos: Int32Array } | null; launches: Launch[]; titles: Map<number, string> };
const NAME = 5; // weight from which a field counts as a name: part-of-word matches are allowed there
const W = { mission: 10, craft: 9, payload: 9, landmark: 8, rocket: 7, agency: 6, program: 6, type: 5, crew: 5, year: 4, pad: 3, orbit: 3, text: 2 };

/**
 * Names come from the list. `packed` (words.json) adds crews, payloads and descriptions of the launches in `base`, the saved
 * archive; its lists of launches are unpacked only for words that are searched. Newer API records carry their own texts.
 * `landmarks`: captions of milestones by launch id; they can be searched and win when several launches match equally well.
 */
export function buildIndex(launches: Launch[], base: Launch[], packed: PackedWords | null, landmarks: Map<string, string>): Index {
  const vocab = new Map<string, number[]>(), memo = new Map<string, string[]>(), titles = new Map<number, string>();
  const add = (doc: number, text: string, weight: number) => {
    if (!text) return;
    let ws = memo.get(text);
    if (!ws) memo.set(text, (ws = wordsOf(text)));
    for (const w of ws) { const p = vocab.get(w); if (p) p.push(doc * 16 + weight); else vocab.set(w, [doc * 16 + weight]); }
  };
  const at = new Map<string, number>();
  launches.forEach((l, i) => {
    at.set(l.id, i);
    add(i, l.mission, W.mission); for (const c of l.craft) add(i, c, W.craft);
    add(i, l.rocket.name, W.rocket); add(i, l.agency.name, W.agency); add(i, l.agency.abbrev, W.agency); for (const p of l.programs) add(i, p, W.program);
    add(i, typeWords(l.type), W.type); add(i, l.pad.name, W.pad); add(i, l.pad.place, W.pad); add(i, l.orbit, W.orbit); add(i, String(yearOf(l)), W.year);
    const mark = landmarks.get(l.id);
    if (mark) { titles.set(i, mark); add(i, mark, W.landmark); }
    if (l.loaded !== false) { add(i, l.payloads.map((p) => p.name).join(' '), W.payload); add(i, l.crew.join(' '), W.crew); add(i, l.desc, W.text); }
  });
  let texts: Index['texts'] = null;
  if (packed && packed.size === base.length) {
    const pos = Int32Array.from(base, (l) => { const i = at.get(l.id); return i === undefined || launches[i].loaded !== false ? -1 : i; });
    const names = { words: packed.names.words.split(' '), at: packed.names.at.split(',') };
    names.words.forEach((w, k) => { const p = vocab.get(w) ?? []; unpack(names.at[k], pos, (d) => p.push(d * 16 + W.payload)); if (p.length) vocab.set(w, p); });
    texts = { words: packed.texts.words.split(' '), at: packed.texts.at.split(','), pos };
  }
  return { vocab, list: [...vocab.keys()], texts, launches, titles };
}
function unpack(s: string, pos: Int32Array, use: (doc: number) => void) {
  let p = 0;
  for (const x of s.split(' ')) { p += parseInt(x, 36); if (pos[p] >= 0) use(pos[p]); }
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

/** First place in a sorted list that is not before `w`. */
function find(list: string[], w: string) {
  let a = 0, b = list.length;
  while (a < b) { const m = (a + b) >> 1; if (list[m] < w) a = m + 1; else b = m; }
  return a;
}

type Hits = { docs: Map<number, number>; words: Set<string> };
function lookup(ix: Index, q: string): Hits {
  const docs = new Map<number, number>(), found = new Set<string>();
  const put = (d: number, s: number) => { if ((docs.get(d) ?? 0) < s) docs.set(d, s); };
  const take = (w: string, quality: number, min = 0) => {
    for (const p of ix.vocab.get(w) ?? []) if (p % 16 >= min) { put(Math.floor(p / 16), (p % 16) * quality); found.add(w); }
  };
  const texts = ix.texts;
  const takeText = (k: number, quality: number) => { unpack(texts!.at[k], texts!.pos, (d) => put(d, W.text * quality)); found.add(texts!.words[k]); };
  const read = (w: string, quality: number) => {
    take(w, quality);
    const k = texts ? find(texts.words, w) : -1;
    if (k >= 0 && texts!.words[k] === w) takeText(k, quality);
  };
  const topics = (key: string, quality: number) => TOPICS[key].forEach((w, i) => read(w, quality * (i ? 0.7 : 1)));

  read(q, q.length === 1 && !/\d/.test(q) ? 0.3 : 1); // "10 x Satellite" is not what a lone x is after
  if (q === 'x') take('spacex', 1); // "dragon x"
  const number = /^\d+$/.test(q);
  if (!number || q.length > 2) for (const w of ix.list) {
    if (w === q) continue;
    if (q.length > 1 && w.startsWith(q)) take(w, 0.8);
    else if (q.length > 2 && w.includes(q)) take(w, 0.5, NAME);
  }
  // the words of the descriptions are sorted: those with this beginning stand together
  if (texts && q.length > 2 && !number) for (let k = find(texts.words, q); k < texts.words.length && texts.words[k].startsWith(q); k++) if (texts.words[k] !== q) takeText(k, 0.8);
  if (q.length > 3) for (const w of SPELLED) if (w !== q && w.startsWith(q)) read(SPELLINGS[w], 0.9); // "wosto" on the way to Wostok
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
    for (const w of SPELLED) if (distance(q, w, max) <= max) read(SPELLINGS[w], 0.5);
    if (texts) texts.words.forEach((w, k) => { if (w.length > 4 && distance(q, w, max) <= max) takeText(k, 0.5); });
    for (const k of TOPIC_KEYS) if (k.length > (max > 1 ? 6 : 4) && distance(q.slice(0, k.length + 1), k, max) <= max) topics(k, 0.5);
  }
  return { docs, words: found };
}

// beginnings of month names in Polish, English and German, without diacritics
const MONTHS: RegExp[] = [/^(stycz|januar|january|jan$)/, /^(lut(y|ego|ym)$|februar|feb$)/, /^(marzec|marca|marcu|march|marz$|mar$)/, /^(kwie|april|apr$)/, /^(maj(a|u)?$|may$|mai$)/, /^(czerw|june$|juni$|jun$)/,
  /^(lipiec|lipca|lipcu|july$|juli$|jul$)/, /^(sierp|august|aug$)/, /^(wrze|septem|sept?$)/, /^(pazdz|octob|oktob|oct$|okt$)/, /^(listop|novem|nov$)/, /^(grudz|decem|dezem|dec$|dez$)/];
const isYear = (w: string | undefined): w is string => !!w && /^(19[4-9]|20[0-4])\d$/.test(w);
export type Day = { from: number; to: number; month: number; day: number };

/** Takes a date out of the query: 16 lipca 1969, July 1969, 16.07.1969, 1969-07-16, 16 July (any year), 1960s, lata 60. */
export function readDate(query: string): { date: Day | null; rest: string } {
  let q = ` ${fold(query)} `;
  const hit = (re: RegExp, make: (m: RegExpMatchArray) => Day | null): Day | null => {
    const m = q.match(re), d = m && make(m);
    if (d) q = q.replace(m[0], ' ');
    return d;
  };
  const day = (y: string, m: string | number, d: string | number): Day | null => (+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 ? { from: +y, to: +y, month: +m, day: +d } : null);
  const tens = (y: string): Day => { const a = y.length === 4 ? +y : +y < 50 ? 2000 + +y : 1900 + +y; return { from: a, to: a + 9, month: 0, day: 0 }; };
  let date = hit(/[ ,]((?:19|20)\d\d)[-./](\d\d?)[-./](\d\d?)[ ,]/, (m) => day(m[1], m[2], m[3]))
    ?? hit(/[ ,](\d\d?)[-./] ?(\d\d?)[-./] ?((?:19|20)\d\d)[ ,]/, (m) => day(m[3], m[2], m[1]) ?? day(m[3], m[1], m[2]))
    ?? hit(/ ((?:19|20)\d0|[5-9]0)(?:s|er|-?er jahre|-?te) /, (m) => tens(m[1]))
    ?? hit(/ lat(?:a|ach) ((?:19|20)\d0|\d0)(?:\.|te|-te|tych|-tych)? /, (m) => tens(m[1]));
  if (!date) {
    const w = q.split(/[^a-z0-9]+/).filter(Boolean), i = w.findIndex((x) => MONTHS.some((re) => re.test(x)));
    if (i >= 0) {
      const month = MONTHS.findIndex((re) => re.test(w[i])) + 1, used = new Set([i]);
      const num = (k: number) => (/^\d\d?(st|nd|rd|th)?$/.test(w[k] ?? '') && parseInt(w[k]) >= 1 && parseInt(w[k]) <= 31 ? parseInt(w[k]) : 0);
      let d = 0, y = '';
      if (num(i - 1)) { d = num(i - 1); used.add(i - 1); } else if (num(i + 1)) { d = num(i + 1); used.add(i + 1); }
      for (const k of [i + 1, i + 2, i - 1, i - 2]) if (!y && !used.has(k) && isYear(w[k])) { y = w[k]; used.add(k); }
      // a lone "may" or "march" inside other words is not a date
      if (d || y || w.length === 1) { date = { from: y ? +y : 0, to: y ? +y : 9999, month, day: d }; q = w.filter((_, k) => !used.has(k)).join(' '); }
    }
  }
  return { date, rest: date ? q.trim() : query };
}
/** The day counts in UTC and in the time zone of the visitor, because the page shows the latter. */
function onDay(l: Launch, d: Day) {
  const t = new Date(l.net * 1000);
  const ok = (y: number, m: number, n: number) => y >= d.from && y <= d.to && (!d.month || m === d.month) && (!d.day || n === d.day);
  if (d.month && ['quarter', 'half', 'year'].includes(l.prec)) return false;
  if (d.day && ['month', 'week'].includes(l.prec)) return false;
  return ok(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()) || (l.prec !== 'day' && ok(t.getFullYear(), t.getMonth() + 1, t.getDate()));
}

export type Result = { score: Map<number, number>; words: Set<string>; loose: boolean };

/** null for an empty query. `loose`: nothing matched every word, so the launches matching most words are returned. */
export function search(ix: Index, query: string): Result | null {
  const { date, rest } = readDate(query);
  const typed = words(rest);
  // "space x": a word and a letter that are one word in the archive
  for (let i = typed.length - 1; i > 0; i--) if (typed[i].length === 1 && typed[i] > '9' && ix.vocab.has(typed[i - 1] + typed[i])) typed.splice(i - 1, 2, typed[i - 1] + typed[i]);
  // "apollo11": a name and its number written together
  for (let i = typed.length - 1; i >= 0; i--) { const m = /^([a-z]{3,})(\d{1,3})$/.exec(typed[i]); if (m && (ix.vocab.has(m[1]) || ix.vocab.has(index(m[1])))) typed.splice(i, 1, index(m[1]), m[2]); }
  const all = [...new Set(typed)];
  if (!all.length && !date) return null;
  const useful = all.filter((w) => !FILLER.has(w));
  const q = (useful.length || date ? useful : all).slice(0, 8);
  const score = new Map<number, number>(), count = new Map<number, number>(), found = new Set<string>();
  let best = 0;
  for (const w of q) {
    const h = lookup(ix, w);
    if (q.length === 1 && isYear(w)) for (const [d] of h.docs) if (String(yearOf(ix.launches[d])) === w) h.docs.set(d, 20); // the year itself, before Cosmos 1969
    for (const x of h.words) found.add(x);
    for (const [d, s] of h.docs) { if (date && !onDay(ix.launches[d], date)) continue; score.set(d, (score.get(d) ?? 0) + s); const n = (count.get(d) ?? 0) + 1; count.set(d, n); best = Math.max(best, n); }
  }
  if (date && !q.length) ix.launches.forEach((l, d) => { if (onDay(l, date)) score.set(d, 1); });
  for (const [d, n] of count) if (n < best) score.delete(d);
  const phrase = ` ${typed.join(' ')} `;
  for (const [d, s] of score) {
    let more = ix.titles.has(d) ? 3 : 0;
    if (typed.length) {
      const name = ` ${words(ix.launches[d].mission).join(' ')} `;
      if (name === phrase) more += 12; else if (name.startsWith(phrase)) more += 2; else if (typed.length > 1 && name.includes(phrase)) more += 2;
      if (typed.length === 1 && name === ` ${typed[0]} 1 `) more += 1; // a series name finds its first flight first: Sputnik 1, Vostok 1
    }
    if (more) score.set(d, s + more);
  }
  return { score, words: found, loose: best < q.length && score.size > 0 };
}

const index = (w: string) => { const f = fold(w); return SPELLINGS[f] ?? f; };
/** Splits a text into plain and matching pieces, for highlighting. */
export function mark(text: string, found: Set<string>): [string, boolean][] {
  if (!found.size) return [[text, false]];
  const out: [string, boolean][] = [];
  for (const piece of text.split(/([^\p{L}\p{N}]+)/u)) {
    const hit = !!piece && found.has(index(piece));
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
  if (found.size) for (const m of flat.matchAll(/[\p{L}\p{N}]+/gu)) if (found.has(index(m[0]))) { at = m.index; break; }
  if (at < size - 40) return `${flat.slice(0, size).replace(/\s+\S*$/, '')}…`;
  const from = flat.indexOf(' ', at - 70) + 1;
  return `…${flat.slice(from, from + size).replace(/\s+\S*$/, '')}…`;
}
