#!/usr/bin/env node
/**
 * Nerd Astro - orbit data downloader (self-contained, Node 20+, no packages).
 *
 *   node scripts/fetch-orbit-data.mjs <output-dir> [--force] [--raw <dir>]
 *
 * Downloads current orbital elements (GP data, OMM as CSV) from CelesTrak once and writes into <output-dir>:
 *   catalog.json.gz   everything the /orbit/ page needs, one compact file (about 1 MB)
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
const RAW = opt('--raw');
const OUT = args[0];
if (!OUT) { console.error('usage: fetch-orbit-data.mjs <output-dir> [--force] [--raw <dir>]'); process.exit(2); }

const HOST = process.env.ORBIT_SOURCE || 'https://celestrak.org';
const AGENT = 'orbit-data-mirror/1.0';
const MIN_AGE = 2 * 3600e3;       // CelesTrak publishes new elements every 2 hours
const SATCAT_AGE = 23 * 3600e3;
const FILE = join(OUT, 'catalog.json.gz');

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
    d.epoch.push(nums[0] - lastEpoch); lastEpoch = nums[0];
    ['mm', 'ecc', 'inc', 'raan', 'argp', 'ma', 'bstar'].forEach((k, i) => d[k].push(nums[i + 1]));
  }
  if (d.id.length < 15000) throw new Error(`only ${d.id.length} usable objects`);
  d.name = d.name.join('\n'); d.intl = d.intl.join('\n');

  const gz = gzipSync(JSON.stringify(d), { level: 9 });
  await atomic(FILE, gz);
  await atomic(join(OUT, 'status.json'), `${JSON.stringify({ generated: d.generated, satcat: d.satcat, objects: d.id.length, skipped, counts, bytes: gz.length }, null, 1)}\n`);
  log(`${d.id.length} objects, ${(gz.length / 1024).toFixed(0)} KB ->`, FILE);
}

main().catch((e) => { log(`failed, ${existsSync(FILE) ? 'the old file stays' : 'no file written'}: ${e.message}`); process.exit(1); });
