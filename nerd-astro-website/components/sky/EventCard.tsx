'use client';
import { Link2 } from './MapLink';
import { day } from '@/lib/sky/fmt';
import { describe, icsOf, keyOfEv, lookAt, typeOf } from '@/lib/sky/evtext';
import { download, ics } from '@/lib/sky/ics';
import type { Ev } from '@/lib/sky/plan';
import type { Place } from '@/lib/sky/ephem';
import type { SkyText } from '@/lib/sky/text';
import type { Lang } from '@/lib/site';
import { Btn } from './ui';

/** Phase of the Moon, drawn: frac of the lit part, waxing or waning; turned for the south. */
export function MoonPic({ phase, south, size = 34 }: { phase: number; south?: boolean; size?: number }) { const a = phase * Math.PI / 180, k = Math.cos(a), wax = phase < 180, r = 10, x = Math.abs(k) * r; return <svg viewBox="-11 -11 22 22" width={size} height={size} aria-hidden="true" className="sk-moon" style={south ? { transform: 'rotate(180deg)' } : undefined}><circle r={r} className="d" /><path className="l" d={`M0 ${-r} A${r} ${r} 0 0 ${wax ? 1 : 0} 0 ${r} A${x.toFixed(2)} ${r} 0 0 ${(k > 0) === wax ? 0 : 1} 0 ${-r}Z`} /></svg>; }
export default function EventCard({ ev, place, lang, t, date = true }: { ev: Ev; place: Place; lang: Lang; t: SkyText; date?: boolean }) {
  const d = describe(ev, place, lang, t), ty = typeOf(ev);
  return <li className={`sk-ev sk-ev--${ty}${d.far ? ' is-far' : ''}`}>
    {date && <time dateTime={new Date(ev.t).toISOString()}><b>{day(ev.t, place.tz, lang, { day: 'numeric' })}</b><span>{day(ev.t, place.tz, lang, { weekday: 'short' })}</span></time>}
    <div><h3>{ev.k === 'phase' && <MoonPic phase={ev.q * 90 + 0.01} south={place.lat < 0} size={18} />}{d.title}</h3>{d.lines.map((x) => <p key={x}>{x}</p>)}</div>
    <div className="sk-ev__do">{ev.k !== 'solarFar' && ev.k !== 'season' && <Link2 lang={lang} o={keyOfEv(ev)} t={lookAt(ev)} label={`${t.cal.view}: ${d.title}`} />}<Btn icon="cal" label={`${t.cal.ics}: ${d.title}`} onClick={() => download(`${new Date(ev.t).toISOString().slice(0, 10)}-skynightstar.ics`, ics([icsOf(ev, place, lang, t)]), 'text/calendar')} /></div>
  </li>;
}
