// One description of a launch, shared by the download script (Node) and the website (browser):
//   fromApi()  Launch Library 2 "detailed" record -> launch object
//   pack()     launch objects -> compact files: one list, one file of details per year, one word index
//   expand()   the list -> launch objects without details; detail() adds them from a year file
// Types: data.d.mts

const STATUS = { 1: 'go', 2: 'tbd', 3: 'success', 4: 'failure', 5: 'hold', 6: 'flight', 7: 'partial', 8: 'tbc', 9: 'deployed' };
// net_precision of the API: 0 second, 1 minute, 2 hour, 3 morning, 4 afternoon, 5 day, 6 week, 7 month, 8-11 quarters, 12-13 halves, 14 year...
const PREC = ['second', 'minute', 'hour', 'day', 'day', 'day', 'week', 'month', 'quarter', 'quarter', 'quarter', 'quarter', 'half', 'half', 'year', 'year'];
const VIDEO = { 'Official Webcast': 'official', 'Official Re-stream': 'official', 'Unofficial Webcast': 'other', 'Unofficial Re-stream': 'other', Recap: 'recap' };

const clean = (s) => (typeof s === 'string' ? s.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : '');
const https = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u.replace(/^http:/i, 'https:') : '');

/** Video id for every YouTube address form, otherwise ''. */
export function youtubeId(url) {
  const m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|live\/|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(url ?? '');
  return m ? m[1] : '';
}

const agencyOf = (a) => ({
  id: a.id, name: clean(a.name), abbrev: clean(a.abbrev), kind: clean(a.type?.name).toLowerCase(),
  countries: (a.country ?? []).map((c) => c.alpha_2_code).filter(Boolean),
});

const rocketOf = (c) => ({
  id: c.id, name: clean(c.full_name || c.name), family: clean(c.families?.[0]?.name || c.name), maker: clean(c.manufacturer?.name),
  length: c.length || 0, diameter: c.diameter || 0, stages: c.max_stage || 0, leo: c.leo_capacity || 0, reusable: !!c.reusable,
});

/** Launch Library 2 record (mode=detailed, API 2.3.0) -> launch object. */
export function fromApi(r) {
  const m = r.mission ?? {};
  const c = r.rocket?.configuration ?? {};
  const stages = r.rocket?.spacecraft_stage ?? [];
  const seen = new Set();
  const videos = [...(r.vid_urls ?? []), ...(m.vid_urls ?? [])]
    .filter((v) => https(v.url))
    .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))
    .map((v) => ({ yt: youtubeId(v.url), url: https(v.url), kind: VIDEO[v.type?.name] ?? 'other', lang: v.language?.code ?? '', by: clean(v.publisher), live: !!v.live }))
    .filter((v) => { const k = v.yt || v.url; return !seen.has(k) && seen.add(k); })
    // broadcasts that play on our page first (official ones before others), then links to other sites, short summaries last
    .map((v, i) => ({ v, k: v.kind === 'recap' ? 400 : (v.yt ? 0 : 200) + (v.kind === 'official' ? 0 : 100) + i }))
    .sort((a, b) => a.k - b.k).map((x) => x.v).slice(0, 6);
  const links = [...(m.info_urls ?? []), ...(r.info_urls ?? [])].filter((x) => https(x.url)).sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))
    .map((x) => https(x.url)).filter((x, i, all) => all.indexOf(x) === i).slice(0, 3);
  return {
    id: r.id.slice(0, 8),
    name: clean(r.name),
    mission: clean(m.name) || clean(r.name?.split('|')[1]),
    net: Math.round(Date.parse(r.net) / 1000),
    // older records have no precision, and noon or midnight sharp where only the day is known
    prec: r.net_precision ? PREC[r.net_precision.id] ?? 'year' : /T(00|12):00:00/.test(r.net) ? 'day' : 'minute',
    status: STATUS[r.status?.id] ?? 'tbd',
    type: clean(m.type) || 'Unknown',
    orbit: clean(m.orbit?.name),
    agency: agencyOf(r.launch_service_provider ?? { id: 0, name: 'Unknown' }),
    rocket: rocketOf(c),
    pad: { id: r.pad?.id ?? 0, name: clean(r.pad?.name), place: clean(r.pad?.location?.name), country: r.pad?.country?.alpha_2_code ?? '' },
    programs: (r.program ?? []).map((p) => clean(p.name)).filter(Boolean),
    live: !!r.webcast_live,
    desc: clean(m.description),
    fail: clean(r.failreason),
    videos,
    links,
    craft: [...new Set(stages.map((s) => clean(s.spacecraft?.name)).filter(Boolean))],
    crew: stages.flatMap((s) => s.launch_crew ?? []).map((x) => clean(x.astronaut?.name)).filter(Boolean),
    payloads: (r.rocket?.payloads ?? []).map((p) => ({ name: clean(p.payload?.name), amount: p.amount || 1, by: clean(p.payload?.manufacturer?.name) })).filter((p) => p.name),
    reused: (r.rocket?.launcher_stage ?? []).some((s) => s.reused),
  };
}

const STATUSES = ['go', 'tbd', 'tbc', 'hold', 'flight', 'deployed', 'success', 'partial', 'failure'];
const PRECS = ['second', 'minute', 'hour', 'day', 'week', 'month', 'quarter', 'half', 'year'];
export const yearOf = (l) => new Date(l.net * 1000).getUTCFullYear();

/** Lower case without diacritics: the form in which words are indexed and compared. */
export const fold = (s) => s.toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o').normalize('NFD').replace(/[̀-ͯ]/g, '');
// Russian and Chinese names are spelled differently in English, Polish and German: one spelling for the index and the query
export const SPELLINGS = {
  wostok: 'vostok', sojuz: 'soyuz', sojus: 'soyuz', woschod: 'voskhod', woskhod: 'voskhod', kosmos: 'cosmos', salut: 'salyut', saljut: 'salyut', molnia: 'molniya', molnija: 'molniya', wenera: 'venera',
  bajkonur: 'baikonur', baykonur: 'baikonur', plesieck: 'plesetsk', plessezk: 'plesetsk', wostocznyj: 'vostochny', wostotschny: 'vostochny', energija: 'energia', energiya: 'energia', zwiezda: 'zvezda', swesda: 'zvezda', zaria: 'zarya', sarja: 'zarya',
  kwant: 'kvant', szenczou: 'shenzhou', ekspres: 'express', tereszkowa: 'tereshkova', tereschkowa: 'tereshkova', leonow: 'leonov', titow: 'titov', lajka: 'laika', jantar: 'yantar', interkosmos: 'intercosmos',
};
const spell = (w) => SPELLINGS[w] ?? w;
/** Words of a text in their index form; CRS-20 gives crs, 20 and crs20. */
export function wordsOf(text) {
  const out = [];
  for (const chunk of fold(text).split(/[^a-z0-9.\-/]+/)) {
    const parts = chunk.split(/[.\-/]+/).filter(Boolean);
    out.push(...parts.map(spell));
    if (parts.length > 1 && chunk.length <= 16) out.push(parts.join(''));
  }
  return out;
}

function table() {
  const list = [], at = new Map();
  return { list, of: (key, value) => { if (!at.has(key)) { at.set(key, list.length); list.push(value); } return at.get(key); } };
}

/**
 * list   everything needed to list, filter and search by name, in columns (they compress better than rows)
 * years  { 1969: details by launch id }: descriptions, videos, crew; loaded for the launches on the screen
 * words  which launch has which word in its description, crew or payload; loaded with the first search
 */
export function pack(launches) {
  const agencies = table(), rockets = table(), pads = table(), types = table(), orbits = table(), programs = table();
  const sorted = [...launches].sort((a, b) => a.net - b.net || (a.id < b.id ? -1 : 1));
  // dictionaries keep the newest wording: walk from the newest launch back
  for (const l of [...sorted].reverse()) { agencies.of(l.agency.id, l.agency); rockets.of(l.rocket.id, l.rocket); pads.of(l.pad.id, l.pad); }
  let before = 0;
  const list = {
    ids: sorted.map((l) => l.id).join(''),
    missions: sorted.map((l) => l.mission),
    net: sorted.map((l) => { const d = l.net - before; before = l.net; return d; }),
    prec: sorted.map((l) => PRECS.indexOf(l.prec)).join(''),
    status: sorted.map((l) => STATUSES.indexOf(l.status)).join(''),
    videos: sorted.map((l) => Math.min(9, l.videos.length)).join(''),
    type: sorted.map((l) => types.of(l.type, l.type)),
    orbit: sorted.map((l) => (l.orbit ? orbits.of(l.orbit, l.orbit) : -1)),
    agency: sorted.map((l) => agencies.of(l.agency.id)),
    rocket: sorted.map((l) => rockets.of(l.rocket.id)),
    pad: sorted.map((l) => pads.of(l.pad.id)),
    program: Object.fromEntries(sorted.flatMap((l, i) => (l.programs.length ? [[i, l.programs.map((p) => programs.of(p, p))]] : []))),
    craft: Object.fromEntries(sorted.flatMap((l, i) => (l.craft.length ? [[i, l.craft]] : []))),
    agencies: agencies.list, rockets: rockets.list, pads: pads.list, types: types.list, orbits: orbits.list, programs: programs.list,
  };
  const years = {};
  for (const l of sorted) {
    const y = (years[yearOf(l)] ??= { by: table(), rows: {} });
    y.rows[l.id] = [
      l.desc, l.fail || 0, l.videos.map((v) => [v.yt || v.url, v.kind[0], v.lang, y.by.of(v.by, v.by)]), l.links, l.crew.length ? l.crew : 0,
      l.payloads.length ? l.payloads.map((p) => [p.name, p.amount, p.by]) : 0, l.reused ? 1 : 0,
    ];
  }
  for (const y of Object.values(years)) y.by = y.by.list;

  const names = new Map(), texts = new Map();
  const put = (map, w, i) => { const a = map.get(w); if (!a) map.set(w, [i]); else if (a[a.length - 1] !== i) a.push(i); };
  sorted.forEach((l, i) => {
    const known = new Set(wordsOf(`${l.mission} ${l.craft.join(' ')}`));
    for (const w of wordsOf(`${l.crew.join(' ')} ${l.payloads.map((p) => p.name).join(' ')}`)) if (w.length > 1 && !known.has(w)) { put(names, w, i); }
    for (const w of wordsOf(`${l.desc} ${l.fail}`)) if (w.length > 1 && !known.has(w)) put(texts, w, i);
  });
  // words found in a tenth of all descriptions (the, satellite, launch) would only make the file bigger
  const flat = (map) => {
    const keys = [...map.keys()].filter((w) => map.get(w).length < Math.max(60, sorted.length / 10)).sort();
    return { words: keys.join(' '), at: keys.map((w) => { let p = 0; return map.get(w).map((i) => { const d = i - p; p = i; return d.toString(36); }).join(' '); }).join(',') };
  };
  return { list, years, words: { size: sorted.length, names: flat(names), texts: flat(texts) } };
}

/** The list as launch objects, without details (`loaded` is false). */
export function expand(list) {
  let net = 0;
  return list.missions.map((mission, i) => {
    net += list.net[i];
    const rocket = list.rockets[list.rocket[i]];
    return {
      id: list.ids.slice(i * 8, i * 8 + 8), name: `${rocket.name} | ${mission}`, mission, net, prec: PRECS[list.prec[i]], status: STATUSES[list.status[i]],
      type: list.types[list.type[i]], orbit: list.orbit[i] < 0 ? '' : list.orbits[list.orbit[i]], agency: list.agencies[list.agency[i]], rocket, pad: list.pads[list.pad[i]],
      programs: (list.program[i] ?? []).map((p) => list.programs[p]), craft: list.craft[i] ?? [], live: false, videoCount: Number(list.videos[i]),
      desc: '', fail: '', videos: [], links: [], crew: [], payloads: [], reused: false, loaded: false,
    };
  });
}

const KIND = { o: 'official', r: 'recap' };
/** The same launch with its description, videos and crew. `year` is the file of its year. */
export function detail(l, year) {
  const t = year?.rows[l.id];
  if (!t || l.loaded !== false) return l;
  return {
    ...l, loaded: true, desc: t[0], fail: t[1] || '', links: t[3], crew: t[4] || [], reused: !!t[6],
    payloads: (t[5] || []).map(([name, amount, by]) => ({ name, amount, by })),
    videos: t[2].map(([v, k, lang, by]) => ({ yt: v.startsWith('http') ? '' : v, url: v.startsWith('http') ? v : `https://www.youtube.com/watch?v=${v}`, kind: KIND[k] ?? 'other', lang, by: year.by[by], live: false })),
  };
}
