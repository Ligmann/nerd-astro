#!/usr/bin/env node
/**
 * Nerd Astro - orbit data downloader (self-contained, Node 20+, no packages).
 *
 *   node scripts/fetch-orbit-data.mjs <output-dir> [--force] [--raw <dir>]
 *
 * Downloads current orbital elements (GP data, OMM as CSV) from CelesTrak once and writes into <output-dir>:
 *   catalog.json.gz   everything the /orbit/ page needs, one compact file (about 1 MB)
 *   telescopes.json.gz  the /orbit/telescopes/ page: the same elements for stations and telescopes only, plus the paths of the
 *                     distant telescopes (Webb, Roman, Euclid, ...) from NASA/JPL Horizons, refreshed once a week (about 60 KB)
 *   status.json       small summary for monitoring: time of the download, counts per category
 *
 * Run it every 6 hours. Rules it keeps (https://celestrak.org/usage-policy.php):
 * - one download per update: exits without any request when the existing file is less than 2 hours old (--force skips this)
 * - the first answer that is not HTTP 200 stops all requests; nothing is retried
 * - the big satellite catalogue (owners, launch dates) is fetched at most once a day; older values are carried over
 * - about 5 MB per run, 12 MB for the one run a day that refreshes the catalogue
 * Files are replaced atomically (write, then rename). On any failure the old file stays and the exit code is 1.
 *
 * CSV instead of TLE on purpose: catalogue numbers above 99999 (in use since July 2026) do not fit the TLE format.
 * Distant telescopes have no public elements. Their positions and predictions come from https://ssd.jpl.nasa.gov/api/horizons.api:
 * about 15 small requests, one after another, once a week. Trouble there never affects catalog.json.gz: the old paths stay.
 * Crew and docked ships of the Space Station: two requests to Launch Library 2 in every run; on trouble the old list stays.
 * --telescopes writes only telescopes.json.gz from the catalogue that is already in <output-dir> (--force also refreshes the paths).
 * --raw <dir> reads previously saved CSV files instead of the network (used to build the committed snapshot and in tests).
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, open, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = (n) => { const i = args.indexOf(n); return i < 0 ? '' : args.splice(i, 2)[1] ?? ''; };
const FORCE = flag('--force');
const ONLY_TELESCOPES = flag('--telescopes');
const RAW = opt('--raw');
const OUT = args[0];
if (!OUT) { console.error('usage: fetch-orbit-data.mjs <output-dir> [--force] [--raw <dir>]'); process.exit(2); }

const HOST = process.env.ORBIT_SOURCE || 'https://celestrak.org';
const AGENT = 'orbit-data-mirror/1.0';
const MIN_AGE = 2 * 3600e3;       // CelesTrak publishes new elements every 2 hours
const SATCAT_AGE = 23 * 3600e3;
const FILE = join(OUT, 'catalog.json.gz');
const FILE2 = join(OUT, 'telescopes.json.gz');

const gp = (q) => `${HOST}/NORAD/elements/gp.php?${q}&FORMAT=csv`;
/** Orbital elements. `min`: fewer rows than this means a broken answer. */
const SETS = [
  { file: 'active', url: gp('GROUP=active'), min: 10000 },
  { file: 'rb', url: gp('NAME=R/B'), min: 1000 },
  { file: 'deb', url: gp('NAME=DEB'), min: 5000 },
  { file: 'gpzplus', url: gp('SPECIAL=GPZ-PLUS'), min: 500 },   // geostationary region, also retired satellites
  { file: 'cosmos', url: gp('NAME=COSMOS'), min: 500 },         // the largest family of retired satellites
  { file: 'g-visual', url: gp('GROUP=visual'), min: 50 },       // the brightest objects
  { file: 'stations', url: gp('GROUP=stations'), min: 2 },
];
/** Small lists that only decide the category. A missing one is not fatal: the previous categories are kept. */
const GROUPS = { nav: ['gnss', 'sbas'], science: ['science', 'geodetic'], earth: ['weather', 'resource', 'sar', 'planet', 'spire', 'dmc'] };
const SATCAT = `${HOST}/pub/satcat.csv`;

const CATS = ['station', 'starlink', 'constellation', 'nav', 'earth', 'science', 'active', 'inactive', 'rocket', 'debris'];
const STATION = /^(ISS|CSS|POISK|PROGRESS|SOYUZ|SZ-\d|SHENZHOU|TIANZHOU|CREW DRAGON|CARGO DRAGON|DRAGON|CYGNUS|HTV|STARLINER|DREAM CHASER|AXIOM|HAVEN)\b/;
const CONSTELLATION = /^(ONEWEB|KUIPER|QIANFAN|HULIANWANG|IRIDIUM|GLOBALSTAR|ORBCOMM|GEESAT|RASSVET|O3B)\b/;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString(), ...a);

/** CSV with a header line -> array of objects. */
function csv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); cell = ''; if (row.length > 1) rows.push(row); row = []; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); if (row.length > 1) rows.push(row); }
  const head = rows.shift() ?? [];
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

let stopped = false;   // set by the first bad answer: no further requests in this run
async function get(name, url) {
  if (RAW) return readFileSync(join(RAW, `${name}.csv`), 'utf8');
  if (stopped) throw new Error('skipped, the source refused an earlier request');
  try {
    const r = await fetch(url, { headers: { 'User-Agent': AGENT, 'Accept-Encoding': 'gzip, br' }, signal: AbortSignal.timeout(120000), redirect: 'error' });
    if (r.status !== 200) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 160).replace(/\s+/g, ' ')}`);
    const text = await r.text();
    log(`${name}: ${(text.length / 1024).toFixed(0)} KB`);
    await sleep(1500);
    return text;
  } catch (e) { stopped = true; throw e; }
}

// The page corrects some categories itself (lib/orbit/groups.ts, refine), so its counts differ a little from status.json.
function previous() {
  try {
    const d = JSON.parse(gunzipSync(readFileSync(FILE)));
    if (d.v !== 1) return null;
    const names = d.intl.split('\n'), at = new Map();
    let id = 0;
    d.id.forEach((x, i) => { id += x; at.set(id, i); });
    return { d, at, names };
  } catch { return null; }
}

async function atomic(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    const h = await open(tmp, 'w', 0o644);
    try { await h.writeFile(data); await h.sync(); } finally { await h.close(); }
    await rename(tmp, file);
  } catch (e) { await rm(tmp, { force: true }); throw e; }
}

const int = (v, scale) => Math.round(Number(v) * scale);
const epochUs = (s) => {           // "2026-12-14T05:25:08.403744" -> microseconds since 2000-01-01, without losing digits
  const [, main, frac = ''] = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d+))?Z?$/.exec(s) ?? [];
  if (!main) return NaN;
  return (Date.parse(`${main}Z`) - Date.UTC(2000, 0, 1)) * 1000 + Number(frac.padEnd(6, '0').slice(0, 6));
};

async function main() {
  const prev = previous();
  if (!RAW && !FORCE && prev && Date.now() - Date.parse(prev.d.generated) < MIN_AGE) { log('the existing file is less than 2 hours old, nothing to do'); return; }
  await mkdir(OUT, { recursive: true });

  const gps = new Map(), active = new Set(), station = new Set();
  let generated = new Date();
  if (RAW) generated = statSync(join(RAW, 'active.csv')).mtime;
  for (const s of SETS) {
    const rows = csv(await get(s.file, s.url));
    if (rows.length < s.min || !rows[0].MEAN_MOTION) throw new Error(`${s.file}: unexpected content (${rows.length} rows)`);
    for (const r of rows) {
      const id = Number(r.NORAD_CAT_ID);
      if (s.file === 'active') active.add(id);
      if (s.file === 'stations') station.add(id);
      const old = gps.get(id);
      if (!old || old.EPOCH < r.EPOCH) gps.set(id, r);
    }
  }

  const group = new Map();
  let groupsOk = true;
  try {
    for (const [cat, list] of Object.entries(GROUPS)) for (const g of list)
      for (const r of csv(await get(`g-${g}`, gp(`GROUP=${g}`)))) { const id = Number(r.NORAD_CAT_ID); if (!group.has(id)) group.set(id, cat); }
  } catch (e) { groupsOk = false; log(`category lists incomplete, using the previous categories: ${e.message}`); }

  // owners, launch dates, object types
  let cat = null, satcatAt = prev?.d.satcat ?? '';
  if (RAW || !satcatAt || Date.now() - Date.parse(satcatAt) > SATCAT_AGE) {
    try {
      const rows = csv(await get('satcat', SATCAT));
      if (rows.length < 50000) throw new Error(`unexpected content (${rows.length} rows)`);
      cat = new Map(rows.map((r) => [Number(r.NORAD_CAT_ID), r]));
      satcatAt = generated.toISOString();
    } catch (e) { log(`satellite catalogue not refreshed, keeping older values: ${e.message}`); }
  }

  const owners = [], ownerIx = new Map();
  const owner = (code) => { if (!code) return -1; if (!ownerIx.has(code)) { ownerIx.set(code, owners.length); owners.push(code); } return ownerIx.get(code); };
  const d = {
    v: 1, generated: generated.toISOString(), satcat: satcatAt, source: 'CelesTrak', cats: CATS, owners,
    name: [], intl: [], id: [], cat: [], own: [], launch: [], rcs: [],
    epoch: [], mm: [], ecc: [], inc: [], raan: [], argp: [], ma: [], bstar: [],
  };
  // CelesTrak's operational status, one character per object; older files do not have it
  let status = '';
  const knowStatus = !!cat || !!prev?.d.status;
  const counts = Object.fromEntries(CATS.map((c) => [c, 0]));
  let last = 0, lastEpoch = 0, skipped = 0;
  for (const id of [...gps.keys()].sort((a, b) => a - b)) {
    const r = gps.get(id), s = cat?.get(id), pi = prev?.at.get(id);
    const nums = [epochUs(r.EPOCH), int(r.MEAN_MOTION, 1e8), int(r.ECCENTRICITY, 1e8), int(r.INCLINATION, 1e4), int(r.RA_OF_ASC_NODE, 1e4), int(r.ARG_OF_PERICENTER, 1e4), int(r.MEAN_ANOMALY, 1e4), Number(r.BSTAR)];
    if (!nums.every(Number.isFinite) || nums[1] <= 0 || !r.OBJECT_NAME || (s && s.DECAY_DATE)) { skipped++; continue; }
    const name = r.OBJECT_NAME.trim();
    const prevCat = pi === undefined ? '' : prev.d.cats[prev.d.cat[pi]];
    const type = s?.OBJECT_TYPE || (prevCat === 'debris' ? 'DEB' : prevCat === 'rocket' ? 'R/B' : prevCat ? 'PAY' : '');
    const g = group.get(id) ?? (!groupsOk && ['nav', 'science', 'earth'].includes(prevCat) ? prevCat : undefined);
    const c = type === 'DEB' || (!type && /\bDEB\b/.test(name)) ? 'debris'
      : type === 'R/B' || (!type && /R\/B/.test(name)) ? 'rocket'
      : station.has(id) && STATION.test(name) ? 'station'
      : !active.has(id) ? 'inactive'
      : /^STARLINK/.test(name) ? 'starlink'
      : CONSTELLATION.test(name) ? 'constellation'
      : g ?? 'active';
    counts[c]++;
    d.name.push(name); d.intl.push(r.OBJECT_ID || ''); d.id.push(id - last); last = id; d.cat.push(CATS.indexOf(c));
    if (cat || pi === undefined) {
      d.own.push(owner(s?.OWNER));
      d.launch.push(s?.LAUNCH_DATE ? Date.parse(s.LAUNCH_DATE) / 864e5 : null);
      d.rcs.push(s?.RCS ? int(s.RCS, 1e4) : 0);
    } else {
      d.own.push(prev.d.own[pi] < 0 ? -1 : owner(prev.d.owners[prev.d.own[pi]]));
      d.launch.push(prev.d.launch[pi]); d.rcs.push(prev.d.rcs[pi]);
    }
    status += (cat ? s?.OPS_STATUS_CODE : pi === undefined ? '' : prev.d.status?.[pi])?.[0] ?? '?';
    d.epoch.push(nums[0] - lastEpoch); lastEpoch = nums[0];
    ['mm', 'ecc', 'inc', 'raan', 'argp', 'ma', 'bstar'].forEach((k, i) => d[k].push(nums[i + 1]));
  }
  if (d.id.length < 15000) throw new Error(`only ${d.id.length} usable objects`);
  d.name = d.name.join('\n'); d.intl = d.intl.join('\n');
  if (knowStatus) d.status = status;
  // catalogued objects around the Earth that are not in this file: [CelesTrak has no elements, elements not in the lists above]
  if (cat) {
    d.missing = { pay: [0, 0], rocket: [0, 0], debris: [0, 0] };
    for (const [id, s] of cat) {
      if (s.DECAY_DATE || s.ORBIT_CENTER !== 'EA' || gps.has(id)) continue;
      d.missing[s.OBJECT_TYPE === 'DEB' ? 'debris' : s.OBJECT_TYPE === 'R/B' ? 'rocket' : 'pay'][s.DATA_STATUS_CODE ? 0 : 1]++;
    }
  } else if (prev?.d.missing) d.missing = prev.d.missing;

  const gz = gzipSync(JSON.stringify(d), { level: 9 });
  await atomic(FILE, gz);
  await atomic(join(OUT, 'status.json'), `${JSON.stringify({ generated: d.generated, satcat: d.satcat, objects: d.id.length, skipped, counts, missing: d.missing, bytes: gz.length }, null, 1)}\n`);
  log(`${d.id.length} objects, ${(gz.length / 1024).toFixed(0)} KB ->`, FILE);
}

/* ---------- stations and telescopes ---------- */

/** Catalogue numbers of the page /orbit/telescopes/ (lib/orbit/telescopes.ts). */
const SELECTED = [20580, 25544, 25867, 25989, 27540, 33053, 36395, 38358, 40930, 42758, 44874, 48274, 49954, 57800, 58694, 58753, 60089, 63182, 67395];
const DAY = 864e5, PATHS_AGE = 7 * DAY - 3600e3, HORIZONS = process.env.HORIZONS_SOURCE || 'https://ssd.jpl.nasa.gov/api/horizons.api', LL2 = process.env.LL2_SOURCE || 'https://ll.thespacedevs.com/2.3.0';
/** Horizons numbers. step in hours, back and ahead in days; from = first day with data when that is recent. */
const PATHS = {
  sun: { id: 10, step: 96, back: 192, ahead: 732 }, l1: { id: 31, step: 96, back: 192, ahead: 732 }, l2: { id: 32, step: 96, back: 192, ahead: 732 },
  webb: { id: -170, step: 96, back: 192, ahead: 732 }, roman: { id: -211, step: 96, back: 192, ahead: 732, from: '2026-09-02' }, euclid: { id: -680, step: 96, back: 192, ahead: 732 },
  soho: { id: -21, step: 96, back: 192, ahead: 732 }, aditya: { id: -156, step: 96, back: 192, ahead: 732 },
  tess: { id: -95, step: 8, back: 14, ahead: 366 },
  gaia: { id: -139479, step: 240, back: 370, ahead: 740 }, herschel: { id: -486, step: 240, back: 370, ahead: 740 }, planck: { id: -489, step: 240, back: 370, ahead: 740 },
  kepler: { id: -227, step: 240, back: 370, ahead: 740 }, spitzer: { id: -79, step: 240, back: 370, ahead: 740 },
};

/** Positions and velocities seen from the centre of the Earth, ecliptic and equinox J2000, geometric (no light time). */
async function path({ id, step, back, ahead, from }, now) {
  const h = 3600e3, grid = step * h, first = Math.ceil(Math.max(now - back * DAY, from ? Date.parse(from) : 0) / grid) * grid;
  let last = Math.floor((now + ahead * DAY) / grid) * grid;
  for (let attempt = 0; attempt < 2; attempt++) {
    const at = (ms) => `'${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')}'`;
    const q = { format: 'text', COMMAND: `'${id}'`, OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'VECTORS', CENTER: "'500@399'", START_TIME: at(first), STOP_TIME: at(last + 60e3), STEP_SIZE: `'${step} h'`,
      OUT_UNITS: 'KM-S', REF_PLANE: 'ECLIPTIC', REF_SYSTEM: 'ICRF', VEC_TABLE: '2', VEC_CORR: 'NONE', CSV_FORMAT: 'YES', TIME_TYPE: 'UT' };
    const r = await fetch(`${HORIZONS}?${new URLSearchParams(q)}`, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(120000) });
    if (r.status !== 200) throw new Error(`Horizons ${id}: HTTP ${r.status}`);
    const text = await r.text();
    await sleep(1500);
    // predictions of some missions are short: ask again up to the last day they cover
    const end = /No ephemeris for target .* after A\.D\. (\d{4})-([A-Z]{3})-(\d\d) (\d\d):(\d\d)/i.exec(text);
    if (end && !attempt) { last = Math.floor((Date.parse(`${end[3]} ${end[2]} ${end[1]} ${end[4]}:${end[5]} UTC`) - 120e3) / grid) * grid; continue; }
    const body = /\$\$SOE\s*([\s\S]*?)\s*\$\$EOE/.exec(text)?.[1];
    if (!body || !/Output units\s*: KM-S/.test(text) || !/Reference frame\s*: Ecliptic of J2000/.test(text)) throw new Error(`Horizons ${id}: ${text.slice(-300).trim().replace(/\s+/g, ' ')}`);
    const rows = body.split('\n').map((l) => l.split(',').slice(2, 8).map(Number));
    if (rows.length !== Math.round((last - first) / grid) + 1 || rows.some((x) => x.length !== 6 || !x.every(Number.isFinite))) throw new Error(`Horizons ${id}: unexpected table (${rows.length} rows)`);
    // whole kilometres and centimetres per second, each column as differences
    const col = (k, scale) => { let p = 0; return rows.map((x) => { const v = Math.round(x[k] * scale), d = v - p; p = v; return d; }); };
    return { t0: first, step: grid, p: [0, 1, 2].map((k) => col(k, 1)), v: [3, 4, 5].map((k) => col(k, 1e5)) };
  }
  throw new Error(`Horizons ${id}: no data`);
}

/** Crew and docked ships of the Space Station from Launch Library 2 (free, 15 requests an hour; this takes two). */
async function station() {
  const get = async (p) => {
    const r = await fetch(`${LL2}/${p}/?format=json`, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(60000) });
    if (r.status !== 200) throw new Error(`Launch Library ${p}: HTTP ${r.status}`);
    await sleep(1000);
    return r.json();
  };
  const s = await get('space_stations/4'), crew = new Map();
  for (const e of s.active_expeditions) for (const c of (await get(`expeditions/${Number(e.id)}`)).crew) crew.set(c.astronaut.id, [String(c.astronaut.name), String(c.astronaut.agency?.abbrev ?? '')]);
  const docked = s.docking_location.filter((l) => l.currently_docked).map((l) => [String(l.currently_docked.flight_vehicle_chaser.spacecraft.name), Date.parse(l.currently_docked.docking)]).sort((a, b) => a[1] - b[1]);
  // both lists are kept by hand over there: use them only when they agree with the station's own counters
  if (!crew.size || crew.size !== s.onboard_crew || docked.length !== s.docked_vehicles || docked.some((d) => !Number.isFinite(d[1]))) throw new Error(`Launch Library: ${crew.size} of ${s.onboard_crew} people, ${docked.length} of ${s.docked_vehicles} ships`);
  return { at: Date.now(), expedition: s.active_expeditions.map((e) => String(e.name).replace(/\D+/g, '')).join('/'), crew: [...crew.values()], docked };
}

async function telescopes() {
  const c = JSON.parse(gunzipSync(readFileSync(FILE)));
  let old = null;
  try { old = JSON.parse(gunzipSync(readFileSync(FILE2))); } catch { /* first run */ }
  let paths = old?.paths ?? {}, pathsAt = old?.pathsAt ?? '';
  if ((ONLY_TELESCOPES && FORCE) || !pathsAt || Date.now() - Date.parse(pathsAt) > PATHS_AGE || Object.keys(PATHS).some((k) => !paths[k])) {
    let bad = 0;
    const now = Date.now(), next = { ...paths };
    for (const [k, o] of Object.entries(PATHS)) {
      try { next[k] = await path(o, now); } catch (e) { bad++; log(e.message); if (bad > 2) break; }
    }
    // Sun and Lagrange points carry the drawing: without them keep the previous set
    if (next.sun && next.l1 && next.l2) { paths = next; if (!bad) pathsAt = new Date(now).toISOString(); }
  }
  let iss = old?.iss;      // the page hides it when it gets too old
  try { iss = await station(); } catch (e) { log(e.message); }
  const { status: _s, missing: _m, ...base } = c, gp = { ...base, name: [], intl: [], owners: [] };
  for (const k of ['id', 'cat', 'own', 'launch', 'rcs', 'epoch', 'mm', 'ecc', 'inc', 'raan', 'argp', 'ma', 'bstar']) gp[k] = [];
  const names = c.name.split('\n'), intl = c.intl.split('\n');
  let id = 0, epoch = 0, lastId = 0, lastEpoch = 0;
  c.id.forEach((d, i) => {
    id += d; epoch += c.epoch[i];
    if (!SELECTED.includes(id)) return;
    gp.name.push(names[i]); gp.intl.push(intl[i]); gp.id.push(id - lastId); lastId = id; gp.epoch.push(epoch - lastEpoch); lastEpoch = epoch; gp.own.push(-1);
    for (const k of ['cat', 'launch', 'rcs', 'mm', 'ecc', 'inc', 'raan', 'argp', 'ma', 'bstar']) gp[k].push(c[k][i]);
  });
  if (!gp.id.length) throw new Error('no station or telescope in the catalogue');
  gp.name = gp.name.join('\n'); gp.intl = gp.intl.join('\n');
  const gz = gzipSync(JSON.stringify({ v: 1, gp, pathsAt, paths, iss }), { level: 9 });
  await atomic(FILE2, gz);
  log(`${gp.id.length} stations and telescopes, ${Object.keys(paths).length} paths from ${pathsAt.slice(0, 10) || 'an incomplete download'}, ${(gz.length / 1024).toFixed(0)} KB ->`, FILE2);
}

async function run() {
  if (!ONLY_TELESCOPES) await main();
  try { await telescopes(); } catch (e) { log(`stations and telescopes not refreshed: ${e.message}`); if (ONLY_TELESCOPES) process.exit(1); }
}

run().catch((e) => { log(`failed, ${existsSync(FILE) ? 'the old file stays' : 'no file written'}: ${e.message}`); process.exit(1); });
