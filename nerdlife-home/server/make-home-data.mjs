// Data of the home page of nerdlife.pl. Run after fetch-orbit-data.mjs, every 6 hours:
//   node make-home-data.mjs <folder with catalog.json.gz>
// Writes next to it:
//   home.json   next launches, next passes of asteroids, people on the station, number of tracked objects (a few KB)
//   dots.bin    orbits of all objects at one moment, 14 bytes each (a third of the size of catalog.json.gz)
// One request to Launch Library 2 (free, 15 an hour). A part that cannot be read keeps its previous value with its own date.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const DIR = process.argv[2];
if (!DIR) { console.error('usage: node make-home-data.mjs <folder>'); process.exit(1); }
const LL2 = process.env.LL2_SOURCE || 'https://ll.thespacedevs.com/2.3.0', AU = 149597870.7, DAY = 864e5;
const CATS = ['station', 'starlink', 'constellation', 'nav', 'earth', 'science', 'active', 'inactive', 'rocket', 'debris'];
const gz = (f) => { const b = readFileSync(join(DIR, f)); return JSON.parse(b[0] === 0x1f ? gunzipSync(b) : b); };
const put = (f, b) => { writeFileSync(join(DIR, `${f}.tmp`), b); renameSync(join(DIR, `${f}.tmp`), join(DIR, f)); };
const text = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);

export async function launches() {
  const r = await fetch(`${LL2}/launches/upcoming/?limit=20&mode=detailed&format=json`, { headers: { 'User-Agent': 'launch-archive-script/1.0' }, signal: AbortSignal.timeout(60000) });
  if (r.status !== 200) throw new Error(`Launch Library: HTTP ${r.status}`);
  const list = (await r.json()).results.map((l) => {
    const c = l.rocket?.configuration ?? {}, [rocket, mission] = text(l.name).split(' | ');
    return { name: mission ?? rocket, rocket: text(c.full_name || c.name || rocket), h: Number(c.length) || 0, d: Number(c.diameter) || 0, t: Date.parse(l.net), prec: text(l.net_precision?.name).toLowerCase(), ok: Number(l.status?.id) === 1 ? 1 : 0, place: text(l.pad?.location?.name) };
  }).filter((l) => l.rocket && Number.isFinite(l.t));
  if (!list.length) throw new Error('Launch Library: empty list');
  return { at: Date.now(), list };
}
export const near = (d, now) => ({
  at: Date.parse(d.at?.near ?? d.made),
  list: d.near.list.map((x) => [text(x.name), Math.round((Date.UTC(1950, 0, 1) + x.t * DAY) / 6e4) * 6e4, Math.round(x.d * AU / 1000) * 1000, x.v, x.h]).filter((x) => x[1] > now - 2 * DAY && x[1] < now + 45 * DAY),
});
export function dots(c, t0) {
  const n = c.id.length, b = Buffer.alloc(16 + 14 * n), k = Math.PI / 180, J2 = 1.08262668e-3, MU = 398600.8, RE = 6378.135;
  b.write('NLD1', 0, 'latin1'); b.writeUInt32LE(n, 4); b.writeDoubleLE(t0, 8);
  const turn = (deg) => Math.floor((((deg % 360) + 360) % 360) / 360 * 65536) & 65535;
  let epoch = 0;
  for (let i = 0; i < n; i++) {
    epoch += c.epoch[i];
    const days = (t0 - Date.UTC(2000, 0, 1) - epoch / 1000) / DAY, mm = c.mm[i] / 1e8, e = c.ecc[i] / 1e8, inc = c.inc[i] / 1e4;
    const w = mm * 2 * Math.PI / 86400, a = Math.cbrt(MU / (w * w)), p = a * (1 - e * e), q = 1.5 * J2 * (RE / p) ** 2 * mm * 360, ci = Math.cos(inc * k);
    const col = (at, size, v) => (size === 1 ? b.writeUInt8(v, 16 + at * n + i) : b.writeUInt16LE(v, 16 + at * n + i * 2));
    col(0, 2, Math.round(inc / 180 * 65535)); col(2, 2, turn(c.raan[i] / 1e4 - q * ci * days)); col(4, 2, turn(c.argp[i] / 1e4 + q * (2 - 2.5 * (1 - ci * ci)) * days));
    col(6, 2, turn(c.ma[i] / 1e4 + mm * 360 * days)); col(8, 2, Math.round(e * 65535));
    const m = Math.min(16777215, Math.round(mm * 1e6)); col(10, 2, m & 65535); col(12, 1, m >> 16); col(13, 1, Math.max(0, CATS.indexOf(c.cats[c.cat[i]])));
  }
  return b;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  let old = {}, bad = 0;
  try { old = JSON.parse(readFileSync(join(DIR, 'home.json'), 'utf8')); } catch { /* first run */ }
  const out = { v: 1, made: Date.now(), launches: old.launches ?? null, near: old.near ?? null, sats: old.sats ?? null, iss: old.iss ?? null };
  const part = async (name, f) => { try { out[name] = await f(); } catch (e) { bad++; console.error(`${name}: ${e.message}`); } };
  await part('launches', launches);
  await part('near', () => near(gz('smallbodies.json.gz'), Date.now()));
  await part('iss', () => { const s = gz('telescopes.json.gz').iss; return s?.crew?.length ? { at: s.at, crew: s.crew.length } : null; });
  await part('sats', () => { const c = gz('catalog.json.gz'), b = dots(c, Date.now()); if (b.length < 14000) throw new Error('catalogue too small'); put('dots.bin', b); const counts = Array(CATS.length).fill(0); c.cat.forEach((x) => counts[CATS.indexOf(c.cats[x])]++); return { at: Date.parse(c.generated), n: c.id.length, counts }; });
  put('home.json', JSON.stringify(out));
  console.log(`home.json written, ${bad} parts kept from before`);
  if (bad) process.exitCode = 1;
}
