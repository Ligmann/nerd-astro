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

export function eventsOf(year: number, site: Site | null, lang: Lang, on: Set<Kind>): Ev[] {
  const x = EVENT_TEXT[lang], a = new Date(year, 0, 1).getTime(), b = new Date(year + 1, 0, 1).getTime(), out: Ev[] = [];
  const full = syzygies(a, b), q = quarters(a, b), km = (f: number) => fill(x.ev.km, { n: num(lang, Math.round(f / 100) * 100) });
  const add = (e: Omit<Ev, 'id' | 'start' | 'end'> & { start?: number; end?: number; id?: string }) => out.push({ start: e.t, end: e.t + 36e5, id: `${e.kind}-${new Date(e.t).toISOString().slice(0, 13)}`, ...e });
  if (on.has('full')) {
    const all = syzygies(a - 20 * DAY, b + 60 * DAY).map((f) => f.t);
    for (const f of full) { const n = fullName(f.t, all); add({ kind: 'full', t: f.t, title: fill(x.ev.fullNamed, { n: n < 0 ? x.names.harvest : x.names.list[n][0] }), text: km(f.km), phase: 180, href: '/moon/full-moons/' }); }
    for (const n of q) if (n.q === 0) add({ kind: 'full', t: n.t, title: x.ev.new, text: '', phase: 0, id: `new-${new Date(n.t).toISOString().slice(0, 13)}` });
  }
  if (on.has('super')) for (const f of full) if (f.nolle || f.micro) add({ kind: 'super', t: f.t, title: f.nolle ? x.ev.super : x.ev.micro, text: km(f.km), phase: 180, href: '/moon/supermoon/' });
  if (on.has('blue')) for (const f of blueMoons(a, b, monthKey)) add({ kind: 'blue', t: f.t, title: f.month ? x.ev.blueMonth : x.ev.blueSeason, text: '', phase: 180, href: '/moon/full-moons/' });
  if (on.has('eclipse')) for (const e of eclipses(a, b)) {
    const s = site ? seen(e, site) : null;
    add({ kind: 'eclipse', t: e.t, start: e.c.u1 ?? e.c.p1, end: e.c.u4 ?? e.c.p4, title: x.ev[e.kind], text: [fill(x.ev.max, { t: time(lang, e.t) }), s && x.ev[s]].filter(Boolean).join(', '), phase: 180, red: e.kind === 'total', off: s === 'none', href: '/moon/eclipses/' });
  }
  if (on.has('meet')) for (const w of WHO) for (const m of meetings(w, a, b, site)) if (m.hidden || (m.sep < 4 && m.elongation > 12 && !['uranus', 'neptune'].includes(w))) out.push(meetEvent(m, site, lang));
  if (on.has('young') && site) for (const n of q) if (n.q === 0) {
    const c = crescents(site, n.t).find((k) => k.cls <= 'B');
    if (c && c.t >= a && c.t < b) add({ kind: 'young', t: c.t, start: c.sunset, end: c.moonset, title: x.ev.young, text: fill(x.ev.youngText, { h: num(lang, c.age) }), phase: 14, href: '/moon/observing/' });
  }
  if (on.has('tilt')) for (const l of librations(a, b)) if (l.total > 8.5) add({ kind: 'tilt', t: l.t, title: x.ev.tilt, text: fill(x.ev.tiltText, { a: num(lang, l.total, 1), s: x.watch.sideShort[l.side] }), phase: phaseOf(l.t, q), href: '/moon/observing/' });
  if (on.has('apsis')) {
    const p = apsides(a, b), near = p.filter((k) => k.near).reduce((m, k) => (k.km < m.km ? k : m)), far = p.filter((k) => !k.near).reduce((m, k) => (k.km > m.km ? k : m));
    for (const k of [near, far]) add({ kind: 'apsis', t: k.t, title: k.near ? x.ev.near2 : x.ev.far2, text: km(k.km), phase: phaseOf(k.t, q) });
  }
  return out.sort((m, n) => m.t - n.t);
}
/** Phase angle for the little drawing, from the quarters around a moment. */
function phaseOf(t: number, q: { q: number; t: number }[]) {
  const i = q.findIndex((k) => k.t > t);
  if (i < 1) { const r = q[0]; return ((r.q * 90 + (t - r.t) / DAY * 12.19) % 360 + 360) % 360; }
  const a = q[i - 1], b = q[i];
  return a.q * 90 + (t - a.t) / (b.t - a.t) * 90;
}
export function meetEvent(m: Meeting, site: Site | null, lang: Lang): Ev {
  const x = EVENT_TEXT[lang], h = m.hidden, w = x.who[m.who], id = `meet-${m.who}-${new Date(m.t).toISOString().slice(0, 10)}`, phase = m.elongation;
  const waxing = quarters(m.t - 31 * DAY, m.t).filter((q) => q.q === 0 || q.q === 2).at(-1)?.q === 0, ph = waxing ? phase : 360 - phase;
  if (h) {
    const low = h.fromAlt < 0 && h.toAlt < 0, day = h.fromSun > -3 && h.toSun > -3;
    return { id, kind: 'meet', t: m.t, start: h.from, end: h.to, title: fill(x.ev.hides, { w }), text: [fill(x.ev.hidesText, { a: time(lang, h.from), b: time(lang, h.to) }), low ? x.ev.low : day ? x.ev.day : ''].filter(Boolean).join(', '), phase: ph, off: low, href: '/moon/observing/' };
  }
  const low = m.alt !== null && m.alt < 0;
  return { id, kind: 'meet', t: m.t, start: m.t, end: m.t + 36e5, title: fill(x.ev.near, { w }), text: [fill(x.ev.nearText, { a: num(lang, m.sep, 1) }), low && site ? x.ev.low : ''].filter(Boolean).join(', '), phase: ph, off: low, href: '/moon/observing/' };
}
export const toIcs = (e: Ev, lang: Lang, page: string): IcsEvent => ({ id: e.id, start: e.start, end: e.end, title: e.title, text: [e.text, e.kind === 'eclipse' || e.kind === 'meet' ? '' : '', page].filter(Boolean).join('\n') });
export type { Eclipse, Full, Meeting };
export { altitude };
