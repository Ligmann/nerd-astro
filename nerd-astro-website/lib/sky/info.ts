// Everything the information panel says about an object at one moment.
import * as A from 'astronomy-engine';
import type { Catalog } from './objects';
import { dsoKind, dsoNames, dsoTitle, targetName, type Kind } from './objects';
import { altaz, apparent, radecDate, smallPos, solar, AU, moonsOf, type Frame } from './ephem';
import type { SkyEngine, Target } from './engine';
import { NELM } from './engine';
import { compass, day, decText, num, raText, sig, size } from './fmt';
import { SHOWERS } from './meteors';
import { conName, designation, starName } from './names';
import { need, type Need, type Where } from './plan';
import type { SkyText } from './text';
import type { Sats } from './sats';
import { RAD, angle, lonlat, type V } from './vec';
import type { Lang } from '../site';

export type Facts = { title: string; sub: string; kind: Kind; mag: number | null; magNote: string; alt: number; az: number; need: Need | null; main: [string, string][]; all: [string, string][]; where: Where | null; fov: number; warn?: string; notes: string[] };
const MIN = 10800 / Math.PI;                                       // arc minutes in a radian
export const conAt = (dir: V, l: Lang) => { const [ra, de] = lonlat(dir); try { return conName(A.Constellation(((ra / 15) % 24 + 24) % 24, de).symbol, l); } catch { return ''; } };
/** For the curve over the night and rise and set. Satellites move too fast for that. */
export const whereOf = (t: Target): Where | null => (t.kind === 'solar' ? { kind: 'solar', name: t.name } : t.kind === 'moon' ? { kind: 'moon', name: t.name, planet: t.planet } : t.kind === 'small' ? { kind: 'small', s: t.s } : t.kind === 'sat' ? null : { kind: 'fixed', dir: t.dir });

export function facts(e: SkyEngine, t: Target, l: Lang, x: SkyText, o: { bortle: number; cat: Catalog | null; sats: Sats; star?: { id: string; ly: number; sp?: string } | null; tz: string }): Facts | null {
  const f: Frame = e.f, i = x.info, all: [string, string][] = [], main: [string, string][] = [], notes: string[] = []; let kind: Kind = 'point', mag: number | null = null, sz: number | null = null, sub = '', magNote = '', fov = 20, warn: string | undefined, title = targetName(t, l);
  const au = (d: number) => (d < 0.02 ? `${num(Math.round(d * AU / 100) * 100, l)} ${i.km}` : `${sig(d, l, 4)} ${i.au}`), lyr = (d: number) => `${sig(d, l, 3)} ${i.ly}`;
  const dir = e.dirOf(t); if (!dir) { if (t.kind === 'sat') return { title, sub: x.kind.sat, kind: 'sat', mag: null, magNote: '', alt: -90, az: 0, need: null, main: [], all: [], where: null, fov: 40, notes: [i.noSat] }; return null; }
  const h = altaz(f, dir); let cdir = dir;
  if (t.kind === 'solar') {
    kind = 'planet'; const s = solar(f, t.name); mag = s.mag; sz = null; main.push([i.dist, au(s.dist)], [i.size, size(s.rad * 2 * MIN, l)]); if (t.name !== 'Sun') { main.push([i.phase, `${num(s.frac * 100, l)}%`]); all.push([i.elong, `${num(angle(dir, e.solar.get('Sun')!.dir) / RAD, l, 1)}°`]); if (t.name !== 'Moon') { const hv = A.HelioVector(A.Body[t.name], f.time); all.push([i.r, au(hv.Length())]); } } else warn = i.sunWarn;
    fov = s.rad / RAD * 2 * (t.name === 'Saturn' ? 6 : t.name === 'Sun' || t.name === 'Moon' ? 2.6 : 4.5); if (t.name === 'Jupiter') fov = 0.35;
  } else if (t.kind === 'moon') { kind = 'moon'; const m = moonsOf(f, e.solar.get(t.planet)!).find((q) => q.name === t.name)!; mag = m.m; main.push([i.dist, au(m.dist)], [i.size, size(m.rad * 2 * MIN, l)]); if (m.shadow) notes.push(i.dirOf.shadow); else if (m.hidden) notes.push(i.dirOf.hidden); else if (Math.hypot(...m.off) < 1 && m.front) notes.push(i.dirOf.front); fov = 0.3; }
  else if (t.kind === 'small') { kind = t.s.kind; const p = smallPos(f, t.s); mag = p.mag; main.push([i.dist, au(p.dist)]); all.push([i.r, au(p.r)]); if (t.s.diam) all.push([i.size, `${num(t.s.diam, l)} ${i.km}`]); if (o.cat?.smallDate) notes.push(`${i.elements} ${day(Date.parse(o.cat.smallDate), 'UTC', l, { day: 'numeric', month: 'long', year: 'numeric' })}.`); if (t.s.kind === 'com') notes.push(i.magNote); fov = 4; }
  else if (t.kind === 'star') { kind = 'star'; mag = t.mag; const bf = t.tier < 0 && t.i >= 0 && o.cat ? designation(o.cat.core.bf[t.i]) : null; title = (t.name ? starName(t.name, l) : '') || o.star?.id.split(',')[0] || x.kind.star; if (bf?.long && bf.long !== title) all.push([i.ids, [bf.long, o.star?.id].filter(Boolean).join(', ')]); else if (o.star?.id) all.push([i.ids, o.star.id]); if (o.star?.ly) main.push([i.dist, lyr(o.star.ly)]); if (o.star?.sp) all.push([i.type, o.star.sp]); if (Number.isFinite(t.ci)) all.push([i.ci, num(t.ci, l, 2)]); cdir = t.dir; fov = 3; }
  else if (t.kind === 'dso') { const d = t.o; kind = dsoKind(d.t); title = dsoTitle(d, l); mag = d.v ?? d.bm; if (d.v === null && d.bm !== null) magNote = 'B'; sz = d.a; if (d.a) main.push([i.size, d.b && d.b !== d.a ? `${size(d.a, l)} × ${size(d.b, l)}` : size(d.a, l)]); if (d.px) main.push([i.dist, `${lyr(3261.56 / d.px)} (${i.distPx})`]); if (d.sb) all.push([i.sb, `${num(d.sb, l, 1)} mag/″²`]); if (d.z) all.push([i.vel, d.z.toLocaleString(l, { maximumFractionDigits: 5 })]);
    const names = dsoNames(d, l).slice(title.includes('·') ? 1 : 0), ids = [d.m && `M${d.m}`, d.id, d.c && `C${d.c}`, ...d.alt.split(',')].filter((q): q is string => !!q && q !== `M ${d.m}`); all.push([i.ids, [...names, ...ids].filter((q, k, a) => a.indexOf(q) === k).join(', ')]); cdir = t.dir; fov = Math.max(0.35, Math.min(40, (d.a ?? 6) / 60 * 3.5)); }
  else if (t.kind === 'con') { kind = 'con'; cdir = t.dir; fov = 50; }
  else if (t.kind === 'meteor') { kind = 'meteor'; const s = SHOWERS.find((q) => q.code === t.code)!; const y = new Date(f.ms).getUTCFullYear(), dd = (m: string) => day(Date.parse(`${y}-${m}T12:00:00Z`), 'UTC', l, { day: 'numeric', month: 'short' }); main.push([i.active, `${dd(s.from)} – ${dd(s.to)}`], [i.rate, s.zhr ? String(s.zhr) : i.zhrVar], [i.speed, `${s.v} km/s`]); notes.push(i.radiant); cdir = t.dir; fov = 60; }
  else if (t.kind === 'sat') { kind = 'sat'; const s = o.sats.detail(f, t.id); if (s) { main.push([i.dist, `${num(s.dist, l)} ${i.km}`], [i.alt, `${num(s.height, l)} ${i.km}`]); notes.push(s.lit ? i.lit : i.unlit); } fov = 40; }
  else { cdir = t.dir; title = `${raText(lonlat(t.dir)[0], false)}, ${decText(lonlat(t.dir)[1], false)}`; fov = 5; }
  const con = kind === 'con' || kind === 'sat' ? '' : conAt(t.kind === 'solar' || t.kind === 'small' || t.kind === 'moon' ? dir : apparent(f, cdir), l); sub = [x.kind[kind], con].filter(Boolean).join(' · ');
  if (mag !== null && kind !== 'point') main.unshift([magNote ? i.magB : i.mag, num(mag, l, 1)]);
  const j = t.kind === 'solar' || t.kind === 'small' || t.kind === 'moon' || t.kind === 'sat' ? lonlat(dir) : lonlat(cdir), rd = radecDate(f, dir); all.push([`${i.ra} (${i.j2000})`, raText(j[0])], [`${i.de} (${i.j2000})`, decText(j[1])], [`${i.ra} (${i.date})`, raText(rd[0])], [`${i.de} (${i.date})`, decText(rd[1])], [i.alt, `${num(h.alt, l, 1)}°`], [i.az, `${num(h.az, l, 1)}° ${compass(h.az, l)}`]);
  const nd = kind === 'con' || kind === 'meteor' || kind === 'sat' || kind === 'point' || t.kind === 'solar' && (t.name === 'Sun' || t.name === 'Moon') ? null : need(mag, sz, Math.min(NELM[o.bortle], 6.5));
  return { title, sub, kind, mag, magNote, alt: h.alt, az: h.az, need: nd, main: main.slice(0, 4), all, where: whereOf(t), fov, warn, notes };
}
