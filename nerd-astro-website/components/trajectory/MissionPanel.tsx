'use client';
import { useState } from 'react';
import { isHost, numbers, orbitDay, whereIs, type Host, type Mission, type Orbit, type World } from '@/lib/trajectory/data';
import { sourcesOf } from '@/data/trajectory/sources';
import { day, far, kms, signal, when } from '@/lib/trajectory/format';
import { body, cap1, moment, type Text } from '@/lib/trajectory/text';
import { u, type Lang } from '@/lib/site';

/** Where a mission is at a moment, in words. */
export function place(w: World, m: Mission, t: number, lang: Lang, x: Text): string {
  if (t < m.launch) return x.where.before;
  const p = whereIs(w, m, t);
  if (m.over && t >= m.end && m.result !== 'ok') return x.result[m.result];
  if (m.over && t >= m.end && !p) return x.where.over;
  const stay = m.stays.find((s) => t >= s.from && t <= s.to);
  if (p?.how === 'body' && p.body) return p.ground && !m.f.orbits ? x.where.ground(body(lang, p.body, lang === 'en' ? 1 : lang === 'pl' ? 2 : 0)) : ['eml2', 'l1', 'l2'].includes(p.body) ? x.where.at(body(lang, p.body, 1)) : m.f.orbits || isHost(p.body) ? x.where.orbit(body(lang, p.body, 2)) : cap1(x.where.at(body(lang, p.body, 1)));
  if (stay && !p) return cap1(x.where.at(body(lang, stay.body, 1)));
  if (!p) { const at = [...m.moments].reverse().find((e) => e.kind === 'point' && e.t <= t); return at ? cap1(x.where.at(body(lang, at.body!, 1))) : x.where.unknown; }
  if (p.how === 'path' && m.f.view === 'earth') { const at = [...m.moments].reverse().find((e) => e.kind === 'point' && e.t <= t); if (at) return cap1(x.where.at(body(lang, at.body!, 1))); }
  const n = numbers(w, m, t)!, f = far(lang, x, n.earth);
  // simplified paths are good to about 1%: fewer digits until the exact one is loaded
  const r = w.fine.has(m.id) || n.earth > 2e6 ? f : far(lang, x, Number(n.earth.toPrecision(2)));
  return `${x.num.earth}: ${n.earth > 6e7 ? f[2] : `${r[0]} ${r[1]}`}`;
}

/** Flights that go past the edges of the heliosphere (or will): the panel names the edges. */
const OUTER = ['voyager-1', 'voyager-2', 'pioneer-10', 'pioneer-11', 'new-horizons'];
const Close = () => <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>;

interface Props {
  lang: Lang; x: Text; w: World; m: Mission; k: number; t: number; about?: string; archive?: string; follow: boolean; canFollow: boolean;
  seek: (t: number) => void; close: () => void; setFollow: (v: boolean) => void; openHost: (h: Host) => void; broken: boolean;
}
/** Everything about one chosen mission. */
export default function MissionPanel({ lang, x, w, m, k, t, about, archive, follow, canFollow, seek, close, setFollow, openHost, broken }: Props) {
  const [copied, setCopied] = useState(false);
  const n = numbers(w, m, t), P = x.panel, D = x.data, f = m.f, moving = m.result !== 'fail' && m.result !== 'stuck';
  const e = n && far(lang, x, n.earth), s = n && far(lang, x, n.sun), r = n && signal(lang, x, n.earth);
  const share = async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { window.prompt(P.share, location.href); } };
  const host = m.stays.map((q) => q.body).find(isHost), late = f.to && f.view && t > f.to;
  const state = m.state === 'active' ? x.states.active : m.state === 'unknown' ? x.states.unknown : x.result[m.result];
  const stat = (label: string, v: [string, string] | null, sub?: string) => <div><dt>{label}</dt><dd>{v ? <><b>{v[0]}</b> {v[1]}</> : <span className="tj-dim" aria-label={x.num.none}>–</span>}{sub && <small>{sub}</small>}</dd></div>;
  return (
    <article className={`tj-panel tj-c${k}`} aria-labelledby="tj-panel-t">
      <header>
        <p className={`tj-badge is-${m.state === 'active' ? 'on' : m.state === 'unknown' ? 'maybe' : ['ok'].includes(m.result) ? 'ok' : 'bad'}`}>{state}</p>
        <button type="button" className="tj-x" onClick={close} aria-label={P.close}><Close /></button>
        <h2 id="tj-panel-t"><i aria-hidden="true" />{m.name}</h2>
        <p className="tj-place">{moving ? place(w, m, t, lang, x) : x.result[m.result]}</p>
      </header>
      <p className="tj-about">{about ?? x.auto[m.result]}</p>
      {n && <dl className="tj-nums" aria-live="off">{stat(x.num.earth, e && [e[0], e[1]], e?.[2])}{stat(x.num.sun, s && [s[0], s[1]], s?.[2])}{stat(x.num.speed, n?.speed != null ? [kms(lang, n.speed), x.unit.kms] : null, n?.speed != null ? (f.view === 'earth' ? x.num.speedEarth : x.num.speedSun) : undefined)}{stat(x.num.light, r && [r[0], r[1]])}</dl>}
      <div className="tj-acts">
        {canFollow && <button type="button" className="tj-btn" aria-pressed={follow} onClick={() => setFollow(!follow)}>{P.follow}</button>}
        {host && (f.orbits || m.state !== 'ended') && <button type="button" className="tj-btn" onClick={() => openHost(host)}>{P.orbitAt(body(lang, host, 2))}</button>}
        <button type="button" className="tj-btn" onClick={share} aria-live="polite">{copied ? P.copied : P.share}</button>
      </div>
      {moving && (m.legs.length > 0 && <div className="tj-data is-calc"><b><i aria-hidden="true" />{D.calc}</b><p>{D.calcNote}</p></div>)}
      {moving && f.view && <div className="tj-data"><b><i aria-hidden="true" />{f.spice ? D.spice : D.path}</b><p>{[f.part && D.part, f.stage && D.stage, m.state === 'active' && f.to && f.to > Date.now() + 864e5 && m.id !== 'roadster' ? D.plan(day(lang, Math.min(f.to, f.until ?? f.to))) : null, m.over && f.to && f.to > m.end + 30 * 864e5 && D.dead, late && !m.stays.length && D.until(day(lang, f.to!)), broken && x.noPath].filter(Boolean).join(' ')}</p></div>}
      {OUTER.includes(m.id) && <div className="tj-data is-edge"><b><i aria-hidden="true" />{x.edges.shock} · {x.edges.pause}</b><p>{x.edges.note} <a href="https://science.nasa.gov/mission/voyager/interstellar-mission/" target="_blank" rel="noopener">NASA</a></p></div>}
      {moving && !f.view && !m.legs.length && <div className="tj-data is-none"><b>{D.none}</b><p>{D.noneNote}</p></div>}
      <h3>{P.events}</h3>
      <ol className="tj-events">
        {m.moments.map((q, i) => (
          <li key={i} className={`${q.plan ? 'is-plan' : ''}${q.t <= t ? ' is-past' : ''}`}>
            <button type="button" onClick={() => seek(q.t)} title={P.jump}>
              <b>{moment(lang, q, m)}</b>
              <span>{when(lang, q)}{q.plan && <em> · {P.planned}</em>}{q.km ? <> · {far(lang, x, q.km).slice(0, 2).join(' ')} {q.up ? P.above : ''}</> : null}</span>
            </button>
          </li>
        ))}
      </ol>
      <dl className="tj-facts">
        <div><dt>{P.rocket}</dt><dd>{m.rocket}</dd></div>
        <div><dt>{P.launch}</dt><dd>{day(lang, m.launch)}{archive && <> · <a href={u(`/${lang}/launches/archive/?launch=${archive}`)}>{P.inArchive}</a></>}</dd></div>
        <div><dt>{P.by}</dt><dd>{m.by === 'USSR' ? (lang === 'pl' ? 'ZSRR' : lang === 'de' ? 'UdSSR' : 'USSR') : m.by}</dd></div>
        <div><dt>{P.goal}</dt><dd>{x.dest[m.dest]}</dd></div>
        <div><dt>{x.side.sources}</dt><dd>{sourcesOf(m).map(([n, h], i) => <span key={h}>{i > 0 && ', '}<a href={h} target="_blank" rel="noopener">{n}</a></span>)}</dd></div>
      </dl>
    </article>
  );
}

/** Shown while no mission is chosen: what happened lately and what comes next. */
export function Overview({ lang, x, w, t, pick }: { lang: Lang; x: Text; w: World; t: number; pick: (id: string, at?: number) => void }) {
  const all = w.missions.filter((m) => m.result !== 'fail' && m.result !== 'stuck').flatMap((m) => m.moments.map((q) => ({ m, q }))), day0 = Math.floor(t / 864e5) * 864e5;
  const last = all.filter((a) => !a.q.plan && a.q.t <= day0 + 864e5).sort((a, b) => b.q.t - a.q.t).slice(0, 6), next = all.filter((a) => (a.q.plan || a.q.t > t) && a.q.t > t).sort((a, b) => a.q.t - b.q.t).slice(0, 6);
  const list = (title: string, rows: typeof all) => rows.length > 0 && <section><h3>{title}</h3><ul className="tj-news">{rows.map(({ m, q }, i) => <li key={i}><button type="button" onClick={() => pick(m.id, q.t)}><span>{when(lang, { ...q, text: q.text.slice(0, 10) })}</span><b>{m.name}</b><small>{moment(lang, q, m)}</small></button></li>)}</ul></section>;
  return <div className="tj-panel tj-panel--all"><p className="tj-hint">{x.side.hint}</p>{list(x.side.last, last)}{list(x.side.next, next)}<p className="tj-dim tj-wheel">{x.side.wheel}</p></div>;
}

/** Crafts at a planet or at the Moon. */
export function HostPanel({ lang, x, host, here, sel, pick, back }: { lang: Lang; x: Text; host: Host; here: { orbits: { m: Mission; orbit: Orbit }[]; ground: Mission[]; blind: Mission[] }; sel: string[]; pick: (id: string) => void; back: () => void }) {
  const C = x.close, none = !here.orbits.length && !here.ground.length && !here.blind.length;
  const row = (m: Mission, sub: string) => <li key={m.id} className={sel.includes(m.id) ? `is-on tj-c${sel.indexOf(m.id)}` : undefined}><button type="button" onClick={() => pick(m.id)}><b>{m.name}</b><small>{sub}</small></button></li>;
  return (
    <div className="tj-panel tj-panel--host">
      <button type="button" className="tj-btn" onClick={back}>{x.views.back}</button>
      <h2>{body(lang, host)}</h2>
      {none && <p className="tj-hint">{C.none}</p>}
      {here.orbits.length > 0 && <section><h3>{C.orbits}</h3><ul className="tj-here">{here.orbits.map(({ m, orbit }) => row(m, C.day(day(lang, orbitDay(orbit), true))))}</ul><p className="tj-dim">{C.note}</p></section>}
      {here.blind.length > 0 && <section><h3>{C.blind}</h3><ul className="tj-here">{here.blind.map((m) => row(m, m.by))}</ul></section>}
      {here.ground.length > 0 && <section><h3>{C.ground}</h3><ul className="tj-here">{here.ground.map((m) => row(m, m.by))}</ul></section>}
    </div>
  );
}
