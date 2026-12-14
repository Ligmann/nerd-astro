#!/usr/bin/env node
// Nerd Astro, Moon section: compares lib/moon/astro.ts with JPL Horizons, the US Naval Observatory and the NASA eclipse catalogue (network, a few minutes).
//   node scripts/moon/check.mjs        (Node 22.18+ reads TypeScript directly)
import * as A from '../../lib/moon/astro.ts';

const stat = (name, v, unit) => { const a = v.map(Math.abs).sort((x, y) => x - y); console.log(`  ${name.padEnd(34)} typical ${a[a.length >> 1].toFixed(4)}  largest ${a.at(-1).toFixed(4)} ${unit}   (${a.length})`); };
const wrap = (d) => ((d + 540) % 360 + 360) % 360 - 180;
const get = async (u) => { for (let i = 0; ; i++) { try { const r = await fetch(u); if (r.ok) return r; throw new Error(r.status); } catch (e) { if (i > 4) throw e; await new Promise((r) => setTimeout(r, 4000 * (i + 1))); } } };

const PLACES = { geocentre: null, Warsaw: { lat: 52.23, lon: 21.01 }, Sydney: { lat: -33.87, lon: 151.21 } };
for (const [name, site] of Object.entries(PLACES)) {
  const times = Array.from({ length: 60 }, (_, i) => Date.UTC(1960, 0, 5) + Math.round(i * 568.37 * 1440) * 60e3);   // 1960 to 2053
  const rows = [];
  for (let i = 0; i < times.length; i += 30) {
    const q = new URLSearchParams({ format: 'text', COMMAND: "'301'", OBJ_DATA: 'NO', EPHEM_TYPE: 'OBSERVER', CENTER: site ? "'coord@399'" : "'500@399'", ...(site ? { COORD_TYPE: 'GEODETIC', SITE_COORD: `'${site.lon},${site.lat},0'` } : {}),
      TLIST: times.slice(i, i + 30).map((t) => `'${(t / 86400e3 + 2440587.5).toFixed(6)}'`).join(' '), QUANTITIES: "'4,10,13,14,15,17,20'", CSV_FORMAT: 'YES', ANG_FORMAT: 'DEG', APPARENT: 'REFRACTED', RANGE_UNITS: 'KM', EXTRA_PREC: 'YES' });
    const t = await (await get(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`)).text();
    const head = t.split('\n').find((l) => l.includes('Date__(UT)'));
    if (!head) { console.log(t.slice(0, 900)); process.exit(1); }
    const cols = head.split(',').map((s) => s.trim());
    for (const l of t.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n')) { const v = l.split(','); rows.push(Object.fromEntries(cols.map((c, k) => [c, parseFloat(v[k])]))); }
  }
  const mine = times.map((t) => A.moonAt(t, site)), key = (re) => Object.keys(rows[0]).find((k) => re.test(k));
  const cmp = (re, f, ang) => rows.map((r, i) => { const d = f(mine[i]) - r[key(re)]; return ang ? wrap(d) : d; });
  console.log(`JPL Horizons, ${name}, 60 moments 1960 to 2053`);
  stat('distance', cmp(/^delta/, (m) => m.kmTopo ?? m.km), 'km');
  stat('lit fraction', cmp(/^Illu%/, (m) => m.fraction * 100), '%');
  stat('diameter', cmp(/^Ang-diam/, (m) => m.diameter * 3600), 'arcsec');
  stat('libration in longitude', cmp(/^ObsSub-LON/, (m) => m.lib.lon, 1), 'deg');
  stat('libration in latitude', cmp(/^ObsSub-LAT/, (m) => m.lib.lat), 'deg');
  stat('Sun overhead, longitude', cmp(/^SunSub-LON/, (m) => m.sun.lon, 1), 'deg');
  stat('Sun overhead, latitude', cmp(/^SunSub-LAT/, (m) => m.sun.lat), 'deg');
  stat('axis angle', cmp(/^NP\.ang/, (m) => m.axis, 1), 'deg');
  if (site) {
    const up = rows.map((r, i) => [r, mine[i]]).filter(([r]) => r[key(/^Elev/)] > 1);
    stat('height, Moon up', up.map(([r, m]) => m.alt - r[key(/^Elev/)]), 'deg');
    stat('azimuth, Moon up', up.map(([r, m]) => wrap(m.az - r[key(/^Azim/)]) * Math.cos(m.alt * A.RAD)), 'deg');
  }
}

{ // phases
  const d = [];
  for (const y of [1980, 2000, 2025, 2026, 2027, 2040]) {
    const j = await (await get(`https://aa.usno.navy.mil/api/moon/phases/year?year=${y}`)).json(), q = A.quarters(Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1));
    const N = ['New Moon', 'First Quarter', 'Full Moon', 'Last Quarter'];
    for (const p of j.phasedata) { const [h, m] = p.time.split(':').map(Number), t = Date.UTC(p.year, p.month - 1, p.day, h, m), x = q.filter((z) => N[z.q] === p.phase).reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)); d.push((x.t - t) / 60e3); }
  }
  console.log('US Naval Observatory (published to whole minutes)'); stat('phases', d, 'min');
}
{ // rise and set
  const d = [];
  let miss = 0;
  for (const [site, tz] of [[PLACES.Warsaw, 1], [PLACES.Sydney, 10], [{ lat: 64.1, lon: -21.9 }, 0]]) for (let i = 0; i < 14; i++) {
    const day = Date.UTC(2026, 0, 9 + i * 25), iso = new Date(day).toISOString().slice(0, 10);
    const j = await (await get(`https://aa.usno.navy.mil/api/rstt/oneday?date=${iso}&coords=${site.lat},${site.lon}&tz=${tz}`)).json();
    const r = A.riseSet(site, day - tz * 36e5, day - tz * 36e5 + A.DAY), at = (ph) => { const x = (j.properties.data.moondata ?? []).find((z) => z.phen === ph); if (!x) return null; const [h, m] = x.time.split(':').map(Number); return day + ((h - tz) * 60 + m) * 60e3; };
    for (const [a, b] of [[r.rise, at('Rise')], [r.set, at('Set')]]) if (a && b) d.push((a - b) / 60e3); else if (a || b) miss++;
  }
  stat('rise and set', d, 'min'); console.log(`  one side has an event and the other not (midnight, horizon): ${miss}`);
}
{ // eclipses
  const t = await (await get('https://eclipse.gsfc.nasa.gov/LEcat5/LE2001-2100.html')).text(), M = 'JanFebMarAprMayJunJulAugSepOctNovDec', dt = [], mag = [], pen = [], dur = { pen: [], par: [], tot: [] };
  let wrong = 0;
  const mine = A.eclipses(Date.UTC(2001, 0, 1), Date.UTC(2100, 11, 31));
  for (const l of t.replace(/<[^>]*>/g, '').split('\n')) {
    const m = /^\s*\d+\s+\S*\s*(\d{4}) (\w{3}) (\d\d)\s+(\d\d):(\d\d):(\d\d)\s+(-?\d+)\s+-?\d+\s+\d+\s+(\w)\S*\s+\S+\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(\S+)\s+(\S+)\s+(\S+)/.exec(l);
    if (!m) continue;
    const at = Date.UTC(+m[1], M.indexOf(m[2]) / 3, +m[3], +m[4], +m[5], +m[6]) - Number(m[7]) * 1000, e = mine.find((x) => Math.abs(x.t - at) < A.DAY);
    if (!e || { penumbral: 'N', partial: 'P', total: 'T' }[e.kind] !== m[8]) { wrong++; console.log('  differs:', l.trim().slice(0, 100), e?.kind); if (!e) continue; }
    dt.push((e.t - at) / 60e3); pen.push(e.penMag - Number(m[10])); mag.push(e.mag - Number(m[11]));
    const n = (s) => (Number(s) ? Number(s) : null), p = [n(m[12]), n(m[13]), n(m[14])];
    if (p[0]) dur.pen.push((e.c.p4 - e.c.p1) / 60e3 - p[0]);
    if (p[1] && e.c.u1) dur.par.push((e.c.u4 - e.c.u1) / 60e3 - p[1]);
    if (p[2] && e.c.u2) dur.tot.push((e.c.u3 - e.c.u2) / 60e3 - p[2]);
  }
  console.log(`NASA catalogue of lunar eclipses 2001 to 2100, ${mine.length} computed, different type or missing: ${wrong}`);
  stat('greatest eclipse (with NASA delta T)', dt, 'min'); stat('umbral magnitude', mag, ''); stat('penumbral magnitude', pen, ''); stat('length, penumbral', dur.pen, 'min'); stat('length, partial', dur.par, 'min'); stat('length, total', dur.tot, 'min');
}
{ // apsides and full moons near perigee
  const t = (await (await get('https://astropixels.com/ephemeris/moon/fullperigee2001.html')).text()).replace(/<[^>]*>/g, ''), rows = t.split('\n').filter((l) => /^\s*\d{4} \w{3} \d/.test(l));
  console.log('Espenak, full moons near perigee: first rows of the page for a check by eye'); console.log(rows.slice(0, 4).join('\n'));
  console.log(A.syzygies(Date.UTC(2025, 0, 1), Date.UTC(2028, 0, 1)).filter((x) => x.nolle || x.fixed).map((x) => `${new Date(x.t).toISOString().slice(0, 16)} ${x.km.toFixed(0)} km ${x.near.toFixed(3)} nolle=${x.nolle} <360k=${x.fixed}`).join('\n'));
}
