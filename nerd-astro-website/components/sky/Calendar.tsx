'use client';
import { useEffect, useMemo, useState } from 'react';
import { day, toLocal, fromLocal } from '@/lib/sky/fmt';
import { icsOf, isSeen, typeOf, type EvType } from '@/lib/sky/evtext';
import { download, ics } from '@/lib/sky/ics';
import type { Ev } from '@/lib/sky/plan';
import { SKY } from '@/lib/sky/text';
import { usePlace } from '@/lib/sky/use-place';
import { workEvents } from '@/lib/sky/work';
import type { Lang } from '@/lib/site';
import EventCard from './EventCard';
import { useHash } from './use-date';
import { Btn, Check, Icon } from './ui';

const TYPES: EvType[] = ['eclipse', 'planet', 'conj', 'occ', 'shower', 'phase', 'season'];
/** One year of events for the place. The whole calculation runs in the browser. */
export default function Calendar({ lang }: { lang: Lang }) {
  const t = SKY[lang], c = t.cal, place = usePlace(lang), [hy, setHy] = useHash('y'), [evs, setEvs] = useState<Ev[] | null>(null), [pr, setPr] = useState(0), [off, setOff] = useState<Set<EvType>>(new Set()), [only, setOnly] = useState(true), [now, setNow] = useState(0), [fail, setFail] = useState(false);
  useEffect(() => setNow(Date.now()), []);
  const thisYear = place && now ? toLocal(now, place.tz).y : 0, set = Math.round(Number(hy)) || 0, year = Math.max(1600, Math.min(2600, set || thisYear)), tz = place?.tz ?? 'UTC';
  useEffect(() => { if (!place || !thisYear) return; let on = true; setEvs(null); setPr(0); setFail(false); const a = (y: number) => fromLocal({ y, mo: 1, d: 1, h: 0, mi: 0, s: 0 }, place.tz); const d = toLocal(Date.now(), place.tz), today = { ...d, h: 0, mi: 0, s: 0 }; workEvents(set ? { place, from: a(year), to: a(year + 1) } : { place, from: fromLocal(today, place.tz), to: fromLocal({ ...today, y: d.y + 1, d: Math.min(28, d.d) }, place.tz) }, (x) => { if (on) setPr(x); }).then((x) => { if (on) setEvs(x); }, () => { if (on) setFail(true); }); return () => { on = false; }; }, [place, year, thisYear, set]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => (evs ?? []).filter((e) => !off.has(typeOf(e)) && (!only || isSeen(e))), [evs, off, only]);
  const months = useMemo(() => { const m = new Map<string, Ev[]>(); for (const e of list) { const k = day(e.t, tz, lang, { month: 'long', year: 'numeric' }); (m.get(k) ?? m.set(k, []).get(k)!).push(e); } return [...m]; }, [list, tz, lang]);
  return (
    <div className="sk-plan"><div className="sk-plan__in">
      <header className="sk-top"><div><h1>{c.title}</h1><p>{place ? c.lead(place.name) : ' '}</p>{place?.guess && <p className="sk-note">{t.place.guessNote}</p>}</div>
        <div className="sk-year" role="group" aria-label={c.year}><Btn icon="left" label={`${c.year} ${set ? year - 1 : thisYear}`} onClick={() => setHy(String(set ? year - 1 : thisYear))} /><b>{!thisYear ? '' : set ? year : c.coming}</b><Btn icon="right" label={`${c.year} ${year + 1}`} onClick={() => setHy(String(year + 1))} />{set > 0 && <button type="button" className="sk-do" onClick={() => setHy('')}>{c.coming}</button>}</div></header>
      <div className="sk-filter" role="group" aria-label={t.layers.title}>{TYPES.map((k) => <button key={k} type="button" aria-pressed={!off.has(k)} onClick={() => { const s = new Set(off); if (s.has(k)) s.delete(k); else s.add(k); setOff(s); }}><i className={`sk-dot sk-dot--${k}`} />{c.types[k]}</button>)}</div>
      <div className="sk-filter2"><Check label={c.only} on={only} onChange={setOnly} /><button type="button" className="sk-do" disabled={!list.length} onClick={() => download(`skynightstar-${set || 'next'}.ics`, ics(list.map((e) => icsOf(e, place!, lang, t))), 'text/calendar')}><Icon n="cal" size={18} />{c.icsAll}</button></div>
      {fail ? <p className="sk-note" role="alert">{t.offline}</p> : !evs ? <div className="sk-calc" role="status"><p>{c.calc}</p><progress value={pr} max={1} aria-label={c.calc} /></div> : !list.length ? <p>{c.none}</p> : <>
        {months.map(([m, es]) => <section key={m} className="sk-month"><h2>{m}</h2><ul>{es.map((e, i) => <EventCard key={`${e.k}${e.t}${i}`} ev={e} place={place!} lang={lang} t={t} />)}</ul></section>)}</>}
      <p className="sk-dim">{c.acc} {c.remind}</p>
    </div></div>
  );
}
