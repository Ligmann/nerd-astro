#!/usr/bin/env node
/**
 * Nerd Astro - daily news about asteroids, comets and fireballs (self-contained, Node 20+, no packages).
 *
 *   node scripts/fetch-smallbodies-live.mjs <output-dir> [--force]
 *
 * Writes <output-dir>/smallbodies.json.gz (about 50 KB), read by the pages /solar-system/small-bodies/ and /solar-system/meteors/:
 *   near     asteroids and comets passing the Earth within 0.05 au: the last 30 days and the next 365, with their orbits (NASA/JPL CNEOS, SBDB)
 *   passes   positions of those coming nearer than the Moon, for the close-up (NASA/JPL Horizons, at most 8)
 *   risk     the Sentry list: objects with the highest Palermo value and all with a Torino value above 0
 *   comets   comets within a year after or two years before their closest point to the Sun
 *   fireballs  all reported by US government sensors since 1988
 * Run it once a day. It is separate from fetch-orbit-data.mjs and never touches the files of that script. Rules it keeps (https://ssd-api.jpl.nasa.gov):
 * - one request at a time with a pause, about 20 small requests per run; after two failures the rest of the run is skipped
 * - exits without any request when the existing file is less than 12 hours old (--force skips this)
 * - every part has its own date; a part that could not be refreshed keeps its old data and date, the exit code is then 1
 * The file is replaced atomically (write, then rename).
 */
import { readFileSync } from 'node:fs';
import { mkdir, open, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const args = process.argv.slice(2), FORCE = args.includes('--force'), OUT = args.find((a) => !a.startsWith('--'));
if (!OUT) { console.error('usage: fetch-smallbodies-live.mjs <output-dir> [--force]'); process.exit(2); }
const FILE = join(OUT, 'smallbodies.json.gz'), MIN_AGE = 12 * 3600e3, API = process.env.SSD_SOURCE || 'https://ssd-api.jpl.nasa.gov', HORIZONS = process.env.HORIZONS_SOURCE || 'https://ssd.jpl.nasa.gov/api/horizons.api';
const JD0 = 2433282.5, NOW = Date.now(), log = (...a) => console.log(new Date().toISOString(), ...a), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (x) => (x === null || x === undefined || x === '' ? null : Number(x)), fix = (x, d) => (x === null ? null : Number(x.toFixed(d))), sig = (x, n) => (x === null ? null : Number(x.toPrecision(n)));

let failures = 0;
async function get(url) {
  if (failures > 1) throw new Error('skipped after two failures');
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'orbit-data-mirror/1.0' }, signal: AbortSignal.timeout(120000) });
    const t = await r.text(); await sleep(1500);
    if (r.status !== 200) throw new Error(`HTTP ${r.status} ${t.slice(0, 120).replace(/\s+/g, ' ')}`);
    return t;
  } catch (e) { failures++; throw e; }
}
/** Rows as objects. */
async function api(name, q, min) {
  const d = JSON.parse(await get(`${API}/${name}.api?${new URLSearchParams(q)}`));
  const rows = d.data && d.fields ? d.data.map((r) => Object.fromEntries(d.fields.map((f, i) => [f, r[i]]))) : d.data ?? [];
  if (rows.length < min) throw new Error(`${name}: only ${rows.length} rows`);
  return rows;
}
const ELEMENTS = 'pdes,full_name,epoch,q,e,i,om,w,tp,class,pha,condition_code,first_obs';
/** q au, e, i, node, argument (degrees), closest point to the Sun (day since 1950) */
const orbit = (r) => [fix(num(r.q), 6), fix(num(r.e), 6), fix(num(r.i), 4), fix(num(r.om), 4), fix(num(r.w), 4), fix(num(r.tp) - JD0, 3)];

async function near() {
  const rows = await api('cad', { 'date-min': new Date(NOW - 30 * 864e5).toISOString().slice(0, 10), 'date-max': new Date(NOW + 365 * 864e5).toISOString().slice(0, 10), 'dist-max': '0.05', fullname: 'true', diameter: 'true' }, 20);
  const list = rows.map((r) => ({ des: r.des, name: r.fullname.trim().replace(/^\((.*)\)$/, '$1'), t: fix(num(r.jd) - JD0, 5), d: sig(num(r.dist), 6), lo: sig(num(r.dist_min), 5), hi: sig(num(r.dist_max), 5), v: fix(num(r.v_rel), 2), dt: r.t_sigma_f.trim(), h: num(r.h), ...(r.diameter ? { km: num(r.diameter), kms: num(r.diameter_sigma) } : {}) }));
  const orbits = {}, names = [...new Set(list.map((x) => x.des))];
  // an orbit for each of them, 40 objects per question; a list without some of the orbits is still a good list
  try { for (let i = 0; i < names.length; i += 40) for (const r of await api('sbdb_query', { fields: ELEMENTS, 'full-prec': 'true', 'sb-cdata': JSON.stringify({ OR: names.slice(i, i + 40).map((d) => `pdes|RE|^${d.replace(/[^A-Za-z0-9-]/g, '.')}$`) }) }, 0)) orbits[r.pdes] = [...orbit(r), r.class, r.pha === 'Y' ? 1 : 0, num(r.condition_code)]; } catch (e) { log(`orbits: ${e.message}`); for (const d of names) orbits[d] ??= old?.near?.orbits?.[d]; }
  return { list, orbits };
}
async function passes(list) {
  const LD = 384400 / 149597870.7, out = [], hours = [72, 48, 36, 28, 21, 16, 12, 9, 7, 5.5, 4, 3, 2.2, 1.5, 1, 0.5, 0.25];
  for (const x of list.filter((c) => c.d < LD && c.t + JD0 > NOW / 864e5 + 2440587.5 - 3).slice(0, 8)) {
    const ts = [...hours.map((h) => -h), 0, ...[...hours].reverse()].map((h) => x.t + JD0 + h / 24);
    const q = { format: 'text', COMMAND: /^\d+$/.test(x.des) ? `'${x.des};'` : `'DES=${x.des};'`, OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", EPHEM_TYPE: "'VECTORS'", CENTER: "'500@399'", OUT_UNITS: "'KM-S'", REF_PLANE: "'ECLIPTIC'", REF_SYSTEM: "'ICRF'", VEC_TABLE: "'2'", VEC_CORR: "'NONE'", CSV_FORMAT: "'YES'", TIME_TYPE: "'TDB'", TLIST: ts.map((t) => `'${t.toFixed(6)}'`).join(' '), TLIST_TYPE: "'JD'" };
    const body = /\$\$SOE\s*([\s\S]*?)\s*\$\$EOE/.exec(await get(`${HORIZONS}?${new URLSearchParams(q)}`))?.[1];
    const rows = body?.split('\n').map((l) => l.split(',')).map((c) => [fix((Number(c[0]) - JD0) * 1440, 2), ...c.slice(2, 5).map((v) => fix(Number(v), 1)), ...c.slice(5, 8).map((v) => fix(Number(v), 6))]);
    if (!rows || rows.length !== ts.length || !rows.flat().every(Number.isFinite)) { log(`no path for ${x.des}`); continue; }
    out.push({ des: x.des, rows });
  }
  return out;
}
async function risk() {
  const rows = await api('sentry', {}, 100), v = (r) => num(r.ps_cum) ?? -99;
  const line = (r) => ({ des: r.des, name: r.fullname.trim().replace(/^\((.*)\)$/, '$1'), years: r.range, n: num(r.n_imp), ip: num(r.ip), ps: num(r.ps_cum), ts: num(r.ts_max), km: num(r.diameter), h: num(r.h), last: r.last_obs });
  const top = [...rows].sort((a, b) => v(b) - v(a)).slice(0, 25), more = rows.filter((r) => num(r.ts_max) > 0 && !top.includes(r));
  return { count: rows.length, torino: rows.filter((r) => num(r.ts_max) > 0).length, list: [...top, ...more].map(line) };
}
async function comets() {
  const at = NOW / 864e5 + 2440587.5, rows = await api('sbdb_query', { fields: `${ELEMENTS},M1,K1`, 'full-prec': 'true', 'sb-kind': 'c', 'sb-cdata': JSON.stringify({ AND: [`tp|GT|${(at - 365).toFixed(1)}`, `tp|LT|${(at + 730).toFixed(1)}`] }) }, 20);
  return rows.filter((r) => !/-[A-Z]{1,2}$/.test(r.pdes)).map((r) => ({ des: r.pdes, name: r.full_name.trim(), el: orbit(r), cls: r.class, m: num(r.M1), k: num(r.K1), first: r.first_obs, u: num(r.condition_code) }));
}
async function fireballs() {
  const rows = await api('fireball', {}, 500);
  return rows.map((r) => [r.date.slice(0, 19), num(r.energy), num(r['impact-e']), r.lat === null ? null : num(r.lat) * (r['lat-dir'] === 'S' ? -1 : 1), r.lon === null ? null : num(r.lon) * (r['lon-dir'] === 'W' ? -1 : 1), num(r.alt), num(r.vel)]);
}

let old = null; try { old = JSON.parse(gunzipSync(readFileSync(FILE))); } catch { /* first run */ }
if (old && !FORCE && NOW - Date.parse(old.made) < MIN_AGE) { log('the existing file is less than 12 hours old, nothing to do'); process.exit(0); }
const d = { v: 1, made: new Date(NOW).toISOString(), at: { ...old?.at } }, bad = [];
for (const [k, f] of Object.entries({ near, risk, comets, fireballs, passes: () => passes(d.near.list) })) {
  try { d[k] = await f(); d.at[k] = new Date().toISOString(); } catch (e) { bad.push(k); log(`${k} not refreshed: ${e.message}`); d[k] = old?.[k]; }
}
if (bad.length === 5 || !d.near || !d.fireballs || !d.risk || !d.comets) { log('failed, the old file stays'); process.exit(1); }
d.passes ??= [];
const gz = gzipSync(JSON.stringify(d), { level: 9 }), tmp = `${FILE}.${process.pid}.tmp`;
await mkdir(OUT, { recursive: true });
try { const h = await open(tmp, 'w', 0o644); try { await h.writeFile(gz); await h.sync(); } finally { await h.close(); } await rename(tmp, FILE); } catch (e) { await rm(tmp, { force: true }); throw e; }
log(`${d.near.list.length} passes of the Earth (${d.passes.length} inside the orbit of the Moon), ${d.risk.count} on the Sentry list, ${d.comets.length} comets, ${d.fireballs.length} fireballs, ${(gz.length / 1024).toFixed(0)} KB ->`, FILE);
if (bad.length) process.exit(1);
