// One list of Moon events for a year and a place, and the same events as calendar entries.
import { DAY, apsides, altitude, blueMoons, crescents, eclipses, librations, meetings, quarters, seen, septemberEquinox, syzygies, type Eclipse, type Full, type Meeting, type Site, type Target } from './astro';
import { fill, monthKey, num, time } from './format';
import type { IcsEvent } from './ics';
import { EVENT_TEXT } from './text-events';
import type { Lang } from '../site';

export type Kind = 'full' | 'super' | 'eclipse' | 'blue' | 'meet' | 'young' | 'tilt' | 'apsis';
export const KINDS: Kind[] = ['full', 'super', 'eclipse', 'blue', 'meet', 'young', 'tilt', 'apsis'];
export type Ev = { id: string; kind: Kind; t: number; start: number; end: number; title: string; text: string; /** drawn phase */ phase: number; red?: boolean; off?: boolean; href?: string };
export const WHO: Target[] = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'aldebaran', 'regulus', 'spica', 'antares', 'pleiades'];

/** Name of a full moon: by the calendar month, except the Harvest Moon and the Hunter's Moon after it. Index into names.list, -1 = Harvest Moon. */
export function fullName(t: number, all: number[]): number {
  const y = new Date(t).getFullYear(), eq = septemberEquinox(y), harvest = all.reduce((a, b) => (Math.abs(b - eq) < Math.abs(a - eq) ? b : a), all[0]);
  if (t === harvest) return -1;
  const after = all.filter((x) => x > harvest).sort((a, b) => a - b)[0];
  if (t === after) return 9;
  const m = new Date(t).getMonth();
  return m === 9 ? 9 : m;
}
export const eclipseSize = (e: Eclipse) => (e.kind === 'penumbral' ? e.penMag : e.mag);

/** Events between two moments. With a place, meetings under the horizon are left out; events of the same full moon are one entry. */
export function eventsOf(a: number, b: number, site: Site | null, lang: Lang, on: Set<Kind>): Ev[] {
  const x = EVENT_TEXT[lang], out: Ev[] = [];
  const full = syzygies(a, b), q = quarters(a, b), km = (f: number) => fill(x.ev.km, { n: num(lang, Math.round(f / 100) * 100) });
  const add = (e: Omit<Ev, 'id' | 'start' | 'end'> & { start?: number; end?: number; id?: string }) => out.push({ start: e.t, end: e.t + 36e5, id: `${e.kind}-${new Date(e.t).toISOString().slice(0, 13)}`, ...e });
  if (on.has('full')) {
    const all = quarters(a - 366 * DAY, b + 366 * DAY).filter((k) => k.q === 2).map((k) => k.t);
    for (const f of full) { const n = fullName(f.t, all); add({ kind: 'full', t: f.t, title: fill(x.ev.fullNamed, { n: n < 0 ? x.names.harvest : x.names.list[n][0] }), text: km(f.km), phase: 180, href: '/moon/full-moons/' }); }
    for (const n of q) if (n.q === 0) add({ kind: 'full', t: n.t, title: x.ev.new, text: '', phase: 0, id: `new-${new Date(n.t).toISOString().slice(0, 13)}` });
  }
  if (on.has('super')) for (const f of full) if (f.nolle || f.micro) add({ kind: 'super', t: f.t, title: f.nolle ? x.ev.super : x.ev.micro, text: km(f.km), phase: 180, href: '/moon/supermoon/' });
  if (on.has('blue')) for (const f of blueMoons(a, b, monthKey)) add({ kind: 'blue', t: f.t, title: f.month ? x.ev.blueMonth : x.ev.blueSeason, text: '', phase: 180, href: '/moon/full-moons/' });
  if (on.has('eclipse')) for (const e of eclipses(a, b)) {
    const s = site ? seen(e, site) : null;
    if (s === 'none') continue;
    add({ kind: 'eclipse', t: e.t, start: e.c.u1 ?? e.c.p1, end: e.c.u4 ?? e.c.p4, title: x.ev[e.kind], text: [fill(x.ev.max, { t: time(lang, e.t) }), s && x.ev[s]].filter(Boolean).join(', '), phase: 180, red: e.kind === 'total', href: '/moon/eclipses/' });
  }
  if (on.has('meet')) for (const w of WHO) for (const m of meetings(w, a, b, site)) if (m.hidden || (m.sep < 4 && m.elongation > 12 && !['uranus', 'neptune'].includes(w))) { const e = meetEvent(m, site, lang); if (!e.off) out.push(e); }
  if (on.has('young') && site) for (const n of q) if (n.q === 0) {
    const c = crescents(site, n.t).find((k) => k.cls <= 'B');
    if (c && c.t >= a && c.t < b) add({ kind: 'young', t: c.t, start: c.sunset, end: c.moonset, title: x.ev.young, text: fill(x.ev.youngText, { h: num(lang, c.age) }), phase: 14, href: '/moon/observing/' });
  }
  if (on.has('tilt')) for (const l of librations(a, b)) if (l.total > 8.5) add({ kind: 'tilt', t: l.t, title: x.ev.tilt, text: fill(x.ev.tiltText, { a: num(lang, l.total, 1), s: x.watch.sideShort[l.side] }), phase: phaseOf(l.t, q), href: '/moon/observing/' });
  if (on.has('apsis')) {
    for (let y = new Date(a).getFullYear(); y <= new Date(b - 1).getFullYear(); y++) {
    const p = apsides(new Date(y, 0, 1).getTime(), new Date(y + 1, 0, 1).getTime()), near = p.filter((k) => k.near).reduce((m, k) => (k.km < m.km ? k : m)), far = p.filter((k) => !k.near).reduce((m, k) => (k.km > m.km ? k : m));
    for (const k of [near, far]) if (k.t >= a && k.t < b) add({ kind: 'apsis', t: k.t, title: k.near ? x.ev.near2 : x.ev.far2, text: km(k.km), phase: phaseOf(k.t, q) });
    }
  }
  const rank = (e: Ev) => KINDS.indexOf(e.kind);
  out.sort((m, n) => m.t - n.t || rank(m) - rank(n));
  return out.reduce<Ev[]>((l, e) => {
    const p = l.at(-1);
    if (p && p.t === e.t && p.kind !== 'eclipse' && e.kind !== 'eclipse' && e.kind !== 'meet') { p.text = [e.title, p.text].filter(Boolean).join(', '); if (e.href) p.href = e.href; } else l.push(e);
    return l;
  }, []);
}
/** Phase angle for the little drawing, from the quarters around a moment. */
function phaseOf(t: number, q: { q: number; t: number }[]) {
  const i = q.findIndex((k) => k.t > t);
  if (i < 1) { const r = q[0]; return ((r.q * 90 + (t - r.t) / DAY * 12.19) % 360 + 360) % 360; }
  const a = q[i - 1], b = q[i];
  return a.q * 90 + (t - a.t) / (b.t - a.t) * 90;
}
/** Can a covering be followed from the place: above the horizon, and in daylight only for Venus and Jupiter. */
export const canSee = (m: Meeting) => !!m.hidden && Math.max(m.hidden.fromAlt, m.hidden.toAlt) > 3 && (Math.min(m.hidden.fromSun, m.hidden.toSun) < -3 || m.who === 'venus' || m.who === 'jupiter');
export function meetEvent(m: Meeting, site: Site | null, lang: Lang): Ev {
  const x = EVENT_TEXT[lang], h = m.hidden, w = x.who[m.who], id = `meet-${m.who}-${new Date(m.t).toISOString().slice(0, 10)}`, phase = m.elongation;
  const waxing = quarters(m.t - 31 * DAY, m.t).filter((q) => q.q === 0 || q.q === 2).at(-1)?.q === 0, ph = waxing ? phase : 360 - phase;
  const seenHidden = h && (!site || canSee(m));
  if (h && seenHidden) {
    const low = h.fromAlt < 0 && h.toAlt < 0, day = h.fromSun > -3 && h.toSun > -3;
    return { id, kind: 'meet', t: m.t, start: h.from, end: h.to, title: fill(x.ev.hides, { w }), text: [fill(x.ev.hidesText, { a: time(lang, h.from), b: time(lang, h.to) }), low ? x.ev.low : day ? x.ev.day : ''].filter(Boolean).join(', '), phase: ph, off: low, href: '/moon/observing/' };
  }
  const t = m.best?.t ?? m.t, sep = m.best?.sep ?? m.sep;
  return { id, kind: 'meet', t, start: t, end: t + 36e5, title: fill(x.ev.near, { w }), text: fill(x.ev.nearText, { a: num(lang, sep, 1) }), phase: ph, off: !!site && !m.best, href: '/moon/observing/' };
}
export const toIcs = (e: Ev, lang: Lang, page: string): IcsEvent => ({ id: e.id, start: e.start, end: e.end, title: e.title, text: [e.text, page].filter(Boolean).join('\n') });
export type { Eclipse, Full, Meeting };
export { altitude };
