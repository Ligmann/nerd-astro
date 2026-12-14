'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { KINDS, eventsOf, toIcs, type Kind } from '@/lib/moon/events';
import { fill, month, num, time } from '@/lib/moon/format';
import { download } from '@/lib/moon/ics';
import { usePlace } from '@/lib/moon/place';
import { EVENT_TEXT } from '@/lib/moon/text-events';
import type { Lang } from '@/lib/site';
import Phase from './Phase';
import { Head, PlaceNote, pageUrl, useNow } from './common';

const day = (lang: Lang, t: number) => { const d = new Date(t); return { n: d.getDate(), w: d.toLocaleDateString({ en: 'en-GB', pl: 'pl-PL', de: 'de-DE' }[lang], { weekday: 'short' }) }; };
export default function Calendar({ lang }: { lang: Lang }) {
  const x = EVENT_TEXT[lang], c = x.calendar, now = useNow(), site = usePlace();
  const [picked, setPicked] = useState<number | null>(null), [on, setOn] = useState<Set<Kind>>(new Set(['full', 'super', 'eclipse', 'blue', 'meet', 'young']));
  const year = picked ?? (now ? new Date(now).getFullYear() : null);
  const list = useMemo(() => (year === null ? null : eventsOf(year, site, lang, on)), [year, site, lang, on]);
  const months = list && Array.from({ length: 12 }, (_, m) => ({ m, rows: list.filter((e) => new Date(e.t).getMonth() === m) })).filter((g) => g.rows.length);
  const toggle = (k: Kind) => setOn((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const set = (y: number) => setPicked(Math.min(2100, Math.max(1900, y)));
  return <>
    <Head title={c.title} lead={c.lead}><PlaceNote lang={lang} /></Head>
    <section className="section"><div className="wrap">
      <div className="mn-calbar">
        <div className="mn-year"><button type="button" className="mn-btn" aria-label={x.prev} onClick={() => year && set(year - 1)} disabled={year === 1900}>‹</button>
          <label><span className="sr-only">{x.year}</span><select value={year ?? ''} onChange={(e) => set(+e.target.value)}>{Array.from({ length: 201 }, (_, i) => 1900 + i).map((y) => <option key={y} value={y}>{y}</option>)}</select></label>
          <button type="button" className="mn-btn" aria-label={x.next} onClick={() => year && set(year + 1)} disabled={year === 2100}>›</button></div>
        <button type="button" className="mn-btn mn-btn--on" disabled={!list?.length} onClick={() => list && download(list.map((e) => toIcs(e, lang, pageUrl(lang, e.href ?? '/moon/events/'))), `${c.title} ${year}`, `moon-${year}-${lang}.ics`)}>{x.ics}</button>
      </div>
      <div className="mn-chips" role="group" aria-label={c.filters}>{KINDS.map((k) => <button key={k} type="button" aria-pressed={on.has(k)} onClick={() => toggle(k)}>{x.kinds[k]}</button>)}</div>
      <p className="mn-small" role="status">{!list ? x.wait : on.size ? fill(c.count, { n: num(lang, list.length) }) : c.empty}</p>
      <div className="mn-cal">{months?.map(({ m, rows }) => <section key={m} aria-labelledby={`mn-m${m}`}>
        <h2 id={`mn-m${m}`}>{month(lang, m)}</h2>
        <ul>{rows.map((e) => { const d = day(lang, e.t), past = now !== null && e.end < now; return (
          <li key={e.id} className={`${past ? 'is-past' : ''}${e.off ? ' is-off' : ''}`}>
            <p className="mn-cal__d"><b>{d.n}</b><span>{d.w}</span></p>
            <Phase phase={e.phase} size={26} red={e.red} south={!!site && site.lat < 0} />
            <div><h3>{e.href ? <Link href={`/${lang}${e.href}`} prefetch={false}>{e.title}</Link> : e.title}</h3><p>{time(lang, e.kind === 'young' || e.kind === 'eclipse' ? e.start : e.t)}{e.kind === 'eclipse' || e.kind === 'young' ? `–${time(lang, e.end)}` : ''}{e.text && `, ${e.text}`}</p></div>
          </li>); })}</ul>
      </section>)}</div>
    </div></section>
  </>;
}
