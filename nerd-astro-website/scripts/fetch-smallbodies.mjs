#!/usr/bin/env node
// Asteroids, comets and their orbits from NASA/JPL -> public/data/smallbodies/ (read by the pages under /solar-system/).
//   node scripts/fetch-smallbodies.mjs            download what is missing or old, write the files
//   node scripts/fetch-smallbodies.mjs --offline  write the files again from the saved answers
// Sources: JPL Small-Body Database (SBDB, its query API and close approach API) and Horizons. Both ask for one request at a time: this script never sends
// two together. Answers are kept in .cache/smallbodies, so it can be stopped and started again at any time.
// Not for the server: what changes every day comes from fetch-smallbodies-live.mjs.
import { readdirSync, rmSync } from 'node:fs';
import { BODIES, PASSES } from '../data/smallbodies/catalog.mjs';
import { UNIT, Writer, between, writePath } from '../lib/trajectory/path.mjs';
import { JD0, OUT, api, blend, far, get, horizons, jd, kepler, list, requests, save } from './smallbodies/common.mjs';

const NOW = Date.now() / 864e5 + 2440587.5, YEAR = 365.25, AU = 149597870.7, log = console.log;
const num = (x) => (x === null || x === undefined || x === '' ? null : Number(x));
const round = (x, d) => (x === null ? null : Number(x.toFixed(d)));
const sig = (x, n = 4) => (x === null ? null : Number(x.toPrecision(n)));

/* ---------- which orbit to ask for ---------- */
const COMET = new Set(['comet', 'interstellar']);
/** Objects known under another name in Horizons. */
const ALIAS = { '133P': "'7968;'", '1I': "'DES=2017 U1;'" };
const command = (b) => ALIAS[b.des] ?? (/^\d+$/.test(b.des) ? `'${b.des};'` : `'DES=${b.des};${COMET.has(b.group) ? 'CAP;NOFRAG;' : ''}'`);
/** What is left of the name: "99942 Apophis (2004 MN4)" -> Apophis, "(2015 TB145)" -> 2015 TB145, "C/1995 O1 (Hale-Bopp)" stays. */
const NAMES = { '133P': '133P/Elst-Pizarro', '1I': "1I/'Oumuamua", '2I': '2I/Borisov', '3I': '3I/ATLAS' };
const nameOf = (o, b) => { const f = o.fullname.trim(); if (NAMES[b.des]) return NAMES[b.des]; if (COMET.has(b.group)) return f.replace(/^(\d+[PDI])\/(.*?)( \([^)]*\))?$/, '$1/$2').replace(/-A (?=\()/, ' '); return /^\d+ ([^(]+) \(/.exec(f)?.[1] ?? f.replace(/^\d+ /, '').replace(/[()]/g, ''); };

async function body(b) {
  const d = await get(api('sbdb', { [COMET.has(b.group) ? 'des' : 'sstr']: b.des, 'full-prec': 'true', 'phys-par': 'true', discovery: 'true', 'ca-data': 'true', 'ca-body': 'Earth', 'ca-time': 'both' }), { days: 60, ok: [200, 300] });
  if (!d.object) throw new Error(`SBDB: ${d.message ?? JSON.stringify(d).slice(0, 200)}`);
  const o = d.object, orb = d.orbit, e = Object.fromEntries(orb.elements.map((x) => [x.name, num(x.value)])), pp = Object.fromEntries((d.phys_par ?? []).map((x) => [x.name, x]));
  const first = orb.first_obs ? jd(orb.first_obs.replace('??', '01')) : num(orb.epoch), last = orb.last_obs ? jd(orb.last_obs.replace('??', '01')) : num(orb.epoch), U = num(orb.condition_code);
  const r = { id: b.des.replace(/\s/g, '-').toLowerCase(), des: b.des, name: nameOf(o, b), full: o.fullname.trim(), g: b.group, cls: o.orbit_class.code, neo: o.neo ? 1 : 0, pha: o.pha ? 1 : 0 };
  for (const [k, n] of [['H', 'H'], ['M1', 'M1'], ['K1', 'K1'], ['rot', 'rot_per'], ['alb', 'albedo']]) if (pp[n]) r[k] = num(pp[n].value);
  if (pp.diameter) { r.d = num(pp.diameter.value); if (pp.diameter.sigma) r.ds = num(pp.diameter.sigma); }
  if (pp.extent) r.ext = pp.extent.value;
  if (pp.spec_B || pp.spec_T) r.spec = (pp.spec_B ?? pp.spec_T).value;
  const D = d.discovery; if (D) r.disc = { t: D.date, who: D.who, at: D.location ?? D.site };
  Object.assign(r, { first: orb.first_obs, last: orb.last_obs, n: num(orb.n_obs_used), U, moid: sig(num(orb.moid)), per: sig(e.per, 6) });
  /* ----- for which years the orbit can be trusted ----- */
  let from = 1900, to = 2100; const yr = (x) => (x - 2451545) / YEAR + 2000, tp = e.tp, period = e.e < 1 ? (e.a ?? e.q / (1 - e.e)) ** 1.5 : Infinity;
  if (b.des === '1P') [from, to] = [1700, 2140];
  else if (period > 300 && (COMET.has(b.group))) { from = Math.max(1660, yr(tp) - 40); to = Math.min(2140, yr(tp) + 40); } else if (yr(last) < 1900) { from = yr(first) - 30; to = yr(last) + 30; } else if (U !== null && U >= 6) { from = yr(first) - 3; to = yr(last) + 5; } else if (U !== null && U >= 3) { from = yr(first) - 30; to = yr(last) + 40; }
  if (b.group === 'interstellar') { from = yr(tp) - 15; to = yr(tp) + 15; }
  if (b.des === '1993 F2-A') { from = 1992.6; to = 1994.54; }
  let a = Math.ceil((from - 2000) * YEAR + 2451545) + 0.5, z = Math.floor((to - 2000) * YEAR + 2451545) + 0.5;
  if (b.group === 'impactor') { const hit = PASSES.find((p) => p[0] === b.des); z = jd(hit[1]) + 0.5; a = z - 10 * YEAR; }
  /* ----- elements every few weeks ----- */
  const step = b.group === 'tno' || (b.group === 'dwarf' && b.des !== '1') ? 400 : COMET.has(b.group) || b.group === 'centaur' ? 40 : b.group === 'impactor' ? 10 : 100;
  const cmd = b.des === '134340' ? "'9'" : command(b), Q = { COMMAND: cmd, EPHEM_TYPE: "'ELEMENTS'", CENTER: "'500@10'", OUT_UNITS: "'AU-D'" };
  const ask = async (a, z) => { const n = Math.max(2, Math.round((z - a) / step)); return horizons({ ...Q, START_TIME: `'JD${a.toFixed(4)}'`, STOP_TIME: `'JD${z.toFixed(4)}'`, STEP_SIZE: `'${n}'` }, 60); };
  let rows = await ask(a, z);
  if (rows.error) { const m = /(prior to|after) A\.D\. (\d+)-([A-Z]+)-(\d+)/.exec(rows.error); if (!m) throw new Error(`Horizons: ${rows.error.slice(-300)}`); const t = Date.parse(`${m[4]} ${m[3]} ${m[2]} UTC`) / 864e5 + 2440587.5; if (m[1] === 'after') z = t - 1; else a = t + 1; rows = await ask(a, z); if (rows.error) throw new Error(rows.error.slice(-300)); }
  const row = (c) => ({ t: +c[0], e: +c[2], q: +c[3], i: +c[4], o: +c[5], w: +c[6], tp: +c[7] });
  let els = rows.map(row);
  /* ----- near a planet the orbit changes quickly: more points around close passes of the Earth ----- */
  const ca = (d.ca_data ?? []).map((c) => [num(c.jd) ?? jd(c.cd), num(c.dist), num(c.v_rel), num(c.dist_min), num(c.dist_max), c.sigma_t]).filter((c) => Number.isFinite(c[0]) && Number.isFinite(c[1]));
  const near = ca.filter((c) => c[1] < 0.03 && c[0] > a + 1 && c[0] < z).sort((x, y) => x[1] - y[1]).slice(0, 8);
  const off = [-45, -25, -12, -6, -3, -1.5, -0.7, -0.3, 0, 0.3, 0.7, 1.5, 3, 6, 12, 25, 45];
  for (const c of near) { const r2 = await horizons({ ...Q, ...list(off.map((x) => c[0] + x).filter((x) => x > a && x < z)) }, 60); if (!r2.error) els.push(...r2.map(row)); }
  els.sort((x, y) => x.t - y.t); els = els.filter((x, i) => !i || x.t - els[i - 1].t > 0.05);
  return { r, els, ca, e, epoch: num(orb.epoch) };
}

/** Keeps as few sets of elements as possible. tol: allowed distance (AU) at the left out samples, as a share of the distance from the Sun. */
function thin(els, tol, floor) {
  const keep = [0], n = els.length, pos = els.map((x) => kepler(x, x.t));
  const ok = (i, j) => { for (let k = i + 1; k < j; k++) if (far(blend(els[i], els[j], els[k].t), pos[k]) > Math.max(floor, tol * Math.hypot(...pos[k]))) return false; return true; };
  for (let i = 0; i < n - 1;) { let good = i + 1, s = 1; while (i + 2 * s < n && ok(i, i + 2 * s)) { s *= 2; good = i + s; } let a = good, b = Math.min(n - 1, i + 2 * s); if (ok(i, b)) a = b; else while (b - a > 1) { const m = (a + b) >> 1; if (ok(i, m)) a = m; else b = m; } keep.push(a); i = a; }
  return keep.map((i) => els[i]);
}
/** One list of elements: day since 1950 (1/100), q and e (1e-8), angles (1e-6 degree), time of the closest point to the Sun (1/1000 day), as differences. */
function writeElements(w, els) {
  w.int(els.length); const p = [0, 0, 0, 0, 0, 0, 0];
  for (const x of els) [[x.t - JD0, 1e2], [x.q, 1e8], [x.e, 1e8], [x.i, 1e6], [x.o, 1e6], [x.w, 1e6], [x.tp - JD0, 1e3]].forEach(([v, s], k) => { const n = Math.round(v * s); w.int(n - p[k]); p[k] = n; });
}

/* ---------- the crowd: every known object of a kind, or a fair sample, as one set of elements each ---------- */
const CLASSES = ['IEO', 'ATE', 'APO', 'AMO', 'MCA', 'IMB', 'MBA', 'OMB', 'TJN', 'CEN', 'TNO', 'HTC', 'JFC', 'JFc', 'ETc', 'CTc', 'COM', 'PAR', 'HYP', 'HYA', 'AST'];
/** "2011 TO", "A904 OA", "K14B..": half a month of the discovery from the provisional designation; months since 1800 * 2. */
const half = (full) => { const m = /\(?\b([A1-2])(\d{3}) ([A-Y])[A-Z]/.exec(full); if (!m) return null; const y = Number((m[1] === 'A' ? '1' : m[1]) + m[2]); return y < 1800 ? null : (y - 1800) * 24 + 'ABCDEFGHJKLMNOPQRSTUVWXY'.indexOf(m[3]); };
async function crowd(name, q, { keep = () => true, comet = false } = {}) {
  const f = ['pdes', 'full_name', 'name', 'epoch', 'e', 'q', 'i', 'om', 'w', 'tp', 'class', 'pha', 'first_obs', 'condition_code', 'moid', ...(comet ? ['M1', 'K1', 'diameter'] : ['H', 'diameter'])];
  const d = await get(api('sbdb_query', { fields: f.join(','), 'full-prec': 'true', ...q }), { days: 60 }), ix = Object.fromEntries(d.fields.map((x, i) => [x, i]));
  const rows = d.data.filter((r, i) => keep(r, i, ix) && r[ix.e] !== null && r[ix.tp] !== null && r[ix.q] !== null);
  const w = new Writer(), names = [], skipped = d.data.length - rows.length; w.int(rows.length);
  const p = [0, 0];
  for (const r of rows) {
    const v = (k) => num(r[ix[k]]), full = r[ix.full_name].trim(), mag = comet ? v('M1') : v('H'), fo = r[ix.first_obs], des = r[ix.pdes];
    const disc = half(full) ?? (fo ? (Number(fo.slice(0, 4)) - 1800) * 24 + (Number(fo.slice(5, 7)) - 1 || 0) * 2 : -1);
    names.push(comet ? full.replace(/^(\d+[PDI]\/.*?)( \([^)]*\))?$/, '$1') : r[ix.name] ? (/^\d+$/.test(des) ? `${des} ${r[ix.name]}` : r[ix.name]) : /^\d+$/.test(des) ? `${des} ${/\(([^)]+)\)/.exec(full)?.[1] ?? ''}`.trim() : des);
    const ep = Math.round(v('epoch') - JD0); w.int(ep - p[0]); p[0] = ep;
    for (const [k, s] of [['q', 1e6], ['e', 1e6], ['i', 1e4], ['om', 1e4], ['w', 1e4]]) w.int(Math.round(v(k) * s));
    w.int(Math.round((v('tp') - v('epoch')) * 100)); w.int(Math.max(0, CLASSES.indexOf(r[ix.class])) * 2 + (r[ix.pha] === 'Y' ? 1 : 0));
    w.int(mag === null ? -1 : Math.round((mag + 5) * 100)); w.int(disc); w.int(Math.round((v('diameter') ?? 0) * 1000)); w.int(Math.round((v('moid') ?? 0) * 1e5)); w.int(v('condition_code') ?? -1); if (comet) w.int(Math.round((v('K1') ?? 0) * 10));
  }
  const bytes = save(`${name}.bin.gz`, Uint8Array.from(w.bytes)), nb = save(`${name}.txt.gz`, names.join('\n'));
  log(`${name}: ${rows.length} of ${d.count} (${skipped} left out), ${(bytes / 1024).toFixed(0)} KB + names ${(nb / 1024).toFixed(0)} KB`);
  return { n: rows.length, of: d.count, rows: rows.map((r) => r[ix.pdes]) };
}

/* ---------- passes in the close-up of the Earth and the Moon ---------- */
async function pass([des, day], all) {
  const b = BODIES.find((x) => x.des === des), t = jd(day), hit = b.group === 'impactor';
  const rows = [], known = all.get(des)?.ca.filter((c) => Math.abs(c[0] - t) < 3).sort((x, y) => Math.abs(x[0] - t) - Math.abs(y[0] - t))[0], mid = known?.[0] ?? t;
  const half = des === '2006 RH120' || des === '2024 PT5' ? 200 : COMET.has(b.group) ? 12 : 6, q = { COMMAND: command(b), EPHEM_TYPE: "'VECTORS'", CENTER: "'500@399'", OUT_UNITS: "'KM-S'", VEC_TABLE: "'2'", VEC_CORR: "'NONE'" };
  let last = Infinity; const ask = async (a, z, n, again = false) => { const r = await horizons({ ...q, START_TIME: `'JD${a.toFixed(5)}'`, STOP_TIME: `'JD${z.toFixed(5)}'`, STEP_SIZE: `'${n}'` }, 60); if (r.error) {
      // Horizons ends at the moment of an impact: ask again up to there
      const m = /after A\.D\. (\d+)-([A-Z]+)-(\d+) (\d+):(\d+):(\d+)/.exec(r.error); if (!m || again) throw new Error(`${des} ${day}: ${r.error.slice(-200)}`);
      last = Date.parse(`${m[3]} ${m[2]} ${m[1]} ${m[4]}:${m[5]}:${m[6]} UTC`) / 864e5 + 2440587.5 - 1 / 86400; return ask(a, last, Math.max(2, Math.round(n * (last - a) / (z - a))), true); }
    rows.push(...r.map((c) => [(+c[0] - JD0) * 1440, ...c.slice(2, 8).map(Number)])); };
  await ask(mid - half, mid + (hit ? 0.9 : half), half > 100 ? 2400 : 600);
  const closest = () => rows.reduce((x, y) => (Math.hypot(...y.slice(1, 4)) < Math.hypot(...x.slice(1, 4)) ? y : x));
  const c = closest()[0] / 1440 + JD0; await ask(c - 0.25, Math.min(last, c + 0.25), 720);
  rows.sort((x, y) => x[0] - y[0]);
  // an impact: the path ends 100 km above the ground (the calculation itself knows no ground)
  const R = (r) => Math.hypot(...r.slice(1, 4)); let end = rows.findIndex((r) => R(r) < 6471); const impact = end > 0 || last < Infinity; const use = (end > 0 ? rows.slice(0, end + 1) : rows).filter((r, i, a) => !i || r[0] - a[i - 1][0] > 0.2);
  const s = { t: Float64Array.from(use, (r) => r[0]), p: Float64Array.from(use.flatMap((r) => r.slice(1, 4))), v: Float64Array.from(use.flatMap((r) => r.slice(4, 7))) };
  const n = s.t.length, keep = [0], o = [0, 0, 0], ok = (i, j) => { for (let k = i + 1; k < j; k++) { between(s, i, j, s.t[k], o); if (Math.hypot(o[0] - s.p[3 * k], o[1] - s.p[3 * k + 1], o[2] - s.p[3 * k + 2]) > Math.max(10, 2e-4 * R(use[k]))) return false; } return true; };
  for (let i = 0; i < n - 1;) { let a = i + 1; while (a < n - 1 && ok(i, a + 1)) a++; keep.push(a); i = a; }
  const path = { t: Float64Array.from(keep, (i) => Math.round(s.t[i])), p: new Float64Array(3 * keep.length), v: new Float64Array(3 * keep.length) };
  // whole minutes: the position is moved along the path to the rounded time
  keep.forEach((i, j) => { const d = (path.t[j] - s.t[i]) * 60; for (let k = 0; k < 3; k++) { path.p[3 * j + k] = s.p[3 * i + k] + s.v[3 * i + k] * d; path.v[3 * j + k] = s.v[3 * i + k]; } });
  const min = closest(), km = R(min);
  return { path, info: { des, t: round(min[0], 1), km: Math.round(km), kms: round(Math.hypot(...min.slice(4)), 2), ...(impact ? { hit: 1 } : {}), ...(known ? { lo: Math.round((known[3] ?? known[1]) * AU), hi: Math.round((known[4] ?? known[1]) * AU) } : {}) } };
}

/* ---------- all of it ---------- */
const all = new Map(), bad = [];
for (const [i, b] of BODIES.entries()) { try { all.set(b.des, await body(b)); if (i % 20 === 19) log(`${i + 1}/${BODIES.length} bodies, ${requests()} requests`); } catch (e) { bad.push(`${b.des}: ${e.message}`); log(`!! ${b.des}: ${e.message}`); } }
log(`${all.size} bodies, ${bad.length} failed`);

const TOL = Number(process.env.TOL ?? 1e-4);
const rough = new Writer(), fine = {}, bodies = []; let knots = 0, worst = 0;
for (const { r, els, ca } of all.values()) {
  const f = thin(els, TOL, TOL), g = thin(els, 2e-3, 2e-3); knots += f.length; worst = Math.max(worst, f.length);
  const w = new Writer(); writeElements(w, f); fine[r.id] = Buffer.from(Uint8Array.from(w.bytes)).toString('base64');
  writeElements(rough, g);
  r.span = [round(els[0].t - JD0, 1), round(els[els.length - 1].t - JD0, 1)];
  const past = ca.filter((c) => c[0] < NOW && c[0] >= els[0].t - 400), next = ca.filter((c) => c[0] >= NOW), pick = new Set([...past.slice(-4), ...next.slice(0, 5), ...[...ca].sort((x, y) => x[1] - y[1]).slice(0, 4)]);
  if (pick.size) r.ca = ca.filter((c) => pick.has(c)).map((c) => [round(c[0] - JD0, 4), sig(c[1], 6), sig(c[2], 4), sig(c[3], 5), sig(c[4], 5)]);
  bodies.push(r);
}
// the exact orbits in small groups, so that choosing one object loads only a few kilobytes
save('rough.bin.gz', Uint8Array.from(rough.bytes));
const ids = bodies.map((b) => b.id), G = 6; let total = 0;
for (const f of readdirSync(OUT)) if (f.startsWith('fine-')) rmSync(new URL(f, OUT));
for (let i = 0; i < ids.length; i += G) total += save(`fine-${i / G}.json.gz`, JSON.stringify(Object.fromEntries(ids.slice(i, i + G).map((id) => [id, fine[id]]))));
log(`${knots} sets of elements (at most ${worst} for one body), ${(total / 1024).toFixed(0)} KB in ${Math.ceil(ids.length / G)} files`);

const passes = [], pw = new Writer();
for (const p of PASSES) { if (!all.has(p[0])) continue; try { const x = await pass(p, all); writePath(pw, x.path, UNIT.earth); passes.push({ ...x.info, id: all.get(p[0]).r.id }); } catch (e) { bad.push(`${p}: ${e.message}`); log(`!! ${e.message}`); } }
log(`${passes.length} passes, ${(save('passes.bin.gz', Uint8Array.from(pw.bytes)) / 1024).toFixed(0)} KB`);

const inList = new Set(BODIES.map((b) => b.des)), c = {};
c.neo = await crowd('neo', { 'sb-group': 'neo', 'sb-cdata': '{"AND":["H|LE|22"]}', 'sb-kind': 'a' }, { keep: (r, i, ix) => !inList.has(r[ix.pdes]) });
c.comets = await crowd('comets', { 'sb-kind': 'c' }, { comet: true, keep: (r, i, ix) => !inList.has(r[ix.pdes].replace(/^[A-Z]\//, '')) && !/-[A-Z]{1,2}$/.test(r[ix.pdes]) });
// the belt and other families: evenly spread over the catalogue numbers, so that the sample is not biased by hand
const nth = (n) => (r, i) => i % n === 0;
c.belt = await crowd('belt', { 'sb-class': 'MBA', 'sb-cdata': '{"AND":["H|LE|14"]}' }, { keep: nth(10) });
c.trojans = await crowd('trojans', { 'sb-class': 'TJN' }, { keep: nth(16) });
c.tno = await crowd('tno', { 'sb-class': 'TNO', 'sb-cdata': '{"AND":["condition_code|LE|4"]}' }, { keep: nth(5) });

// close approaches of the crowd, 1900 to 2100, nearer than 0.05 au
const cad = await get(api('cad', { 'date-min': '1900-01-01', 'date-max': '2101-01-01', 'dist-max': '0.05', 'h-max': '22' }), { days: 60 }), cix = Object.fromEntries(cad.fields.map((x, i) => [x, i])), where = new Map(c.neo.rows.map((d, i) => [d, i]));
const per = new Map(); for (const r of cad.data) { const i = where.get(r[cix.des]); if (i === undefined) continue; if (!per.has(i)) per.set(i, []); per.get(i).push([num(r[cix.jd]) - JD0, num(r[cix.dist]), num(r[cix.v_rel])]); }
const cw = new Writer(); let li = 0; cw.int(per.size); for (const [i, l] of [...per].sort((a, b) => a[0] - b[0])) { cw.int(i - li); li = i; cw.int(l.length); let t = 0; for (const x of l.sort((a, b) => a[0] - b[0])) { const m = Math.round(x[0] * 1440); cw.int(m - t); t = m; cw.int(Math.round(x[1] * 1e6)); cw.int(Math.round(x[2] * 100)); } }
log(`${cad.data.length} approaches, ${(save('approaches.bin.gz', Uint8Array.from(cw.bytes)) / 1024).toFixed(0)} KB`);

const total0 = await get(api('sbdb_query', { info: 'count' }), { days: 30 }), neos = await get(api('sbdb_query', { fields: 'pdes', 'sb-group': 'neo', limit: '1' }), { days: 30 });
const n = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, [v.n, v.of]])), cnt = total0.info.count;
const size = save('bodies.json', JSON.stringify({ made: new Date().toISOString(), known: { asteroids: Number(cnt.an) + Number(cnt.au), comets: Number(cnt.cn) + Number(cnt.cu), neo: Number(neos.count) }, crowd: n, group: G, classes: CLASSES, bodies, passes }));
log(`bodies.json ${(size / 1024).toFixed(0)} KB, ${requests()} requests`); if (bad.length) log(`failed:\n  ${bad.join('\n  ')}`);
