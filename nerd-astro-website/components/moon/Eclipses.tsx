'use client';
import { useMemo, useState } from 'react';
import { DAY, altitude, eclipses, seen, type Eclipse, type Site } from '@/lib/moon/astro';
import { day, dayShort, fill, num, time } from '@/lib/moon/format';
import { download } from '@/lib/moon/ics';
import { usePlace } from '@/lib/moon/place';
import { EVENT_TEXT } from '@/lib/moon/text-events';
import type { Lang } from '@/lib/site';
import { Globe, Head, PlaceNote, When, pageUrl, useNow } from './common';

/** The Moon's way through the shadow, to scale. North up, east left, as seen from the northern hemisphere. */
function Shadow({ e, lang }: { e: Eclipse; lang: Lang }) {
  const x = EVENT_TEXT[lang].eclipse, R = e.penumbra + e.moon * 2.1, k = 100 / R, at = (t: number) => { const i = Math.min(e.path.length - 2, Math.max(0, (t - e.path[0].t) / (e.path[1].t - e.path[0].t))), n = Math.floor(i), f = i - n, a = e.path[n], b = e.path[n + 1]; return [-(a.x + (b.x - a.x) * f) * k, -(a.y + (b.y - a.y) * f) * k]; };
  const stops = [e.c.p1, e.c.u1, e.c.u2, e.t, e.c.u3, e.c.u4, e.c.p4].filter((v): v is number => v !== null), ends = [at(e.c.p1), at(e.c.p4)];
  const up = at(e.t)[1] > 0 ? -1 : 1; // labels on the side away from the Moon
  const depth = (t: number) => { const [a, b] = at(t); return (e.umbra * k + e.moon * k - Math.hypot(a, b)) / (2 * e.moon * k); };
  return <svg className="mn-shadow" viewBox="-104 -104 208 208" role="img" aria-label={x.draw}>
    <circle r={e.penumbra * k} className="mn-shadow__p" /><circle r={e.umbra * k} className="mn-shadow__u" />
    <text y={up * (e.penumbra * k - 8) + 2.5}>{x.penumbra}</text><text y={up * (e.umbra * k - 8) + 2.5}>{x.umbra}</text>
    <line x1={ends[0][0]} y1={ends[0][1]} x2={ends[1][0]} y2={ends[1][1]} />
    {stops.map((t) => { const [a, b] = at(t), d = depth(t); return <circle key={t} cx={a} cy={b} r={e.moon * k} className={`mn-shadow__m${d >= 0.999 ? ' is-red' : ''}${t === e.t ? ' is-max' : ''}`} />; })}
  </svg>;
}
function Card({ e, lang, site, now, open }: { e: Eclipse; lang: Lang; site: Site | null; now: number; open?: boolean }) {
  const x = EVENT_TEXT[lang], c = x.eclipse, v = site ? seen(e, site) : null;
  const rows = (['p1', 'u1', 'u2', 'max', 'u3', 'u4', 'p4'] as const).map((k) => [k, k === 'max' ? e.t : e.c[k]] as const).filter((r): r is [typeof r[0], number] => r[1] !== null);
  const mins = e.c.u2 && e.c.u3 ? fill(c.last, { n: Math.round((e.c.u3 - e.c.u2) / 6e4) }) : e.c.u1 && e.c.u4 ? fill(c.partLast, { n: Math.round((e.c.u4 - e.c.u1) / 6e4) }) : '';
  const body = <div className="mn-ecl__body">
    <Shadow e={e} lang={lang} />
    <div>
      <p>{c.kindText[e.kind]} {e.kind === 'penumbral' ? '' : `${fill(c.mag, { n: num(lang, e.mag * 100) })}${mins && `, ${mins}`}.`}</p>
      <dl className="mn-rows">{rows.map(([k, t]) => { const a = site ? altitude(t, site).altitude : null; return <div key={k} className={a !== null && a < 0 ? 'is-low' : ''}><dt>{c.c[k]}</dt><dd>{time(lang, t)}{day(lang, t) !== day(lang, e.t) && ` (${dayShort(lang, t)})`}{a !== null && <small>{a < 0 ? c.below : fill(c.alt, { a: num(lang, a) })}</small>}</dd></div>; })}</dl>
      <div className="mn-acts"><button type="button" className="mn-btn" onClick={() => download([{ id: `eclipse-${new Date(e.t).toISOString().slice(0, 10)}`, start: e.c.u1 ?? e.c.p1, end: e.c.u4 ?? e.c.p4, title: x.ev[e.kind], text: `${rows.map(([k, t]) => `${c.c[k]}: ${time(lang, t)}`).join('\n')}\n${pageUrl(lang, '/moon/eclipses/')}` }], c.title, `eclipse-${new Date(e.t).toISOString().slice(0, 10)}.ics`)}>{x.icsOne}</button><Globe t={e.t} lang={lang} /></div>
    </div>
  </div>;
  const head = <><span className={`mn-ecl__i is-${e.kind}`} aria-hidden="true" /><b>{day(lang, e.t)}</b><span>{c[e.kind]}</span><small>{v ? x.ev[v] : time(lang, e.t)}</small></>;
  return open ? <div className="mn-ecl is-open"><h3 className="mn-ecl__h">{head}</h3><p className="mn-small"><When t={e.t} now={now} lang={lang} /></p>{body}</div> : <details className={`mn-ecl${v === 'none' ? ' is-off' : ''}`}><summary>{head}</summary>{body}</details>;
}
export default function Eclipses({ lang }: { lang: Lang }) {
  const x = EVENT_TEXT[lang], c = x.eclipse, now = useNow(), site = usePlace(), [past, setPast] = useState(false), [only, setOnly] = useState(false), [n, setN] = useState(10);
  const coming = useMemo(() => (now ? eclipses(now - DAY / 4, now + 40 * 365 * DAY) : []), [now]);
  const gone = useMemo(() => (now && past ? eclipses(now - 60 * 365 * DAY, now - DAY / 4).reverse() : []), [now, past]);
  const first = coming[0], visible = useMemo(() => (site ? coming.find((e) => e.kind !== 'penumbral' && seen(e, site) !== 'none') ?? null : null), [coming, site]);
  const list = useMemo(() => { const out: Eclipse[] = []; for (const e of past ? gone : coming) { if (only && site && seen(e, site) === 'none') continue; out.push(e); if (out.length > n) break; } return out; }, [past, gone, coming, only, site, n]);
  return <>
    <Head title={c.title} lead={c.lead}><PlaceNote lang={lang} /></Head>
    <section className="section"><div className="wrap">
      {!now || !first ? <p className="mn-small">{x.wait}</p> : <div className="mn-two">
        <div><h2 className="mn-h3">{c.next}</h2><Card e={first} lang={lang} site={site} now={now} open /></div>
        {visible && visible !== first && <div><h2 className="mn-h3">{c.nextSeen}</h2><Card e={visible} lang={lang} site={site} now={now} open /></div>}
      </div>}
    </div></section>
    <section className="section"><div className="wrap">
      <h2 className="h2">{c.range}</h2>
      <div className="mn-chips" role="group" aria-label={c.range}><button type="button" aria-pressed={!past} onClick={() => { setPast(false); setN(10); }}>{x.coming}</button><button type="button" aria-pressed={past} onClick={() => { setPast(true); setN(10); }}>{x.past}</button>{site && <button type="button" aria-pressed={only} onClick={() => setOnly(!only)}>{c.only}</button>}</div>
      <div className="mn-ecls">{now && list.slice(0, n).map((e) => <Card key={e.t} e={e} lang={lang} site={site} now={now} />)}</div>
      {list.length > n && <p><button type="button" className="mn-btn" onClick={() => setN(n + 15)}>{c.more}</button></p>}
    </div></section>
    <section className="section"><div className="wrap"><dl className="mn-about">{c.why.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></div></section>
  </>;
}
