// Compares what the pages of the solar system section show with NASA/JPL Horizons: positions of planets, small bodies, the crowd and passes, and times of events.
// It runs the code of the website itself, so it is bundled first:
//   npx esbuild scripts/check-solar-system.mts --bundle --format=esm --platform=node --alias:@=. --external:./smallbodies/common.mjs --outfile=scripts/.check.mjs && node scripts/.check.mjs; rm scripts/.check.mjs
// One request at a time, answers stay in .cache/smallbodies.
import { readFileSync } from 'node:fs';
// @ts-expect-error plain script without types
import { horizons } from './smallbodies/common.mjs';
import { loadEvents, type PlanetEvent } from '@/lib/solar/events';
import { along } from '@/lib/solar/orbits';
import { D0, DAY, exact, fromCrowd, loadCrowd, loadWorld } from '@/lib/solar/small';
import { wideSky } from '@/lib/solar/sky';
import { moonsOf } from '@/lib/solar/moons';
import { AU, between, seek, type Vec } from '@/lib/trajectory/path.mjs';
import { bodyAt } from '@/lib/trajectory/sky';

process.env.NEXT_PUBLIC_BASE_PATH = ''; const net = globalThis.fetch; globalThis.fetch = (async (u: string, o?: RequestInit) => (String(u).startsWith('/') ? new Response(readFileSync(`public${String(u).split('?')[0]}`)) : net(u, o))) as never;   // the files of the site from the disk
const J = 2433282.5, R = Math.PI / 180, C = { EPHEM_TYPE: "'VECTORS'", VEC_TABLE: "'2'", OUT_UNITS: "'KM-S'" };
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, deg = (a: number[], b: number[]) => { const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; return Math.atan2(Math.hypot(...c), a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / R; }, dist = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const list = async (cmd: string, center: string, days: number[], corr = 'NONE') => { const r = await horizons({ ...C, COMMAND: cmd, CENTER: `'${center}'`, VEC_CORR: `'${corr}'`, TLIST: days.map((d) => `'${(d + J).toFixed(6)}'`).join(' '), TLIST_TYPE: "'JD'" }); if (r.error) throw new Error(r.error.slice(-250)); return r.map((c: string[]) => c.slice(2, 5).map(Number)) as number[][]; };
const D = (y: number) => (Date.UTC(y, 0, 1) - D0) / DAY, u: Vec = [0, 0, 0], num = (x: number) => x.toPrecision(3);
const stat = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return `median ${num(s[s.length >> 1])}, largest ${num(s[s.length - 1])}`; };

console.log('--- planets from the Earth, 1700 to 2200 (geometric)');
const dates = Array.from({ length: 40 }, () => D(1701) + rnd() * (D(2199) - D(1701))).sort((a, b) => a - b);
for (const [b, id] of [['sun', 10], ['moon', 301], ['mercury', 199], ['venus', 299], ['mars', 4], ['jupiter', 5], ['saturn', 6], ['uranus', 7], ['neptune', 8]] as const) {
  const h = await list(`'${id}'`, '500@399', dates), e: number[] = [], k: number[] = []; dates.forEach((d, i) => { const ms = D0 + d * DAY, sky = wideSky(ms); sky.ensure(ms); const p = bodyAt(sky, b, d * 1440, 'earth'); e.push(deg([...p], h[i]) * 3600); k.push(Math.abs(Math.hypot(...p) - Math.hypot(...h[i])) / Math.hypot(...h[i]) * 1e6); });
  console.log(b.padEnd(8), 'direction, arcseconds:', stat(e), '| distance, millionths:', stat(k));
}
console.log('--- moons, 1950 to 2050');
const md = Array.from({ length: 25 }, () => D(1951) + rnd() * 35000).sort((a, b) => a - b);
for (const [p, id, ids] of [['jupiter', 599, { io: 501, europa: 502, ganymede: 503, callisto: 504 }], ['saturn', 699, { titan: 606 }]] as const) for (const m of await moonsOf(p)) { const c = (ids as Record<string, number>)[m.id]; if (!c) continue; const h = await list(`'${c}'`, `500@${id}`, md); console.log(m.id.padEnd(9), 'km:', stat(md.map((d, i) => dist(m.at(d * 1440, u), h[i]))), 'of', Math.round(Math.hypot(...h[0]))); }

console.log('--- small bodies of the list');
const w = await loadWorld(), cmd = (t: (typeof w.things)[0]) => { const d = t.body!.des; return t.id === '133p' ? "'7968;'" : t.id === '1i' ? "'DES=2017 U1;'" : t.id === '134340' ? "'9'" : /^\d+$/.test(d) ? `'${d};'` : `'DES=${d};${['comet', 'interstellar'].includes(t.kind) ? 'CAP;NOFRAG;' : ''}'`; };
const all: [number[], number[]] = [[], []]; const worst: [number, string][] = [];
for (const id of ['1', '4', '433', '99942', '101955', '162173', '65803', '25143', '3200', '367943', '2024-yr4', '4179', '624', '2060', '134340', '136199', '90377', '1p', '2p', '67p', '109p', '1995-o1', '2020-f3', '3i', '1i', '469219', '2008-tc3', '1770-l1']) {
  const t = w.by.get(id)!, [a, b] = t.span, ds = Array.from({ length: 12 }, () => a + 1 + rnd() * (b - a - 2)).sort((x, y) => x - y), h = await list(cmd(t), '500@10', ds), rough = t.els; await exact(w, t);
  ds.forEach((d, i) => { const r = Math.hypot(...h[i]) / AU; for (const [k, els] of [rough, t.els].entries()) { const e = dist(along(els, d, u), h[i].map((x) => x / AU)) / r; all[k].push(e); if (k) worst.push([e, `${t.name} ${new Date(D0 + d * DAY).toISOString().slice(0, 10)}`]); } });
}
console.log('rough orbits, error / distance from the Sun:', stat(all[0])); console.log('exact orbits:', stat(all[1]), '| worst:', worst.sort((x, y) => y[0] - x[0]).slice(0, 4).map((x) => `${x[1]} ${num(x[0])}`).join('; '));

console.log('--- the small dots: one orbit without the pull of the planets');
const years = [0, 5, 20, 50], err: Record<string, number[][]> = {};
for (const l of ['neo', 'belt', 'tno', 'comets'] as const) { const c = await loadCrowd(l); err[l] = years.map(() => []); for (let k = 0; k < 8; k++) { const i = Math.floor(rnd() * c.n), n = c.names[i], des = /^\d+ /.test(n) && !/^\d{4} [A-Z]{2}\d*$/.test(n) ? `'${n.split(' ')[0]};'` : l === 'comets' ? `'DES=${/^\d+P/.exec(n)?.[0] ?? n.replace(/^[A-Z]\//, '').replace(/ \(.*/, '')};CAP;NOFRAG;'` : `'DES=${n};'`, t = fromCrowd(w, c, i), now = (Date.UTC(2026, 11, 14) - D0) / DAY; try { const h = await list(des, '500@10', years.map((y) => now + y * 365.25)); years.forEach((_, j) => err[l][j].push(dist(along(t.els, now + years[j] * 365.25, u), h[j].map((x) => x / AU)) / Math.hypot(...h[j]) * AU / R)); } catch (e) { console.log('  no answer for', n, String(e).slice(0, 80)); } } console.log(l.padEnd(7), years.map((y, j) => `+${y} years: ${stat(err[l][j])} degrees`).join(' | ')); }

console.log('--- passes in the close-up');
const pe: number[] = [], pr: number[] = []; for (const id of ['99942', '367943', '2024-yr4', '2023-bu', '153814', '4179', '2008-tc3', '1983-h1']) for (const p of w.passes.filter((q) => q.id === id)) { const n = p.path.t.length, ts = Array.from({ length: 8 }, () => p.path.t[0] + rnd() * (p.path.t[n - 1] - p.path.t[0])).sort((a, b) => a - b), h = await list(cmd(w.by.get(id)!), '500@399', ts.map((t) => t / 1440)); ts.forEach((t, i) => { const j = Math.min(n - 2, seek(p.path.t, t)); between(p.path, j, j + 1, t, u); pe.push(dist(u, h[i])); pr.push(dist(u, h[i]) / Math.hypot(...h[i]) * 100); }); }
console.log('km:', stat(pe), '| percent of the distance:', stat(pr));

console.log('--- events');
const ID: Record<string, number> = { mercury: 199, venus: 299, mars: 4, jupiter: 5, saturn: 6, uranus: 7, neptune: 8, sun: 10 }, ev = await loadEvents(), wrap = (x: number) => ((x + 180) % 360 + 360) % 360 - 180, lon = (v: number[]) => Math.atan2(v[1], v[0]) / R;
const fitMin = (t: number[], y: number[]) => { const n = t.length, m = (n - 1) / 2, h = t[1] - t[0]; let s0 = 0, s1 = 0, s2 = 0, s4 = 0, a = 0, b = 0, c0 = 0; for (let i = 0; i < n; i++) { const x = i - m; s0++; s2 += x * x; s4 += x ** 4; a += y[i]; b += x * y[i]; c0 += x * x * y[i]; s1 += x; } const q = (s0 * c0 - s2 * a) / (s0 * s4 - s2 * s2), l = b / s2, k = (a - q * s2) / s0; return [t[m] - l / (2 * q) * h, k - l * l / (4 * q)]; };
const pickE = (kind: string, n: number, f: (e: PlanetEvent) => boolean = () => true) => { const l = ev.filter((e) => e.kind === kind && f(e)); return Array.from({ length: n }, () => l[Math.floor(rnd() * l.length)]); };
const special = ['meeting-jupiter-saturn-2020-12-21', 'transit-venus-2012-06-06', 'transit-mercury-2019-11-11'].map((id) => ev.find((e) => e.id === id)!).filter(Boolean);
const out = new Map<string, { m: number[]; v: number[] }>();
for (const e of [...special, ...pickE('meeting', 6), ...pickE('opposition', 6), ...pickE('conjunction', 4), ...pickE('inferior', 3), ...pickE('east', 3), ...pickE('west', 3), ...pickE('perihelion', 4), ...pickE('closest', 4)]) {
  const d = (e.t - D0) / DAY + 69 / 86400, big = e.kind === 'perihelion' ? (['mercury', 'venus'].includes(e.b[0]) ? 1 : e.b[0] === 'earth' || e.b[0] === 'mars' ? 3 : 40) : e.kind === 'east' || e.kind === 'west' ? 1 : e.kind === 'meeting' || e.kind === 'transit' ? 0.12 : 0.5, ts = [-3, -2, -1, 0, 1, 2, 3].map((k) => d + k / 3 * big);
  let t = NaN, v = NaN; const p = e.b.filter((x) => x !== 'earth' || e.kind === 'perihelion');
  if (e.kind === 'perihelion') { const h = await list(`'${p[0] === 'earth' ? 399 : ID[p[0]]}'`, '500@10', ts); [t, v] = fitMin(ts, h.map((x) => Math.hypot(...x) / AU)); }
  else { const a = await list(`'${ID[p[0]]}'`, '500@399', ts, 'LT+S'), b = await list(`'${p[1] ? ID[p[1]] : 10}'`, '500@399', ts, 'LT+S');
    if (e.kind === 'opposition' || e.kind === 'conjunction' || e.kind === 'inferior') { const y = ts.map((_, i) => wrap(lon(a[i]) - lon(b[i]) - (e.kind === 'opposition' ? 180 : 0))), k = y.findIndex((x, i) => i && x * y[i - 1] <= 0); t = k > 0 ? ts[k - 1] + (ts[k] - ts[k - 1]) * y[k - 1] / (y[k - 1] - y[k]) : NaN; v = Math.hypot(...a[3]) / AU; }
    else if (e.kind === 'closest') { const g = await list(`'${ID[p[0]]}'`, '500@399', ts); [t, v] = fitMin(ts, g.map((x) => Math.hypot(...x) / AU)); }
    else { const s = e.kind === 'east' || e.kind === 'west' ? -1 : 1; if (s > 0) { const y = fitMin(ts, ts.map((_, i) => deg(a[i], b[i]) ** 2)); t = y[0]; v = Math.sqrt(Math.max(0, y[1])); } else { const y = fitMin(ts, ts.map((_, i) => -deg(a[i], b[i]))); t = y[0]; v = -y[1]; } } }
  const o = out.get(e.kind) ?? { m: [], v: [] }, dm = (t - d) * 1440; o.m.push(Math.abs(dm)); o.v.push(Math.abs(v - e.v)); out.set(e.kind, o); console.log(e.id.padEnd(40), 'Horizons minus ours:', dm.toFixed(1), 'min;', 'value', e.v.toFixed(4), v.toFixed(4));
}
for (const [k, o] of out) console.log(k.padEnd(12), 'minutes:', stat(o.m), '| value:', stat(o.v));
