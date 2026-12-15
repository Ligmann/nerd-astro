#!/usr/bin/env node
/**
 * Nerd Astro - next rocket launches for the /launches/ pages (self-contained, Node 20+, no packages).
 *
 *   node scripts/fetch-launches-live.mjs <output-dir> [--force]
 *
 * Visitors never contact Launch Library 2 (The Space Devs): its free API allows 15 requests per hour per address, and it would
 * see the address of every visitor. This script asks it on the server and writes into <output-dir>:
 *   launches-live.json        the next launches (from two days ago on, 40 of them) and the launches of the last 45 days,
 *                             as Launch Library 2 records cut down to the fields the page reads (about 100-250 KB, gzip 30-60 KB)
 *   launches-live.state.json  when the last request failed, so that a failing API is not asked again at once (not for the site)
 *
 * Run it every 5 minutes. It decides itself whether to ask (at most 7 requests per hour, usually 5):
 * - the next launches when they are older than 14 minutes, or older than 9 minutes from an hour before a launch to 45 minutes after it
 * - the last 45 days when they are older than 55 minutes (they fill the time between the build of the site and now)
 * - after a failure nothing for 15 minutes, or as long as the API asks (Retry-After, at most an hour)
 * --force asks for both parts now.
 * The file is replaced atomically (write, then rename) and only after it has been checked. On any failure the old file stays and the
 * exit code is 1; a part that could not be fetched keeps its previous value and date.
 *
 * The page turns each record into a launch with fromApi() from lib/launches/data.mjs. KEEP below lists the fields that function reads:
 * when it starts to read a new one, add it here as well.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, open, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); if (i < 0) return false; args.splice(i, 1); return true; };
const FORCE = flag('--force');
const OUT = args[0];
if (!OUT) { console.error('usage: fetch-launches-live.mjs <output-dir> [--force]'); process.exit(2); }

const LL2 = process.env.LL2_SOURCE || 'https://ll.thespacedevs.com/2.3.0';
const AGENT = 'launch-archive-script/1.0';
const MIN = 60e3, DAY = 864e5;
const FILE = join(OUT, 'launches-live.json'), STATE = join(OUT, 'launches-live.state.json');
const MAX_BYTES = 3e6;

const log = (m) => console.log(`${new Date().toISOString().slice(0, 19)}Z ${m}`);
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + ':00Z';
const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };

/** Fields of a "detailed" record that fromApi() reads. true: the value itself; an object: those fields of it (of every item of a list). */
const URLS = { url: true, priority: true, type: { name: true }, language: { code: true }, publisher: true, live: true };
const KEEP = {
  id: true, name: true, net: true, net_precision: { id: true }, status: { id: true }, webcast_live: true, failreason: true,
  vid_urls: URLS, info_urls: { url: true, priority: true },
  mission: { name: true, type: true, description: true, orbit: { name: true }, vid_urls: URLS, info_urls: { url: true, priority: true } },
  launch_service_provider: { id: true, name: true, abbrev: true, type: { name: true }, country: { alpha_2_code: true } },
  rocket: {
    configuration: { id: true, full_name: true, name: true, families: { name: true }, manufacturer: { name: true }, length: true, diameter: true, max_stage: true, leo_capacity: true, reusable: true },
    spacecraft_stage: { spacecraft: { name: true }, launch_crew: { astronaut: { name: true } } },
    payloads: { amount: true, payload: { name: true, manufacturer: { name: true } } },
    launcher_stage: { reused: true },
  },
  pad: { id: true, name: true, location: { name: true }, country: { alpha_2_code: true } },
  program: { name: true },
};
function cut(v, keep) {
  if (keep === true || v == null) return v ?? null;
  if (Array.isArray(v)) return v.map((x) => cut(x, keep));
  if (typeof v !== 'object') return null;
  const o = {};
  for (const k of Object.keys(keep)) if (v[k] !== undefined) o[k] = cut(v[k], keep[k]);
  return o;
}

class Http extends Error { constructor(status, wait) { super(`HTTP ${status}`); this.wait = wait; } }

async function ask(q) {
  const r = await fetch(`${LL2}/launches/?${new URLSearchParams({ mode: 'detailed', format: 'json', ...q })}`, { headers: { 'User-Agent': AGENT, accept: 'application/json' }, signal: AbortSignal.timeout(90000) });
  if (r.status !== 200) throw new Http(r.status, r.status === 429 ? Number(r.headers.get('retry-after')) || 900 : 900);
  const d = await r.json();
  if (!Array.isArray(d?.results) || !Number.isFinite(d.count)) throw new Error('answer without a list');
  return { at: Date.now(), total: d.count, list: d.results.map((x) => cut(x, KEEP)) };
}

/** A part is usable when every record has an id and a time; the page needs nothing else to show it. */
function check(part, name, min) {
  if (!part || !Number.isFinite(part.at) || !Number.isFinite(part.total) || !Array.isArray(part.list)) throw new Error(`${name}: no list`);
  if (part.list.length < min || part.list.length > 100) throw new Error(`${name}: ${part.list.length} records`);
  for (const r of part.list) if (typeof r?.id !== 'string' || r.id.length < 8 || !Number.isFinite(Date.parse(r.net)) || typeof r.name !== 'string') throw new Error(`${name}: a broken record`);
}

async function atomic(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    const h = await open(tmp, 'w', 0o644);
    try { await h.writeFile(data); await h.sync(); } finally { await h.close(); }
    await rename(tmp, file);
  } catch (e) { await rm(tmp, { force: true }); throw e; }
}

await mkdir(OUT, { recursive: true });
const now = Date.now();
const old = readJson(FILE)?.v === 1 ? readJson(FILE) : null;
const state = readJson(STATE) ?? {};
if (!FORCE && state.retryAt > now) { log(`waiting after a failure until ${new Date(state.retryAt).toISOString()}`); process.exit(0); }

const out = { v: 1, made: old?.made ?? 0, source: 'Launch Library 2, The Space Devs (thespacedevs.com)', next: old?.next ?? null, recent: old?.recent ?? null };
const age = (p) => (p?.at ? now - p.at : Infinity);
const busy = (old?.next?.list ?? []).some((r) => { const t = Date.parse(r.net); return r.webcast_live || (t > now - 60 * MIN && t < now + 45 * MIN); });
const wantNext = FORCE || age(out.next) > (busy ? 9 : 14) * MIN;
const wantRecent = FORCE || age(out.recent) > 55 * MIN;
if (!wantNext && !wantRecent) { log('up to date, nothing asked'); process.exit(0); }

let failed = null;
try {
  if (wantNext) {
    const p = await ask({ ordering: 'net', net__gte: iso(now - 2 * DAY), limit: '40' });
    check(p, 'next', 1);
    out.next = p;
  }
  if (wantRecent) {
    const since = now - 45 * DAY;
    const p = { ...await ask({ ordering: '-net', net__gte: iso(since), net__lt: iso(now), limit: '100' }), since };
    check(p, 'recent', 0);
    out.recent = p;
  }
} catch (e) { failed = e; }

let rc = 0;
if (failed) {
  rc = 1;
  const wait = Math.min(failed.wait ?? 900, 3600);
  log(`${failed.message}${failed.cause ? ` (${failed.cause.code ?? failed.cause.message})` : ''}; next try in ${Math.round(wait / 60)} min, the old data stays`);
  await atomic(STATE, `${JSON.stringify({ failedAt: new Date(now).toISOString(), error: failed.message, retryAt: now + wait * 1000 })}\n`);
} else if (existsSync(STATE)) await rm(STATE, { force: true });

if (!out.next) { log('no list of next launches yet, nothing written'); process.exit(1); }
if (out.next !== (old?.next ?? null) || out.recent !== (old?.recent ?? null)) {
  out.made = now;
  const s = JSON.stringify(out);
  check(out.next, 'next', 1);
  if (out.recent) check(out.recent, 'recent', 0);
  if (s.length > MAX_BYTES) { log(`file too big (${s.length} B), the old one stays`); process.exit(1); }
  await atomic(FILE, `${s}\n`);
  log(`launches-live.json: ${out.next.list.length} next, ${out.recent?.list.length ?? 0} recent, ${(s.length / 1024).toFixed(0)} KB${busy ? ' (launch time)' : ''}`);
}
process.exit(rc);
