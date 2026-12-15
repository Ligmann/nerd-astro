// The Moon for a moment and a place, computed on the device with astronomy-engine (Don Cross, MIT). All times are milliseconds, UTC.
import {
  AngleBetween, Body, DefineStar, Equator, GeoMoon, GeoVector, Horizon, Illumination, MakeTime, MoonPhase, NextLunarApsis, NextLunarEclipse, NextMoonQuarter, Observer, ObserverVector, RotationAxis,
  SearchLunarApsis, SearchLunarEclipse, SearchMoonPhase, SearchMoonQuarter, SearchRiseSet, Seasons, SiderealTime, type AstroTime, type LunarEclipseInfo,
} from 'astronomy-engine';

export type Site = { lat: number; lon: number; name?: string };
export type V3 = [number, number, number];
export const RAD = Math.PI / 180, AU = 149597870.7, RM = 1737.4, DAY = 86400e3;
export const MEAN_DISTANCE = 384400; // km, the usual rounded mean
export const SYNODIC = 29.530588;
const wrap180 = (d: number) => ((d + 540) % 360 + 360) % 360 - 180;
const wrap360 = (d: number) => (d % 360 + 360) % 360;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };
const v3 = (v: { x: number; y: number; z: number }): V3 => [v.x, v.y, v.z];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Axes fixed in the Moon (x to 0 N 0 E, z to the north pole) in J2000 equatorial coordinates. */
export function axes(t: AstroTime): [V3, V3, V3] {
  const r = RotationAxis(Body.Moon, t), z = v3(r.north), w = r.spin * RAD, a = r.ra * 15 * RAD;
  const n: V3 = [-Math.sin(a), Math.cos(a), 0], m = cross(z, n);
  const x: V3 = [0, 1, 2].map((i) => Math.cos(w) * n[i] + Math.sin(w) * m[i]) as V3;
  return [x, cross(z, x), z];
}
const toLatLon = (d: V3, [x, y, z]: [V3, V3, V3]) => { const u = unit(d); return { lat: Math.asin(dot(u, z)) / RAD, lon: Math.atan2(dot(u, y), dot(u, x)) / RAD }; };

export type MoonNow = {
  t: number; phase: number; /** days since the new moon */ age: number; fraction: number; waxing: boolean;
  km: number; /** from the visitor's place */ kmTopo: number | null; /** apparent diameter in degrees, from the place or the centre of the Earth */ diameter: number;
  /** point of the Moon facing the observer (libration) */ lib: { lat: number; lon: number }; sun: { lat: number; lon: number };
  /** direction of the Moon's north pole on the sky, degrees from celestial north to the east */ axis: number;
  /** direction of the zenith at the Moon, same convention */ zenith: number | null;
  alt: number | null; az: number | null; sunAlt: number | null; earth: V3;
};

export function moonAt(ms: number, site: Site | null): MoonNow {
  const t = MakeTime(new Date(ms)), g = v3(GeoMoon(t)), ax = axes(t);
  const obs = site ? new Observer(site.lat, site.lon, 0) : null;
  const o: V3 = obs ? v3(ObserverVector(t, obs, false)) : [0, 0, 0];
  const d = sub(g, o), s = sub(v3(GeoVector(Body.Sun, t, true)), g);
  const toObs: V3 = [-d[0], -d[1], -d[2]], fraction = (1 + dot(unit(toObs), unit(s))) / 2, phase = MoonPhase(t), km = len(g) * AU, kmT = len(d) * AU;
  const last = SearchMoonPhase(0, t, -35);
  // axis angle: the pole projected on the sky; north and east there from the direction to the Moon
  const u = unit(d), east = unit(cross([0, 0, 1], u)), north = cross(u, east);
  const pa = (v: V3) => wrap360(Math.atan2(dot(v, east), dot(v, north)) / RAD);
  let alt = null, az = null, zenith = null, sunAlt = null;
  if (obs) {
    const e = Equator(Body.Moon, t, obs, true, true), h = Horizon(t, obs, e.ra, e.dec, 'normal');
    alt = h.altitude; az = h.azimuth;
    const es = Equator(Body.Sun, t, obs, true, true);
    sunAlt = Horizon(t, obs, es.ra, es.dec, 'normal').altitude;
    const ha = (SiderealTime(t) + obs.longitude / 15 - e.ra) * 15 * RAD, la = obs.latitude * RAD, de = e.dec * RAD;
    zenith = wrap360(Math.atan2(Math.sin(ha), Math.tan(la) * Math.cos(de) - Math.sin(de) * Math.cos(ha)) / RAD);
  }
  return {
    t: ms, phase, age: last ? (ms - last.date.getTime()) / DAY : phase / 360 * SYNODIC, fraction, waxing: phase < 180, km, kmTopo: obs ? kmT : null,
    diameter: 2 * Math.asin(RM / (obs ? kmT : km)) / RAD, lib: toLatLon(toObs, ax), sun: toLatLon(s, ax), axis: pa(ax[2]), zenith, alt, az, sunAlt,
    earth: [-dot(g, ax[0]) * AU / RM, -dot(g, ax[1]) * AU / RM, -dot(g, ax[2]) * AU / RM],
  };
}
/** Only the Sun, for searches: the point of the Moon where it stands in the zenith. */
export function subsolar(ms: number) {
  const t = MakeTime(new Date(ms));
  return toLatLon(sub(v3(GeoVector(Body.Sun, t, true)), v3(GeoMoon(t))), axes(t));
}
/** Height of the Sun over a place on the Moon, degrees, on a smooth sphere. */
export function sunHeight(lat: number, lon: number, sun: { lat: number; lon: number }) {
  return Math.asin(Math.max(-1, Math.min(1, Math.sin(lat * RAD) * Math.sin(sun.lat * RAD) + Math.cos(lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos((lon - sun.lon) * RAD)))) / RAD;
}
/** Angle between two points of the Moon, degrees. */
export const apart = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => 90 - sunHeight(a.lat, a.lon, b);

/** When the Sun stands `height` degrees over a place in the morning (rising) or evening, after `from`. */
export function sunAtHeight(lat: number, lon: number, height: number, rising: boolean, from: number): number | null {
  const f = (t: number) => sunHeight(lat, lon, subsolar(t)) - height, step = DAY / 2;
  for (let a = from, fa = f(a), i = 0; i < 64; i++) {
    const b = a + step, fb = f(b);
    if (rising ? fa < 0 && fb >= 0 : fa > 0 && fb <= 0) {
      let lo = a, hi = b;
      for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if ((f(m) < 0) === (fa < 0)) lo = m; else hi = m; }
      return hi;
    }
    a = b; fa = fb;
  }
  return null;
}

export type RiseSet = { rise: number | null; set: number | null };
/** Rising and setting of the Moon between two moments (normally a local day). */
export function riseSet(site: Site, from: number, to: number, body: Body = Body.Moon): RiseSet {
  const o = new Observer(site.lat, site.lon, 0), days = (to - from) / DAY, a = new Date(from);
  const r = SearchRiseSet(body, o, +1, a, days), s = SearchRiseSet(body, o, -1, a, days);
  return { rise: r ? r.date.getTime() : null, set: s ? s.date.getTime() : null };
}
export const nextRiseSet = (site: Site, from: number) => riseSet(site, from, from + 3 * DAY);

/** Next hours when the Moon is over 10 degrees and the Sun is at least 6 degrees below the horizon. */
export function nextDarkView(site: Site, from: number, until: number): [number, number] | null {
  const o = new Observer(site.lat, site.lon, 0), alt = (b: Body, t: number) => { const tt = new Date(t), e = Equator(b, tt, o, true, true); return Horizon(tt, o, e.ra, e.dec, 'normal').altitude; };
  let start = 0;
  for (let t = from; t < until; t += 20 * 60e3) {
    const ok = alt(Body.Moon, t) > 10 && alt(Body.Sun, t) < -6;
    if (ok && !start) start = t;
    if (start && (!ok || t - start > 12 * 36e5)) return [start, t];
  }
  return start ? [start, until] : null;
}

export type Quarter = { q: 0 | 1 | 2 | 3; t: number };
export function quarters(from: number, to: number): Quarter[] {
  const out: Quarter[] = [];
  for (let m = SearchMoonQuarter(new Date(from)); m.time.date.getTime() < to; m = NextMoonQuarter(m)) out.push({ q: m.quarter as Quarter['q'], t: m.time.date.getTime() });
  return out;
}
export type Apsis = { near: boolean; t: number; km: number };
export function apsides(from: number, to: number): Apsis[] {
  const out: Apsis[] = [];
  for (let a = SearchLunarApsis(new Date(from)); a.time.date.getTime() < to; a = NextLunarApsis(a)) out.push({ near: a.kind === 0, t: a.time.date.getTime(), km: a.dist_km });
  return out;
}
export const distance = (ms: number) => GeoMoon(new Date(ms)).Length() * AU;

/** Rules for a supermoon. The word has no official definition; these three are in common use. */
export const NEAR_KM = 360000, FAR_KM = 405000;
export type Full = { t: number; km: number; /** 1 = at perigee, 0 = at apogee of its own orbit */ near: number; /** within 90 % of the closest approach of that orbit (Nolle, as computed by Espenak) */ nolle: boolean; /** closer than 360 000 km */ fixed: boolean; /** closest full moon of its year */ closest: boolean; micro: boolean; farthest: boolean; perigee: Apsis; full: boolean };
export function syzygies(from: number, to: number, full = true): Full[] {
  const ap = apsides(from - 45 * DAY, to + 45 * DAY), out: Full[] = [];
  const year = (t: number) => new Date(t).getUTCFullYear();
  const a0 = Date.UTC(year(from), 0, 1), b0 = Date.UTC(year(to - 1) + 1, 0, 1), lo = Math.min(from, a0), hi = Math.max(to, b0);
  const ap2 = lo < from || hi > to ? apsides(lo - 45 * DAY, hi + 45 * DAY) : ap;
  for (const q of quarters(lo, hi)) {
    if (q.q !== (full ? 2 : 0)) continue;
    const km = distance(q.t), by = (near: boolean) => ap2.filter((x) => x.near === near).reduce((m, x) => (Math.abs(x.t - q.t) < Math.abs(m.t - q.t) ? x : m));
    const p = by(true), f = by(false), near = (f.km - km) / (f.km - p.km);
    out.push({ t: q.t, km, near, nolle: near >= 0.9, fixed: km < NEAR_KM, closest: false, micro: km > FAR_KM, farthest: false, perigee: p, full });
  }
  for (const y of new Set(out.map((x) => year(x.t)))) {
    const s = out.filter((x) => year(x.t) === y);
    s.reduce((a, b) => (b.km < a.km ? b : a)).closest = true;
    s.reduce((a, b) => (b.km > a.km ? b : a)).farthest = true;
  }
  return out.filter((x) => x.t >= from && x.t < to);
}

/* ---------- lunar eclipses ---------- */
export type Eclipse = { kind: 'total' | 'partial' | 'penumbral'; t: number; /** P1 U1 U2 U3 U4 P4 */ c: { p1: number; u1: number | null; u2: number | null; u3: number | null; u4: number | null; p4: number }; mag: number; penMag: number; path: { t: number; x: number; y: number }[]; umbra: number; penumbra: number; moon: number };
/** The Moon against the shadow of the Earth: degrees east and north of the shadow axis, and the radii (degrees). */
function shadow(ms: number) {
  const t = MakeTime(new Date(ms)), m = v3(GeoMoon(t)), s = v3(GeoVector(Body.Sun, t, true)), ds = len(s) * AU, dm = len(m) * AU;
  const u = unit(m), a = unit([-s[0], -s[1], -s[2]]), east = unit(cross([0, 0, 1], a)), north = cross(a, east);
  const piM = Math.asin(6378.14 / dm) / RAD, piS = Math.asin(6378.14 / ds) / RAD, sd = Math.asin(695700 / ds) / RAD;
  // size of the shadow after Danjon: parallax of the Moon enlarged by 1 %
  return { x: Math.asin(dot(u, east)) / RAD, y: Math.asin(dot(u, north)) / RAD, umbra: 1.01 * piM + piS - sd, penumbra: 1.01 * piM + piS + sd, moon: Math.asin(RM / dm) / RAD };
}
function eclipse(e: LunarEclipseInfo): Eclipse {
  const peak = e.peak.date.getTime(), f = (t: number, r: (s: ReturnType<typeof shadow>) => number) => { const s = shadow(t); return Math.hypot(s.x, s.y) - r(s); };
  const edge = (r: (s: ReturnType<typeof shadow>) => number, dir: 1 | -1): number | null => {
    if (f(peak, r) >= 0) return null;
    let a = peak, b = peak + dir * 4 * 36e5;
    for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (f(m, r) < 0) a = m; else b = m; }
    return (a + b) / 2;
  };
  const out = (s: ReturnType<typeof shadow>) => s.umbra + s.moon, inn = (s: ReturnType<typeof shadow>) => s.umbra - s.moon, pen = (s: ReturnType<typeof shadow>) => s.penumbra + s.moon;
  const s = shadow(peak), g = Math.hypot(s.x, s.y);
  const c = { p1: edge(pen, -1) ?? peak, u1: edge(out, -1), u2: edge(inn, -1), u3: edge(inn, 1), u4: edge(out, 1), p4: edge(pen, 1) ?? peak };
  const path = Array.from({ length: 25 }, (_, i) => { const t = c.p1 + (c.p4 - c.p1) * i / 24, q = shadow(t); return { t, x: q.x, y: q.y }; });
  return { kind: c.u2 ? 'total' : c.u1 ? 'partial' : 'penumbral', t: peak, c, mag: (s.umbra + s.moon - g) / (2 * s.moon), penMag: (s.penumbra + s.moon - g) / (2 * s.moon), path, umbra: s.umbra, penumbra: s.penumbra, moon: s.moon };
}
export function eclipses(from: number, to: number): Eclipse[] {
  const out: Eclipse[] = [];
  for (let e = SearchLunarEclipse(new Date(from)); e.peak.date.getTime() < to; e = NextLunarEclipse(e.peak)) out.push(eclipse(e));
  return out;
}
export const altitude = (ms: number, site: Site, body: Body = Body.Moon) => {
  const t = new Date(ms), o = new Observer(site.lat, site.lon, 0), e = Equator(body, t, o, true, true);
  return Horizon(t, o, e.ra, e.dec, 'normal');
};
/** What the place sees: all of it, a part, or nothing (the Moon is under the horizon). */
export function seen(e: Eclipse, site: Site): 'all' | 'part' | 'none' {
  const a = e.c.u1 ?? e.c.p1, b = e.c.u4 ?? e.c.p4;
  let up = 0, n = 0;
  for (let i = 0; i <= 16; i++) { n++; if (altitude(a + (b - a) * i / 16, site).altitude > 0) up++; }
  return up === n ? 'all' : up ? 'part' : 'none';
}

/* ---------- meetings with planets and stars ---------- */
export const STARS = { aldebaran: [4.598677, 16.509302, 65.3], regulus: [10.139531, 11.967209, 79.3], spica: [13.419883, -11.161322, 250], antares: [16.490128, -26.432002, 550], pleiades: [3.791411, 24.105136, 440] } as const;
export const PLANETS = { mercury: Body.Mercury, venus: Body.Venus, mars: Body.Mars, jupiter: Body.Jupiter, saturn: Body.Saturn, uranus: Body.Uranus, neptune: Body.Neptune } as const;
export type Target = keyof typeof STARS | keyof typeof PLANETS;
const SLOT: Record<keyof typeof STARS, Body> = { aldebaran: Body.Star1, regulus: Body.Star2, spica: Body.Star3, antares: Body.Star4, pleiades: Body.Star5 };
for (const [k, [ra, dec, ly]] of Object.entries(STARS)) DefineStar(SLOT[k as keyof typeof STARS], ra, dec, ly);
const bodyOf = (k: Target) => (k in SLOT ? SLOT[k as keyof typeof STARS] : PLANETS[k as keyof typeof PLANETS]);

export type Meeting = { who: Target; t: number; /** smallest angle between the centre of the Moon and the body, degrees */ sep: number; /** Moon radius then */ moon: number; elongation: number; /** geocentric (no place) or seen from the place */ local: boolean; alt: number | null; sunAlt: number | null; /** the moment in the dark, Moon up, nearest to the closest approach, if the angle is still under 5 degrees */ best?: { t: number; sep: number; alt: number }; hidden?: { from: number; to: number; fromAlt: number; toAlt: number; fromSun: number; toSun: number } };
function pair(who: Target, site: Site | null) {
  const b = bodyOf(who), o = site ? new Observer(site.lat, site.lon, 0) : null;
  return (ms: number) => {
    const t = MakeTime(new Date(ms)), p = o ? ObserverVector(t, o, false) : null;
    const m = v3(GeoMoon(t)), q = v3(GeoVector(b, t, true)), off: V3 = p ? v3(p) : [0, 0, 0], a = sub(m, off), c = sub(q, off);
    return { sep: Math.acos(Math.min(1, dot(unit(a), unit(c)))) / RAD, moon: Math.asin(RM / (len(a) * AU)) / RAD };
  };
}
export function meetings(who: Target, from: number, to: number, site: Site | null): Meeting[] {
  const b = bodyOf(who), geo = pair(who, null), f = site ? pair(who, site) : geo, out: Meeting[] = [];
  const lonDiff = (ms: number) => { const t = MakeTime(new Date(ms)), m = GeoMoon(t), q = GeoVector(b, t, true); return wrap180((Math.atan2(m.y, m.x) - Math.atan2(q.y, q.x)) / RAD); };
  for (let a = from - DAY, fa = lonDiff(a); a < to + DAY;) {
    const step = Math.max(0.5, -fa / 15) * DAY, c = a + Math.min(step, 3 * DAY), fc = lonDiff(c);
    if (fa < 0 && fc >= 0 && fc - fa < 90) {
      let lo = a, hi = c;
      for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (lonDiff(m) < 0) lo = m; else hi = m; }
      // smallest angle within a few hours of the same right ascension
      lo -= 7 * 36e5; hi += 7 * 36e5;
      for (let k = 0; k < 34; k++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (f(m1).sep < f(m2).sep) hi = m2; else lo = m1; }
      const t = (lo + hi) / 2, s = f(t);
      if (t >= from && t < to) {
        const tt = MakeTime(new Date(t)), el = AngleBetween(GeoVector(Body.Sun, tt, true), GeoVector(b, tt, true));
        const x: Meeting = { who, t, sep: s.sep, moon: s.moon, elongation: el, local: !!site, alt: site ? altitude(t, site).altitude : null, sunAlt: site ? altitude(t, site, Body.Sun).altitude : null };
        if (site && s.sep < s.moon) {
          const edge = (dir: 1 | -1) => { let p = t, q = t + dir * 2 * 36e5; for (let k = 0; k < 20; k++) { const m = (p + q) / 2, z = f(m); if (z.sep < z.moon) p = m; else q = m; } return (p + q) / 2; };
          const A = edge(-1), B = edge(1);
          x.hidden = { from: A, to: B, fromAlt: altitude(A, site).altitude, toAlt: altitude(B, site).altitude, fromSun: altitude(A, site, Body.Sun).altitude, toSun: altitude(B, site, Body.Sun).altitude };
        }
        if (site && s.sep < 5) for (let h = 0; h <= 28; h++) {
          const w = t + (h % 2 ? 1 : -1) * Math.ceil(h / 2) * 36e5;
          if (altitude(w, site, Body.Sun).altitude > -5) continue;
          const alt = altitude(w, site).altitude;
          if (alt < 6) continue;
          const sep = f(w).sep;
          if (sep < 5) x.best = { t: w, sep, alt };
          break;
        }
        out.push(x);
      }
      a = c + 20 * DAY; fa = lonDiff(a);
      continue;
    }
    a = c; fa = fc;
  }
  return out;
}

/* ---------- blue moons, young moon, libration ---------- */
export type Blue = { t: number; /** second full moon of a calendar month */ month: boolean; /** third full moon of a season with four */ season: boolean };
/** month(ms) gives a key of the calendar month in the reader's time zone. */
export function blueMoons(from: number, to: number, month: (ms: number) => string): Blue[] {
  const f = quarters(from - 120 * DAY, to + 120 * DAY).filter((q) => q.q === 2).map((q) => q.t), out: Blue[] = [];
  const turns: number[] = [];
  for (let y = new Date(from).getUTCFullYear() - 1; y <= new Date(to).getUTCFullYear() + 1; y++) { const s = Seasons(y); for (const k of [s.mar_equinox, s.jun_solstice, s.sep_equinox, s.dec_solstice]) turns.push(k.date.getTime()); }
  f.forEach((t, i) => {
    const m = i > 0 && month(f[i - 1]) === month(t);
    const k = turns.findIndex((x) => x > t), inside = k > 0 ? f.filter((x) => x >= turns[k - 1] && x < turns[k]) : [];
    const s = inside.length === 4 && inside[2] === t;
    if ((m || s) && t >= from && t < to) out.push({ t, month: m, season: s });
  });
  return out;
}
export const septemberEquinox = (year: number) => Seasons(year).sep_equinox.date.getTime();

export type Crescent = { /** best moment: 4/9 of the way from sunset to moonset */ t: number; sunset: number; moonset: number; age: number; alt: number; az: number; fraction: number; q: number; cls: 'A' | 'B' | 'C' | 'D' | 'E' | 'F'; newMoon: number };
/** Evenings after a new moon with the visibility test of B. D. Yallop (HM Nautical Almanac Office, Technical Note 69). `morning` gives the old Moon before the new one. */
export function crescents(site: Site, newMoon: number, morning = false, days = 3): Crescent[] {
  const o = new Observer(site.lat, site.lon, 0), out: Crescent[] = [];
  for (let i = 0; i < days + 1 && out.length < days; i++) {
    const base = morning ? newMoon - (i + 1) * DAY : newMoon + i * DAY;
    const sunX = SearchRiseSet(Body.Sun, o, morning ? +1 : -1, new Date(base), 1);
    if (!sunX) continue;
    const s = sunX.date.getTime(), m = SearchRiseSet(Body.Moon, o, morning ? +1 : -1, new Date(morning ? s - DAY / 2 : s), 0.5);
    if (!m) continue;
    const mt = m.date.getTime(), t = s + (mt - s) * 4 / 9;
    if (morning ? mt >= s : mt <= s) continue;
    const tt = MakeTime(new Date(t)), g = GeoMoon(tt), sun = GeoVector(Body.Sun, tt, true);
    // geocentric heights over the true horizon of the place, as in the test
    const up = unit(v3(ObserverVector(tt, o, false))), h = (v: V3) => Math.asin(dot(unit(v), up)) / RAD;
    const arcv = h(v3(g)) - h(v3(sun)), arcl = AngleBetween(g, sun), pi = Math.asin(6378.14 / (g.Length() * AU)), sd = 0.27245 * pi / RAD * 60;
    const sdT = sd * (1 + Math.sin(h(v3(g)) * RAD) * Math.sin(pi)), w = sdT * (1 - Math.cos(arcl * RAD));
    const q = (arcv - (11.8371 - 6.3226 * w + 0.7319 * w * w - 0.1018 * w ** 3)) / 10;
    const a = altitude(t, site);
    out.push({ t, sunset: s, moonset: mt, age: (t - newMoon) / 36e5, alt: a.altitude, az: a.azimuth, fraction: Illumination(Body.Moon, tt).phase_fraction, q, cls: q > 0.216 ? 'A' : q > -0.014 ? 'B' : q > -0.16 ? 'C' : q > -0.232 ? 'D' : q > -0.293 ? 'E' : 'F', newMoon });
  }
  return morning ? out.reverse() : out;
}

export type Tilt = { t: number; lat: number; lon: number; total: number; fraction: number; side: 'e' | 'w' | 'n' | 's' };
/** Largest librations: local maxima of the angle between the centre of the disc and 0 N 0 E, seen from the centre of the Earth. */
export function librations(from: number, to: number): Tilt[] {
  const f = (ms: number) => { const t = MakeTime(new Date(ms)), g = v3(GeoMoon(t)); return toLatLon([-g[0], -g[1], -g[2]], axes(t)); };
  const tot = (p: { lat: number; lon: number }) => Math.acos(Math.cos(p.lat * RAD) * Math.cos(p.lon * RAD)) / RAD, out: Tilt[] = [], step = DAY / 4;
  let a = tot(f(from - step)), b = tot(f(from));
  for (let t = from; t < to; t += step) {
    const c = tot(f(t + step));
    if (b > a && b >= c && b > 5) { const p = f(t); out.push({ t, ...p, total: b, fraction: Illumination(Body.Moon, new Date(t)).phase_fraction, side: Math.abs(p.lon) >= Math.abs(p.lat) ? (p.lon > 0 ? 'e' : 'w') : p.lat > 0 ? 'n' : 's' }); }
    a = b; b = c;
  }
  return out;
}
export { Body };
