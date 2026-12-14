'use client';
import { useMemo, useState } from 'react';
import { DAY, crescents, librations, meetings, quarters } from '@/lib/moon/astro';
import { WHO, meetEvent, toIcs } from '@/lib/moon/events';
import { dayShort, dayTime, fill, num, time } from '@/lib/moon/format';
import { download } from '@/lib/moon/ics';
import { usePlace } from '@/lib/moon/place';
import { EVENT_TEXT } from '@/lib/moon/text-events';
import type { Lang } from '@/lib/site';
import { Globe, Head, PlaceNote, pageUrl, useNow } from './common';

export default function Watch({ lang }: { lang: Lang }) {
  const x = EVENT_TEXT[lang], c = x.watch, now = useNow(), site = usePlace(), [dark, setDark] = useState(true);
  const news = useMemo(() => (now ? quarters(now - 4 * DAY, now + 190 * DAY).filter((q) => q.q === 0) : []), [now]);
  const young = useMemo(() => (now && site ? news.map((q) => crescents(site, q.t, false, 4)).flatMap((l) => { const i = l.findIndex((k) => k.cls <= 'D'); return i < 0 ? [] : l.slice(i, i + 2); }).filter((k) => k.t > now).slice(0, 10) : []), [now, site, news]);
  const shine = useMemo(() => (now ? news.slice(0, 5).map((q) => ({ t: q.t, m: [q.t - 4 * DAY, q.t - 2 * DAY], e: [q.t + 2 * DAY, q.t + 4 * DAY] })) : []), [now, news]);
  const tilt = useMemo(() => (now ? librations(now, now + 200 * DAY).filter((l) => l.total > 6.5).slice(0, 10) : []), [now]);
  const meet = useMemo(() => (now && site ? WHO.flatMap((w) => meetings(w, now, now + 365 * DAY, site)).filter((m) => m.hidden || m.sep < 5).sort((a, b) => a.t - b.t) : []), [now, site]);
  const ok = (m: (typeof meet)[number]) => (m.hidden ? Math.max(m.hidden.fromAlt, m.hidden.toAlt) > 3 && Math.min(m.hidden.fromSun, m.hidden.toSun) < -3 : (m.alt ?? -1) > 3 && (m.sunAlt ?? 0) < -5);
  const shown = dark ? meet.filter(ok) : meet;
  const none = <p className="mn-small">{site ? x.none : c.need}</p>;
  // the limb turned to us is lit when the Sun stands over it
  const lit = (l: (typeof tilt)[number]) => { const q = quarters(l.t - 31 * DAY, l.t + DAY).filter((k) => k.t <= l.t), last = q.at(-1), wax = !!last && last.q < 2; return l.side === 'n' || l.side === 's' ? l.fraction > 0.15 : l.side === 'e' ? wax || l.fraction > 0.97 : !wax || l.fraction > 0.97; };
  return <>
    <Head title={c.title} lead={c.lead}><PlaceNote lang={lang} /></Head>
    <section className="section" id="young"><div className="wrap">
      <h2 className="h2">{c.young}</h2><p className="lead">{c.youngText}</p>
      {young.length ? <><div className="mn-table" tabIndex={0} role="region" aria-label={c.young}><table className="mn-table--keep"><thead><tr><th scope="col">{c.youngCols.when}</th><th scope="col">{c.youngCols.age}</th><th scope="col">{c.youngCols.alt}</th><th scope="col">{c.youngCols.lit}</th><th scope="col">{c.youngCols.chance}</th></tr></thead>
        <tbody>{young.map((k) => <tr key={k.t}><th scope="row">{dayTime(lang, k.t)}</th><td>{num(lang, k.age)} h</td><td>{num(lang, k.alt)}°</td><td>{num(lang, k.fraction * 100, 1)}%</td><td>{c.cls[k.cls]}</td></tr>)}</tbody></table></div><p className="mn-small">{c.youngNote}</p></> : none}
    </div></section>
    <section className="section" id="earthshine"><div className="wrap">
      <h2 className="h2">{c.shine}</h2><p className="lead">{c.shineText}</p>
      <div className="mn-table" tabIndex={0} role="region" aria-label={c.shine}><table className="mn-table--keep"><thead><tr><th scope="col">{x.ev.new}</th><th scope="col">{c.shineMorn}</th><th scope="col">{c.shineEve}</th></tr></thead>
        <tbody>{shine.map((s) => <tr key={s.t}><th scope="row">{dayShort(lang, s.t)}</th><td>{dayShort(lang, s.m[0])} – {dayShort(lang, s.m[1])}</td><td>{dayShort(lang, s.e[0])} – {dayShort(lang, s.e[1])}</td></tr>)}</tbody></table></div>
    </div></section>
    <section className="section" id="libration"><div className="wrap">
      <h2 className="h2">{c.tilt}</h2><p className="lead">{c.tiltText}</p>
      <ul className="mn-tilts">{tilt.map((l) => <li key={l.t}><b>{dayShort(lang, l.t)}</b><span>{num(lang, l.total, 1)}°, {c.sides[l.side]}</span><small>{lit(l) ? c.tiltLit : c.tiltDark}</small><Globe t={l.t} lang={lang} /></li>)}</ul>
    </div></section>
    <section className="section" id="meetings"><div className="wrap">
      <h2 className="h2">{c.meet}</h2><p className="lead">{c.meetText}</p>
      {site && <div className="mn-chips"><button type="button" aria-pressed={dark} onClick={() => setDark(!dark)}>{c.filter}</button><button type="button" disabled={!shown.length} onClick={() => download(shown.map((m) => toIcs(meetEvent(m, site, lang), lang, pageUrl(lang, '/moon/observing/'))), c.meet, 'moon-meetings.ics')}>{x.ics}</button></div>}
      {shown.length ? <><div className="mn-table" tabIndex={0} role="region" aria-label={c.meet}><table className="mn-table--keep"><thead><tr><th scope="col">{c.meetCols.when}</th><th scope="col">{c.meetCols.who}</th><th scope="col">{c.meetCols.sep}</th><th scope="col">{c.meetCols.sky}</th></tr></thead>
        <tbody>{shown.map((m) => <tr key={m.who + m.t} className={m.hidden ? 'is-next' : ''}><th scope="row">{dayTime(lang, m.t)}</th><td>{x.who[m.who]}</td><td>{m.hidden ? fill(x.ev.hidesText, { a: time(lang, m.hidden.from), b: time(lang, m.hidden.to) }) : `${num(lang, m.sep, 1)}°`}{m.hidden && <small>{fill(x.ev.hides, { w: x.who[m.who] })}</small>}</td><td>{(m.alt ?? -1) < 0 ? x.ev.low : fill(x.eclipse.alt, { a: num(lang, m.alt ?? 0) })}{(m.alt ?? -1) >= 0 && (m.sunAlt ?? -9) > -3 && <small>{x.ev.day}</small>}</td></tr>)}</tbody></table></div><p className="mn-small">{c.meetNote}</p></> : none}
    </div></section>
  </>;
}
