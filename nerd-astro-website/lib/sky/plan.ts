// Calculations of the planner: nights, rise and set, events of the sky for one place, best objects. No browser functions here: the file runs in a worker and in tests.
import * as A from 'astronomy-engine';
import { altaz, apparent, body, frame, moonsOf, refract, smallPos, solar, vecOf, type Frame, type Place, type Small, type SolarName } from './ephem';
import { SHOWERS } from './meteors';
import { RAD, add, angle, clamp, norm, sph, smooth, type V } from './vec';

const H = 36e5, DAY = 864e5;
const obs = (p: Place) => new A.Observer(p.lat, p.lon, p.alt || 0);
const ms = (t: A.AstroTime | null | undefined) => (t ? t.date.getTime() : null);
/** The last mean solar noon before a moment: nights are counted from noon to noon. */
export const noonBefore = (t: number, lon: number) => { const s = (12 - lon / 15) * H; return Math.floor((t - s) / DAY) * DAY + s; };

/* ---------- one night */
export type Span = [number, number];
export type Night = { start: number; end: number; set: number | null; rise: number | null; civil: Span | null; naut: Span | null; astro: Span | null; sunUp: boolean; noDark: boolean; moonrise: number | null; moonset: number | null; moonUpAtStart: boolean; frac: number; phase: number; dark: Span[] };
export function night(p: Place, t: number): Night {
  const start = noonBefore(t, p.lon), end = start + DAY, o = obs(p), S = A.Body.Sun, find = (dir: number, alt: number) => ms(alt === 0 ? A.SearchRiseSet(S, o, dir, new Date(start), 1) : A.SearchAltitude(S, o, dir, new Date(start), 1, alt));
  const span = (alt: number): Span | null => { const a = find(-1, alt), b = find(+1, alt); return a !== null && b !== null && b > a ? [a, b] : null; }, set = find(-1, 0), rise = find(+1, 0), mid = start + DAY / 2, sunAlt = (x: number) => { const f = frame(x, p); return altaz(f, solar(f, 'Sun', false).dir, false).alt; };
  let astro = span(-18); const always = !astro && sunAlt(start) < -18; if (always) astro = [start, end];
  const mr = ms(A.SearchRiseSet(A.Body.Moon, o, +1, new Date(start), 1)), me = ms(A.SearchRiseSet(A.Body.Moon, o, -1, new Date(start), 1)), f0 = frame(start, p), up0 = altaz(f0, solar(f0, 'Moon', false).dir).alt > 0, ph = A.MoonPhase(new Date(mid)), fr = (1 - Math.cos(ph * RAD)) / 2;
  const dark: Span[] = []; if (astro) { let up = up0, from = up0 ? null : start; const ev = ([[mr, true], [me, false]] as [number | null, boolean][]).filter((x): x is [number, boolean] => x[0] !== null).sort((a, b) => a[0] - b[0]); const push = (a: number, b: number) => { const x = Math.max(a, astro![0]), y = Math.min(b, astro![1]); if (y - x > 6e4) dark.push([x, y]); }; for (const [x, r] of ev) { if (r && !up) { push(from!, x); up = true; } else if (!r && up) { from = x; up = false; } } if (!up) push(from!, end); }
  return { start, end, set, rise, civil: span(-6), naut: span(-12), astro, sunUp: set === null && sunAlt(mid) > 0, noDark: !astro, moonrise: mr, moonset: me, moonUpAtStart: up0, frac: fr, phase: ph, dark };
}

/* ---------- rise, highest point, set */
export type Where = { kind: 'solar'; name: SolarName } | { kind: 'fixed'; dir: V } | { kind: 'small'; s: Small } | { kind: 'moon'; name: string; planet: SolarName };
export const dirAt = (f: Frame, w: Where): V => (w.kind === 'solar' ? solar(f, w.name, false).dir : w.kind === 'fixed' ? apparent(f, w.dir) : w.kind === 'small' ? smallPos(f, w.s).dir : moonsOf(f, solar(f, w.planet, false)).find((m) => m.name === w.name)!.dir);
export type Curve = { t0: number; step: number; alt: number[]; sun: number[]; moon: number[] };
export function curve(p: Place, w: Where, t0: number, n = 97, step = DAY / 96): Curve {
  const alt: number[] = [], sun: number[] = [], moon: number[] = [];
  for (let i = 0; i < n; i++) { const f = frame(t0 + i * step, p); alt.push(altaz(f, dirAt(f, w)).alt); sun.push(altaz(f, solar(f, 'Sun', false).dir, false).alt); moon.push(altaz(f, solar(f, 'Moon', false).dir).alt); }
  return { t0, step, alt, sun, moon };
}
export type RTS = { rise: number | null; set: number | null; top: number; topAlt: number; topAz: number; up: 'always' | 'never' | 'some' };
export function riseSet(p: Place, w: Where, t: number): RTS {
  const sun = w.kind === 'solar' && w.name === 'Sun', start = sun ? noonBefore(t + DAY / 2, p.lon) - DAY / 2 : noonBefore(t, p.lon), alt = (x: number) => { const f = frame(x, p); return altaz(f, dirAt(f, w), false).alt; };                       // the Sun: from midnight to midnight, everything else: one night let rise: number | null = null, set: number | null = null, up = 0;
  const N = 72, s = DAY / N, v = Array.from({ length: N + 1 }, (_, i) => alt(start + i * s)), lim = -34 / 60;
  const root = (a: number, b: number) => { const u = alt(b) > lim; for (let i = 0; i < 16; i++) { const m = (a + b) / 2; if (alt(m) > lim === u) b = m; else a = m; } return (a + b) / 2; };
  let k = 0; for (let i = 0; i <= N; i++) { if (v[i] > lim) up++; if (v[i] > v[k]) k = i; if (i && v[i - 1] <= lim && v[i] > lim && rise === null) rise = root(start + (i - 1) * s, start + i * s); if (i && v[i - 1] > lim && v[i] <= lim && set === null) set = root(start + (i - 1) * s, start + i * s); }
  if (w.kind === 'solar') { const o = obs(p), b = body(w.name); rise = ms(A.SearchRiseSet(b, o, +1, new Date(start), 1)); set = ms(A.SearchRiseSet(b, o, -1, new Date(start), 1)); }
  let a = start + (k - 1) * s, b = start + (k + 1) * s; for (let i = 0; i < 22; i++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if (alt(m1) < alt(m2)) a = m1; else b = m2; }
  const top = (a + b) / 2, f = frame(top, p), h = altaz(f, dirAt(f, w)); return { rise, set, top, topAlt: h.alt, topAz: h.az, up: up === N + 1 ? 'always' : up === 0 && rise === null ? 'never' : 'some' };
}

/* ---------- what is needed to see it */
export type Need = { level: 'eye' | 'bino' | 'scope' | 'hard'; ap: number };
/** Rough rule: limit of the eye + gain of the aperture; extended objects need a reserve that grows with their size. */
export function need(mag: number | null, sizeMin: number | null, nelm: number): Need | null {
  if (mag === null) return null; const m = mag + (sizeMin ? clamp(0.9 + 0.75 * Math.log10(Math.max(sizeMin, 1)), 0.9, 2.2) : 0);
  if (m <= nelm - 0.3) return { level: 'eye', ap: 7 }; if (m <= nelm + 3.6) return { level: 'bino', ap: 50 }; const ap = 7 * 10 ** ((m + 0.4 - nelm) / 5); return { level: ap > 400 ? 'hard' : 'scope', ap: [70, 100, 150, 200, 250, 300, 400].find((x) => x >= ap) ?? Math.round(ap / 100) * 100 };
}

/* ---------- events */
export type Seen = { t: number; alt: number; az: number; sep?: number } | null;
export type Ev =
  | { k: 'phase'; t: number; q: 0 | 1 | 2 | 3 } | { k: 'lunar'; t: number; type: 'penumbral' | 'partial' | 'total'; mag: number; pen: Span; par: Span | null; tot: Span | null; seen: Seen }
  | { k: 'solar'; t: number; type: 'partial' | 'annular' | 'total'; obsc: number; from: number; to: number; core: Span | null; alt: number } | { k: 'solarFar'; t: number; type: string }
  | { k: 'conj'; t: number; a: string; b: string; sep: number; seen: Seen } | { k: 'occ'; t: number; b: string; from: number | null; to: number | null; graze: boolean; altA: number; day: boolean; seen: Seen }
  | { k: 'opp'; t: number; b: SolarName; mag: number } | { k: 'elong'; t: number; b: SolarName; deg: number; east: boolean; seen: Seen } | { k: 'season'; t: number; n: 0 | 1 | 2 | 3 }
  | { k: 'shower'; t: number; code: string; zhr: number; moon: number; best: { t: number; alt: number; rate: number } | null };
export type EvKind = Ev['k'];
export const STARS: [string, number, number][] = [['Pleiades', 56.75, 24.12], ['Aldebaran', 68.98, 16.509], ['Pollux', 116.329, 28.026], ['Beehive', 130.1, 19.62], ['Regulus', 152.093, 11.967], ['Spica', 201.298, -11.161], ['Antares', 247.352, -26.432]];
const PL: SolarName[] = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];

/** A good moment to look near t (within 14 h): dark enough, as close to t as possible, but rather later than just above the horizon. */
export function seenFrom(p: Place, t: number, w: Where, w2?: Where, dark = -6, span = 14): Seen {
  let best: Seen = null, cost = 1e9;
  for (let i = 0; i <= span * 4 && i / 4 < cost; i++) for (const s of i ? [-1, 1] : [1]) { const x = t + s * i * 15 * 6e4, f = frame(x, p); if (altaz(f, solar(f, 'Sun', false).dir, false).alt > dark) continue; const d = dirAt(f, w), h = altaz(f, d); if (h.alt < 5) continue; const d2 = w2 && dirAt(f, w2); if (d2 && altaz(f, d2).alt < 4) continue; const c = i / 4 + Math.max(0, 20 - h.alt) * 0.3; if (c < cost) { cost = c; best = { t: x, alt: h.alt, az: h.az, ...(d2 ? { sep: angle(d, d2) / RAD } : {}) }; } }
  return best;
}
const min1 = (f: (t: number) => number, a: number, b: number) => { const g = 0.381966; for (let i = 0; i < 44 && b - a > 500; i++) { const m1 = a + g * (b - a), m2 = b - g * (b - a); if (f(m1) < f(m2)) b = m2; else a = m1; } return (a + b) / 2; };
const geo = (b: SolarName, t: number): V => { const x = new Date(t); return norm(vecOf(b === 'Moon' ? A.GeoMoon(x) : A.GeoVector(body(b), x, true))); };

export function events(p: Place, from: number, to: number, progress?: (x: number) => void): Ev[] {
  const out: Ev[] = [], o = obs(p), D0 = new Date(from), put = (e: Ev) => { if (e.t >= from && e.t < to) out.push(e); };
  for (let q = A.SearchMoonQuarter(new Date(from - DAY)); ms(q.time)! < to; q = A.NextMoonQuarter(q)) put({ k: 'phase', t: ms(q.time)!, q: q.quarter as 0 });
  for (let e = A.SearchLunarEclipse(new Date(from - 2 * DAY)); ms(e.peak)! < to; e = A.NextLunarEclipse(e.peak)) { const t = ms(e.peak)!, s = (m: number): Span | null => (m ? [t - m * 6e4, t + m * 6e4] : null); const span = s(e.sd_penum)!, f = (x: number) => { const F = frame(x, p); return altaz(F, solar(F, 'Moon', false).dir); }; let seen: Seen = null; for (const x of [t, span[0] + (t - span[0]) / 2, t + (span[1] - t) / 2, ...(e.sd_partial ? [t - e.sd_partial * 5.4e4, t + e.sd_partial * 5.4e4] : [])]) { const h = f(x); if (h.alt > 0 && !seen) seen = { t: x, alt: h.alt, az: h.az }; } put({ k: 'lunar', t, type: e.kind as 'total', mag: e.obscuration, pen: span, par: s(e.sd_partial), tot: s(e.sd_total), seen }); }
  const local = new Set<number>(); for (let e = A.SearchLocalSolarEclipse(D0, o); ms(e.peak.time)! < to; e = A.NextLocalSolarEclipse(e.peak.time, o)) { const t = ms(e.peak.time)!; if (Math.max(e.partial_begin.altitude, e.peak.altitude, e.partial_end.altitude) < 0) continue; local.add(Math.round(t / DAY)); put({ k: 'solar', t, type: e.kind as 'total', obsc: e.obscuration, from: ms(e.partial_begin.time)!, to: ms(e.partial_end.time)!, core: e.total_begin && e.total_end ? [ms(e.total_begin.time)!, ms(e.total_end.time)!] : null, alt: e.peak.altitude }); }
  for (let e = A.SearchGlobalSolarEclipse(D0); ms(e.peak)! < to; e = A.NextGlobalSolarEclipse(e.peak)) { const d = Math.round(ms(e.peak)! / DAY); if (!local.has(d) && !local.has(d - 1) && !local.has(d + 1)) put({ k: 'solarFar', t: ms(e.peak)!, type: e.kind }); }
  progress?.(0.15);
  for (let y = new Date(from).getUTCFullYear(); y <= new Date(to).getUTCFullYear(); y++) { const s = A.Seasons(y); [s.mar_equinox, s.jun_solstice, s.sep_equinox, s.dec_solstice].forEach((t, i) => put({ k: 'season', t: ms(t)!, n: i as 0 })); }
  for (const b of ['Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'] as SolarName[]) for (let t = A.SearchRelativeLongitude(body(b), 0, D0); ms(t)! < to; t = A.SearchRelativeLongitude(body(b), 0, t.AddDays(30))) put({ k: 'opp', t: ms(t)!, b, mag: A.Illumination(body(b), t).mag });
  for (const b of ['Mercury', 'Venus'] as SolarName[]) for (let e = A.SearchMaxElongation(body(b), D0); ms(e.time)! < to; e = A.SearchMaxElongation(body(b), e.time.AddDays(5))) put({ k: 'elong', t: ms(e.time)!, b, deg: e.elongation, east: e.visibility === 'evening', seen: seenFrom(p, ms(e.time)!, { kind: 'solar', name: b }) });
  progress?.(0.25);
  // planets with planets and bright stars: daily steps, seen from the centre of the Earth
  const days = Math.ceil((to - from) / DAY) + 3, T = Array.from({ length: days }, (_, i) => from - DAY + i * DAY), pos = new Map<string, V[]>(); for (const b of PL) pos.set(b, T.map((t) => geo(b, t))); const sun = T.map((t) => geo('Sun', t)), stars = STARS.map(([n, ra, de]) => [n, sph(ra, de)] as [string, V]);
  const closest = (a: SolarName, bn: string, bv: V | null, max: number) => { const P = pos.get(a)!, Q = bv ? null : pos.get(bn)!, s = (i: number) => angle(P[i], Q ? Q[i] : bv!); for (let i = 1; i < days - 1; i++) { const x = s(i); if (x > 4.5 * max * RAD || x >= s(i - 1) || x > s(i + 1)) continue; const f = (t: number) => angle(geo(a, t), bv ?? geo(bn as SolarName, t)), t = min1(f, T[i - 1], T[i + 1]), sep = f(t) / RAD; if (sep > max || angle(P[i], sun[i]) < 9 * RAD) continue; put({ k: 'conj', t, a, b: bn, sep, seen: seenFrom(p, t, { kind: 'solar', name: a }, bv ? { kind: 'fixed', dir: bv } : { kind: 'solar', name: bn as SolarName }) }); } };
  for (let i = 0; i < PL.length; i++) { for (let j = i + 1; j < PL.length; j++) closest(PL[i], PL[j], null, PL[j] === 'Uranus' || PL[j] === 'Neptune' ? 1.5 : 4); if (i < 5) for (const [n, v] of stars) closest(PL[i], n, v, n === 'Pleiades' || n === 'Beehive' ? 3 : 2.5); }
  progress?.(0.5);
  // the Moon, seen from the place
  const st = 3 * H, n = Math.ceil((to - from) / st) + 2, frames = Array.from({ length: n }, (_, i) => { const x = new Date(from + (i - 1) * st), ob = vecOf(A.ObserverVector(x, o, false)), m = norm(add(vecOf(A.GeoMoon(x)), ob, -1)); return { t: from + (i - 1) * st, m }; });
  const things: { n: string; at: (t: number) => V; where: Where; pl: boolean }[] = [...PL.map((b) => ({ n: b as string, at: (t: number) => geo(b, t), where: { kind: 'solar', name: b } as Where, pl: true })), ...stars.map(([nm, v]) => ({ n: nm, at: () => v, where: { kind: 'fixed', dir: v } as Where, pl: false }))];
  const topo = (t: number) => { const f = frame(t, p), s = solar(f, 'Moon', false); return { f, s }; };
  things.forEach((th, q) => {
    progress?.(0.5 + 0.45 * q / things.length); const grid = th.pl ? Array.from({ length: Math.ceil(n / 8) + 2 }, (_, i) => th.at(from + (i * 8 - 1) * st)) : null, rough = (i: number) => { if (!grid) return th.at(0); const x = i / 8, a = Math.floor(x); return norm(add(grid[a], add(grid[a + 1], grid[a], -1), x - a)); };
    const s = (i: number) => angle(frames[i].m, rough(i)); let a = s(0), b = s(1);
    for (let i = 1; i < n - 1; i++) { const c = s(i + 1); if (b < 7 * RAD && b < a && b <= c) {
      const sep = (t: number) => { const { f, s: m } = topo(t); return angle(m.dir, dirAt(f, th.where)); }, t = min1(sep, frames[i - 1].t, frames[i + 1].t), d = sep(t), { f, s: m } = topo(t), el = angle(m.dir, solar(f, 'Sun', false).dir) / RAD, far = th.n === 'Uranus' || th.n === 'Neptune';
      if (d < m.rad * 1.02 && el > 4 && th.n !== 'Beehive' && th.n !== 'Pleiades') { const edge = (x0: number, x1: number) => { let u = x0, v = x1; for (let k = 0; k < 22; k++) { const mid = (u + v) / 2, z = topo(mid), inn = angle(z.s.dir, dirAt(z.f, th.where)) < z.s.rad; if (inn === (x1 > x0)) u = mid; else v = mid; } return (u + v) / 2; }, graze = d > m.rad * 0.97, from2 = graze && d > m.rad ? null : edge(t - 1.5 * H, t), to2 = graze && d > m.rad ? null : edge(t, t + 1.5 * H), up = (x: number | null) => { if (x === null) return -90; const F = frame(x, p); return altaz(F, dirAt(F, th.where)).alt; }, hA = Math.max(up(from2), up(to2)), s2 = frame(from2 ?? t, p); if (hA > 0) { const day = altaz(s2, solar(s2, 'Sun', false).dir, false).alt > -4; const F = frame(up(from2) > 0 ? from2! : to2 ?? t, p), h = altaz(F, dirAt(F, th.where)); put({ k: 'occ', t, b: th.n, from: from2, to: to2, graze, altA: up(from2), day, seen: { t: F.ms, alt: h.alt, az: h.az } }); a = b; b = c; continue; } }
      if (d < (far ? 1.2 : th.pl ? 6 : 3.5) * RAD && el > 10) { const seen = seenFrom(p, t, { kind: 'solar', name: 'Moon' }, th.where); if (!far || seen) put({ k: 'conj', t, a: 'Moon', b: th.n, sep: d / RAD, seen }); }
    } a = b; b = c; }
  });
  // meteor showers: solar longitude for the equinox J2000
  for (let y = new Date(from).getUTCFullYear() - 1; y <= new Date(to).getUTCFullYear(); y++) for (const s of SHOWERS) { const [m, d] = s.from.split('-').map(Number), prec = (y + m / 12 - 2000) * 0.013969, t0 = Date.UTC(y, m - 1, d) - 3 * DAY, t = ms(A.SearchSunLongitude((s.lon + prec) % 360, new Date(t0), 90)); if (t === null || t < from || t >= to) continue;
    const N = night(p, t), dir = sph(s.ra, s.de); let best: { t: number; alt: number; rate: number } | null = null; const w = N.naut ?? N.civil; let a = t; if (w) a = clamp(t, w[0], w[1]); if (w) for (let x = w[0]; x <= w[1]; x += 9e5) { const f = frame(x, p), h = altaz(f, apparent(f, dir)).alt; if (h < 5) continue; const ma = altaz(f, solar(f, 'Moon', false).dir).alt, lose = ma > 0 ? Math.max(0.2, 1 - 0.8 * N.frac ** 1.5 * smooth(0, 30, ma)) : 1, v = s.zhr * Math.sin(h * RAD) * lose * Math.exp(-Math.abs(x - t) / DAY / 1.5) + 1e-3 * h; if (!best || v > best.rate) best = { t: x, alt: h, rate: v }; } void a; put({ k: 'shower', t, code: s.code, zhr: s.zhr, moon: N.frac, best }); }
  progress?.(1); return out.sort((a, b) => a.t - b.t);
}

/* ---------- best objects of a night */
export type Cand = { key: string; dir: V; mag: number | null; size: number | null; sb: number | null; known: number; kind: string };
export type Best = { key: string; score: number; top: number; alt: number; az: number; from: number; to: number; hours: number; moonSep: number };
/** ground: altitude of the skyline in an azimuth; limit: faintest star of the equipment; photo: rank by the time above 30 degrees in darkness. */
export function bestOf(p: Place, t: number, list: Cand[], o: { ground: (az: number) => number; nelm: number; limit: number; photo: boolean }): Best[] {
  const N = night(p, t), w = N.astro ?? N.naut ?? N.civil; if (!w) return []; const n = Math.max(2, Math.min(60, Math.round((w[1] - w[0]) / 12e5) + 1)), F = Array.from({ length: n }, (_, i) => { const f = frame(w[0] + (w[1] - w[0]) * i / (n - 1), p), m = solar(f, 'Moon', false); return { f, m: m.dir, ma: altaz(f, m.dir).alt }; }), step = (w[1] - w[0]) / (n - 1) / H, out: Best[] = [];
  for (const c of list) {
    const ext = c.size ? clamp(0.9 + 0.75 * Math.log10(Math.max(c.size, 1)), 0.9, 2.2) : 0, mag = c.mag ?? (c.size ? clamp(11 - 2 * Math.log10(c.size), 6, 11) : 12), spare = o.limit - mag - ext; if (!o.photo && spare < 0) continue;
    let top = -1, alt = -90, az = 0, a = 0, b = 0, hrs = 0, ms0 = 180, moonHit = 0; for (const x of F) { const h = altaz(x.f, apparent(x.f, c.dir)); if (h.alt > alt) { alt = h.alt; top = x.f.ms; az = h.az; } const low = Math.max(o.photo ? 30 : 18, o.ground(h.az) + 3); if (h.alt > low) { if (!a) a = x.f.ms; b = x.f.ms; hrs += step; const s = angle(c.dir, x.m) / RAD; if (x.ma > 0) { ms0 = Math.min(ms0, s); moonHit += N.frac * step * (s < 25 ? 1.4 : s < 60 ? 1 : 0.8); } } }
    if (!a || alt < Math.max(o.photo ? 33 : 22, 0)) continue; const faint = c.kind === 'OCl' || c.kind === 'Double' ? 0.35 : c.kind === 'GCl' || c.kind === 'PN' ? 0.55 : 1, sky = 1 - faint * clamp((6.6 - o.nelm) / 4, 0, 0.85) * (o.photo ? 0.5 : 1), moon = 1 - faint * 0.8 * clamp(moonHit / Math.max(hrs, 0.3), 0, 1), bright = o.photo ? clamp(0.5 + (c.size ?? 1) / 60, 0.5, 1) : clamp(0.35 + spare / 6, 0.35, 1);
    out.push({ key: c.key, score: Math.sin(alt * RAD) ** 1.5 * sky * moon * bright * (0.55 + 0.45 * c.known) * (o.photo ? clamp(hrs / 5, 0.15, 1) : 1), top, alt, az, from: a, to: b, hours: hrs, moonSep: ms0 });
  }
  return out.sort((x, y) => y.score - x.score);
}
/** Dark hours without the Moon for every night of a month or more: for the calendar. */
export const darkHours = (n: Night) => n.dark.reduce((s, [a, b]) => s + (b - a) / H, 0);
export { refract };
/* ---------- planets of one night */
export type PlanetNight = { name: SolarName; t: number; alt: number; az: number; mag: number; from: number; to: number; rise: number | null; set: number | null };
export function planetsOf(p: Place, t: number): PlanetNight[] {
  const N = night(p, t), w = N.civil; if (!w) return []; const n = Math.max(2, Math.ceil((w[1] - w[0]) / 9e5)), F = Array.from({ length: n + 1 }, (_, i) => frame(w[0] + (w[1] - w[0]) * i / n, p)), out: PlanetNight[] = [];
  for (const name of PL) { let a = 0, b = 0, top = -90, tt = 0, az = 0; for (const f of F) { const h = altaz(f, solar(f, name, false).dir); if (h.alt < 4) continue; if (!a) a = f.ms; b = f.ms; if (h.alt > top) { top = h.alt; tt = f.ms; az = h.az; } } if (!a) continue; const mag = solar(frame(tt, p), name).mag; if (name === 'Mercury' && top < 6) continue; const r = riseSet(p, { kind: 'solar', name }, t); out.push({ name, t: tt, alt: top, az, mag, from: a, to: b, rise: r.rise, set: r.set }); }
  return out;
}
