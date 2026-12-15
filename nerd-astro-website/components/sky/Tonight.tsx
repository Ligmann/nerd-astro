'use client';
import PlanetIcon from '@/components/solar/PlanetIcon';
import { useEffect, useMemo, useState } from 'react';
import { NELM } from '@/lib/sky/engine';
import { dsoMag, loadDso, type Dso } from '@/lib/sky/data';
import { compass, day, fromIso, isoLocal, num, sig, size, time } from '@/lib/sky/fmt';
import { download, ics } from '@/lib/sky/ics';
import { bodyName } from '@/lib/sky/names';
import { dsoKind, dsoNames, dsoTitle } from '@/lib/sky/objects';
import { curve, darkHours, need, night, noonBefore, type Best, type Cand, type Ev, type Night, type PlanetNight } from '@/lib/sky/plan';
import { GOOD_DAYS, passes } from '@/lib/sky/sats';
import { groundAt } from '@/lib/sky/skyline';
import { getSaved, optics, pickOf, save, uid, useSaved } from '@/lib/sky/store';
import { SKY } from '@/lib/sky/text';
import { usePlace } from '@/lib/sky/use-place';
import { workBest, workEvents, workNights, workPlanets } from '@/lib/sky/work';
import type { Pass } from '@/lib/orbit/astro';
import type { Lang } from '@/lib/site';
import EventCard, { MoonPic } from './EventCard';
import { bands } from './Graph';
import { Link2 } from './MapLink';
import { useHash } from './use-date';
import { Btn, Icon, Seg } from './ui';

const D = 864e5, KINDS = ['all', 'G', 'Neb', 'OCl', 'GCl', 'PN'] as const;
/** Plan of one night for the place: darkness, Moon, planets, best objects, passes, events. */
export default function Tonight({ lang }: { lang: Lang }) {
  const t = SKY[lang], n_ = t.night, place = usePlace(lang), saved = useSaved(), [hd, setHd] = useHash('d'), [now, setNow] = useState(0);
  useEffect(() => { setNow(Date.now()); const i = setInterval(() => setNow(Date.now()), 6e4); return () => clearInterval(i); }, []);
  const tz = place?.tz ?? 'UTC', noon = useMemo(() => { if (!place || !now) return 0; const a = hd ? fromIso(hd, '18:00', tz) : null; return noonBefore(a ?? now, place.lon); }, [place, hd, tz, now === 0 ? 0 : Math.floor(now / 6e5)]); // eslint-disable-line react-hooks/exhaustive-deps
  const N = useMemo(() => (place && noon ? night(place, noon + 36e5) : null), [place, noon]), C = useMemo(() => (place && noon ? curve(place, { kind: 'solar', name: 'Moon' }, noon, 97) : null), [place, noon]);
  const [planets, setPlanets] = useState<PlanetNight[] | null | 'fail'>(null), [evs, setEvs] = useState<Ev[] | null | 'fail'>(null), [month, setMonth] = useState<Night[] | null>(null), [iss, setIss] = useState<Pass[] | null | 'fail' | 'wait'>('wait');
  useEffect(() => { if (!place || !noon) return; let on = true; setPlanets(null); setEvs(null); workPlanets({ place, t: noon + 36e5 }).then((x) => on && setPlanets(x), () => on && setPlanets('fail')); workEvents({ place, from: noon - D, to: noon + 4 * D }).then((x) => on && setEvs(x), () => on && setEvs('fail')); return () => { on = false; }; }, [place, noon]);
  useEffect(() => { if (!place || !noon) return; let on = true; workNights({ place, from: noon + 36e5, n: 30 }).then((x) => on && setMonth(x), () => on && setMonth([])); return () => { on = false; }; }, [place, noon]);
  useEffect(() => { if (!place || !noon) return; let on = true; setIss('wait'); passes(25544, place, Math.max(noon, Date.now() - 36e5), 4).then((x) => on && setIss(x), () => on && setIss('fail')); return () => { on = false; }; }, [place, noon]);
  const go = (k: number) => setHd(isoLocal(noon + k * D + 6 * 36e5, tz).date);
  if (!place || !N || !C) return <div className="sk-plan"><div className="sk-plan__in"><header className="sk-top"><div><h1>{n_.title}</h1><p className="sk-dim" role="status">{n_.calc}</p></div></header></div></div>;
  const T = (x: number | null) => (x ? time(x, tz, lang) : '–'), span = (s: [number, number] | null) => (s ? `${T(s[0])} – ${T(s[1])}` : '–'), isNow = now > noon && now < noon + D, pc = (x: number) => `${((x - noon) / D * 100).toFixed(2)}%`;
  const label = (() => { const a = day(noon + D / 4, tz, lang, { day: 'numeric', month: 'long' }), b = day(noon + D * 0.75, tz, lang, { day: 'numeric', month: 'long' }); return `${a} / ${b}`; })(), near = isNow || !hd;
  const moonSpans: [number, number][] = []; { let a: number | null = C.moon[0] > 0 ? noon : null; C.moon.forEach((m, i) => { const x = noon + i * C.step; if (m > 0 && a === null) a = x; if (m <= 0 && a !== null) { moonSpans.push([a, x]); a = null; } }); if (a !== null) moonSpans.push([a, noon + D]); }
  const hours: number[] = []; for (let q = Math.ceil(noon / 36e5) * 36e5; q < noon + D; q += 36e5) if (Number(time(q, tz, 'en').slice(0, 2)) % 3 === 0 && q > noon + 36e5 && q < noon + D - 36e5) hours.push(q);
  return (
    <div className="sk-plan"><div className="sk-plan__in">
      <header className="sk-top"><div><h1>{near ? n_.title : n_.of(label)}</h1><p>{place.name}{near ? `, ${label}` : ''}</p>{place.guess && <p className="sk-note">{t.place.guessNote}</p>}</div>
        <div className="sk-date"><Btn icon="left" label={n_.prev} onClick={() => go(-1)} /><input type="date" aria-label={t.date} value={isoLocal(noon + 6 * 36e5, tz).date} min="1600-01-01" max="2600-12-31" onChange={(e) => e.target.value && setHd(e.target.value)} /><Btn icon="right" label={n_.next} onClick={() => go(1)} />{!near && <button type="button" className="sk-do" onClick={() => setHd('')}>{n_.tonight}</button>}</div></header>

      <section aria-label={n_.timeline} className="sk-line">
        <div className="sk-line__bar" style={{ backgroundImage: bands(C) }}>{N.dark.map((s) => <i key={s[0]} style={{ left: pc(s[0]), width: `${(s[1] - s[0]) / D * 100}%` }} />)}{isNow && <b style={{ left: pc(now) }} />}</div>
        <div className="sk-line__moon">{moonSpans.map((s) => <i key={s[0]} style={{ left: pc(s[0]), width: `${(s[1] - s[0]) / D * 100}%` }} />)}</div>
        <div className="sk-line__x" aria-hidden="true">{hours.map((q) => <span key={q} style={{ left: pc(q) }}>{time(q, tz, lang)}</span>)}</div>
        <ul className="sk-legend" aria-hidden="true"><li><i style={{ background: 'var(--n0)' }} />{n_.tl.day}</li><li><i style={{ background: 'var(--n2)' }} />{n_.tl.tw}</li><li><i style={{ background: 'var(--n4)' }} />{n_.tl.dark}</li><li><i className="k" />{n_.dark}</li><li><i className="mo" />{n_.tl.moon}</li></ul>
      </section>

      <div className="sk-cards">
        <section><h2>{n_.dark}</h2>{N.dark.length ? <><p className="sk-big">{num(darkHours(N), lang, 1)} {n_.hours}</p><p>{N.dark.map((s) => span(s)).join(', ')}</p></> : <p>{n_.noDark}</p>}</section>
        <section><h2>{n_.sun}</h2><dl>{N.set === null && N.rise === null ? <div><dt>{N.sunUp ? n_.noSet : n_.noRise}</dt><dd /></div> : <><div><dt>{n_.sunset}</dt><dd>{T(N.set)}</dd></div><div><dt>{n_.sunrise}</dt><dd>{T(N.rise)}</dd></div></>}<div><dt>{n_.civil}</dt><dd>{span(N.civil)}</dd></div>{N.astro ? <div><dt>{n_.astro}</dt><dd>{span(N.astro)}</dd></div> : <div><dt>{n_.noAstro}</dt><dd /></div>}</dl></section>
        <section><h2>{n_.moon}</h2><div className="sk-moonrow"><MoonPic phase={N.phase} south={place.lat < 0} size={54} /><p className="sk-big">{Math.round(N.frac * 100)}%</p></div><dl>{N.moonrise && <div><dt>{n_.moonrise}</dt><dd>{T(N.moonrise)}</dd></div>}{N.moonset && <div><dt>{n_.moonset}</dt><dd>{T(N.moonset)}</dd></div>}{!N.moonrise && !N.moonset && <div><dt>{N.moonUpAtStart ? n_.allNight : n_.notUp}</dt><dd /></div>}</dl></section>
        <Weather place={place} N={N} lang={lang} on={saved.weather} />
      </div>

      <section className="sk-sec"><h2>{n_.planets}</h2>{!planets ? <p className="sk-dim">{n_.calc}</p> : planets === 'fail' ? <p>{n_.failed}</p> : !planets.length ? <p>{n_.planetsNone}</p> : <ul className="sk-pl">{planets.map((p) => { const v = need(p.mag, null, 5.8)!, how = v.level === 'eye' ? n_.vis.eye : v.level === 'bino' ? n_.vis.bino : n_.vis.scope; return <li key={p.name}><div><h3 className="sk-pl__h"><PlanetIcon k={p.name.toLowerCase()} size={22} />{bodyName(p.name, lang)}</h3><p>{num(p.mag, lang, 1)} mag, {how}</p></div><div><b>{T(p.from)} – {T(p.to)}</b><p>{n_.topAt} {T(p.t)}, {Math.round(p.alt)}° {compass(p.az, lang)}</p></div><Link2 lang={lang} o={p.name} t={p.t} label={`${n_.inSky}: ${bodyName(p.name, lang)}`} /></li>; })}</ul>}</section>

      <Objects lang={lang} place={place} noon={noon} />

      <section className="sk-sec"><h2>{n_.iss}</h2><p className="sk-dim">{n_.issLead}</p>{iss === 'wait' ? <p className="sk-dim">{n_.calc}</p> : iss === 'fail' ? <p>{n_.issFail}</p> : iss === null ? <p>{n_.issOld.replace('10', String(GOOD_DAYS))}</p> : !iss.length ? <p>{n_.issNone}</p> : <ul className="sk-pl">{iss.slice(0, 8).map((p) => <li key={p.rise.t}><div><h3>{day(p.rise.t, tz, lang, { weekday: 'short', day: 'numeric', month: 'short' })}</h3><p>{time(p.rise.t, tz, lang)} {n_.until} {time(p.set.t, tz, lang)}</p></div><div><b>{n_.max} {time(p.top.t, tz, lang)}, {Math.round(p.top.el)}°</b><p>{compass(p.rise.az, lang)} → {compass(p.top.az, lang)} → {compass(p.set.az, lang)}</p></div><span className="sk-ev__do"><Link2 lang={lang} o="sat/25544" t={p.top.t} f={70} label={`${n_.inSky}: ISS`} /><Btn icon="cal" label={`${t.cal.ics}: ISS`} onClick={() => download('iss-skynightstar.ics', ics([{ start: p.rise.t, end: p.set.t, title: n_.pass, text: `${n_.max} ${Math.round(p.top.el)}°, ${compass(p.rise.az, lang)} → ${compass(p.set.az, lang)}\n${place.name}`, uid: `iss-${Math.round(p.rise.t / 6e4)}` }]), 'text/calendar')} /></span></li>)}</ul>}</section>

      <section className="sk-sec"><h2>{n_.events}</h2>{!evs ? <p className="sk-dim">{n_.calc}</p> : evs === 'fail' ? <p>{n_.failed}</p> : evs.length ? <ul className="sk-evs">{evs.map((e, i) => <EventCard key={`${e.k}${e.t}${i}`} ev={e} place={place} lang={lang} t={t} />)}</ul> : <p>{t.cal.none}</p>}</section>

      <section className="sk-sec"><h2>{n_.month}</h2><p className="sk-dim">{n_.monthD}</p><ol className="sk-30">{(month ?? []).map((m, i) => { const h = darkHours(m), id = isoLocal(m.start + 6 * 36e5, tz).date; return <li key={id}><button type="button" aria-current={i === 0 ? 'date' : undefined} aria-label={`${day(m.start + D / 4, tz, lang)}: ${num(h, lang, 1)} ${n_.hours}, ${n_.moon} ${Math.round(m.frac * 100)}%`} onClick={() => { setHd(id); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }}><span className="bar"><i style={{ height: `${Math.min(100, h / 14 * 100)}%` }} /></span><b>{num(h, lang, h < 10 && h > 0 ? 1 : 0)}</b><MoonPic phase={m.phase} south={place.lat < 0} size={16} /><small>{day(m.start + D / 4, tz, lang, { day: 'numeric' })}</small></button></li>; })}</ol></section>
    </div></div>
  );
}

function Objects({ lang, place, noon }: { lang: Lang; place: NonNullable<ReturnType<typeof usePlace>>; noon: number }) {
  const t = SKY[lang], n = t.night, s = useSaved(), [dso, setDso] = useState<Dso[]>([]), [photo, setPhoto] = useState(false), [by, setBy] = useState('bino'), [kind, setKind] = useState<(typeof KINDS)[number]>('all'), [best, setBest] = useState<Best[] | null | 'fail'>(null), [noDso, setNoDso] = useState(false), [most, setMost] = useState(8), [done, setDone] = useState('');
  useEffect(() => { loadDso().then(setDso, () => setNoDso(true)); if (getSaved().kit.show === 'cam') setPhoto(true); }, []);
  const nelm = Math.min(6.5, NELM[s.bortle]), scope = s.kit.scopes.find((x) => x.id === by), limit = by === 'eye' ? nelm : by === 'bino' ? nelm + 3.8 : nelm + 5 * Math.log10((scope?.ap ?? 200) / 7) - 0.6, o = optics(s.kit), land = s.land;
  useEffect(() => {
    if (!dso.length) return; let on = true; setBest(null); const g = groundAt(land), list: Cand[] = dso.filter((x) => x.t !== '*' && x.t !== 'Other' && (dsoMag(x) !== null || (x.a ?? 0) > 8)).map((x) => ({ key: x.id, dir: x.dir, mag: dsoMag(x), size: x.a, sb: x.sb, known: x.m ? 1 : x.c ? 0.8 : dsoNames(x, 'en').length ? 0.7 : 0.4, kind: dsoKind(x.t) }));
    void workBest({ place, t: noon + 36e5, list, ground: s.layers.land ? Array.from({ length: 360 }, (_, i) => g(i)) : new Array<number>(360).fill(0), nelm, limit, photo }).then((x) => on && setBest(x), () => on && setBest('fail')); return () => { on = false; };
  }, [dso, place, noon, nelm, limit, photo, land, s.layers.land]);
  const map = useMemo(() => new Map(dso.map((x) => [x.id, x])), [dso]), rows = (best === 'fail' ? [] : best ?? []).filter((b) => kind === 'all' || dsoKind(map.get(b.key)!.t) === kind), tz = place.tz, who = photo ? `${pickOf(s.kit.scopes, s.kit.scope)?.name ?? ''} · ${pickOf(s.kit.cams, s.kit.cam)?.name ?? ''}` : by === 'eye' ? n.withEye : by === 'bino' ? n.withBino : scope?.name ?? '';
  const keep = () => { const id = uid(), name = `${n.best}, ${day(noon + D / 4, tz, lang)}`; const ok = save({ lists: [...s.lists, { id, name, items: rows.slice(0, most).map((b) => { const q = map.get(b.key)!; return { key: q.m ? `M${q.m}` : q.id, name: dsoTitle(q, lang), ra: q.ra, de: q.de, note: '', seen: '' }; }) }] }); setDone(ok ? `${t.lists.added}: ${name}` : t.lists.full); };
  return (
    <section className="sk-sec"><h2>{n.best}</h2><p className="sk-dim">{n.bestLead(who, s.bortle)}</p>
      <div className="sk-opts"><Seg label={n.best} value={photo ? 'cam' : 'eye'} items={[['eye', n.byEye], ['cam', n.byCam]]} onChange={(v) => setPhoto(v === 'cam')} />
        {!photo ? <label><span className="sr-only">{t.kit.scope}</span><select value={by} onChange={(e) => setBy(e.target.value)}><option value="eye">{n.withEye}</option><option value="bino">{n.withBino}</option>{s.kit.scopes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label> : <><label><span className="sr-only">{t.kit.scope}</span><select value={pickOf(s.kit.scopes, s.kit.scope)?.id} onChange={(e) => save({ kit: { ...s.kit, scope: e.target.value } })}>{s.kit.scopes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label><span className="sr-only">{t.kit.cam}</span><select value={pickOf(s.kit.cams, s.kit.cam)?.id} onChange={(e) => save({ kit: { ...s.kit, cam: e.target.value } })}>{s.kit.cams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label></>}
        <label><span className="sr-only">{t.layers.bortle}</span><select value={s.bortle} onChange={(e) => save({ bortle: +e.target.value })}>{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((b) => <option key={b} value={b}>Bortle {b}</option>)}</select></label>
        <label><span className="sr-only">{n.all}</span><select value={kind} onChange={(e) => setKind(e.target.value as 'all')}>{KINDS.map((k) => <option key={k} value={k}>{k === 'all' ? n.all : t.group[k]}</option>)}</select></label></div>
      {noDso ? <p role="status">{n.dsoFail}</p> : !best ? <p className="sk-dim" role="status">{n.calc}</p> : best === 'fail' ? <p role="status">{n.failed}</p> : !rows.length ? <p>{n.bestNone}</p> : <><ol className="sk-best">{rows.slice(0, most).map((b) => { const q = map.get(b.key)!, key = q.m ? `M${q.m}` : q.id, m = dsoMag(q), fill = o && o.w ? (q.a ?? 0) / 60 / Math.min(o.w, o.h) * 100 : 0; return <li key={b.key}><div><h3>{dsoTitle(q, lang)}</h3><p>{t.kind[dsoKind(q.t)]}{m !== null ? `, ${num(m, lang, 1)} mag` : ''}{q.a ? `, ${size(q.a, lang)}` : ''}</p></div><div><b>{n.topAt} {time(b.top, tz, lang)}, {Math.round(b.alt)}° {compass(b.az, lang)}</b><p>{photo ? `${n.hoursUp(num(b.hours, lang, 1))}${fill > 1 ? `, ${n.fills(+sig(fill, 'en', 2).replace(/,/g, ''))}` : ''}` : `${time(b.from, tz, lang)} – ${time(b.to, tz, lang)}`}{b.moonSep < 60 ? `, ${n.moonAt(Math.round(b.moonSep))}` : ''}</p></div><Link2 lang={lang} o={key} t={b.top} label={`${n.inSky}: ${dsoTitle(q, lang)}`} /></li>; })}</ol>
        <div className="sk-acts">{rows.length > most && <button type="button" className="sk-do" onClick={() => setMost(most + 12)}>{n.more}</button>}<button type="button" className="sk-do" onClick={keep}><Icon n="star" size={18} />{n.addList}</button></div>{done && <p role="status" className="sk-dim">{done}</p>}</>}
    </section>
  );
}

function Weather({ place, N, lang, on }: { place: NonNullable<ReturnType<typeof usePlace>>; N: Night; lang: Lang; on: boolean }) {
  const t = SKY[lang].night, [c, setC] = useState<{ t0: number; v: (number | null)[] } | null | 'fail'>(null), la = Math.round(place.lat * 10) / 10, lo = Math.round(place.lon * 10) / 10;
  useEffect(() => { if (!on) return; let k = true; setC(null); fetch(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=cloud_cover&timeformat=unixtime&timezone=UTC&forecast_days=16`, { referrerPolicy: 'no-referrer' }).then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then((d: { hourly: { time: number[]; cloud_cover: (number | null)[] } }) => { if (k) setC({ t0: d.hourly.time[0] * 1000, v: d.hourly.cloud_cover }); }).catch(() => { if (k) setC('fail'); }); return () => { k = false; }; }, [on, la, lo]);
  const a = N.set ?? N.start + 6 * 36e5, b = N.rise ?? N.end - 6 * 36e5, hrs: { t: number; v: number }[] = []; if (c && c !== 'fail') for (let q = Math.ceil(a / 36e5) * 36e5; q <= b; q += 36e5) { const v = c.v[Math.round((q - c.t0) / 36e5)]; if (typeof v === 'number') hrs.push({ t: q, v }); }
  return <section><h2>{t.weather}</h2>{!on ? <><p className="sk-dim">{t.weatherNote}</p><button type="button" className="sk-do" onClick={() => save({ weather: true })}>{t.weatherOn}</button></> : c === 'fail' ? <p>{t.weatherFail}</p> : c === null ? <p className="sk-dim">{t.calc}</p> : !hrs.length ? <p>{t.weatherFar}</p> : <ol className="sk-cloud" aria-label={t.clouds}>{hrs.map((h) => <li key={h.t} aria-label={`${time(h.t, place.tz, lang)}: ${h.v}%`}><span><i style={{ height: `${h.v}%` }} /></span><small>{time(h.t, place.tz, lang).slice(0, 2)}</small></li>)}</ol>}{on && <p className="sk-dim">{t.clouds}, 0–100%. <a href="https://open-meteo.com/" target="_blank" rel="noopener">{t.weatherBy}</a> <button type="button" className="sk-txt" onClick={() => save({ weather: false })}>{t.weatherOff}</button></p>}</section>;
}
