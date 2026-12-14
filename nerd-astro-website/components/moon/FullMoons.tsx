'use client';
import { useMemo } from 'react';
import { DAY, blueMoons, syzygies } from '@/lib/moon/astro';
import { fullName } from '@/lib/moon/events';
import { day, dayTime, month, monthKey } from '@/lib/moon/format';
import { EVENT_TEXT } from '@/lib/moon/text-events';
import type { Lang } from '@/lib/site';
import { Head, When, useNow } from './common';

export default function FullMoons({ lang }: { lang: Lang }) {
  const x = EVENT_TEXT[lang], c = x.names, now = useNow();
  const full = useMemo(() => (now ? syzygies(now - DAY / 2, now + 400 * DAY) : []), [now]);
  const byName = useMemo(() => { const m = new Map<number, number>(); if (now) { const all = syzygies(now - 200 * DAY, now + 560 * DAY).map((f) => f.t); for (const f of full) { const y = new Date(f.t).getFullYear(), k = fullName(f.t, all.filter((t) => new Date(t).getFullYear() === y)); if (!m.has(k)) m.set(k, f.t); } } return m; }, [full, now]);
  const blue = useMemo(() => (now ? blueMoons(now - 6 * 365 * DAY, now + 12 * 365 * DAY, monthKey) : []), [now]);
  const next = full[0], order = now ? Array.from({ length: 12 }, (_, i) => (new Date(now).getMonth() + i) % 12) : Array.from({ length: 12 }, (_, i) => i), nameOf = next ? [...byName].find(([, t]) => t === next.t)?.[0] : undefined;
  const Yes = ({ v }: { v: boolean }) => <span className={`mn-yes${v ? ' is-yes' : ''}`}><i aria-hidden="true">{v ? '✓' : '–'}</i><span className="sr-only">{v ? x.super.yes : x.super.no}</span></span>;
  return <>
    <Head title={c.title} lead={c.lead}>{next && now && nameOf !== undefined && <p className="mn-nextfull"><b>{nameOf < 0 ? c.harvest : c.list[nameOf][0]}</b> {dayTime(lang, next.t, true)}, <When t={next.t} now={now} lang={lang} /></p>}</Head>
    <section className="section"><div className="wrap">
      <ul className="mn-names">{order.map((i) => <li key={i}><h2>{c.list[i][0]}</h2><p className="mn-names__m">{month(lang, i)}{lang === 'en' ? '' : `, ${EVENT_TEXT.en.names.list[i][0]}`}</p><p>{c.list[i][1]}</p>{byName.has(i) && <p className="mn-names__d">{c.when}: <b>{day(lang, byName.get(i)!)}</b></p>}</li>)}
        <li><h2>{c.harvest}</h2><p className="mn-names__m">{month(lang, 8)}, {month(lang, 9)}{lang === 'en' ? '' : `, ${EVENT_TEXT.en.names.harvest}`}</p><p>{c.harvestText}</p>{byName.has(-1) && <p className="mn-names__d">{c.when}: <b>{day(lang, byName.get(-1)!)}</b></p>}</li></ul>
    </div></section>
    <section className="section"><div className="wrap"><div className="mn-read"><h2 className="h2">{c.origin}</h2>{c.originText.map((p) => <p key={p}>{p}</p>)}</div></div></section>
    <section className="section"><div className="wrap">
      <div className="mn-read"><h2 className="h2">{c.blue}</h2>{c.blueText.map((p) => <p key={p}>{p}</p>)}</div>
      <div className="mn-table" tabIndex={0} role="region" aria-label={c.blue}><table className="mn-table--keep"><thead><tr><th scope="col">{c.blueCols.date}</th><th scope="col">{c.blueCols.month}</th><th scope="col">{c.blueCols.season}</th></tr></thead>
        <tbody>{blue.map((b) => <tr key={b.t} className={now && b.t < now ? 'is-past' : ''}><th scope="row">{day(lang, b.t)}</th><td><Yes v={b.month} /></td><td><Yes v={b.season} /></td></tr>)}</tbody></table></div>
      <p className="mn-small">{c.blueNote}</p>
    </div></section>
  </>;
}
