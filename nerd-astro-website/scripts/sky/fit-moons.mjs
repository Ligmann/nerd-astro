// Fits simple turning ellipses to the moons of Mars, Saturn, Uranus and Neptune and writes lib/sky/moons-data.json.
// Reference: NASA/JPL Horizons, 2025-2035. node scripts/sky/fit-moons.mjs
import { writeFileSync } from 'node:fs';
const R = Math.PI / 180, T0 = 2461406.5;                         // 2027-01-01
// id, planet, pole of the reference plane (RA, Dec; JPL "Planetary Satellite Mean Elements"), periods of the line of apsides and of the node in years, mean radius km, magnitude at opposition
const M = [
  ['Phobos', 401, 499, 317.7, 52.9, 1.1, 2.3], ['Deimos', 402, 499, 316.6, 53.5, 1e9, 56.2],
  ['Mimas', 601, 699, 40.6, 83.5, 0.493, 0.986], ['Enceladus', 602, 699, 40.6, 83.5, 2.916, 1e9], ['Tethys', 603, 699, 40.6, 83.5, 1e9, 4.982], ['Dione', 604, 699, 40.6, 83.5, 11.698, 1e9],
  ['Rhea', 605, 699, 40.6, 83.5, 33.9, 35.8], ['Titan', 606, 699, 36.4, 84.0, 346.7, 687.4], ['Iapetus', 608, 699, 288.7, 78.9, 1663, 3130],
  ['Ariel', 701, 799, 257.3, -15.2, 28.9, 1e9], ['Umbriel', 702, 799, 257.3, -15.2, 64, 130], ['Titania', 703, 799, 257.3, -15.2, 580, 1645], ['Oberon', 704, 799, 257.3, -15.2, 158, 193],
  ['Triton', 801, 899, 119.4, -43.0, 1e9, 688],
];
const basis = (ra, de) => { const p = [Math.cos(de * R) * Math.cos(ra * R), Math.cos(de * R) * Math.sin(ra * R), Math.sin(de * R)], x = [-Math.sin(ra * R), Math.cos(ra * R), 0];
  return [x, [p[1] * x[2] - p[2] * x[1], p[2] * x[0] - p[0] * x[2], p[0] * x[1] - p[1] * x[0]], p]; };
// q = [a, h, k, lam, n, P, Q]; dw, dO = turning rates (rad/day); position in the plane frame
export const pos = (q, dw, dO, t) => {
  const [a, h, k, l0, n, P, Q] = q, e = Math.hypot(h, k), w = Math.atan2(h, k) + dw * t, s = Math.hypot(P, Q), O = Math.atan2(P, Q) + dO * t, i = 2 * Math.atan(s);
  const Me = l0 + n * t - w; let E = Me; for (let j = 0; j < 8; j++) E -= (E - e * Math.sin(E) - Me) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), u = w - O, c = Math.cos(u), d = Math.sin(u), X = x * c - y * d, Y = x * d + y * c, cO = Math.cos(O), sO = Math.sin(O), ci = Math.cos(i), si = Math.sin(i);
  return [X * cO - Y * ci * sO, X * sO + Y * ci * cO, Y * si];
};
const horizons = async (id, center, start, stop, n) => {
  const u = `https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND='${id}'&OBJ_DATA='NO'&MAKE_EPHEM='YES'&EPHEM_TYPE='VECTORS'&CENTER='500@${center}'&START_TIME='JD${start}'&STOP_TIME='JD${stop}'&STEP_SIZE='${n}'&VEC_TABLE='2'&REF_PLANE='FRAME'&CSV_FORMAT='YES'&OUT_UNITS='KM-D'`;
  const t = await (await fetch(u.replaceAll("'", '%27'))).text(), m = t.match(/\$\$SOE([\s\S]*)\$\$EOE/); if (!m) throw new Error(t.slice(0, 600));
  return m[1].trim().split('\n').map((l) => { const c = l.split(','); return { t: +c[0] - T0, r: c.slice(2, 5).map(Number), v: c.slice(5, 8).map(Number) }; });
};
const solve = (A, b) => { const n = b.length; A = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let j = i; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; [A[i], A[p]] = [A[p], A[i]]; for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k <= n; k++) A[j][k] -= f * A[i][k]; } } return A.map((r, i) => r[n] / r[i]); };
const out = [];
for (const [name, id, center, ra, de, pw, pO] of M) {
  const B = basis(ra, de), rot = (v) => B.map((b) => b[0] * v[0] + b[1] * v[1] + b[2] * v[2]);
  const D0 = (await horizons(id, center, T0, T0 + 0.01, 1))[0];
  // osculating elements -> start of the fit
  const r = rot(D0.r), v = rot(D0.v), rn = Math.hypot(...r), v2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, rv = r[0] * v[0] + r[1] * v[1] + r[2] * v[2];
  const GM = { 499: 42828.37, 699: 37931207, 799: 5793951, 899: 6835100 }[center] * 86400 ** 2;
  const a = 1 / (2 / rn - v2 / GM), H = [r[1] * v[2] - r[2] * v[1], r[2] * v[0] - r[0] * v[2], r[0] * v[1] - r[1] * v[0]], hn = Math.hypot(...H), inc = Math.acos(H[2] / hn), O = Math.atan2(H[0], -H[1]);
  const ev = [0, 1, 2].map((i) => ((v2 - GM / rn) * r[i] - rv * v[i]) / GM), e = Math.hypot(...ev);
  const node = [Math.cos(O), Math.sin(O), 0], ang = (p) => { const x = p[0] * node[0] + p[1] * node[1], y = (p[0] * -H[2] * node[1] + p[1] * H[2] * node[0] + p[2] * (H[0] * node[1] - H[1] * node[0])) / hn; return Math.atan2(y, x); };
  const w = ang(ev), f = ang(r) - w, E = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(f / 2)), Mn = E - e * Math.sin(E), lam = Mn + w + O, n0 = Math.sqrt(GM / a ** 3);
  let q = [a, e * Math.sin(w + O), e * Math.cos(w + O), lam, n0, Math.tan(inc / 2) * Math.sin(O), Math.tan(inc / 2) * Math.cos(O)];
  let dw = 2 * Math.PI / 365.25 * (1 / pw - 1 / pO), dO = -2 * Math.PI / (pO * 365.25), rms = 0;
  if (name === 'Triton') dO = 2 * Math.PI / (pO * 365.25);
  const per = 2 * Math.PI / n0, span = 3650;
  const fit = (D, free) => { for (let it = 0; it < 12; it++) {
    const all = [...q, dw, dO], at = (p, t) => pos(p.slice(0, 7), p[7], p[8], t), st = [a * 1e-5, 1e-6, 1e-6, 1e-6, 1e-9, 1e-6, 1e-6, 1e-9, 1e-9];
    const J = free.map(() => free.map(() => 0)), g = free.map(() => 0); let s = 0;
    for (const d of D) { const p0 = at(all, d.t), y = rot(d.r), de2 = free.map((k) => { const p = [...all]; p[k] += st[k]; const z = at(p, d.t); return z.map((c, i) => (c - p0[i]) / st[k]); });
      for (let i = 0; i < 3; i++) { const res = y[i] - p0[i]; s += res * res; free.forEach((_, x) => { g[x] += de2[x][i] * res; free.forEach((_, z) => { J[x][z] += de2[x][i] * de2[z][i]; }); }); } }
    const sc = free.map((_, i) => Math.sqrt(J[i][i]) || 1), dx = solve(J.map((r2, i) => r2.map((c, j) => c / sc[i] / sc[j] + (i === j ? 1e-9 : 0))), g.map((c, i) => c / sc[i]));
    free.forEach((k, i) => { all[k] += dx[i] / sc[i]; }); q = all.slice(0, 7); dw = all[7]; dO = all[8]; rms = Math.sqrt(s / D.length);
  } };
  for (let k = 1.5; ; k *= 4) { const half = Math.min(span / 2, per * k), D = await horizons(id, center, T0 - half, T0 + half * 0.9973, half >= span / 2 ? 700 : 120); fit(D, half >= span / 2 && (pw < 5000 || pO < 5000) ? [0, 1, 2, 3, 4, 5, 6, ...(pw < 5000 ? [7] : []), ...(pO < 5000 ? [8] : [])] : [0, 1, 2, 3, 4, 5, 6]); if (half >= span / 2) break; }
  console.log(name.padEnd(10), 'a', q[0].toFixed(0), 'P', (2 * Math.PI / q[4]).toFixed(6), 'e', Math.hypot(q[1], q[2]).toFixed(4), 'rms km', rms.toFixed(0), '=', (rms / q[0] / R).toFixed(2), 'deg');
  out.push({ n: name, p: center, pole: [ra, de], q: [+q[0].toFixed(1), ...q.slice(1).map((x) => +x.toPrecision(12))], dw: +dw.toPrecision(6), dO: +dO.toPrecision(6) });
}
writeFileSync(new URL('../../lib/sky/moons-data.json', import.meta.url), JSON.stringify({ t0: T0, moons: out }) + '\n');
