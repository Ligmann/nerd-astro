'use client';
import { useMemo, useState } from 'react';
import { DAY, MEAN_DISTANCE, nextRiseSet, syzygies, type Full } from '@/lib/moon/astro';
import { dayTime, fill, num, day, time } from '@/lib/moon/format';
import { download } from '@/lib/moon/ics';
import { usePlace } from '@/lib/moon/place';
import { EVENT_TEXT } from '@/lib/moon/text-events';
import { asset } from '@/lib/moon/asset';
import type { Lang } from '@/lib/site';
import { Globe, Head, PlaceNote, When, pageUrl, useNow } from './common';

const Yes = ({ v, x }: { v: boolean; x: { yes: string; no: string } }) => <span className={`mn-yes${v ? ' is-yes' : ''}`}><i aria-hidden="true">{v ? '✓' : '–'}</i><span className="sr-only">{v ? x.yes : x.no}</span></span>;
const LOC = { en: 'en-GB', pl: 'pl-PL', de: 'de-DE' };
export default function Super({ lang }: { lang: Lang }) {
  const x = EVENT_TEXT[lang], s = x.super, now = useNow(), site = usePlace(), [from, setFrom] = useState<number | null>(null);
  const y0 = now ? new Date(now).getFullYear() : 2026, start = from ?? y0 - 1;
  const next = useMemo(() => (now ? syzygies(now - DAY / 2, now + 500 * DAY).find((f) => f.nolle) ?? null : null), [now]);
  const all = useMemo(() => (now ? syzygies(new Date(start, 0, 1).getTime(), new Date(start + 5, 0, 1).getTime()) : []), [now, start]);
  const rows = all.filter((f) => f.nolle), micro = all.filter((f) => f.micro), bigger = (km: number) => (MEAN_DISTANCE / km - 1) * 100;
  const rise = next && site ? nextRiseSet(site, next.t - DAY * 0.7).rise : null;
  const ics = (l: Full[]) => download(l.map((f) => ({ id: `super-${new Date(f.t).toISOString().slice(0, 10)}`, start: f.t, end: f.t + 36e5, title: x.ev.super, text: `${fill(x.ev.km, { n: num(lang, f.km) })}\n${pageUrl(lang, '/moon/supermoon/')}` })), s.title, 'supermoon.ics');
  const discs = next && [{ k: 'micro' as const, km: 406000 }, { k: 'mean' as const, km: MEAN_DISTANCE }, { k: 'sup' as const, km: next.km }];
  const pct = (v: number) => `${v >= 0 ? '+' : '−'}${num(lang, Math.abs(v), 1)}${lang === 'de' ? ' ' : ''}%`;
  return <>
    <Head title={s.title} lead={s.lead} />
    <section className="section"><div className="wrap">
      <div className="mn-big">
        <div>
          <p className="mn-big__k">{s.next}{next && now && <>, <When t={next.t} now={now} lang={lang} /></>}</p>
          <h2 className="mn-big__d">{next ? day(lang, next.t) : x.wait}</h2>
          {next && <><p>{time(lang, next.t)}, {fill(x.ev.km, { n: num(lang, next.km) })}, {fill(s.size, { n: num(lang, bigger(next.km), 1) })}. {next.closest && fill(s.record, { y: new Date(next.t).getUTCFullYear() })}</p>
            {rise && <p>{s.rises}: <b>{dayTime(lang, rise)}</b></p>}
            <div className="mn-acts"><button type="button" className="mn-btn mn-btn--on" onClick={() => ics([next])}>{x.icsOne}</button><Globe t={next.t} lang={lang} /></div></>}
          <PlaceNote lang={lang} />
        </div>
        <figure className="mn-discs">
          {discs && <div role="img" aria-label={discs.map((d) => `${s.cmp[d.k]}: ${num(lang, d.km)} km`).join(', ')}>{discs.map((d) => <span key={d.k}><i style={{ width: `${(29.6 * MEAN_DISTANCE / d.km).toFixed(2)}cqw`, backgroundImage: `url(${asset('full-v1.webp')})` }} /><b>{s.cmp[d.k]}</b><small>{d.k === 'micro' ? '406' : num(lang, d.km / 1000)}{d.k === 'micro' ? '' : ''} {lang === 'en' ? 'thousand km' : lang === 'pl' ? 'tys. km' : 'Tsd. km'}</small></span>)}</div>}
          <figcaption><b>{s.compare}.</b> {s.cmpNote}</figcaption>
        </figure>
      </div>
    </div></section>
    <section className="section"><div className="wrap">
      <h2 className="h2">{s.defs}</h2><p className="lead">{s.defsLead}</p>
      <dl className="mn-about">{s.rules.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
    </div></section>
    <section className="section"><div className="wrap">
      <h2 className="h2">{s.table}</h2>
      <div className="mn-calbar"><div className="mn-year"><button type="button" className="mn-btn" aria-label={x.past} disabled={start <= 1900} onClick={() => setFrom(Math.max(1900, start - 5))}>‹</button><b>{now ? `${start}–${start + 4}` : ' '}</b><button type="button" className="mn-btn" aria-label={x.coming} disabled={start >= 2096} onClick={() => setFrom(Math.min(2096, start + 5))}>›</button></div>
        <button type="button" className="mn-btn" disabled={!rows.length} onClick={() => ics(rows)}>{x.ics}</button></div>
      <div className="mn-table" tabIndex={0} role="region" aria-label={s.table}><table className="mn-table--keep">
        <thead><tr><th scope="col">{s.cols.date}</th><th scope="col">{s.cols.km}</th><th scope="col">{s.cols.size}</th><th scope="col">{s.cols.fix}</th><th scope="col">{s.cols.one}</th></tr></thead>
        <tbody>{rows.map((f) => <tr key={f.t} className={next && f.t === next.t ? 'is-next' : now && f.t < now ? 'is-past' : ''}><th scope="row">{new Date(f.t).toLocaleDateString(LOC[lang], { day: 'numeric', month: 'short', year: 'numeric' })}<small>{time(lang, f.t)}</small></th><td>{num(lang, f.km)}</td><td className="mn-nowrap">{pct(bigger(f.km))}</td><td><Yes v={f.fixed} x={s} /></td><td><Yes v={f.closest} x={s} /></td></tr>)}</tbody>
      </table></div>
      <p className="mn-small">{s.sizeNote}</p>
      <h3 className="mn-h3">{s.micros}</h3>
      <ul className="mn-plain">{micro.map((f) => <li key={f.t} className={now && f.t < now ? 'is-past' : ''}><b>{day(lang, f.t)}</b> <span>{num(lang, f.km)} km, {pct(bigger(f.km))}</span></li>)}</ul>
    </div></section>
    <section className="section"><div className="wrap">
      <h2 className="h2">{s.how}</h2>
      <dl className="mn-about">{s.tips.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
    </div></section>
  </>;
}
