#!/usr/bin/env node
// Orbits of the main moons fitted to JPL Horizons -> public/data/planets/moons.json (read by lib/solar/moons.ts). Valid 1950 to 2050.
// Three requests per moon, one at a time, answers kept in .cache/smallbodies.   node scripts/make-moons.mjs [--offline]
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { JD0, horizons } from './smallbodies/common.mjs';

const OUT = new URL('../public/data/planets/', import.meta.url); mkdirSync(OUT, { recursive: true });
const MOONS = [['phobos', 'mars', 401], ['deimos', 'mars', 402], ['enceladus', 'saturn', 602], ['tethys', 'saturn', 603], ['dione', 'saturn', 604], ['rhea', 'saturn', 605], ['titan', 'saturn', 606], ['iapetus', 'saturn', 608], ['miranda', 'uranus', 705], ['ariel', 'uranus', 701], ['umbriel', 'uranus', 702], ['titania', 'uranus', 703], ['oberon', 'uranus', 704], ['triton', 'neptune', 801], ['charon', 'pluto', 901]];
const BODY = { mars: 499, saturn: 699, uranus: 799, neptune: 899, pluto: 999 }, R = Math.PI / 180, A = 2433284.5, STEP = 366, N = 101;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => a.map((x) => x / Math.hypot(...a)), wrap = (x) => ((x + 180) % 360 + 360) % 360 - 180;
const axes = (n) => { const X = unit([-n[1], n[0], 0]); return [X, cross(n, X)]; };
const vectors = async (id, planet, start, stop, steps) => { const r = await horizons({ COMMAND: `'${id}'`, CENTER: `'500@${BODY[planet]}'`, EPHEM_TYPE: "'VECTORS'", OUT_UNITS: "'KM-D'", VEC_TABLE: "'2'", VEC_CORR: "'NONE'", START_TIME: `'JD${start}'`, STOP_TIME: `'JD${stop}'`, STEP_SIZE: `'${steps}'` }); if (r.error) throw new Error(`${id}: ${r.error.slice(-200)}`); return r.map((c) => ({ t: +c[0] - JD0, p: c.slice(2, 5).map(Number), v: c.slice(5, 8).map(Number) })); };
const lonOf = (s, n) => { const [X, Y] = axes(n); return Math.atan2(dot(s.p, Y), dot(s.p, X)) / R + Math.atan2(X[1], X[0]) / R; };
/** The same formulas as place() in lib/solar/moons.ts. */
function place(f, d) {
  const x = Math.max(0, Math.min(f.rows.length - 1.0001, (d - f.t0) / f.step)), i = Math.floor(x), s = x - i, g = (k) => f.rows[i][k] + (f.rows[i + 1][k] - f.rows[i][k]) * s, n = unit([g(0), g(1), g(2)]), [X, Y] = axes(n), E = [g(3) / 1e5, g(4) / 1e5, g(5) / 1e5], ex = dot(E, X), ey = dot(E, Y);
  const l = (f.l0 + f.n * (d - f.t0) % 360 + g(6) / 1e3) * R - Math.atan2(X[1], X[0]), e = Math.hypot(ex, ey), w = Math.atan2(ey, ex), M = l - w, v = l + 2 * e * Math.sin(M) + 1.25 * e * e * Math.sin(2 * M), r = f.a * (1 - e * e) / (1 + e * Math.cos(v - w));
  return [0, 1, 2].map((k) => r * (Math.cos(v) * X[k] + Math.sin(v) * Y[k]));
}
const out = [];
for (const [id, planet, num] of MOONS) {
  // 1: short and dense for the first guess of the motion, 2: groups of samples within one lap every year, over a century
  const near = await vectors(num, planet, A, A + 40, 800);
  let turn = 0; const n0 = unit(cross(near[0].p, near[0].v)); for (let i = 1; i < near.length; i++) turn += wrap(lonOf(near[i], n0) - lonOf(near[i - 1], n0)); let n = turn / (near.at(-1).t - near[0].t); const lap = 360 / Math.abs(n), days = [];
  for (let y = 0; y < N; y++) for (let k = 0; k < 8; k++) days.push(A + y * STEP + (k - 4) / 8 * lap);
  const all = []; for (let i = 0; i < days.length; i += 50) { const r = await horizons({ COMMAND: `'${num}'`, CENTER: `'500@${BODY[planet]}'`, EPHEM_TYPE: "'VECTORS'", OUT_UNITS: "'KM-D'", VEC_TABLE: "'2'", VEC_CORR: "'NONE'", TLIST: days.slice(i, i + 50).map((x) => `'${x.toFixed(6)}'`).join(' '), TLIST_TYPE: "'JD'" }); if (r.error) throw new Error(`${id}: ${r.error.slice(-300)}`); all.push(...r.map((c) => ({ t: +c[0] - JD0, p: c.slice(2, 5).map(Number), v: c.slice(5, 8).map(Number) }))); }
  const a = all.reduce((s, x) => s + Math.hypot(...x.p), 0) / all.length, rows = [], mean = [];
  for (let y = 0; y < N; y++) {
    const g = all.slice(8 * y, 8 * y + 8), nn = unit([0, 1, 2].map((k) => g.reduce((s, x) => s + unit(cross(x.p, x.v))[k], 0))), [X, Y] = axes(nn);
    // eccentricity from the radii, r = a (1 - e cos(l - w)), over one whole lap
    let cx = 0, cy = 0; for (const x of g) { const l = Math.atan2(dot(x.p, Y), dot(x.p, X)), r = Math.hypot(...x.p) / a - 1; cx -= r * Math.cos(l) / 4; cy -= r * Math.sin(l) / 4; }
    const e = Math.hypot(cx, cy), w = Math.atan2(cy, cx); let L = 0, first = 0; g.forEach((x, k) => { const v = Math.atan2(dot(x.p, Y), dot(x.p, X)), f = v - w, M = f - 2 * e * Math.sin(f) + 0.75 * e * e * Math.sin(2 * f), l = (M + w + Math.atan2(X[1], X[0])) / R - n * (x.t - (days[8 * y] + (lap / 2) - JD0)); if (!k) first = l; L += wrap(l - first) / 8; });
    rows.push([...nn.map((v) => Math.round(v * 1e5)), ...[0, 1, 2].map((k) => Math.round((cx * X[k] + cy * Y[k]) * 1e5))]); mean.push(L + first);
  }
  // the steady motion: corrected step by step over longer and longer times
  const t0 = days[0] + lap / 2 - JD0; let l0 = mean[0];
  for (let span = 1; span < N; span = Math.min(N - 1, span * 2)) { const miss = wrap(mean[span] - l0 - n * span * STEP); n += miss / (span * STEP); if (span === N - 1) break; }
  rows.forEach((r, y) => r.push(Math.round(wrap(mean[y] - l0 - n * y * STEP) * 1e3)));
  const f = { id, planet, a: Math.round(a), n: Number(n.toPrecision(13)), l0: Number((((l0 % 360) + 360) % 360).toFixed(4)), t0: Number(t0.toFixed(5)), step: STEP, rows };
  // check on days that were not used
  const test = await vectors(num, planet, A + 120.3, A + 36400.3, 173); let worst = 0, sum = 0; for (const x of test) { const q = place(f, x.t), d = Math.hypot(q[0] - x.p[0], q[1] - x.p[1], q[2] - x.p[2]); worst = Math.max(worst, d); sum += d * d; }
  console.log(id.padEnd(10), 'lap', lap.toFixed(4), 'd, error rms', Math.round(Math.sqrt(sum / test.length)), 'km, largest', Math.round(worst), 'km of', f.a, `(${(worst / f.a * 100).toFixed(2)}%)`); out.push(f);
}
const text = JSON.stringify(out); writeFileSync(new URL('moons.json', OUT), text); console.log((text.length / 1024).toFixed(0), 'KB,', (gzipSync(text).length / 1024).toFixed(0), 'KB packed');
