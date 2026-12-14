// Downloads the rocket launch archive (2020-01-01 to now, plus everything scheduled) from Launch Library 2
// (The Space Devs, https://thespacedevs.com) and writes the compact files the website uses:
//   public/data/launches/  index.json, text.json (loaded by the browser on demand)
//   data/launches/         snapshot.json, agencies.json, meta.json (built into the pages)
//
//   npm run launches            update: only records changed since the last run (usually 1-2 requests)
//   npm run launches -- --full  download everything again (about 21 requests, a bit over an hour)
//   npm run launches -- --build rebuild the compact files from .cache/launches without using the network
//
// The free API allows 15 requests per hour per IP address. The script asks the API how much is left, waits when
// needed and keeps every page in .cache/launches/, so it can be stopped at any time and continues where it ended.
// It never runs during `npm run build`: the website builds without network access.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { expand, fromApi, pack } from '../lib/launches/data.mjs';

const API = process.env.LL2_API ?? 'https://ll.thespacedevs.com/2.3.0';
const FROM = '2020-01-01T00:00:00Z';
const HEADERS = { accept: 'application/json', 'user-agent': 'launch-archive-script/1.0' };
const KEEP = 2;                                  // requests per hour left for other things on this connection
const root = new URL('../', import.meta.url);
const cache = new URL('.cache/launches/', root);
const out = new URL('public/data/launches/', root);
const own = new URL('data/launches/', root);
const stateFile = new URL('state.json', cache);

const args = new Set(process.argv.slice(2));
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const log = (m) => console.log(`${new Date().toISOString().slice(11, 19)} ${m}`);
const save = (s) => writeFileSync(stateFile, JSON.stringify(s, null, 1));
const pages = () => readdirSync(cache).filter((f) => /^page-.*\.json\.gz$/.test(f)).sort();

async function waitForTurn() {
  for (;;) {
    let t = null;
    try { t = await (await fetch(`${API}/api-throttle/`, { headers: HEADERS, signal: AbortSignal.timeout(30000) })).json(); } catch (e) { log(`${e.message}${e.cause ? ` (${e.cause.code ?? e.cause.message})` : ''}`); }
    if (t && t.current_use < t.your_request_limit - KEEP) return;
    const wait = t ? Math.max(60, Math.min(t.next_use_secs || 300, 900)) : 120;
    log(t ? `limit reached (${t.current_use}/${t.your_request_limit}), waiting ${wait} s` : `API not reachable, waiting ${wait} s`);
    await sleep(wait);
  }
}

async function get(url) {
  for (let i = 0; i < 12; i++) {
    await waitForTurn();
    try {
      const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(120000) });
      if (r.ok) return await r.json();
      const wait = r.status === 429 ? Number(r.headers.get('retry-after')) || 600 : 60 * (i + 1);
      log(`HTTP ${r.status}, waiting ${wait} s`);
      await sleep(wait);
    } catch (e) {
      log(`${e.message}, retrying in ${30 * (i + 1)} s`);
      await sleep(30 * (i + 1));
    }
  }
  throw new Error(`giving up: ${url}`);
}

async function download(state) {
  for (;;) {
    // A cursor on the launch date, not an offset: it survives launches being added or moved between runs.
    const q = new URLSearchParams({ mode: 'detailed', limit: '100', ordering: 'net', net__gte: state.cursor });
    if (state.offset) q.set('offset', String(state.offset));
    if (state.since) q.set('last_updated__gte', state.since);
    const d = await get(`${API}/launches/?${q}`);
    const last = d.results.at(-1)?.net;
    writeFileSync(new URL(`page-${state.started.replace(/\D/g, '')}-${String(state.page++).padStart(3, '0')}.json.gz`, cache), gzipSync(JSON.stringify(d)));
    log(`${d.results.length} launches up to ${last ?? '-'} (${d.count} from the cursor on)`);
    if (!d.next) break;
    // far plans share one placeholder date (31 December): there an offset is needed as well
    state.offset = last === state.cursor ? (state.offset ?? 0) + d.results.length : 0;
    state.cursor = last;
    save(state);
  }
  state.done = true;
  save(state);
}

mkdirSync(cache, { recursive: true });
const metaFile = new URL('meta.json', own);
const meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : null;

if (!args.has('--build')) {
  let state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null;
  if (!state || state.done || (args.has('--full') && state.since)) {
    const since = args.has('--full') || !meta ? null : meta.synced;
    for (const f of pages()) rmSync(new URL(f, cache));
    state = { started: new Date().toISOString(), since, cursor: FROM, page: 0, done: false };
    save(state);
  } else log(`continuing from ${state.cursor}`);
  await download(state);
}


// ---------- build the compact files ----------
const read = (name, dir) => JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
const write = (name, dir, data) => { const s = JSON.stringify(data); writeFileSync(new URL(name, dir), s + '\n'); log(`${name}: ${(s.length / 1024).toFixed(0)} KB, gzip ${(gzipSync(s).length / 1024).toFixed(0)} KB`); };

const state = read('state.json', cache);
const raw = pages().flatMap((f) => JSON.parse(gunzipSync(readFileSync(new URL(f, cache)))).results);
const launches = new Map(), agencies = new Map();
if (state.since) {
  for (const l of expand(read('index.json', out), read('text.json', out))) launches.set(l.id, l);
  for (const a of read('agencies.json', own)) agencies.set(a.id, a);
}
for (const r of raw) {
  const l = fromApi(r);
  launches.set(l.id, l);
  const a = r.launch_service_provider;
  if (a) agencies.set(a.id, {
    id: a.id, name: a.name, founded: a.founding_year, about: (a.description ?? '').trim(),
    site: a.info_url ?? '', wiki: a.wiki_url ?? '', total: a.total_launch_count ?? 0, ok: a.successful_launches ?? 0,
  });
}
const all = [...launches.values()].sort((a, b) => a.net - b.net);
if (new Set(raw.map((r) => r.id)).size !== new Set(raw.map((r) => r.id.slice(0, 8))).size) throw new Error('short launch ids collide');

mkdirSync(out, { recursive: true });
mkdirSync(own, { recursive: true });
const { index, text } = pack(all);
write('index.json', out, index);
write('text.json', out, text);
const now = Date.parse(state.started) / 1000;
const past = all.filter((l) => l.net <= now), next = all.filter((l) => l.net > now);
write('snapshot.json', own, [...past.slice(-12), ...next.slice(0, 30)]);
write('agencies.json', own, [...agencies.values()].filter((a) => all.some((l) => l.agency.id === a.id)));
write('meta.json', own, {
  source: 'Launch Library 2, The Space Devs', from: FROM, synced: state.started,
  // not finished yet: nothing after this date
  ...(state.done ? {} : { until: state.cursor }),
  past: past.length, upcoming: next.length, first: new Date(all[0].net * 1000).toISOString(), last: past.length ? new Date(past.at(-1).net * 1000).toISOString() : null,
});
log(`${past.length} past and ${next.length} scheduled launches${state.done ? '' : ` (incomplete, up to ${state.cursor})`}`);
