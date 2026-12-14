// One description of a launch, shared by the download script (Node) and the website (browser):
//   fromApi()  Launch Library 2 "detailed" record -> launch object
//   pack()     launch objects -> compact files (repeated names become numbers)
//   expand()   compact files -> launch objects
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
    prec: r.net_precision ? PREC[r.net_precision.id] ?? 'year' : 'minute',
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

function table() {
  const list = [], at = new Map();
  return { list, of: (key, value) => { if (!at.has(key)) { at.set(key, list.length); list.push(value); } return at.get(key); } };
}

/** Two files: `index` is enough to list, filter and search by name; `text` holds descriptions, videos and details. */
export function pack(launches) {
  const agencies = table(), rockets = table(), pads = table(), types = table(), orbits = table(), programs = table(), people = table();
  // dictionaries keep the newest wording: walk from the newest launch back
  const sorted = [...launches].sort((a, b) => a.net - b.net || (a.id < b.id ? -1 : 1));
  for (const l of [...sorted].reverse()) { agencies.of(l.agency.id, l.agency); rockets.of(l.rocket.id, l.rocket); pads.of(l.pad.id, l.pad); }
  const rows = sorted.map((l) => [
    l.id, l.name, l.mission === (l.name.split('|')[1] ?? '').trim() ? 0 : l.mission, l.net, l.prec, l.status,
    types.of(l.type, l.type), l.orbit ? orbits.of(l.orbit, l.orbit) : -1, agencies.of(l.agency.id), rockets.of(l.rocket.id), pads.of(l.pad.id),
    l.programs.map((p) => programs.of(p, p)), l.craft.length ? l.craft : 0, l.videos.length,
  ]);
  const text = sorted.map((l) => [
    l.desc, l.fail || 0, l.videos.map((v) => [v.yt || v.url, v.kind[0], v.lang, people.of(v.by, v.by)]), l.links, l.crew.length ? l.crew : 0,
    l.payloads.length ? l.payloads.map((p) => [p.name, p.amount, p.by]) : 0, l.reused ? 1 : 0,
  ]);
  return {
    index: { agencies: agencies.list, rockets: rockets.list, pads: pads.list, types: types.list, orbits: orbits.list, programs: programs.list, rows },
    text: { by: people.list, rows: text },
  };
}

const KIND = { o: 'official', r: 'recap' };

/** `text` may come later: call again with both files to get the descriptions and videos. */
export function expand(index, text) {
  return index.rows.map((r, i) => {
    const t = text?.rows[i];
    return {
      id: r[0], name: r[1], mission: r[2] || (r[1].split('|')[1] ?? r[1]).trim(), net: r[3], prec: r[4], status: r[5],
      type: index.types[r[6]], orbit: r[7] < 0 ? '' : index.orbits[r[7]], agency: index.agencies[r[8]], rocket: index.rockets[r[9]], pad: index.pads[r[10]],
      programs: r[11].map((p) => index.programs[p]), craft: r[12] || [], live: false, videoCount: r[13],
      desc: t?.[0] ?? '', fail: t?.[1] || '',
      videos: (t?.[2] ?? []).map(([v, k, lang, by]) => ({ yt: v.startsWith('http') ? '' : v, url: v.startsWith('http') ? v : `https://www.youtube.com/watch?v=${v}`, kind: KIND[k] ?? 'other', lang, by: text.by[by], live: false })),
      links: t?.[3] ?? [], crew: t?.[4] || [], payloads: (t?.[5] || []).map(([name, amount, by]) => ({ name, amount, by })), reused: !!t?.[6],
      loaded: !!t,
    };
  });
}
