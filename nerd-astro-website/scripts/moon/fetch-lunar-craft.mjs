#!/usr/bin/env node
// Spacecraft orbiting the Moon now: state vectors from JPL Horizons -> public/moon/craft-v1.json (read by lib/moon/craft.ts).
// Moon centre, ICRF axes (Earth mean equator J2000), one row every `step` minutes from 2 days before the run up to 45 days on,
// or to the end of the trajectory JPL holds. Run again before the window ends:   node scripts/moon/fetch-lunar-craft.mjs
// Horizons (https://ssd.jpl.nasa.gov/horizons/) is a free public service of NASA/JPL; requests go one at a time.
import { writeFileSync } from 'node:fs';

const CRAFT = [
  // id, Horizons code, minutes between rows (shorter for low orbits: the browser follows two-body motion only between rows)
  ['lro', -85, 30], ['danuri', -155, 30], ['chandrayaan-2', -152, 30], ['artemis-p1', -192, 120], ['artemis-p2', -193, 120],
];
const DAY = 864e5, TDB_UTC = 69.184e3;            // TDB - UTC in ms since 2017 (32.184 s + 37 leap seconds; the 1.7 ms wobble is ignored)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const iso = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');

async function vectors(code, from, to, step) {
  const q = new URLSearchParams({
    format: 'text', COMMAND: `'${code}'`, EPHEM_TYPE: "'VECTORS'", CENTER: "'500@301'", REF_PLANE: "'FRAME'", REF_SYSTEM: "'ICRF'", OUT_UNITS: "'KM-S'", VEC_TABLE: "'2'", VEC_CORR: "'NONE'",
    CSV_FORMAT: "'YES'", OBJ_DATA: "'NO'", TIME_TYPE: "'TDB'", START_TIME: `'${iso(from + TDB_UTC)}'`, STOP_TIME: `'${iso(to + TDB_UTC)}'`, STEP_SIZE: `'${step} min'`,
  });
  const r = await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`, { signal: AbortSignal.timeout(120e3) }), t = await r.text();
  await sleep(1500);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const a = t.indexOf('$$SOE'), b = t.indexOf('$$EOE');
  if (a < 0) {
    const end = /No ephemeris for target .* after A\.D\. (\d{4})-([A-Z]{3})-(\d\d) (\d\d:\d\d)/.exec(t);
    if (end) return { end: Date.parse(`${end[3]} ${end[2]} ${end[1]} ${end[4]} UTC`) - TDB_UTC };
    throw new Error(t.slice(-500));
  }
  const source = /Target body name: (.*?)\s*\{source: ([^}]+)\}/.exec(t);
  return { name: source?.[1].trim(), source: source?.[2].trim(), rows: t.slice(a + 5, b).trim().split('\n').map((l) => l.split(',').map((c) => c.trim())) };
}

const now = Math.floor(Date.now() / 36e5) * 36e5, from = now - 2 * DAY, out = [];
for (const [id, code, step] of CRAFT) {
  let to = now + 45 * DAY, r = await vectors(code, from, to, step);
  if (r.end) { if (r.end < now) { console.log(`${id}: no trajectory after ${iso(r.end)}, left out`); continue; } to = Math.floor((r.end - 6e4) / (step * 6e4)) * step * 6e4; r = await vectors(code, from, to, step); }
  if (!r.rows) throw new Error(`${id}: no rows`);
  const t0 = Math.round(((+r.rows[0][0] - 2440587.5) * DAY - TDB_UTC) / 1e3) * 1e3;
  // metres and millimetres per second as whole numbers
  out.push({ id, code, name: r.name, spk: r.source, t0, step, rows: r.rows.map((c) => [...c.slice(2, 5).map((x) => Math.round(+x * 1e3)), ...c.slice(5, 8).map((x) => Math.round(+x * 1e6))]) });
  console.log(`${id}: ${r.rows.length} rows, ${iso(t0)} to ${iso(t0 + (r.rows.length - 1) * step * 6e4)} UTC (${r.source})`);
}
writeFileSync(new URL('../../public/moon/craft-v1.json', import.meta.url), JSON.stringify({ v: 1, made: new Date().toISOString().slice(0, 10), frame: 'ICRF, Moon centre, m and mm/s', source: 'JPL Horizons', craft: out }));
