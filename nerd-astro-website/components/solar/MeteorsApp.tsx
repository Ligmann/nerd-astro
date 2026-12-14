'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Player, { SPEEDS } from '@/components/trajectory/Player';
import { u as href, type Lang } from '@/lib/site';
import { download, ics, type Entry } from '@/lib/solar/events';
import { IMPACTS, type Impact } from '@/lib/solar/impacts';
import { SolarMap, type Dot } from '@/lib/solar/map';
import { meteorsText, showerNote, type MeteorsText } from '@/lib/solar/meteors-text';
import { name as bodyName } from '@/lib/solar/names';
import { auText } from '@/lib/solar/planets-text';
import { SHOWERS, activity, height, moonAt, nextPeak, peakNear, showerName, type Shower } from '@/lib/solar/showers';
import { ecl, wideSky } from '@/lib/solar/sky';
import { constellationOf } from '@/lib/solar/skymap';
import { DAY, D0, V, exact, loadLive, loadWorld, slug, toDay, type Fireball, type Live, type World } from '@/lib/solar/small';
import { follow, useClock } from '@/lib/solar/useClock';
import { WorldMap, type Mark } from '@/lib/solar/worldmap';
import type { Space } from '@/lib/trajectory/engine';
import { LOCALE, clock, count, day, plain } from '@/lib/trajectory/format';
import { text } from '@/lib/trajectory/text';
import { Copy, Cross, Tools, useTabs, useTaken } from './ui';

type Tab = 'showers' | 'fire' | 'falls'; type FallList = 'famous' | 'orbit' | 'all';
interface Orbit { name: string; type: string; cc: string; t: string; kg: number | null; el: [number, number, number, number, number]; ref: string; at?: [number, number] }
type Fall = [name: string, cls: string, g: number, year: number | null, lat: number, lon: number, id: number];
interface Rocks { made: string; falls: Fall[]; orbits: Orbit[] }
/** One entry of the list of meteorites: from any of the three sources, joined by name. */
interface Rock { id: string; name: string; impact?: Impact; orbit?: Orbit; fall?: Fall; at?: [number, number]; sort: number }
const R = Math.PI / 180, LIM: [number, number] = [Date.UTC(2000, 0, 1), Date.UTC(2100, 0, 1)], nf = (lang: Lang, v: number, d = 0) => v.toLocaleString(LOCALE[lang], { maximumFractionDigits: d }), sig = (lang: Lang, v: number, n = 2) => v.toLocaleString(LOCALE[lang], { maximumSignificantDigits: n });
const say = (lang: Lang, s: string | [string, string, string]) => (typeof s === 'string' ? s : s[lang === 'en' ? 0 : lang === 'pl' ? 1 : 2]);
const dated = (lang: Lang, w: Impact['when']) => (typeof w === 'string' ? day(lang, Date.parse(w)) : say(lang, w));
const key = (s: string) => s.normalize('NFD').replace(/[̀-ͯ’']/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();
const country = (lang: Lang, cc: string) => { try { return new Intl.DisplayNames([LOCALE[lang]], { type: 'region' }).of(cc) ?? cc; } catch { return cc; } };
const where = (lat: number, lon: number, lang: Lang) => `${nf(lang, Math.abs(lat), 1)}° ${lat < 0 ? 'S' : 'N'}, ${nf(lang, Math.abs(lon), 1)}° ${lon < 0 ? (lang === 'de' || lang === 'en' ? 'W' : 'W') : lang === 'de' ? 'O' : 'E'}`;
const grams = (lang: Lang, g: number) => (g >= 1e6 ? `${sig(lang, g / 1e6, 3)} t` : g >= 1000 ? `${sig(lang, g / 1000, 3)} kg` : `${sig(lang, g, 3)} g`);
const mass = (lang: Lang, kg: number) => grams(lang, kg * 1000);
/** The orbit of a meteorite: the time of the closest point to the Sun follows from the day of the fall, when the stone was at the Earth. */
function fallDot(o: Orbit, name: string): Dot {
  const [a, e, i, w, node] = o.el, t = Date.parse(`${o.t}:00Z`), day = toDay(t), q = a * (1 - e), sun = ((day - 18262) * 0.98565 + 280.46) % 360, lon = (sun + 180) % 360;   // longitude of the Earth, good enough to know which node it was
  const up = Math.cos((lon - node) * R) > 0, f = ((up ? -w : 180 - w) % 360 + 360) % 360 * R, E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(f / 2), Math.sqrt(1 + e) * Math.cos(f / 2)), M = E - e * Math.sin(E), tp = day - M / (2 * Math.PI) * a ** 1.5 * 365.2569;
  return { id: 'rock', name, kind: 'fall', els: [{ t: day, q, e, i, o: node, w, tp }], span: [day - a ** 1.5 * 365.25, day], major: true };
}
const moonWord = (x: MeteorsText, lit: number) => (lit < 0.3 ? x.s.good : lit < 0.65 ? x.s.mid : x.s.bad);
const Moon = ({ lit, up }: { lit: number; up: boolean }) => { const r = 8, k = Math.abs(2 * lit - 1) * r; return <svg className="so-moon" viewBox="0 0 20 20" aria-hidden="true" style={up ? undefined : { transform: 'scaleX(-1)' }}><circle cx="10" cy="10" r={r} /><path d={`M10 2A8 8 0 0 1 10 18A${k} ${r} 0 0 ${lit > 0.5 ? 1 : 0} 10 2z`} /></svg>; };

export default function MeteorsApp({ lang }: { lang: Lang }) {
  const x = meteorsText(lang), T = text(lang);
  const sunEl = useRef<HTMLCanvasElement>(null), worldEl = useRef<HTMLCanvasElement>(null), sunBox = useRef<HTMLDivElement>(null), worldBox = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), map = useRef<SolarMap | null>(null), globe = useRef<WorldMap | null>(null);
  const [ready, setReady] = useState(false), [tab, setTab] = useState<Tab>('showers'), [w, setW] = useState<World | null>(null), [live, setLive] = useState<Live | null>(null), [rocks, setRocks] = useState<Rocks | null>(null), [error, setError] = useState(false), [tries, setTries] = useState(0), now = useRef(0);
  const [shower, setShower] = useState<Shower | null>(null), [fire, setFire] = useState(-1), [rock, setRock] = useState<Rock | null>(null), [orbitView, setOrbitView] = useState(false), [year, setYear] = useState(0);
  const [order, setOrder] = useState<'next' | 'strong'>('next'), [main, setMain] = useState(true), [since, setSince] = useState<'all' | 'ten' | 'last'>('all'), [fireOrder, setFireOrder] = useState<'fresh' | 'big'>('fresh'), [rockList, setRockList] = useState<FallList>('famous'), [q, setQ] = useState(''), [many, setMany] = useState(80);

  const range = useMemo<[number, number]>(() => (year ? [Date.UTC(year, 0, 1), Date.UTC(year + 1, 0, 1)] : [0, 1]), [year]);
  const marks = useMemo(() => (year ? SHOWERS.map((s) => { let t = peakNear(s, Date.UTC(year, 6, 1)); if (t < Date.UTC(year, 0, 1)) t = peakNear(s, t + 365.2564 * DAY); if (t >= Date.UTC(year + 1, 0, 1)) t = peakNear(s, t - 365.2564 * DAY); return { t, s, text: showerName(lang, s) }; }).filter((m) => (m.s.zhr ?? 0) >= 10 || m.s === shower).sort((a, b) => a.t - b.t) : []), [year, lang, shower]);
  const c = useClock({ map: map as never, range, limits: LIM, marks, speed: SPEEDS[3], root: '.tj' });
  useTabs();

  /* ---------- start ---------- */
  useEffect(() => {
    if (!sunEl.current || !worldEl.current) return; now.current = Date.now(); c.setT(now.current); setYear(new Date(now.current).getUTCFullYear());
    const sky = wideSky(now.current), still = matchMedia('(prefers-reduced-motion: reduce)').matches, base = { squeezed: true, follow: false, t: now.current, hover: null, name: (k: string) => bodyName(lang, k), au: T.unit.au };
    const m = new SolarMap(sunEl.current, sky, { ...base, view: 'sun', sel: '', sight: null, layers: [] }), g = new WorldMap(worldEl.current, sky, { ...base, view: 'world', marks: [], sel: '' }, href('/orbit/earth-map-v1.webp'));
    m.still = g.still = still; m.live = true; m.onTime = follow(c); map.current = m; globe.current = g; setReady(true); (window as unknown as { __so?: unknown }).__so = { map: m, globe: g };
    const s = new URLSearchParams(location.search), sh = SHOWERS.find((y) => y.id === s.get('s')); if (sh) void openShower(sh, s.get('y') ? Number(s.get('y')) : undefined); else if (s.get('list') === 'fire' || s.get('f')) setTab('fire'); else if (s.get('list') === 'falls' || s.get('m')) setTab('falls');
    return () => { m.destroy(); g.destroy(); map.current = null; globe.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // only what the open tab needs
    if (!ready) return; let off = false; setError(false);
    if (tab === 'fire' && !live) loadLive().then((l) => { if (off) return; setLive(l); const f = new URLSearchParams(location.search).get('f'), i = f ? l.fireballs.findIndex((y) => y[0].replace(/\D/g, '') === f) : -1; if (i >= 0) setFire(i); }).catch(() => !off && setError(true));
    if (tab === 'falls' && !rocks) fetch(href(`/data/smallbodies/meteorites.json?v=${V}`)).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then((r: Rocks) => { if (!off) setRocks(r); }).catch(() => !off && setError(true));
    return () => { off = true; };
  }, [tab, ready, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = useMemo<Rock[]>(() => {
    if (!rocks) return []; const by = new Map<string, Rock>(), put = (k: string, r: Partial<Rock> & { name: string; sort: number }) => { const o = by.get(k); if (o) Object.assign(o, { ...r, name: o.name, sort: o.sort, at: o.at ?? r.at }); else by.set(k, { id: slug(r.name.replace('ł', 'l').replace('Ł', 'L')), ...r }); };
    for (const i of IMPACTS) by.set(key(i.orbit ?? (typeof i.name === 'string' ? i.name : i.name[0])), { id: i.id, name: say(lang, i.name), impact: i, at: [i.lat, i.lon], sort: i.sort });
    for (const o of rocks.orbits) put(key(o.name), { name: o.name, orbit: o, at: o.at, sort: Number(o.t.slice(0, 4)) + Number(o.t.slice(5, 7)) / 13 });
    for (const f of rocks.falls) put(key(f[0]), { name: f[0], fall: f, at: [f[4], f[5]], sort: f[3] ?? 0 });
    return [...by.values()].sort((a, b) => b.sort - a.sort);
  }, [rocks, lang]);
  useEffect(() => { if (!all.length || rock) return; const m = new URLSearchParams(location.search).get('m'), r = m ? all.find((y) => y.id === m) : null; if (r) { setRock(r); if (!r.impact) setRockList(r.orbit ? 'orbit' : 'all'); } }, [all]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready) return; const id = setTimeout(() => { const s = new URLSearchParams(); if (tab === 'showers') { if (shower) { s.set('s', shower.id); s.set('y', String(new Date(c.t).getUTCFullYear())); } } else if (tab === 'fire') { if (fire >= 0 && live) s.set('f', live.fireballs[fire][0].replace(/\D/g, '')); else s.set('list', 'fire'); } else if (rock) s.set('m', rock.id); else s.set('list', 'falls'); const r = s.toString(); if ((tab === 'fire' && !live) || (tab === 'falls' && !all.length)) return; history.replaceState(history.state, '', `${location.pathname}${r ? `?${r}` : ''}`); }, 350); return () => clearTimeout(id);
  }, [ready, tab, shower, fire, rock, live, all, year]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- the world map ---------- */
  const fires = useMemo(() => { const from = since === 'all' ? 0 : now.current - (since === 'ten' ? 3652 : 365) * DAY; return (live?.fireballs ?? []).map((f, i) => ({ f, i, t: Date.parse(`${f[0].replace(' ', 'T')}Z`) })).filter((y) => y.t >= from); }, [live, since]);
  const shownRocks = useMemo(() => { const s = plain(q).split(/\s+/).filter(Boolean); return all.filter((r) => (s.length || rockList === 'all' || (rockList === 'famous' ? !!r.impact : !!r.orbit)) && s.every((y) => plain(`${r.name} ${r.orbit ? country(lang, r.orbit.cc) : ''} ${r.fall?.[1] ?? r.orbit?.type ?? ''} ${Math.floor(r.sort)}`).includes(y))); }, [all, q, rockList, lang]);
  useEffect(() => {
    const g = globe.current; if (!g) return;
    if (tab === 'fire') g.set({ marks: fires.filter((y) => y.f[3] !== null).sort((a, b) => (b.f[2] ?? 0) - (a.f[2] ?? 0)).map(({ f, i }): Mark => ({ id: String(i), lat: f[3]!, lon: f[4]!, r: Math.min(26, 1.8 + 3.2 * Math.cbrt(f[2] ?? 0.05)), kind: 'fire', name: day(lang, Date.parse(f[0].slice(0, 10)), true) })), sel: fire >= 0 ? String(fire) : '' });
    else if (tab === 'falls') g.set({ marks: all.filter((r) => r.at).sort((a, b) => Number(!!a.impact) - Number(!!b.impact)).map((r): Mark => ({ id: r.id, lat: r.at![0], lon: r.at![1], r: r.impact ? 4.5 : r.orbit ? 3 : 1.7, kind: r.impact ? 'place' : 'fall', name: r.name })), sel: rock?.id ?? '' });
  }, [tab, fires, all, fire, rock, lang, ready]);
  useEffect(() => { const g = globe.current; if (g) g.onPick = (p) => { if (!p) return; if (p.kind === 'fire') setFire(Number(p.id)); else { const r = all.find((y) => y.id === p.id); if (r) openRock(r); } }; const m = map.current; if (m) m.onPick = () => {}; });

  /* ---------- actions ---------- */
  const reveal = () => { if (innerWidth < 1000) frame.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
  const parents = useCallback(async () => { const v = await loadWorld(); setW(v); return v; }, []);
  const openShower = async (s: Shower, y?: number) => {
    setTab('showers'); setShower(s); const at = y && y >= 2000 && y < 2100 ? peakNear(s, Date.UTC(y, s.from[0] - 1, s.from[1]) + 8 * DAY) : nextPeak(s, now.current), m = map.current; setYear(new Date(at).getUTCFullYear()); c.stop(); c.goTo(at); if (!m) return;
    if (!s.parent) { m.dots = []; m.set({ sel: '', sight: null }, true); return; }
    try { const v = await parents(), b = v.by.get(s.parent); if (!b || !map.current) return; m.dots = [{ ...b, span: [-1e6, 1e6] } as Dot]; m.set({ sel: b.id }, true); await exact(v, b); m.dots = [{ ...b, els: [b.els.reduce((p, e) => (Math.abs(e.t - toDay(at)) < Math.abs(p.t - toDay(at)) ? e : p))], span: [-1e6, 1e6] } as Dot]; m.set({ sel: b.id }, true); } catch { m.set({ sel: '' }); }
  };
  const openRock = (r: Rock) => { setRock(r); setOrbitView(false); };
  const showOrbit = (on: boolean) => { setOrbitView(on); const m = map.current; if (!on || !m || !rock?.orbit) return; const d = fallDot(rock.orbit, rock.name), t = Date.parse(`${rock.orbit.t}:00Z`); m.dots = [d]; c.stop(); setYear(new Date(t).getUTCFullYear()); m.live = false; m.set({ sel: 'rock', t: t - 6e4, film: false }, true); c.setT(t); c.setLive(false); };
  const go = (k: Tab) => { setTab(k); setQ(''); setMany(80); if (k === 'showers') { const m = map.current; if (m) { if (shower) void openShower(shower, new Date(peakNear(shower, now.current)).getUTCFullYear()); else { m.dots = []; m.set({ sel: '' }); setYear(new Date(now.current).getUTCFullYear()); c.toNow(); } } } };
  const showSun = tab === 'showers' || (tab === 'falls' && orbitView);
  useTaken(map as never, sunBox, [ready, showSun]); useTaken(globe as never, worldBox, [ready, showSun, tab]);

  const list = useMemo(() => { if (!ready) return []; const l = SHOWERS.filter((s) => !main || (s.zhr ?? 0) >= 10 || s.id === 'nta' || s.id === 'dra').map((s) => { const peak = nextPeak(s, now.current), [a, b] = activity(s, peak); return { s, peak, on: now.current >= a && now.current <= b + DAY, moon: moonAt(peak) }; }); return l.sort(order === 'next' ? (a, b) => a.peak - b.peak : (a, b) => (b.s.zhr ?? 0) - (a.s.zhr ?? 0)); }, [ready, main, order]);
  const fireList = useMemo(() => [...fires].sort(fireOrder === 'fresh' ? (a, b) => b.t - a.t : (a, b) => (b.f[2] ?? 0) - (a.f[2] ?? 0)), [fires, fireOrder]);
  const entries = (l: { s: Shower; peak: number }[]): Entry[] => l.map(({ s, peak }) => ({ id: `shower-${s.id}-${new Date(peak).getUTCFullYear()}`, title: showerName(lang, s), text: `${x.s.peak}: ${day(lang, peak)}, ${clock(lang, peak)} UTC. ${x.s.moon}: ${x.s.lit(nf(lang, moonAt(peak).lit * 100))}.`, from: Math.floor(peak / DAY) * DAY, day: true, url: `${location.origin}${location.pathname}?s=${s.id}` }));
  const caption = marks.find((m) => Math.abs(m.t - c.t) < (c.dir ? 3 : 1) * DAY)?.text ?? '', words = { time: { ...T.time, history: x.history }, unit: T.unit };
  const more = (n: number) => n > many && <li className="so-more"><button type="button" className="tj-btn" onClick={() => setMany(many + 200)}>{x.more}</button></li>;

  return (
    <div className={`tj so so--meteors${showSun ? '' : ' is-world'}`} ref={frame} onClick={(e) => { if (e.detail > 0) (e.target as HTMLElement).closest('button')?.blur(); }}>
      <div className="tj-main">
        {tab === 'falls' && <div className="tj-bar">{rock?.orbit ? <div className="tj-seg" role="group" aria-label={x.tab.label}><button type="button" aria-pressed={!orbitView} onClick={() => showOrbit(false)}>{x.m.world}</button><button type="button" aria-pressed={orbitView} onClick={() => showOrbit(true)}>{x.m.path}</button></div> : <p className="so-legend">{x.m.legend}</p>}</div>}
        {tab === 'fire' && <div className="tj-bar"><div className="tj-seg" role="group" aria-label={x.f.since}>{(['all', 'ten', 'last'] as const).map((s) => <button key={s} type="button" aria-pressed={since === s} onClick={() => { setSince(s); setFire(-1); }}>{x.f[s]}</button>)}</div></div>}
        <div className="so-stages">
          <div className="tj-stage so-map" ref={sunBox} hidden={!showSun}><canvas ref={sunEl} tabIndex={showSun ? 0 : -1} role="img" aria-label={x.mapSun} />{ready && <Tools map={map as never} frame={frame} t={T.tools} />}</div>
          <div className="tj-stage so-world" ref={worldBox} hidden={showSun}><canvas ref={worldEl} tabIndex={showSun ? -1 : 0} role="img" aria-label={x.mapWorld} />{ready && <Tools map={globe as unknown as React.RefObject<Space<never> | null>} frame={frame} t={T.tools} flat />}
            {error ? <div className="tj-load" role="alert"><p>{x.failed}</p><button type="button" className="tj-btn" onClick={() => setTries(tries + 1)}>{x.retry}</button></div> : ((tab === 'fire' && !live) || (tab === 'falls' && !rocks)) && <div className="tj-load" role="status"><i aria-hidden="true" /><p>{x.loading}</p></div>}</div>
        </div>
        {ready && tab === 'showers' && <Player lang={lang} t={words} time={c.t} range={range} dir={c.dir} speed={c.speed} live={c.live} film={!!c.dir} ticks={marks} caption={caption} play={c.play} seek={c.seek} step={c.step} jump={c.jump} setSpeed={c.setSpeed} now={() => { setYear(new Date().getUTCFullYear()); c.toNow(); }} startFilm={() => { c.goTo(range[0]); c.play(1); }} />}
      </div>
      <aside className="tj-side">
        {tab === 'showers' && (shower && ready ? <ShowerPanel lang={lang} x={x} s={shower} now={now.current} at={c.t} w={w} close={() => { setShower(null); const m = map.current; if (m) { m.dots = []; m.set({ sel: '' }, true); } }} go={(y) => openShower(shower, y)} save={(p) => download(`${shower.id}.ics`, ics(entries([{ s: shower, peak: p }]), showerName(lang, shower)))} /> : <div className="tj-panel"><p className="tj-hint">{x.hint.showers}</p></div>)}
        {tab === 'fire' && (fire >= 0 && live ? <FirePanel lang={lang} x={x} f={live.fireballs[fire]} close={() => setFire(-1)} /> : <div className="tj-panel"><p className="tj-hint">{x.hint.fire}</p><p className="so-small">{x.f.note}</p><p className="so-small tj-dim">{x.f.hiro}</p>{live && <p className="so-small tj-dim">{x.data(day(lang, Date.parse(live.at.fireballs ?? live.made)))}</p>}</div>)}
        {tab === 'falls' && (rock ? <RockPanel lang={lang} x={x} r={rock} view={orbitView} show={showOrbit} close={() => { setRock(null); setOrbitView(false); }} /> : <div className="tj-panel"><p className="tj-hint">{x.hint.falls}</p></div>)}
      </aside>
      <section className="tj-list" aria-labelledby="so-list-t">
        <h2 id="so-list-t" className="sr-only">{x.tab.label}</h2>
        <div className="tj-seg" role="group" aria-label={x.tab.label}>{(['showers', 'fire', 'falls'] as const).map((k) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => go(k)}>{x.tab[k]}</button>)}</div>
        {tab === 'showers' && <>
          <div className="so-picks"><select aria-label={x.tab.showers} value={main ? 'main' : 'all'} onChange={(e) => setMain(e.target.value === 'main')}><option value="main">{x.list.main}</option><option value="all">{x.list.all}</option></select><select aria-label={x.range} value={order} onChange={(e) => setOrder(e.target.value as 'next')}><option value="next">{x.list.next}</option><option value="strong">{x.list.strong}</option></select></div>
          <p className="tj-count so-count"><span role="status">{x.list.count(nf(lang, list.length))}</span><button type="button" onClick={() => download('nerd-astro-meteors.ics', ics(entries(list), x.h1))}>{x.s.all}</button></p>
          <ul tabIndex={-1}>{list.map(({ s, peak, on, moon }) => <li key={s.id} className={shower === s ? 'is-on tj-c0' : undefined}><button type="button" className="tj-item so-shower" aria-current={shower === s || undefined} onClick={() => { void openShower(s); reveal(); }}><Moon {...moon} /><b>{showerName(lang, s)}</b><small>{day(lang, peak, true)} · {s.zhr === null ? x.list.vary : x.list.zhr(nf(lang, s.zhr))}{on ? <em> · {x.list.now}</em> : ''}</small></button></li>)}</ul>
        </>}
        {tab === 'fire' && <>
          <div className="so-picks so-one"><select aria-label={x.range} value={fireOrder} onChange={(e) => setFireOrder(e.target.value as 'fresh')}><option value="fresh">{x.f.fresh}</option><option value="big">{x.f.big}</option></select></div><p className="tj-count" role="status">{live ? x.f.count(count(lang, fires.length)) : ''}</p>
          <ul tabIndex={-1}>{fireList.slice(0, many).map(({ f, i, t }) => <li key={i} className={fire === i ? 'is-on tj-c0' : undefined}><button type="button" className="tj-item so-near" aria-current={fire === i || undefined} onClick={() => { setFire(i); reveal(); }}><i aria-hidden="true" className="is-fire" /><b>{day(lang, t, true)}</b><em>{f[2] === null ? '–' : x.f.kt(sig(lang, f[2]))}</em><small>{f[3] === null ? x.f.noPlace : where(f[3], f[4]!, lang)}</small></button></li>)}{more(fireList.length)}</ul>
        </>}
        {tab === 'falls' && <>
          <div className="tj-find so-find"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg><input type="search" value={q} placeholder="Pułtusk" aria-label={x.tab.falls} onChange={(e) => setQ(e.target.value)} autoComplete="off" spellCheck={false} />{q && <button type="button" onClick={() => setQ('')} aria-label={x.close}><Cross /></button>}</div>
          <div className="so-picks so-one"><select aria-label={x.tab.label} value={rockList} onChange={(e) => { setRockList(e.target.value as FallList); setMany(80); }}>{(['famous', 'orbit', 'all'] as const).map((k) => <option key={k} value={k}>{x.m[k]}</option>)}</select></div><p className="tj-count" role="status">{rocks ? x.m.count(count(lang, shownRocks.length)) : ''}</p>
          <ul tabIndex={-1}>{shownRocks.slice(0, many).map((r) => <li key={r.id} className={rock?.id === r.id ? 'is-on tj-c0' : undefined}><button type="button" className="tj-item" aria-current={rock?.id === r.id || undefined} onClick={() => { openRock(r); reveal(); }}><i aria-hidden="true" style={{ background: r.impact ? 'var(--so-place)' : 'var(--so-fall)' }} /><b>{r.name}</b><small>{r.impact ? `${x.m.kind[r.impact.kind]} · ${dated(lang, r.impact.when)}` : `${r.orbit ? `${country(lang, r.orbit.cc)} · ` : ''}${Math.floor(r.sort) || ''} · ${r.fall?.[1] ?? r.orbit?.type}`}</small></button></li>)}{more(shownRocks.length)}</ul>
        </>}
      </section>
    </div>
  );
}

function ShowerPanel({ lang, x, s, now, at, w, close, go, save }: { lang: Lang; x: MeteorsText; s: Shower; now: number; at: number; w: World | null; close: () => void; go: (y: number) => void; save: (peak: number) => void }) {
  const S = x.s, first = nextPeak(s, now), peaks = useMemo(() => { const l = [first]; for (let i = 0; i < 4; i++) l.push(peakNear(s, l[l.length - 1] + 365.2564 * DAY)); return l; }, [s, first]), mine = peakNear(s, at), peak = Math.abs(mine - at) < 5 * DAY ? mine : first, moon = moonAt(peak), [a, b] = activity(s, peak), note = showerNote(lang, s.id), v = ecl({ x: Math.cos(s.de * R) * Math.cos(s.ra * R), y: Math.cos(s.de * R) * Math.sin(s.ra * R), z: Math.sin(s.de * R) }), parent = s.parent ? w?.by.get(s.parent) : null;
  const edge = s.de > 0 ? -(90 - s.de) : 90 + s.de, lat = `${Math.abs(Math.round(edge))}° ${edge < 0 ? 'S' : 'N'}`, short = (t: number) => new Date(t).toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <article className="tj-panel">
      <header><button type="button" className="tj-x" onClick={close} aria-label={x.close}><Cross /></button><h2>{showerName(lang, s)}</h2></header>
      {note && <p className="tj-about">{note}</p>}{s.day && <p className="tj-about">{S.day}</p>}
      <dl className="tj-nums"><div className="so-wide"><dt>{S.peak}</dt><dd><b>{day(lang, peak)}</b><small>{clock(lang, peak)} UTC</small></dd></div>
        <div className="so-wide so-moonrow"><Moon {...moon} /><div><dt>{S.moon}</dt><dd><b>{S.lit(nf(lang, moon.lit * 100))}</b><small>{moonWord(x, moon.lit)}</small></dd></div></div>
        <div><dt>{S.rate}</dt><dd><b>{s.zhr === null ? x.list.vary : `${nf(lang, s.zhr)}${s.plus ? '+' : ''}`}</b><small>{S.rateNote}</small></dd></div><div><dt>{S.speed}</dt><dd><b>{s.v}</b> km/s</dd></div></dl>
      <div className="tj-acts"><button type="button" className="tj-btn" onClick={() => save(peak)}>{S.cal}</button><Copy label={x.link} done={x.copied} /></div>
      <dl className="tj-facts so-facts"><div><dt>{S.active}</dt><dd>{short(a)} – {short(b)}</dd></div><div><dt>{S.radiant}</dt><dd>{bodyName(lang, s.id === 'per' ? 'Per' : constellationOf(v))}<small>{S.coords} {s.ra}°, {S.dec} {s.de > 0 ? '+' : '−'}{Math.abs(s.de)}°</small></dd></div>
        <div><dt>{S.where}</dt><dd>{s.de > 20 ? S.north : s.de < -20 ? S.south : S.both}{Math.abs(s.de) > 20 && height(s.de, 0) < 90 && <small>{S.never(lat)}</small>}</dd></div>
        <div><dt>{S.parent}</dt><dd>{parent ? <a href={href(`/${lang}/solar-system/small-bodies/?o=${parent.id}`)}>{parent.name}</a> : s.parent ? '…' : S.unknown}{s.maybe && <small>{S.maybe}</small>}</dd></div></dl>
      <section><h3>{S.later}</h3><ul className="so-years">{peaks.map((p) => { const m = moonAt(p); return <li key={p}><button type="button" aria-pressed={Math.abs(p - peak) < DAY} onClick={() => go(new Date(p - (s.from[0] > s.to[0] && new Date(p).getUTCMonth() < 2 ? 40 * DAY : 0)).getUTCFullYear())}><Moon {...m} /><b>{day(lang, p, true)}</b><span>{nf(lang, m.lit * 100)}%</span></button></li>; })}</ul></section>
    </article>
  );
}
function FirePanel({ lang, x, f, close }: { lang: Lang; x: MeteorsText; f: Fireball; close: () => void }) {
  const F = x.f, t = Date.parse(`${f[0].replace(' ', 'T')}Z`);
  return <article className="tj-panel"><header><button type="button" className="tj-x" onClick={close} aria-label={x.close}><Cross /></button><h2>{day(lang, t)}</h2><p className="tj-place">{clock(lang, t)} UTC</p></header>
    <dl className="tj-nums"><div className="so-wide"><dt>{F.energy}</dt><dd><b>{f[2] === null ? '–' : F.ktLong(sig(lang, f[2], 3))}</b></dd></div><div><dt>{F.height}</dt><dd><b>{f[5] === null ? '–' : `${nf(lang, f[5], 1)} km`}</b>{f[5] === null && <small>{F.off}</small>}</dd></div><div><dt>{F.speed}</dt><dd><b>{f[6] === null ? '–' : `${nf(lang, f[6], 1)} km/s`}</b>{f[6] === null && <small>{F.off}</small>}</dd></div><div className="so-wide"><dt>{F.place}</dt><dd><b>{f[3] === null ? '–' : where(f[3], f[4]!, lang)}</b>{f[3] === null && <small>{F.off}</small>}</dd></div></dl>
    <p className="so-small tj-dim">{F.hiro}</p><p className="so-small tj-dim">{F.unknown}</p><div className="tj-acts"><Copy label={x.link} done={x.copied} /></div></article>;
}
function RockPanel({ lang, x, r, view, show, close }: { lang: Lang; x: MeteorsText; r: Rock; view: boolean; show: (on: boolean) => void; close: () => void }) {
  const M = x.m, i = r.impact, o = r.orbit, f = r.fall, cls = f?.[1] ?? o?.type, kg = f?.[2] ? f[2] / 1000 : o?.kg;
  return (
    <article className="tj-panel">
      <header><span className="tj-badge">{M.kind[i?.kind ?? 'fall']}</span><button type="button" className="tj-x" onClick={close} aria-label={x.close}><Cross /></button><h2>{r.name}</h2><p className="tj-place">{i ? dated(lang, i.when) : o ? `${day(lang, Date.parse(`${o.t}Z`))}, ${country(lang, o.cc)}` : f?.[3]}</p></header>
      {i?.size && <p className="tj-about so-story">{say(lang, i.size)}</p>}{i && <p className="tj-about">{say(lang, i.text)}</p>}
      {o && <p className="so-ok">{M.known}</p>}{o && <div className="tj-acts"><button type="button" className="tj-btn" aria-pressed={view} onClick={() => show(!view)}>{view ? M.world : M.path}</button></div>}
      <dl className="tj-facts so-facts">{cls && i?.kind !== 'crater' && <div><dt>{M.cls}</dt><dd>{cls}</dd></div>}{!!kg && !i?.size && <div><dt>{M.mass}</dt><dd>{mass(lang, kg)}</dd></div>}
        {o && <><div><dt>{M.peri}</dt><dd>{auText(lang, o.el[0] * (1 - o.el[1]))}</dd></div><div><dt>{M.far}</dt><dd>{auText(lang, o.el[0] * (1 + o.el[1]))}</dd></div><div><dt>{M.tilt}</dt><dd>{nf(lang, o.el[2], 1)}°</dd></div><div><dt>{M.by}</dt><dd><a href="https://www.meteoriteorbits.info/" target="_blank" rel="noopener">{o.ref}</a></dd></div></>}
        {!o && i?.kind !== 'crater' && <div><dt>{M.path}</dt><dd>{M.none}</dd></div>}
        {(i || f) && <div><dt>{M.src}</dt><dd><a href={i?.src[1] ?? `https://www.lpi.usra.edu/meteor/metbull.php?code=${f![6]}`} target="_blank" rel="noopener">{i?.src[0] ?? 'Meteoritical Bulletin'}</a></dd></div>}</dl>
      {!r.at && <p className="so-small tj-dim">{M.noPin}</p>}
      <div className="tj-acts"><Copy label={x.link} done={x.copied} /></div>
    </article>
  );
}
