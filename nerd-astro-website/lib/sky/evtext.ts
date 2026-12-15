// Events as sentences in three languages, for the calendar page, the night page and the calendar file.
import type { Ev } from './plan';
import type { Place } from './ephem';
import { compass, dayTime, num, time } from './fmt';
import { DSO_NAMES, bodyName, starName } from './names';
import { showerName } from './meteors';
import type { SkyText } from './text';
import type { IcsItem } from './ics';
import type { Lang } from '../site';

export type EvType = 'eclipse' | 'planet' | 'conj' | 'occ' | 'shower' | 'phase' | 'season';
export const typeOf = (e: Ev): EvType => ({ phase: 'phase', lunar: 'eclipse', solar: 'eclipse', solarFar: 'eclipse', conj: 'conj', occ: 'occ', opp: 'planet', elong: 'planet', season: 'season', shower: 'shower' } as const)[e.k];
export const thing = (n: string, l: Lang) => (n === 'Pleiades' ? DSO_NAMES.get('M 45')![l][0] : n === 'Beehive' ? DSO_NAMES.get('M 44')![l][0] : bodyName(n, l) !== n ? bodyName(n, l) : starName(n, l));
/** Key of the object to show on the map. */
export const keyOfEv = (e: Ev): string => { const k = (n: string) => ({ Pleiades: 'M45', Beehive: 'M44', Aldebaran: '*68.9802,16.5093', Pollux: '*116.3290,28.0262', Regulus: '*152.0930,11.9672', Spica: '*201.2983,-11.1613', Antares: '*247.3519,-26.4320' }[n] ?? n); switch (e.k) { case 'phase': case 'lunar': return 'Moon'; case 'solar': case 'solarFar': case 'season': return 'Sun'; case 'shower': return `met/${e.code}`; case 'conj': return k(e.b); default: return k(e.b); } };
export const isSeen = (e: Ev) => (e.k === 'solarFar' ? false : e.k === 'lunar' || e.k === 'conj' || e.k === 'elong' ? !!e.seen : e.k === 'shower' ? !!e.best : true);
/** The best moment to look; otherwise the moment of the event. */
export const lookAt = (e: Ev) => ('seen' in e && e.seen ? e.seen.t : e.k === 'shower' && e.best ? e.best.t : e.t);
export function describe(e: Ev, p: Place, l: Lang, t: SkyText): { title: string; lines: string[]; far: boolean } {
  const c = t.cal, tz = p.tz, at = (x: number) => { const same = Math.abs(x - e.t) < 432e5 && dayTime(x, tz, l).split(',')[0] === dayTime(e.t, tz, l).split(',')[0]; return same ? time(x, tz, l) : dayTime(x, tz, l); }, pos = (h: { alt: number; az: number }) => `${Math.round(h.alt)}° ${compass(h.az, l)}`, sep = (d: number) => (d < 1 ? `${num(d * 60, l)}′` : `${num(d, l, 1)}°`), span = (s: [number, number]) => `${at(s[0])} – ${at(s[1])}`;
  switch (e.k) {
    case 'phase': return { title: c.phases[e.q], lines: [at(e.t)], far: false };
    case 'season': return { title: c.seasons[e.n], lines: [at(e.t)], far: false };
    case 'lunar': return { title: c.lunar[e.type], lines: [...(e.tot ? [`${c.tot}: ${span(e.tot)}`] : []), ...(e.par ? [`${c.par}: ${span(e.par)}`] : []), `${c.pen}: ${span(e.pen)}`, ...(e.type === 'partial' ? [c.shadow(Math.round(e.mag * 100))] : []), ...(e.seen ? [`${t.night.moon}: ${at(e.seen.t)}, ${pos(e.seen)}`] : [c.far])], far: !e.seen };
    case 'solar': return { title: c.solar[e.type], lines: [span([e.from, e.to]), `${c.sep} ${at(e.t)}`.replace(c.sep, t.night.max), c.covered(Math.min(100, Math.round(e.obsc * 100))), ...(e.core ? [`${e.type === 'annular' ? c.ann : c.tot}: ${span(e.core)}`] : []), t.info.sunWarn], far: false };
    case 'solarFar': return { title: c.solar[e.type as 'total'] ?? c.solar.total, lines: [`${at(e.t)}, ${c.far}`], far: true };
    case 'conj': return { title: c.conj(thing(e.a, l), thing(e.b, l)), lines: [`${c.sep} ${at(e.t)}, ${sep(e.sep)}`, ...(e.seen ? [`${c.bestT} ${at(e.seen.t)}, ${pos(e.seen)}${e.seen.sep !== undefined ? `, ${sep(e.seen.sep)} ${c.sepSeen}` : ''}`] : [c.notSeen])], far: !e.seen };
    case 'occ': return { title: c.occ(thing(e.b, l)), lines: [...(e.from && e.to ? [`${c.gone} ${at(e.from)}, ${c.backAt} ${at(e.to)}`] : [at(e.t)]), ...(e.seen ? [`${t.night.moon}: ${pos(e.seen)}${e.day ? `, ${c.inDay}` : ''}`] : []), ...(e.graze ? [c.graze] : [])], far: false };
    case 'opp': return { title: c.opp(bodyName(e.b, l)), lines: [`${at(e.t)}, ${num(e.mag, l, 1)} mag`, c.oppD], far: false };
    case 'elong': return { title: c.elong(bodyName(e.b, l), e.east), lines: [`${at(e.t)}, ${num(e.deg, l, 1)}°`, ...(e.seen ? [`${c.bestT} ${at(e.seen.t)}, ${pos(e.seen)}`] : [c.notSeen])], far: !e.seen };
    case 'shower': return { title: c.shower(showerName(e.code, l)), lines: [`${at(e.t)}, ZHR ${e.zhr || t.info.zhrVar}`, `${c.moonD}: ${Math.round(e.moon * 100)}%`, ...(e.best ? [`${c.bestH} ${at(e.best.t)}, ${pos({ alt: e.best.alt, az: 0 }).split(' ')[0]}${e.zhr && e.best.rate >= 1 ? `, ${c.rate(Math.round(e.best.rate))}` : ''}`] : [c.notSeen])], far: !e.best };
  }
}
export function icsOf(e: Ev, p: Place, l: Lang, t: SkyText): IcsItem {
  const d = describe(e, p, l, t), a = e.k === 'lunar' ? (e.par ?? e.pen)[0] : e.k === 'solar' ? e.from : e.k === 'occ' ? (e.from ?? e.t) - 6e5 : lookAt(e), z = e.k === 'lunar' ? (e.par ?? e.pen)[1] : e.k === 'solar' ? e.to : e.k === 'occ' ? (e.to ?? e.t) + 6e5 : a + 36e5; return { start: a, end: z, title: d.title, text: `${d.lines.join('\n')}\n${p.name}`, uid: `${e.k}-${Math.round(e.t / 36e5)}-${'b' in e ? e.b : 'code' in e ? e.code : ''}` };
}
