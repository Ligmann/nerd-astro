'use client';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Player, { SPEEDS } from '@/components/trajectory/Player';
import type { Group } from '@/data/smallbodies/catalog.mjs';
import { u as href, type Lang } from '@/lib/site';
import { SolarMap, type Dot } from '@/lib/solar/map';
import { name as bodyName } from '@/lib/solar/names';
import type { Layer } from '@/lib/solar/orbits';
import { auText, mkm } from '@/lib/solar/planets-text';
import { wideSky } from '@/lib/solar/sky';
import { GONE, noteOf, smallText, type SmallText } from '@/lib/solar/small-text';
import { D0, DAY, LAYERS, LD, addNews, exact, fromCrowd, guess, loadCrowd, loadLive, loadPasses, loadWorld, msOf, nowAt, perihelion, period, slug, toDay, type Live, type Near, type Thing, type World } from '@/lib/solar/small';
import { follow, useClock } from '@/lib/solar/useClock';
import type { Visit } from '@/lib/solar/visits';
import { shape } from '@/lib/solar/orbits';
import { LOCALE, clock, count, day, plain } from '@/lib/trajectory/format';
import { AU } from '@/lib/trajectory/path.mjs';
import { bodyAt, tdb } from '@/lib/trajectory/sky';
import { text } from '@/lib/trajectory/text';
import { Copy, Cross, Tools, useTabs, useTaken } from './ui';

type Tab = 'all' | 'near' | 'risk'; type Sort = 'big' | 'name' | 'fresh' | 'closest'; type Span = 'year' | 'ten' | 'all';
const GROUPS: Group[] = ['neo', 'comet', 'belt', 'dwarf', 'tno', 'trojan', 'centaur', 'interstellar', 'impactor'], FROM = Date.UTC(1801, 0, 1), TO = Date.UTC(2100, 0, 1), PAGE = 80, TRY = ['99942', '1', '3i', '1p', '2024-yr4', '67p', '101955', '2008-tc3'];
const SPEED: Record<Span, number> = { year: SPEEDS[4], ten: SPEEDS[6], all: SPEEDS[9] };
const nf = (lang: Lang, v: number, d = 0) => v.toLocaleString(LOCALE[lang], { minimumFractionDigits: d, maximumFractionDigits: d });
const sig = (lang: Lang, v: number, n = 2) => v.toLocaleString(LOCALE[lang], { maximumSignificantDigits: n });
/** Kilometres, or metres for the small ones. */
export const size = (lang: Lang, km: number, n = 3) => (km < 1 ? `${sig(lang, km * 1000, n)} m` : `${sig(lang, km, n)} km`);
export const sizeRange = (lang: Lang, H: number) => { const [a, b] = guess(H); return b < 1 ? `${sig(lang, a * 1000)}–${sig(lang, b * 1000)} m` : `${a < 1 ? `${sig(lang, a * 1000)} m` : sig(lang, a)}–${sig(lang, b)} km`; };
const sizeOf = (t: Thing) => t.km ?? (t.H !== undefined ? guess(t.H)[1] * 0.7 : 0);
/** On the map: our list and the comets of these years; passing asteroids only when chosen. Pluto is drawn with the planets. */
const dotsOf = (w: World, t?: Thing): Dot[] => { const l = w.things.filter((y) => (y.body ? y.id !== '134340' : y.kind === 'comet') || y === t); return t && !l.includes(t) ? [...l, t] : l; };
const moons = (lang: Lang, x: SmallText, au: number) => x.pass.ld(nf(lang, au * AU / LD, au * AU / LD < 10 ? 2 : au * AU / LD < 100 ? 1 : 0));
const kmText = (lang: Lang, au: number) => (au * AU < 1e6 ? `${sig(lang, au * AU, 4)} km` : mkm(lang, au));
const yearsOf = (t: Thing, now: number): [number, number] => [Math.max(FROM, D0 + t.span[0] * DAY), Math.max(Math.min(TO, D0 + t.span[1] * DAY), now)];

export default function SmallApp({ lang, visits }: { lang: Lang; visits: Visit[] }) {
  const x = smallText(lang), T = text(lang);
  const el = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), map = useRef<SolarMap | null>(null), now = useRef(0);
  const [w, setW] = useState<World | null>(null), [error, setError] = useState(false), [tries, setTries] = useState(0), [live, setLive] = useState<(Live & { old: boolean }) | null>(null), [ready, setReady] = useState(false);
  const [sel, setSel] = useState<Thing | null>(null), [tab, setTab] = useState<Tab>('all'), [q, setQ] = useState(''), [group, setGroup] = useState<Group | 'visited' | ''>(''), [sort, setSort] = useState<Sort>('big'), [many, setMany] = useState(PAGE), [found, setFound] = useState<Thing[]>([]);
  const [squeezed, setSqueezed] = useState(true), [layers, setLayers] = useState<Layer[]>([]), [film, setFilm] = useState(false), [pass, setPass] = useState(-1), [span, setSpan] = useState<Span>('ten'), [anchor, setAnchor] = useState(0), [known, setKnown] = useState<Partial<Record<Layer, number>>>({}), [moonOnly, setMoonOnly] = useState(false), [, redraw] = useState(0);
  const token = useRef(0), title = useRef('');
  title.current = sel?.name ?? '';

  const range = useMemo<[number, number]>(() => {
    if (!anchor) return [0, 1]; if (pass >= 0 && w) { const p = w.passes[pass].path.t; return [msOf(p[0] / 1440), msOf(p[p.length - 1] / 1440)]; }
    if (film) return [FROM, now.current]; const y = new Date(anchor).getUTCFullYear(), [a, b] = span === 'year' ? [Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1)] : span === 'ten' ? [Date.UTC(y - 5, 0, 1), Date.UTC(y + 5, 0, 1)] : [Date.UTC(1900, 0, 1), TO], lim = sel ? yearsOf(sel, 0) : [FROM, TO];
    const r: [number, number] = [Math.max(a, lim[0]), Math.min(b, lim[1])]; return r[1] - r[0] > DAY ? r : [a, b];
  }, [anchor, span, film, pass, w, sel]);
  const history = useMemo(() => {
    if (!w) return []; const l: { t: number; text: string; id: string }[] = [];
    for (const t of w.things) if (t.body && t.found !== undefined && (t.major || t.kind === 'interstellar' || ['2', '3', '5', '588', '243', '1862', '15760', '1i', '2060', '1566'].includes(t.id))) l.push({ t: D0 + t.found * DAY, text: `${x.fact.found}: ${t.name}`, id: t.id });
    for (const v of visits) if (!v.p && w.by.has(v.b)) l.push({ t: Date.parse(v.t.length === 7 ? `${v.t}-15` : v.t.slice(0, 10)), text: `${v.n}: ${w.by.get(v.b)!.name}`, id: v.b });
    for (const p of w.passes) if (p.hit) l.push({ t: msOf(p.t / 1440), text: `${w.by.get(p.id)?.name}: ${x.pass.hit}`, id: p.id });
    return l.filter((e) => Number.isFinite(e.t)).sort((a, b) => a.t - b.t);
  }, [w, visits, x]);
  const marks = useMemo<{ t: number; text: string; plan?: boolean }[]>(() => {
    if (film) return history; if (pass >= 0 && w) return [{ t: msOf(w.passes[pass].t / 1440), text: x.pass.over }]; if (!sel) return [];
    const l = [...sel.ca.map((c) => ({ t: msOf(c[0]), text: `${x.pass.over}: ${moons(lang, x, c[1])}`, plan: msOf(c[0]) > now.current })), ...visits.filter((v) => v.b === sel.id).map((v) => ({ t: Date.parse(v.t.length === 7 ? `${v.t}-15` : v.t.slice(0, 10)), text: `${v.n}: ${x.visit[v.k] ?? v.k}`, plan: !!v.p }))];
    return l.filter((e) => e.t >= range[0] && e.t <= range[1]).sort((a, b) => a.t - b.t);
  }, [film, history, pass, w, sel, visits, x, lang, range]);
  const c = useClock({ map: map as never, range, limits: [FROM, TO], marks, speed: SPEED.ten, root: '.tj' });
  useTabs();

  /* ---------- start ---------- */
  useEffect(() => {
    if (!el.current) return; now.current = Date.now(); setAnchor(now.current); c.setT(now.current);
    const m = new SolarMap(el.current, wideSky(now.current), { view: 'sun', squeezed: true, follow: false, t: now.current, hover: null, name: (k) => (k === 'sel' ? title.current : bodyName(lang, k)), au: T.unit.au, sel: '', sight: null, layers: [] });
    m.still = matchMedia('(prefers-reduced-motion: reduce)').matches; m.live = true; m.onTime = follow(c); map.current = m; setReady(true); (window as unknown as { __so?: unknown }).__so = { map: m };
    return () => { m.destroy(); map.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let off = false; setError(false);
    loadWorld().then((v) => { if (off) return; const pl = v.by.get('134340'); if (pl) { pl.name = bodyName(lang, 'pluto'); pl.search += ' pluton'; } setW(v); const m = map.current; if (m) { m.dots = dotsOf(v); m.refresh(); }
      // the near-Earth dots come with the page, the others when asked for; all after the first picture
      setTimeout(() => { if (!off) { toggle('neo', true); toggle('belt', true); } }, 60);
      loadLive().then((l) => { if (off) return; if (!v.by.has('--')) { addNews(v, l); v.by.set('--', v.things[0]); } setLive(l); if (m) { m.dots = dotsOf(v, m.dots.find((d) => d.id === m.s.sel) as Thing | undefined); m.refresh(); } }).catch(() => { /* the page works without the news */ }).finally(() => !off && address(v));
    }).catch(() => !off && setError(true)); return () => { off = true; };
  }, [tries]); // eslint-disable-line react-hooks/exhaustive-deps
  const address = async (v: World) => {
    const s = new URLSearchParams(location.search), id = s.get('o'), at = s.get('t') ? Date.parse(`${s.get('t')!.length === 10 ? `${s.get('t')}T12:00` : s.get('t')}Z`) : NaN, tb = s.get('list'); if (tb === 'near' || tb === 'risk') setTab(tb);
    if (id) { let t = v.by.get(id) ?? null; if (!t) for (const l of ['neo', 'comets', 'belt', 'trojans', 'tno'] as Layer[]) { const k = await loadCrowd(l), i = k.names.findIndex((n) => slug(n) === id); if (i >= 0) { t = await ofCrowd(v, l, i); break; } } if (t) await choose(t, Number.isFinite(at) ? at : undefined, s.get('view') === 'earth', v); }
    if (Number.isFinite(at)) c.goTo(at); if (s.get('history') !== null) startHistory();
  };
  useEffect(() => {
    if (!ready || !w || c.dir) return; const id = setTimeout(() => { const s = new URLSearchParams(); if (film) s.set('history', ''); if (sel) s.set('o', sel.id); if (!c.live && !film) s.set('t', new Date(c.t).toISOString().slice(0, 16)); if (pass >= 0) s.set('view', 'earth'); if (tab !== 'all') s.set('list', tab); const r = s.toString().replace(/%3A/g, ':').replace('history=', 'history'); window.history.replaceState(window.history.state, '', `${location.pathname}${r ? `?${r}` : ''}`); }, 400); return () => clearTimeout(id);
  }, [ready, w, sel, pass, film, tab, c.live, c.live ? 0 : c.t, c.dir]); // eslint-disable-line react-hooks/exhaustive-deps
  useTaken(map as never, box, [ready, pass, !!w]);
  useEffect(() => { if (film) setKnown(map.current?.knownAt(c.t) ?? {}); }, [film, c.t, layers]);

  /* ---------- actions ---------- */
  const toggle = async (l: Layer, on: boolean) => {
    if (on) try { const k = await loadCrowd(l), m = map.current; if (!m) return; m.crowds.set(l, k); } catch { return; }
    setLayers((o) => { const n = on ? [...new Set([...o, l])] : o.filter((y) => y !== l); map.current?.set({ layers: LAYERS.filter((y) => n.includes(y)) }); return n; });
  };
  const ofCrowd = async (v: World, l: Layer, i: number) => { const k = await loadCrowd(l); let ca: number[][] = []; if (l === 'neo') try { ca = (await loadPasses()).get(i) ?? []; } catch { /* shown without passes */ } const t = fromCrowd(v, k, i, ca); return v.by.get(t.id) ?? t; };
  const choose = useCallback(async (t: Thing, at?: number, close = false, v: World | null = w) => {
    const m = map.current, n = ++token.current; if (!m || !v) return; setFilm(false); setPass(-1);
    m.dots = dotsOf(v, t);
    setSel(t); const [a, b] = yearsOf(t, 0); let when = at ?? m.s.t; const k = close ? nearestPass(v, t, when) : -1;
    if (k >= 0 && at === undefined) when = msOf(v.passes[k].t / 1440); if (when < a || when > b) when = t.kind === 'impactor' ? b - DAY : t.els[0].e > 0.95 ? Math.max(a, Math.min(b, D0 + t.els[0].tp * DAY)) : when < a ? a : b;
    if (Math.abs(when - m.s.t) > 1000) { c.stop(); c.goTo(when); } setAnchor(when); m.set({ view: 'sun', sel: t.id, film: false, follow: false, sight: null }, true);
    if (k >= 0) openPass(k, when, v, t);
    try { await exact(v, t); } catch { /* the rough orbit stays */ } if (n === token.current) { m.refresh(); redraw((y) => y + 1); }
  }, [w]); // eslint-disable-line react-hooks/exhaustive-deps
  const nearestPass = (v: World, t: Thing, ms: number) => { let best = -1, d = 40 * DAY; v.passes.forEach((p, i) => { if (p.id !== t.id) return; const g = Math.abs(msOf(p.t / 1440) - ms); if (g < d) { d = g; best = i; } }); if (best < 0) best = v.passes.findIndex((p) => p.id === t.id); return best; };
  const openPass = (i: number, at: number | undefined, v: World, t: Thing) => { const m = map.current, p = v.passes[i]; if (!m) return; m.pass = p as never; setPass(i); const a = msOf(p.path.t[0] / 1440), b = msOf(p.path.t[p.path.t.length - 1] / 1440), ms = at !== undefined && at >= a && at <= b ? at : msOf(p.t / 1440); setAnchor(ms); c.goTo(p.hit ? Math.min(ms, b) : ms); c.setSpeed(SPEEDS[0]); m.set({ view: 'earth', sel: t.id, t: p.hit ? Math.min(ms, b) : ms }, true); };
  const closePass = () => { setPass(-1); c.stop(); setAnchor(c.t); c.setSpeed(SPEED[span]); map.current?.set({ view: 'sun' }, true); };
  const clear = () => { token.current++; setSel(null); setPass(-1); setFilm(false); const m = map.current; if (m && w) { m.dots = dotsOf(w); m.set({ view: 'sun', sel: '', film: false }, true); } };
  const startHistory = () => { clear(); setFilm(true); setSpan('all'); for (const l of LAYERS) void toggle(l, true); const m = map.current; m?.set({ film: true }, false); c.setSpeed(SPEEDS[9]); if (m) m.range = [FROM, now.current]; c.goTo(FROM); requestAnimationFrame(() => requestAnimationFrame(() => c.play(1))); };
  const endHistory = () => { setFilm(false); map.current?.set({ film: false }); setSpan('ten'); setAnchor(Date.now()); c.setSpeed(SPEED.ten); c.toNow(); };
  const reveal = () => { if (innerWidth < 1000) frame.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
  useEffect(() => { const m = map.current; if (!m) return; m.onPick = async (p) => { if (!p || !w || p.kind === 'body') return; if (p.kind === 'body2') { const t = w.by.get(p.id); if (t) void choose(t); } else if (LAYERS.includes(p.kind as Layer)) void choose(await ofCrowd(w, p.kind as Layer, Number(p.id))); }; });
  const toPass = (t: Thing, at: number) => { void (async () => { await choose(t, at, w?.passes.some((p) => p.id === t.id && Math.abs(msOf(p.t / 1440) - at) < 20 * DAY)); reveal(); })(); };

  /* ---------- lists ---------- */
  useEffect(() => { // the crowd is searched too, a moment after typing
    const words = plain(q).split(/\s+/).filter(Boolean); if (!w || words.join('').length < 2) { setFound([]); return; } let off = false;
    const id = setTimeout(async () => { const out: Thing[] = []; for (const l of LAYERS) { const k = await loadCrowd(l).catch(() => null); if (off || !k) continue; for (let i = 0; i < k.n && out.length < 60; i++) { const s = plain(k.names[i]); if (words.every((y) => s.includes(y))) out.push(await ofCrowd(w, l, i)); } } if (!off) setFound(out.filter((t) => !w.things.includes(t))); }, 350);
    return () => { off = true; clearTimeout(id); };
  }, [q, w]); // eslint-disable-line react-hooks/exhaustive-deps
  const been = useMemo(() => new Set(visits.map((v) => v.b)), [visits]);
  const list = useMemo(() => {
    if (!w) return []; const words = plain(q).split(/\s+/).filter(Boolean), l = w.things.filter((t) => (!group || (group === 'visited' ? been.has(t.id) : t.kind === group)) && words.every((y) => t.search.includes(y)));
    const least = (t: Thing) => Math.min(...t.ca.map((y) => y[1]), ...(t.near ?? []).map((n) => n.d), 9);
    l.sort(sort === 'name' ? (a, b) => a.name.localeCompare(b.name, LOCALE[lang]) : sort === 'fresh' ? (a, b) => (b.found ?? -1e9) - (a.found ?? -1e9) : sort === 'closest' ? (a, b) => least(a) - least(b) : (a, b) => sizeOf(b) - sizeOf(a)); return group || q ? [...l, ...(group ? [] : found)] : l;
  }, [w, q, group, sort, found, been, lang, live]); // eslint-disable-line react-hooks/exhaustive-deps
  const near = useMemo(() => { const l = (live?.near.list ?? []).filter((n) => !moonOnly || n.d * AU < LD), i = l.filter((n) => msOf(n.t) < now.current).length; return [...l.slice(i), ...l.slice(0, i).reverse()]; }, [live, moonOnly]);   // the coming ones first
  const pickRow = useCallback((t: Thing) => { void choose(t); reveal(); }, [choose]);
  const caption = useMemo(() => { let a = null as { t: number; text: string } | null; for (const e of marks) { if (e.t > c.t + 6e4) break; a = e; } return a && !c.live && c.t - a.t < Math.max(2 * DAY, c.dir ? c.speed * 1.2 : 0) ? a.text : ''; }, [marks, c.t, c.live, c.dir, c.speed]);
  const words = { time: { ...T.time, history: x.history }, unit: T.unit }, P = pass >= 0 && w ? w.passes[pass] : null;

  return (
    <div className="tj so so--small" ref={frame} onClick={(e) => { if (e.detail > 0) (e.target as HTMLElement).closest('button')?.blur(); }}>
      <div className="tj-main">
        <div className="tj-bar">
          <div className="tj-chips so-layers" role="group" aria-label={x.layer.label}>{LAYERS.map((l) => <button key={l} type="button" aria-pressed={layers.includes(l)} disabled={!!P} title={w ? `${x.sample(count(lang, w.crowd[l][0]), count(lang, w.crowd[l][1]))}. ${['belt', 'trojans', 'tno'].includes(l) ? x.sampleNote : ''}` : undefined} onClick={() => toggle(l, !layers.includes(l))}><i aria-hidden="true" style={{ background: `var(--so-${l})` }} />{x.layer[l]}</button>)}</div>
          <div className="so-when">
            <label><span className="sr-only">{x.date}</span><input type="date" aria-label={x.date} min="1801-01-01" max="2099-12-31" value={c.t ? new Date(c.t).toISOString().slice(0, 10) : ''} onChange={(e) => { const t = Date.parse(`${e.target.value}T12:00Z`); if (Number.isFinite(t) && t >= FROM && t < TO) { if (P) closePass(); setAnchor(t); c.stop(); c.goTo(t); } }} /></label>
            <label><span className="sr-only">{x.range.label}</span><select aria-label={x.range.label} value={span} disabled={!!P || film} onChange={(e) => { const s = e.target.value as Span; setAnchor(c.t); setSpan(s); c.setSpeed(SPEED[s]); }}>{(['year', 'ten', 'all'] as const).map((s) => <option key={s} value={s}>{x.range[s]}</option>)}</select></label>
          </div>
        </div>
        <div className="tj-stage" ref={box}>
          <canvas ref={el} tabIndex={0} role="img" aria-label={x.mapLabel} />
          {!w && !error && <div className="tj-load" role="status"><i aria-hidden="true" /><p>{x.loading}</p></div>}
          {error && <div className="tj-load" role="alert"><p>{x.failed}</p><button type="button" className="tj-btn" onClick={() => setTries(tries + 1)}>{x.retry}</button></div>}
          {P ? <button type="button" className="tj-btn so-over" onClick={closePass}>{x.pass.back}</button> : <div className="tj-seg tj-scale" role="group" aria-label={T.scale.label}><button type="button" aria-pressed={squeezed} title={T.scale.squeezedNote} onClick={() => { setSqueezed(true); map.current?.set({ squeezed: true }); }}>{T.scale.squeezed}</button><button type="button" aria-pressed={!squeezed} title={T.scale.realNote} onClick={() => { setSqueezed(false); map.current?.set({ squeezed: false }); }}>{T.scale.real}</button></div>}
          {ready && w && !P && <p className="tj-note so-mapnote">{squeezed ? T.scale.squeezedNote : T.scale.realNote}</p>}
          {ready && <Tools map={map as never} frame={frame} t={T.tools} />}
        </div>
        {ready && <Player lang={lang} t={words} time={c.t} range={range} dir={c.dir} speed={c.speed} live={c.live} film={film || !!c.dir} ticks={marks.slice(0, 200)} caption={caption} play={c.play} seek={c.seek} step={c.step} jump={c.jump} setSpeed={c.setSpeed} now={() => { if (film) endHistory(); else { if (P) closePass(); setAnchor(Date.now()); c.toNow(); } }} startFilm={() => { c.goTo(range[0], !P && !!sel); requestAnimationFrame(() => c.play(1)); }} />}
      </div>
      <aside className="tj-side">
        {film && w ? <div className="tj-panel"><header><h2>{x.over.history}</h2></header><h3 className="so-first">{x.over.film}</h3><p className="so-year">{new Date(c.t).getUTCFullYear()}</p>
          <dl className="so-known">{LAYERS.map((l) => <div key={l}><dt><i aria-hidden="true" style={{ background: `var(--so-${l})` }} />{x.layer[l]}</dt><dd>{count(lang, known[l] ?? 0)}{['belt', 'trojans', 'tno'].includes(l) && <small> × {Math.round(w.crowd[l][1] / w.crowd[l][0])}</small>}</dd></div>)}</dl>
          <p className="tj-dim so-small">{x.over.filmNote}</p><h3>{x.over.recent}</h3><ul className="tj-news">{history.filter((e) => e.t <= c.t).slice(-5).reverse().map((e, i) => <li key={`${e.t}${i}`}><button type="button" onClick={() => { const t = w.by.get(e.id); if (t) void choose(t, e.t); }}><span>{day(lang, e.t, true)}</span><b>{e.text}</b></button></li>)}</ul><div className="tj-acts"><button type="button" className="tj-btn" onClick={endHistory}>{x.over.stop}</button></div></div>
          : sel && w ? <Panel lang={lang} x={x} w={w} t={sel} at={c.t} pass={pass} live={live} visits={visits} map={map} close={clear} go={(ms) => toPass(sel, ms)} open={(i) => { openPass(i, undefined, w, sel); }} />
            : w && <div className="tj-panel tj-panel--all"><p className="tj-hint">{x.over.hint}</p>
              <section><h3>{x.over.known}</h3><dl className="tj-nums"><div><dt>{x.over.ast}</dt><dd><b>{count(lang, w.known.asteroids)}</b></dd></div><div><dt>{x.over.com}</dt><dd><b>{count(lang, w.known.comets)}</b></dd></div><div className="so-wide"><dt>{x.over.neo}</dt><dd><b>{count(lang, w.known.neo)}</b></dd></div></dl></section>
              <div className="tj-acts"><button type="button" className="tj-btn" onClick={startHistory}>{x.over.play}</button></div>
              <section><h3>{x.over.now}</h3><ul className="so-try">{TRY.map((id) => w.by.get(id)).filter((t): t is Thing => !!t).map((t) => <li key={t.id}><button type="button" onClick={() => pickRow(t)}><i aria-hidden="true" style={{ background: `var(--so-${dotColor(t.kind)})` }} /><b>{t.name}</b><span>{x.one[t.kind]}</span></button></li>)}</ul></section>
              <p className="tj-dim so-small">{x.data(day(lang, Date.parse(live?.made ?? w.made)))}{live?.old && process.env.NEXT_PUBLIC_ORBIT_DATA ? ` ${x.oldData}` : ''}</p></div>}
      </aside>
      <section className="tj-list" aria-labelledby="so-list-t">
        <h2 id="so-list-t" className="sr-only">{x.tab.label}</h2>
        <div className="tj-seg" role="group" aria-label={x.tab.label}>{(['all', 'near', 'risk'] as const).map((k) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{x.tab[k]}</button>)}</div>
        {tab === 'all' ? <>
          <div className="tj-find so-find"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg><input type="search" value={q} placeholder={x.find.ph} aria-label={x.find.label} onChange={(e) => { setQ(e.target.value); setMany(PAGE); }} autoComplete="off" spellCheck={false} />{q && <button type="button" onClick={() => setQ('')} aria-label={x.find.clear}><Cross /></button>}</div>
          <div className="so-picks"><select aria-label={x.find.group} value={group} onChange={(e) => { setGroup(e.target.value as Group); setMany(PAGE); }}><option value="">{x.find.all}</option>{GROUPS.map((g) => <option key={g} value={g}>{x.group[g]}</option>)}<option value="visited">{x.find.visited}</option></select>
            <select aria-label={x.find.sort} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>{(['big', 'name', 'fresh', 'closest'] as const).map((s) => <option key={s} value={s}>{x.find[s]}</option>)}</select></div>
          <p className="tj-count" role="status">{w ? x.find.count(count(lang, list.length)) : ''}</p>
          {w && !list.length ? <p className="tj-none">{x.find.none}</p> : <ul tabIndex={-1}>{list.slice(0, many).map((t) => <Row key={t.id} t={t} on={sel?.id === t.id} lang={lang} x={x} pick={pickRow} />)}{list.length > many && <li className="so-more"><button type="button" className="tj-btn" onClick={() => setMany(many + 200)}>{x.find.more}</button></li>}</ul>}
        </> : tab === 'near' ? <>
          <p className="so-intro">{x.near.note}</p><label className="so-check"><input type="checkbox" checked={moonOnly} onChange={(e) => setMoonOnly(e.target.checked)} />{x.near.moon}</label><p className="tj-count" role="status">{live ? x.near.count(count(lang, near.length)) : ''}</p>
          {live && !near.length ? <p className="tj-none">{x.near.none}</p> : <ul tabIndex={-1}>{near.slice(0, many + 300).map((n) => <NearRow key={`${n.des}${n.t}`} n={n} past={msOf(n.t) < now.current} lang={lang} x={x} on={!!sel?.near?.includes(n)} pick={() => { const t = w?.by.get(n.des.toLowerCase().replace(/^[a-z]\//, '').replace(/\s/g, '-')); if (t) toPass(t, msOf(n.t)); }} />)}</ul>}
        </> : <div className="so-risk" tabIndex={-1}>{live && <>
          <p>{x.risk.calm(count(lang, live.risk.count))}</p><p><b>{live.risk.torino ? x.risk.some(count(lang, live.risk.torino)) : x.risk.zero}</b></p>
          <ol>{live.risk.list.slice(0, 20).map((r) => { const t = w?.by.get(r.des.toLowerCase().replace(/\s/g, '-')); return <li key={r.des}>{t ? <button type="button" onClick={() => pickRow(t)}>{r.name}</button> : <b>{r.name}</b>}<dl><div><dt>{x.risk.torino}</dt><dd>{r.ts ?? '–'}</dd></div><div><dt>{x.risk.palermo}</dt><dd>{nf(lang, r.ps, 2)}</dd></div><div><dt>{x.risk.chance}</dt><dd>{x.risk.one(sig(lang, 1 / r.ip, 2))}</dd></div><div><dt>{x.risk.years}</dt><dd>{r.years.replace('-', '–')}</dd></div></dl></li>; })}</ol>
          <p className="tj-dim">{x.risk.scale} {x.risk.late}</p><p className="tj-dim">{x.data(day(lang, Date.parse(live.at.risk ?? live.made)))}</p><p><a href="https://cneos.jpl.nasa.gov/sentry/" target="_blank" rel="noopener">{x.risk.open}</a></p></>}</div>}
      </section>
    </div>
  );
}
const dotColor = (k: string) => ({ dwarf: 'tno', tno: 'tno', centaur: 'tno', belt: 'belt', trojan: 'trojans', neo: 'neo', impactor: 'neo', comet: 'comets', interstellar: 'inter', fall: 'neo' })[k] ?? 'neo';
const Row = memo(function Row({ t, on, lang, x, pick }: { t: Thing; on: boolean; lang: Lang; x: SmallText; pick: (t: Thing) => void }) {
  const s = t.km ? size(lang, t.km, 2) : t.H !== undefined ? sizeRange(lang, t.H) : '';
  return <li className={on ? 'is-on tj-c0' : undefined}><button type="button" className="tj-item" aria-current={on || undefined} onClick={() => pick(t)}><i aria-hidden="true" style={{ background: `var(--so-${dotColor(t.kind)})` }} /><b>{t.name}</b><small>{x.one[t.kind]}{s && ` · ${s}`}</small></button></li>;
});
function NearRow({ n, past, lang, x, on, pick }: { n: Near; past: boolean; lang: Lang; x: SmallText; on: boolean; pick: () => void }) {
  const s = n.km ? size(lang, n.km, 2) : n.h !== null ? sizeRange(lang, n.h) : '';
  return <li className={`${on ? 'is-on tj-c0' : ''}${past ? ' is-past' : ''}`}><button type="button" className="tj-item so-near" aria-current={on || undefined} onClick={pick}><i aria-hidden="true" className={n.d * AU < LD ? 'is-close' : undefined} /><b>{n.name}</b><em>{moons(lang, x, n.d)}</em><small>{day(lang, msOf(n.t), true)}{s && ` · ${s}`}</small></button></li>;
}

function Panel({ lang, x, w, t, at, pass, live, visits, map, close, go, open }: { lang: Lang; x: SmallText; w: World; t: Thing; at: number; pass: number; live: Live | null; visits: Visit[]; map: React.RefObject<SolarMap | null>; close: () => void; go: (ms: number) => void; open: (i: number) => void }) {
  const F = x.fact, b = t.body, min = tdb(at), e = bodyAt(wideSky(at), 'earth', min, 'sun'), N = nowAt(t, min, [e[0] / AU, e[1] / AU, e[2] / AU]), orb = shape(t.els, min / 1440), P = period(orb), note = noteOf(lang, t.id), p = pass >= 0 ? w.passes[pass] : null, here = p && map.current?.passAt(at);
  const now = Date.now(), risk = live?.risk.list.find((r) => r.des.toLowerCase().replace(/\s/g, '-') === t.id), mine = visits.filter((v) => v.b === t.id), peri = msOf(perihelion(t, toDay(now)));
  const passes = useMemo(() => { const l = new Map<string, number[]>(); for (const c of t.ca) l.set(String(Math.round(c[0])), c); for (const n of t.near ?? []) l.set(String(Math.round(n.t)), [n.t, n.d, n.v, n.lo, n.hi]); return [...l.values()].sort((a, c) => a[0] - c[0]); }, [t]);
  const past = passes.filter((c) => msOf(c[0]) < now).sort((a, c) => a[1] - c[1]).slice(0, 4).sort((a, c) => c[0] - a[0]), next = passes.filter((c) => msOf(c[0]) >= now).slice(0, 5), closeups = w.passes.map((q, i) => ({ q, i })).filter((y) => y.q.id === t.id);
  const years = P === Infinity ? F.never : P < 2 ? F.days(nf(lang, P * 365.25)) : F.years(sig(lang, P, P < 100 ? 3 : 2)), u = t.u === null ? null : t.u <= 1 ? 0 : t.u <= 4 ? 1 : t.u <= 6 ? 2 : 3;
  const passRow = (c: number[]) => { const ms = msOf(c[0]), far = c[3] && c[4] && c[4] - c[3] > c[1] * 0.02; return <li key={c[0]}><button type="button" onClick={() => go(ms)}><span>{day(lang, ms, true)}</span><b>{moons(lang, x, c[1])}</b><small>{kmText(lang, c[1])} · {nf(lang, c[2], 1)} km/s{far ? ` · ${x.pass.unsure(kmText(lang, c[3]), kmText(lang, c[4]))}` : ''}</small></button></li>; };
  const disc = b?.disc?.t, f = t.found !== undefined ? D0 + t.found * DAY : undefined;
  return (
    <article className="tj-panel">
      <header><span className="tj-badge">{x.one[t.kind]}</span><button type="button" className="tj-x" onClick={close} aria-label={x.close}><Cross /></button><h2>{t.name}</h2>{b && b.full !== t.name && <p className="tj-place">{b.full}</p>}</header>
      {note && <p className="tj-about">{note}</p>}
      {p ? <dl className="tj-nums"><div className="so-wide"><dt>{p.hit ? x.pass.hit : x.pass.at}</dt><dd><b>{day(lang, msOf(p.t / 1440))}</b><small>{clock(lang, msOf(p.t / 1440))} UTC</small></dd></div>
        {!p.hit && <div><dt>{x.pass.over}</dt><dd><b>{nf(lang, p.km)} km</b><small>{nf(lang, p.km - 6371)} km {x.pass.surface}</small></dd></div>}<div><dt>{x.pass.kms}</dt><dd><b>{nf(lang, p.kms, 1)}</b> km/s</dd></div>{here && <div className="so-wide"><dt>{x.pass.from}</dt><dd><b>{sig(lang, here.km, 4)} km</b><small>{nf(lang, here.kms, 1)} km/s</small></dd></div>}</dl>
        : <dl className="tj-nums">
          <div className="so-wide"><dt>{F.size}</dt><dd><b>{t.km ? `${size(lang, t.km)}${t.kmErr ? ` ± ${size(lang, t.kmErr, 2)}` : ''}` : t.H !== undefined ? sizeRange(lang, t.H) : '–'}</b>{t.kmBy && <small>{t.kmBy}</small>}{!t.km && t.H !== undefined && <small>{F.est}. {F.estNote}</small>}</dd></div>
          {N.inside ? <><div><dt>{F.earth}</dt><dd><b>{mkm(lang, N.earth)}</b><small>{auText(lang, N.earth)}</small></dd></div><div><dt>{F.sun}</dt><dd><b>{mkm(lang, N.sun)}</b><small>{auText(lang, N.sun)}</small></dd></div><div><dt>{F.speed}</dt><dd><b>{nf(lang, N.kms, 1)}</b> km/s</dd></div>{N.mag !== null && !GONE.has(t.id) && <div><dt>{F.mag}</dt><dd><b>{nf(lang, N.mag, 1)}</b> mag<small>{F.magNote}</small></dd></div>}</> : <div className="so-wide"><dt>{F.orbit}</dt><dd><small>{F.out}</small></dd></div>}</dl>}
      {GONE.has(t.id) && <p className="tj-dim so-small">{x.dead}</p>}{t.crowd && <p className="tj-dim so-small">{F.approx}</p>}
      <div className="tj-acts">{closeups.filter((y) => y.i !== pass).slice(0, 2).map(({ q, i }) => <button key={i} type="button" className="tj-btn so-up" onClick={() => open(i)}>{x.pass.view}<small>{q.hit ? x.pass.hit : day(lang, msOf(q.t / 1440), true)}</small></button>)}<Copy label={x.link} done={x.copied} /></div>
      {risk && <section><h3>{x.risk.on}</h3><dl className="tj-facts"><div><dt>{x.risk.torino}</dt><dd>{risk.ts ?? '–'}</dd></div><div><dt>{x.risk.palermo}</dt><dd>{nf(lang, risk.ps, 2)}</dd></div><div><dt>{x.risk.chance}</dt><dd>{x.risk.one(sig(lang, 1 / risk.ip, 2))}</dd></div><div><dt>{x.risk.years}</dt><dd>{risk.years.replace('-', '–')}</dd></div></dl><p className="tj-dim so-small">{x.risk.scale}{risk.ts === null ? ` ${x.risk.late}` : ''}</p></section>}
      {(next.length > 0 || past.length > 0) && <section><h3>{x.pass.title}</h3>{next.length > 0 && <><h4>{x.pass.next}</h4><ul className="tj-news so-passes">{next.map(passRow)}</ul></>}{past.length > 0 && <><h4>{x.pass.past}</h4><ul className="tj-news so-passes">{past.map(passRow)}</ul></>}</section>}
      {!next.length && !past.length && t.kind === 'neo' && <p className="tj-dim so-small">{x.pass.none}</p>}
      {mine.length > 0 && <section><h3>{x.visits}</h3><ul className="so-visits">{mine.map((v) => <li key={`${v.m}${v.t}${v.k}`}><a href={href(`/${lang}/launches/trajectories/?m=${v.m}`)}>{v.n}</a><span>{x.visit[v.k] ?? v.k}{v.km ? ` (${nf(lang, v.km)} km)` : ''}, {v.t.length < 10 ? v.t : day(lang, Date.parse(v.t.slice(0, 10)), true)}{v.p ? `, ${x.plan}` : ''}</span></li>)}</ul></section>}
      <section><h3>{F.facts}</h3><dl className="tj-facts">
        {f !== undefined && <div><dt>{disc ? F.found : F.first}</dt><dd>{t.crowd ? new Date(f).getUTCFullYear() : day(lang, f, true)}{b?.disc?.who && <small>{b.disc.who}{b.disc.at ? `, ${b.disc.at}` : ''}</small>}</dd></div>}
        {(t.kind !== 'impactor') && <div><dt>{F.lap}</dt><dd>{years}</dd></div>}
        <div><dt>{F.range}</dt><dd>{auText(lang, orb.q)}{orb.e < 1 ? ` – ${auText(lang, orb.q / (1 - orb.e) * (1 + orb.e))}` : ''}</dd></div><div><dt>{F.tilt}</dt><dd>{nf(lang, orb.i, 1)}°</dd></div>
        {(t.kind === 'comet' || t.kind === 'interstellar') && !GONE.has(t.id) && <div><dt>{F.peri}</dt><dd>{day(lang, peri, true)}<small>{F.periAt(mkm(lang, orb.q))}</small></dd></div>}
        {b?.ext && <div><dt>{F.ext}</dt><dd>{b.ext.replace(/\s*x\s*/g, ' × ')} km</dd></div>}{b?.rot && <div><dt>{F.rot}</dt><dd>{b.rot > 72 ? F.days(nf(lang, b.rot / 24, 1)) : F.hours(nf(lang, b.rot, 1))}</dd></div>}{b?.spec && <div><dt>{F.surface}</dt><dd>{b.spec}</dd></div>}
        {u !== null && <div><dt>{F.orbit}</dt><dd>{F.u[u]}{b && <small>{F.obs}: {count(lang, b.n)}</small>}</dd></div>}{b?.moid !== null && b?.moid !== undefined && b.moid < 0.3 && <div><dt>{F.moid}</dt><dd>{kmText(lang, b.moid)}</dd></div>}
      </dl>{t.pha && <p className="tj-dim so-small">{F.pha}</p>}
        <p className="so-small"><a href={`https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(b?.des ?? t.near?.[0]?.des ?? t.name)}`} target="_blank" rel="noopener">{x.jpl}</a></p></section>
    </article>
  );
}
