'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Body, Illumination } from 'astronomy-engine';
import Player, { SPEEDS } from '@/components/trajectory/Player';
import { u as href, type Lang } from '@/lib/site';
import { CATEGORIES, CATEGORY, download, ics, loadEvents, look, nearest, visible, type Category, type Entry, type PlanetEvent } from '@/lib/solar/events';
import { SolarMap } from '@/lib/solar/map';
import { MOON_FROM, MOON_TO, WITH_MOONS, moonsOf, saturnPole } from '@/lib/solar/moons';
import { name } from '@/lib/solar/names';
import { angle, auText, explain, mkm, planetsText, storyOf, tiny, title } from '@/lib/solar/planets-text';
import { FROM, TO, astro, wideSky } from '@/lib/solar/sky';
import { SkyMap, constellationOf, seen, type Wanderer } from '@/lib/solar/skymap';
import { follow, useClock } from '@/lib/solar/useClock';
import { LOCALE, clock, count, day, signal } from '@/lib/trajectory/format';
import type { Space } from '@/lib/trajectory/engine';
import { AU } from '@/lib/trajectory/path.mjs';
import { RADIUS, tdb, type Planet } from '@/lib/trajectory/sky';
import { text } from '@/lib/trajectory/text';
import { Copy, Cross, Tools, useTabs, useTaken } from './ui';
import Globe from './Globe';
import PlanetIcon from './PlanetIcon';
import { GLOBES, globeText, type GlobeBody } from '@/lib/solar/globe-text';

type Shown = 'both' | 'map' | 'sky'; type When = 'next' | 'past' | 'best'; type Span = 'year' | 'ten' | 'all';
const PLANETS: Planet[] = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'], DAY = 864e5, PAGE = 60;
const SPEED: Record<Span, number> = { year: SPEEDS[3], ten: SPEEDS[5], all: SPEEDS[9] };
const spanOf = (t: number, s: Span): [number, number] => { const y = new Date(t).getUTCFullYear(); return s === 'all' ? [FROM, TO - DAY] : s === 'year' ? [Math.max(FROM, Date.UTC(y, 0, 1)), Math.min(TO - DAY, Date.UTC(y + 1, 0, 1))] : [Math.max(FROM, Date.UTC(y - 5, 0, 1)), Math.min(TO - DAY, Date.UTC(y + 5, 0, 1))]; };
/** One event as a calendar entry: transits and meetings with their hours, the slow ones as a day. */
const entry = (lang: Lang, e: PlanetEvent): Entry => { const timed = e.kind === 'transit' || e.kind === 'meeting'; return { id: e.id, title: title(lang, e), text: explain(lang, e), from: e.kind === 'transit' ? e.t - e.first! * 6e4 : timed ? e.t : Math.floor(e.t / DAY) * DAY, to: e.kind === 'transit' ? e.t + e.last! * 6e4 : undefined, day: !timed, url: `${location.origin}${location.pathname}?e=${e.id}` }; };

export default function PlanetsApp({ lang }: { lang: Lang }) {
  const x = planetsText(lang), T = text(lang);
  const mapEl = useRef<HTMLCanvasElement>(null), skyEl = useRef<HTMLCanvasElement>(null), mapBox = useRef<HTMLDivElement>(null), skyBox = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), map = useRef<SolarMap | null>(null), sky = useRef<SkyMap | null>(null);
  const [events, setEvents] = useState<PlanetEvent[] | null>(null), [error, setError] = useState(false), [tries, setTries] = useState(0), [ready, setReady] = useState(false);
  const [sel, setSel] = useState<PlanetEvent | null>(null), [planet, setPlanet] = useState<string>(''), [shown, setShown] = useState<Shown>('both'), [squeezed, setSqueezed] = useState(true), [moons, setMoons] = useState('');
  const [when, setWhen] = useState<When>('next'), [cat, setCat] = useState<Category | ''>(''), [only, setOnly] = useState(''), [many, setMany] = useState(PAGE), [span, setSpan] = useState<Span>('year'), [anchor, setAnchor] = useState(0), now = useRef(0), [globe, setGlobe] = useState<GlobeBody | ''>('');

  const range = useMemo<[number, number]>(() => (anchor ? spanOf(anchor, span) : [0, 1]), [anchor, span]);
  const fits = useCallback((e: PlanetEvent) => (!cat || CATEGORY[e.kind] === cat) && (!only || e.b.includes(only as Planet)), [cat, only]);
  // without a filter the quiet ones (with the Sun, perihelia) stay out of the list
  const calm = useCallback((e: PlanetEvent) => fits(e) && (!!cat || !!only || !['sun', 'orbit'].includes(CATEGORY[e.kind]) || e.b[0] === 'earth'), [fits, cat, only]);
  const list = useMemo(() => {
    if (!events) return []; const i = nearest(events, now.current || Date.now());
    if (when === 'best') return events.filter((e) => fits(e) && storyOf(lang, e));
    return when === 'next' ? events.slice(i).filter(calm) : events.slice(0, i).filter(calm).reverse();
  }, [events, when, fits, calm, lang]);
  // the clock of the device is outside the years of the event file: say so instead of an empty list
  const outside = !!events && !list.length && (now.current < FROM || now.current >= TO);
  const marks = useMemo(() => (events && anchor ? events.slice(nearest(events, range[0]), nearest(events, range[1])).filter(calm).filter((e) => span !== 'all' || ['transit', 'group'].includes(e.kind) || !!storyOf(lang, e)) : []), [events, range, calm, anchor, span, lang]);
  const c = useClock({ map: map as never, range, limits: [FROM, TO - DAY], marks, speed: SPEED.year, root: '.tj' });
  useTabs();

  /* ---------- start ---------- */
  useEffect(() => {
    if (!mapEl.current || !skyEl.current) return; now.current = Date.now(); setAnchor(now.current); c.setT(now.current);
    const w = wideSky(now.current), still = matchMedia('(prefers-reduced-motion: reduce)').matches, N = (k: string) => name(lang, k), base = { squeezed: true, t: now.current, hover: null, name: N, au: T.unit.au };
    const m = new SolarMap(mapEl.current, w, { ...base, view: 'sun', follow: false, sel: '', sight: null, layers: [] }), s = new SkyMap(skyEl.current, w, { ...base, view: 'sky', follow: true, focus: [], wide: 130 });
    m.still = s.still = still; m.live = true; m.onTime = follow(c); m.onFrame = (t) => s.set({ t }, false); map.current = m; sky.current = s; setReady(true); (window as unknown as { __so?: unknown }).__so = { map: m, sky: s };
    fetch(href('/orbit/stars-v1.bin')).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => b && s.stars2(b)).catch(() => { /* without stars */ });
    return () => { m.destroy(); s.destroy(); map.current = null; sky.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let off = false; setError(false); loadEvents().then((e) => !off && setEvents(e)).catch(() => !off && setError(true)); return () => { off = true; }; }, [tries]);
  useEffect(() => { // the address
    if (!events || !ready) return; const q = new URLSearchParams(location.search), e = events.find((y) => y.id === q.get('e')), t = q.get('t') ? Date.parse(`${q.get('t')!.slice(0, 16).padEnd(16, 'T12:00'.slice(Math.max(0, q.get('t')!.length - 10)))}Z`) : NaN;
    const v = q.get('view'); if (v === 'map' || v === 'sky') setShown(v); if (e) { setWhen(e.t > now.current ? 'next' : 'past'); pick(e); } else if (Number.isFinite(t)) go(t); const p = q.get('p'); if (p && PLANETS.includes(p as Planet)) onPlanet(p);
  }, [events, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready || !events || c.dir) return; const id = setTimeout(() => { const q = new URLSearchParams(); if (sel && Math.abs(sel.t - c.t) < 6e4) q.set('e', sel.id); else { if (planet) q.set('p', planet); if (!c.live) q.set('t', new Date(c.t).toISOString().slice(0, 16)); } if (shown !== 'both') q.set('view', shown); const s = q.toString().replace(/%3A/g, ':'); history.replaceState(history.state, '', `${location.pathname}${s ? `?${s}` : ''}`); }, 350); return () => clearTimeout(id);
  }, [ready, events, sel, planet, c.live, c.live ? 0 : c.t, c.dir, shown]); // eslint-disable-line react-hooks/exhaustive-deps
  useTaken(map as never, mapBox, [ready, shown, moons]); useTaken(sky as never, skyBox, [ready, shown]);

  /* ---------- actions ---------- */
  const go = (t: number) => { const v = Math.max(FROM, Math.min(TO - DAY, t)); c.stop(); if (v < range[0] || v > range[1]) setAnchor(v); c.goTo(v); };
  const clear = () => { setSel(null); map.current?.set({ sight: null }, true); sky.current?.set({ focus: [], wide: 130, follow: true }, true); };
  const leaveMoons = () => { setMoons(''); map.current?.set({ view: 'sun' }); };
  const pick = (e: PlanetEvent, scroll = false) => {
    setPlanet(''); if (moons) leaveMoons(); setSel(e); go(e.t); const l = look(e); map.current?.set({ t: e.t, sight: l.sight }, true); sky.current?.set({ t: e.t, focus: l.focus, wide: l.wide, follow: true }, true);
    if (scroll && innerWidth < 1000) frame.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };
  const onPlanet = (p: string) => { if (p === 'pluto') return; setSel(null); setPlanet(p); map.current?.set({ sight: p === 'sun' || p === 'earth' ? null : { to: [p], sun: true } }, false); sky.current?.set({ focus: p === 'earth' ? [] : [p as Wanderer], wide: p === 'earth' ? 130 : p === 'sun' ? 60 : 40, follow: true }, true); };
  const openMoons = async (p: string) => { try { const l = await moonsOf(p), m = map.current; if (!m) return; m.moons = l; m.ringPole = p === 'saturn' ? saturnPole(tdb(m.s.t)) : null; setMoons(p); setShown((s) => (s === 'sky' ? 'both' : s)); m.set({ view: `moons:${p}` }); if (m.s.t < MOON_FROM || m.s.t > MOON_TO) c.toNow(); c.setSpeed(p === 'mars' || p === 'pluto' ? SPEEDS[0] : SPEEDS[1]); } catch { /* the button can be pressed again */ } };
  useEffect(() => { const m = map.current, s = sky.current; if (m) m.onPick = (p) => { if (p?.kind === 'body') onPlanet(p.id); }; if (s) s.onPick = (p) => { if (p && p.id !== 'moon') onPlanet(p.id); }; });
  const toScale = (v: boolean) => { setSqueezed(v); map.current?.set({ squeezed: v }); };
  const setSpan2 = (s: Span) => { setAnchor(c.t); setSpan(s); c.setSpeed(SPEED[s]); };
  const save = () => { const l = list.slice(0, 200).map((e) => entry(lang, e)); download('nerd-astro-planets.ics', ics(l, x.h1)); };

  const caption = useMemo(() => { if (c.live || !marks.length) return ''; let a = null as PlanetEvent | null; for (const e of marks) { if (e.t > c.t + 6e4) break; a = e; } return a && c.t - a.t < Math.max(1.5 * DAY, c.dir ? c.speed * 1.5 : 0) ? title(lang, a) : ''; }, [marks, c.t, c.live, c.dir, c.speed, lang]);
  const words = { time: { ...T.time, history: x.time.history }, unit: T.unit }, L = x.list;

  return (
    <div className={`tj so so--planets is-${shown}`} ref={frame} onClick={(e) => { if (e.detail > 0) (e.target as HTMLElement).closest('button')?.blur(); }}>
      <div className="tj-main">
        <div className="tj-bar">
          <div className="tj-seg" role="group" aria-label={x.view.label}>{(['both', 'map', 'sky'] as const).map((v) => <button key={v} type="button" aria-pressed={shown === v} onClick={() => setShown(v)}>{x.view[v]}</button>)}</div>
          <div className="so-when">
            <label><span className="sr-only">{x.go}</span><input type="date" aria-label={x.go} min="1700-01-01" max="2199-12-31" value={c.t ? new Date(c.t).toISOString().slice(0, 10) : ''} onChange={(e) => { const t = Date.parse(`${e.target.value}T12:00Z`); if (Number.isFinite(t) && t >= FROM && t < TO) go(t); }} /></label>
            <label><span className="sr-only">{x.range.label}</span><select aria-label={x.range.label} value={span} onChange={(e) => setSpan2(e.target.value as Span)}>{(['year', 'ten', 'all'] as const).map((s) => <option key={s} value={s}>{x.range[s]}</option>)}</select></label>
          </div>
        </div>
        <div className="so-stages">
          <div className="tj-stage so-map" ref={mapBox}>
            <canvas ref={mapEl} tabIndex={shown === 'sky' ? -1 : 0} role="img" aria-label={x.mapLabel} />
            {!ready && <div className="tj-load" role="status"><i aria-hidden="true" /><p>{x.loading}</p></div>}
            {moons ? <button type="button" className="tj-btn so-over" onClick={leaveMoons}>{x.back}</button> : <div className="tj-seg tj-scale" role="group" aria-label={T.scale.label}><button type="button" aria-pressed={squeezed} onClick={() => toScale(true)} title={T.scale.squeezedNote}>{T.scale.squeezed}</button><button type="button" aria-pressed={!squeezed} onClick={() => toScale(false)} title={T.scale.realNote}>{T.scale.real}</button></div>}
            {ready && !moons && <p className="tj-note so-mapnote">{squeezed ? T.scale.squeezedNote : T.scale.realNote}</p>}
            {ready && <Tools map={map as never} frame={frame} t={T.tools} />}
          </div>
          <div className="tj-stage so-sky" ref={skyBox}>
            <canvas ref={skyEl} tabIndex={shown === 'map' ? -1 : 0} role="img" aria-label={x.skyLabel} />
            <p className="tj-note so-skynote">{x.skyNote}</p>{ready && <Tools map={sky as unknown as React.RefObject<Space<never> | null>} frame={frame} t={T.tools} flat />}
          </div>
        </div>
        {ready && <Player lang={lang} t={words} time={c.t} range={range} dir={c.dir} speed={c.speed} live={c.live} film={!!c.dir} ticks={marks.length > 130 ? marks.filter((_, i) => i % Math.ceil(marks.length / 130) === 0) : marks} caption={caption} play={c.play} seek={c.seek} step={c.step} jump={c.jump} setSpeed={c.setSpeed} now={() => { setAnchor(Date.now()); clear(); c.toNow(); }} startFilm={() => { clear(); c.goTo(range[0], true); c.play(1); }} />}
      </div>
      <aside className="tj-side">
        {sel ? <EventPanel lang={lang} e={sel} at={c.t} close={clear} show={() => pick(sel)} />
          : ready && <Planets lang={lang} t={c.t} planet={planet} events={events} pick={onPlanet} open={pick} close={() => { setPlanet(''); clear(); }} moons={openMoons} inMoons={moons} closeup={setGlobe} />}
      </aside>
      {globe && <Globe lang={lang} k={globe} close={() => setGlobe('')} />}
      <section className="tj-list" aria-labelledby="so-list-t">
        <h2 id="so-list-t" className="sr-only">{L.title}</h2>
        <div className="tj-seg" role="group" aria-label={L.when}>{(['next', 'past', 'best'] as const).map((w) => <button key={w} type="button" aria-pressed={when === w} onClick={() => { setWhen(w); setMany(PAGE); }}>{L[w]}</button>)}</div>
        <div className="so-picks">
          <select aria-label={L.kind} value={cat} onChange={(e) => { setCat(e.target.value as Category | ''); setMany(PAGE); }}><option value="">{L.kind}: {T.find.all.toLowerCase()}</option>{CATEGORIES.map((k) => <option key={k} value={k}>{x.cat[k]}</option>)}</select>
          <select aria-label={L.planet} value={only} onChange={(e) => { setOnly(e.target.value); setMany(PAGE); }}><option value="">{L.all}</option>{PLANETS.map((p) => <option key={p} value={p}>{name(lang, p)}</option>)}</select>
        </div>
        <p className="tj-count so-count"><span role="status">{events && !outside ? L.count(count(lang, list.length)) : ''}</span>{list.length > 0 && <button type="button" onClick={save} title={L.saveNote}>{L.save}</button>}</p>
        {error ? <p className="tj-none" role="alert">{x.failed} <button type="button" className="tj-btn" onClick={() => setTries(tries + 1)}>{x.retry}</button></p> : outside ? <p className="tj-none" role="status">{x.outside(new Date(now.current).getUTCFullYear())}</p> : events && !list.length ? <p className="tj-none">{L.none}</p>
          : <ul tabIndex={-1}>{list.slice(0, many).map((e) => <li key={e.id} className={sel?.id === e.id ? 'is-on tj-c0' : undefined}><button type="button" className="tj-item so-event" aria-current={sel?.id === e.id || undefined} onClick={() => pick(e, true)}><i aria-hidden="true" className={`so-k so-k--${CATEGORY[e.kind]}`} /><small>{day(lang, e.t, true)}</small><b>{title(lang, e)}</b></button></li>)}{list.length > many && <li className="so-more"><button type="button" className="tj-btn" onClick={() => setMany(many + 120)}>{L.more}</button></li>}</ul>}
      </section>
    </div>
  );
}

function EventPanel({ lang, e, at, close, show }: { lang: Lang; e: PlanetEvent; at: number; close: () => void; show: () => void }) {
  const x = planetsText(lang), E = x.event, story = storyOf(lang, e), [local, setLocal] = useState('');
  useEffect(() => setLocal(new Date(e.t).toLocaleString(LOCALE[lang], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })), [e, lang]);
  // the date is added where the transit begins or ends on another day
  const hour = (v: number) => `${clock(lang, v)} UTC${Math.floor(v / DAY) === Math.floor(e.t / DAY) ? '' : `, ${new Date(v).toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'short', timeZone: 'UTC' })}`}`;
  const num: [string, string][] = e.kind === 'transit' ? [[E.begin, hour(e.t - e.first! * 6e4)], [E.mid, hour(e.t)], [E.end, hour(e.t + e.last! * 6e4)], [E.sep, angle(lang, e.v)]]
    : [[E.time, `${clock(lang, e.t)} UTC`], ...(e.kind === 'meeting' ? [[E.sep, angle(lang, e.v)], [E.from, `${Math.round(e.sun!)}°`]] : e.kind === 'group' ? [[E.width, angle(lang, e.v)], [E.from, `${Math.round(e.sun!)}°`]] : e.kind === 'east' || e.kind === 'west' ? [[E.from, angle(lang, e.v)]] : e.kind === 'rings' || e.kind === 'ringsun' ? [[E.from, `${Math.round(e.sun!)}°`]] : [[E.dist, auText(lang, e.v)]]) as [string, string][]];
  return (
    <article className="tj-panel" aria-live="polite">
      <header><span className="tj-badge">{x.cat[CATEGORY[e.kind]]}</span><button type="button" className="tj-x" onClick={close} aria-label={E.close}><Cross /></button><h2>{title(lang, e)}</h2><p className="tj-place">{day(lang, e.t)}{local && <> · {local} <span className="tj-dim">({E.loc})</span></>}</p></header>
      {story && <p className="tj-about so-story">{story}</p>}
      <p className="tj-about">{explain(lang, e)}</p>
      <dl className="tj-nums">{num.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><b>{v}</b></dd></div>)}</dl>
      {visible(e) && ['meeting', 'group', 'opposition', 'east', 'west'].includes(e.kind) && <p className="so-ok">{E.naked}</p>}
      <div className="tj-acts">{Math.abs(at - e.t) > 6e4 && <button type="button" className="tj-btn" onClick={show}>{E.go}</button>}<button type="button" className="tj-btn" onClick={() => download(`${e.id}.ics`, ics([entry(lang, e)], title(lang, e)))}>{E.cal}</button><Copy label={E.link} done={E.copied} /></div>
    </article>
  );
}

const AE: Record<string, Body> = { mercury: Body.Mercury, venus: Body.Venus, mars: Body.Mars, jupiter: Body.Jupiter, saturn: Body.Saturn, uranus: Body.Uranus, neptune: Body.Neptune };
function Planets({ lang, t, planet, events, pick, open, close, moons, inMoons, closeup }: { lang: Lang; t: number; planet: string; events: PlanetEvent[] | null; pick: (p: string) => void; open: (e: PlanetEvent) => void; close: () => void; moons: (p: string) => void; inMoons: string; closeup: (k: GlobeBody) => void }) {
  const x = planetsText(lang), P = x.planet, T = text(lang), slow = Math.round(t / 36e5);
  const rows = useMemo(() => { const at = astro(tdb(t)), n = (v: number, d: number) => v.toLocaleString(LOCALE[lang], { minimumFractionDigits: d, maximumFractionDigits: d });
    return PLANETS.filter((p) => p !== 'earth').map((p) => { const s = seen(p as Wanderer, at), i = Illumination(AE[p], at), r = Math.asin(RADIUS[p] / AU / s.au) * 2 * 180 / Math.PI; return { p, au: s.au, sun: i.helio_dist, mag: n(i.mag, 1), lit: `${Math.round(i.phase_fraction * 100)}%`, size: tiny(lang, r), sign: name(lang, constellationOf(s.v)) }; }); }, [slow, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = rows.find((y) => y.p === planet), next = useMemo(() => (events ? events.slice(nearest(events, t), nearest(events, t) + 600).filter((e) => (planet && planet !== 'sun' ? e.b.includes(planet as Planet) : !['sun', 'orbit'].includes(CATEGORY[e.kind]))).slice(0, 5) : []), [events, slow, planet]); // eslint-disable-line react-hooks/exhaustive-deps
  const coming = next.length > 0 && <section><h3>{P.next}</h3><ul className="tj-news">{next.map((e) => <li key={e.id}><button type="button" onClick={() => open(e)}><span>{day(lang, e.t, true)}</span><b>{title(lang, e)}</b></button></li>)}</ul></section>;
  const withMoons = (WITH_MOONS as readonly string[]).includes(planet), G = globeText(lang), near = (k: GlobeBody) => <button type="button" className="so-closeup" onClick={() => closeup(k)}><PlanetIcon k={k} size={40} /><span><b>{G.open}{k === 'moon' ? `: ${name(lang, 'moon')}` : ''}</b><small>{G.openNote}</small></span></button>;
  return (
    <div className="tj-panel tj-panel--all">
      {planet && planet !== 'sun' ? <article>
        <header><button type="button" className="tj-x" onClick={close} aria-label={x.event.close}><Cross /></button><h2>{name(lang, planet)}</h2>{r && <p className="tj-place">{P.in}{lang === 'en' ? ' ' : ': '}{r.sign}</p>}</header>
        {(GLOBES as string[]).includes(planet) && near(planet as GlobeBody)}{planet === 'earth' && near('moon')}
        {r && <dl className="tj-nums"><div><dt>{P.earth}</dt><dd><b>{mkm(lang, r.au)}</b><small>{auText(lang, r.au)}</small></dd></div><div><dt>{P.sun}</dt><dd><b>{mkm(lang, r.sun)}</b><small>{auText(lang, r.sun)}</small></dd></div><div><dt>{P.mag}</dt><dd><b>{r.mag}</b> mag</dd></div><div><dt>{P.light}</dt><dd><b>{signal(lang, T, r.au * AU)[0]}</b> {signal(lang, T, r.au * AU)[1]}</dd></div><div><dt>{P.size}</dt><dd><b>{r.size}</b></dd></div><div><dt>{P.lit}</dt><dd><b>{r.lit}</b></dd></div></dl>}
        {planet === 'earth' && <dl className="tj-nums"><div><dt>{P.sun}</dt><dd><b>{mkm(lang, seen('sun', astro(tdb(t))).au)}</b></dd></div></dl>}
        {withMoons && inMoons !== planet && <div className="tj-acts"><button type="button" className="tj-btn" onClick={() => moons(planet)}>{P.moons}</button></div>}
        {inMoons && <p className="tj-dim so-small">{t < MOON_FROM || t > MOON_TO ? P.moonOut : P.moonNote}</p>}
      </article> : <p className="tj-hint">{P.hint}</p>}
      {coming}
      {!planet && <section><h3>{P.title}</h3><ul className="so-planets">{rows.map((y) => <li key={y.p}><button type="button" onClick={() => pick(y.p)}><PlanetIcon k={y.p} size={30} /><b>{name(lang, y.p)}</b><span>{y.sign}</span><em>{y.mag} mag</em></button></li>)}</ul></section>}
    </div>
  );
}
