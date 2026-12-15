'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HOSTS, flying, isHost, loadPath, loadWorld, utc, whereIs, type Host, type Mission, type World } from '@/lib/trajectory/data';
import { count } from '@/lib/trajectory/format';
import { Scene, atBody, type Frame, type Pick, type View } from '@/lib/trajectory/scene';
import { body, moment, text } from '@/lib/trajectory/text';
import type { Lang } from '@/lib/site';
import MissionList, { type Filter } from './MissionList';
import MissionPanel, { HostPanel, Overview, place } from './MissionPanel';
import Player, { SPEEDS } from './Player';

const DAY = 864e5, FIRST = Date.UTC(1958, 7, 1), MAX = 6;
const iso = (t: number) => new Date(t).toISOString().slice(0, 16);
/** The time line of the chosen missions, or the whole history. */
function rangeOf(w: World, sel: string[], now: number): [number, number] {
  const list = sel.map((id) => w.by.get(id)).filter((m): m is Mission => !!m);
  if (!list.length) return [FIRST, now];
  const end = (m: Mission) => { const path = (m.f.view && m.f.to) || -Infinity; return m.over ? Math.max(m.end, Math.min(path, now)) : Math.max(now, m.stays.some((s) => s.to === Infinity) ? -Infinity : path); };
  const a = Math.min(...list.map((m) => m.launch)), b = Math.max(...list.map(end));
  return [a, Math.max(b, a + DAY)];
}
const tempo = ([a, b]: [number, number]) => { const s = (b - a) / 40; return SPEEDS.reduce((x, y) => (Math.abs(Math.log(y / s)) < Math.abs(Math.log(x / s)) ? y : x)); };
const homeView = (m: Mission): View => (m.f.view === 'earth' || (!m.f.view && m.dest === 'moon') ? 'earth' : 'sun');
/** Flights to the Moon are easier to read against the stars, craft at L1 and L2 with the Sun kept still. */
const homeFrame = (m: Mission): Frame => (m.f.view === 'earth' && m.dest !== 'moon' ? 'sun' : 'stars');

export default function TrajectoryApp({ lang, about, archive }: { lang: Lang; about: Record<string, string>; archive: Record<string, string> }) {
  const x = text(lang);
  const [world, setWorld] = useState<World | null>(null), [error, setError] = useState(false), [tries, setTries] = useState(0);
  const [sel, setSel] = useState<string[]>([]), [main, setMain] = useState(''), [view, setView] = useState<View>('sun'), [frame, setFrame] = useState<Frame>('sun'), [squeezed, setSqueezed] = useState(true);
  const [t, setT] = useState(0), [live, setLive] = useState(true), [dir, setDir] = useState<-1 | 0 | 1>(0), [speed, setSpeed] = useState(SPEEDS[8]), [film, setFilm] = useState(false), [follow, setFollow] = useState(false);
  const [filter, setFilter] = useState<Filter>({ q: '', dest: '', state: 'active' }), [full, setFull] = useState(false), [broken, setBroken] = useState<string[]>([]), [canFull, setCanFull] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), frameEl = useRef<HTMLDivElement>(null), scene = useRef<Scene | null>(null), now = useRef(0), wish = useRef<{ sel: string[]; view?: View; t?: number; squeezed: boolean } | null>(null), calm = useRef(false);

  const chosen = useMemo(() => sel.filter(Boolean), [sel]);
  const range = useMemo<[number, number]>(() => (world ? rangeOf(world, chosen, now.current) : [0, 1]), [world, chosen]);
  const m = world?.by.get(main) ?? null;

  /* ---------- start ---------- */
  useEffect(() => {
    let off = false; setError(false);
    calm.current = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setCanFull(!!document.fullscreenEnabled);
    loadWorld().then((w) => {
      if (off) return;
      now.current = Date.now();
      const q = new URLSearchParams(location.search), ids = (q.get('m') ?? '').split(',').filter((id) => w.by.has(id)).slice(0, MAX), v = q.get('view') as View, at = q.get('t') ? Date.parse(`${q.get('t')!.length === 10 ? `${q.get('t')}T12:00` : q.get('t')}Z`) : NaN;
      wish.current = { sel: ids, view: ['sun', 'earth', ...HOSTS].includes(v) ? v : undefined, t: Number.isFinite(at) ? at : undefined, squeezed: q.get('scale') !== 'true' };
      setT(now.current); setWorld(w);
    }).catch(() => !off && setError(true));
    return () => { off = true; };
  }, [tries]);
  useEffect(() => {
    if (!world || !canvas.current) return;
    const s = new Scene(canvas.current, world, { view: 'sun', squeezed: wish.current?.squeezed ?? true, frame: 'sun', sel: [], follow: false, t: now.current, hover: null, name: (b) => body(lang, b), au: x.unit.au, toSun: x.side.toSun, edges: [x.edges.shock, x.edges.pause] });
    s.still = calm.current; s.live = true; s.onTime = (v, ended) => { setT(v); if (ended) setDir(0); }; s.onFollowEnd = () => setFollow(false);
    scene.current = s;
    // for tests and for the curious: the state of the drawing
    (window as unknown as { __tj?: unknown }).__tj = { scene: s, world };
    const a = wish.current; wish.current = null;
    if (a) { setSqueezed(a.squeezed); if (a.sel.length) choose(a.sel, a.t, a.view); else { if (a.view) { setView(a.view); s.set({ view: a.view }); } if (a.t) goTo(Math.max(FIRST, Math.min(now.current, a.t))); } }
    return () => { s.destroy(); scene.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world]);
  useEffect(() => { // on a phone the open tab may lie outside the bar
    for (const e of document.querySelectorAll<HTMLElement>('.lx-tabs [aria-current], .tj-head [aria-current]')) { const b = e.parentElement!; b.scrollLeft = e.offsetLeft - b.offsetLeft - (b.clientWidth - e.offsetWidth) / 2; }
  }, []);
  useEffect(() => { // buttons over the map: the drawing keeps names away from them
    const s = scene.current, stage = canvas.current?.parentElement; if (!s || !stage) return;
    const f = () => { const o = stage.getBoundingClientRect(); s.taken = [...stage.querySelectorAll('.tj-tools, .tj-scale, .tj-note')].map((e) => e.getBoundingClientRect()).filter((b) => b.width).map((b) => ({ x: b.left - o.left - 4, y: b.top - o.top - 4, w: b.width + 8, h: b.height + 8 })); s.set({}, false); };
    const id = requestAnimationFrame(f), ro = new ResizeObserver(f); ro.observe(stage); return () => { cancelAnimationFrame(id); ro.disconnect(); };
  }, [world, view, squeezed]);
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);

  /* ---------- actions ---------- */
  const stop = () => { setDir(0); if (scene.current) scene.current.speed = 0; };
  const goTo = useCallback((v: number) => { setLive(false); setT(v); if (scene.current) { scene.current.live = false; scene.current.set({ t: v }, false); } }, []);
  const load = useCallback((ids: string[]) => { if (!world) return; for (const id of ids) loadPath(world, id).then(() => { setBroken((b) => b.filter((y) => y !== id)); scene.current?.refresh(); }).catch(() => setBroken((b) => [...new Set([...b, id])])); }, [world]);
  /** Puts missions on the map (slots keep their colours; an empty string is a free slot). */
  function choose(ids: string[], at?: number, v?: View, focus?: string) {
    if (!world) return;
    const list = ids.filter(Boolean), lead = world.by.get(focus ?? list[0] ?? '');
    stop(); setFilm(false); setFollow(false); setSel(ids); setMain(lead?.id ?? ''); load(list);
    const r = rangeOf(world, list, now.current); setSpeed(tempo(r));
    const going = !lead || list.some((id) => !world.by.get(id)!.over);
    // a finished flight opens at its last known place
    const last = (m: Mission) => (whereIs(world, m, r[1]) ? r[1] : Math.min(r[1], Math.max((m.f.view && m.f.to) || -Infinity, ...m.legs.map((l) => utc(l[1]) - 6e4)))), placed = lead ? last(lead) : r[1];
    const when = at ?? (going ? Date.now() : Number.isFinite(placed) ? placed : r[1]), lives = at === undefined && going;
    setLive(lives); setT(when);
    const to = v ?? (lead ? homeView(lead) : view === 'earth' ? 'earth' : 'sun'), fr = lead && to === 'earth' ? homeFrame(lead) : frame;
    setView(to); setFrame(fr);
    const s = scene.current; if (s) { s.live = lives; s.range = r; s.set({ sel: ids, t: when, view: to, frame: fr, follow: false, film: false }, true); }
  }
  const pick = (id: string, at?: number) => {
    const host = isHost(view) && world?.by.get(id)?.stays.some((s) => s.body === view);
    const keep = sel.indexOf(id);
    if (keep >= 0) { setMain(id); if (at !== undefined) seek(at); } else choose([id], at, host ? view : undefined);
    if (window.innerWidth < 1000) frameEl.current?.scrollIntoView({ behavior: calm.current ? 'auto' : 'smooth', block: 'start' });
  };
  const toggle = (id: string) => {
    const k = sel.indexOf(id);
    if (k >= 0) { const next = sel.map((y) => (y === id ? '' : y)); while (next.length && !next[next.length - 1]) next.pop(); choose(next, undefined, undefined, main !== id ? main : undefined); return; }
    if (chosen.length >= MAX) return;
    const next = [...sel], free = next.indexOf(''); if (free >= 0) next[free] = id; else next.push(id);
    choose(next, undefined, chosen.length && view === 'sun' ? 'sun' : undefined, id);
  };
  const seek = useCallback((v: number) => goTo(Math.max(range[0], Math.min(range[1], v))), [goTo, range]);
  const play = useCallback((d: -1 | 0 | 1) => {
    const s = scene.current; if (!s) return;
    setDir(d); if (!d) { s.speed = 0; return; }
    let from = s.s.t; if (d > 0 && (s.live || from >= range[1] - 1)) from = range[0];
    if (!chosen.length) { setFilm(true); if (d > 0 && s.live) { setView('sun'); s.set({ view: 'sun' }); } }
    setLive(false); s.live = false; s.range = range; s.set({ t: from, film: !chosen.length }, false); s.speed = d * speed; setT(from);
    if (!chosen.length) s.fit();
  }, [range, speed, chosen.length]);
  const toNow = () => { stop(); setFilm(false); setLive(true); setT(Date.now()); const s = scene.current; if (s) { s.live = true; s.set({ t: Date.now(), film: false }, true); } };
  const startFilm = () => { const r: [number, number] = [FIRST, Date.now()]; setSel([]); setMain(''); setView('sun'); setFollow(false); setFilm(true); setLive(false); setSpeed(SPEEDS[8]); setT(r[0]); setDir(1); const s = scene.current; if (s) { s.live = false; s.range = r; s.set({ sel: [], view: 'sun', follow: false, film: true, t: r[0] }, true); s.speed = SPEEDS[8]; } frameEl.current?.scrollIntoView({ behavior: calm.current ? 'auto' : 'smooth', block: 'start' }); };
  const changeSpeed = (v: number) => { setSpeed(v); if (scene.current && dir) scene.current.speed = dir * v; };
  const step = useCallback((n: number) => { stop(); const s = scene.current; if (s) seek(s.s.t + n * Math.max(36e5, speed / 5)); }, [seek, speed]);
  const marks = useMemo(() => { if (!world) return []; const list = chosen.length ? chosen.map((id) => world.by.get(id)!) : world.missions.filter((q) => q.result !== 'fail' && q.result !== 'stuck'); return list.flatMap((q) => q.moments.map((e) => ({ t: e.t, plan: e.plan, e, m: q }))).filter((q) => q.t >= range[0] && q.t <= range[1]).sort((a, b) => a.t - b.t); }, [world, chosen, range]);
  const jump = useCallback((n: -1 | 1) => { stop(); const at = scene.current?.s.t ?? 0, hit = n > 0 ? marks.find((q) => q.t > at + 1000) : [...marks].reverse().find((q) => q.t < at - 1000); if (hit) seek(hit.t); }, [marks, seek]);
  const look = (v: View) => { setView(v); const s = scene.current; if (!s) return; const fr: Frame = v === 'earth' && (!m || homeView(m) !== 'earth') ? 'sun' : frame; setFrame(fr); setFollow(false); if (film) stop(); s.set({ view: v, frame: fr, follow: false }, true); };
  const onPick = (p: Pick | null) => {
    if (!p || !world) return;
    if (p.kind === 'craft') { pick(p.id); return; }
    if (p.id === 'earth' && view === 'sun') look('earth'); else if (isHost(p.id) && p.id !== view && atAny(world, p.id, t)) look(p.id);
  };
  useEffect(() => { if (scene.current) { scene.current.onPick = onPick; scene.current.range = range; } });
  const setScale = (v: boolean) => { setSqueezed(v); scene.current?.set({ squeezed: v }); };
  const changeFollow = (v: boolean) => { setFollow(v); const s = scene.current; if (!s) return; s.set({ follow: v, lead: main }, false); if (v) s.zoom(view === 'sun' ? 2.2 : 1.6, undefined, undefined, true); else s.fit(); };
  const fullscreen = () => { if (document.fullscreenElement) document.exitFullscreen(); else frameEl.current?.requestFullscreen().catch(() => {}); };

  /* ---------- address, keyboard ---------- */
  useEffect(() => {
    if (!world || dir) return;
    const id = setTimeout(() => {
      const q = new URLSearchParams(); if (chosen.length) q.set('m', [main, ...chosen.filter((y) => y !== main)].join(','));
      if (!live) q.set('t', iso(t)); if (view !== (m ? homeView(m) : 'sun')) q.set('view', view); if (!squeezed) q.set('scale', 'true');
      const s = decodeURIComponent(q.toString()); history.replaceState(history.state, '', `${location.pathname}${s ? `?${s}` : ''}`);
    }, 350);
    return () => clearTimeout(id);
  }, [world, chosen, main, live, live ? 0 : t, view, squeezed, dir, m]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, range0 = el instanceof HTMLInputElement && el.type === 'range';
      if (e.ctrlKey || e.metaKey || e.altKey || !scene.current || (!range0 && el.matches('input, textarea, select, [contenteditable]')) || document.querySelector('dialog[open], .nav--open')) return;
      const s = scene.current, k = e.key;
      if (k === ' ') { if (el.matches('button, a, summary')) return; play(dir ? 0 : 1); } else if (k === 'ArrowLeft' || k === 'ArrowRight') { const n = k === 'ArrowLeft' ? -1 : 1; if (e.shiftKey) jump(n); else step(n); } else if (k === 'Home') { if (!el.closest('.tj')) return; seek(range[0]); } else if (k === 'End') { if (!el.closest('.tj')) return; seek(range[1]); } else if (k === 'j' || k === 'J') play(dir < 0 ? 0 : -1); else if (k === '+' || k === '=') s.zoom(1.5, undefined, undefined, true); else if (k === '-') s.zoom(1 / 1.5, undefined, undefined, true); else if (k === '0') s.fit(); else if (k === 't' || k === 'T') s.tilt(); else if ('wasd'.includes(k.toLowerCase())) { const d = { w: [0, 60], s: [0, -60], a: [60, 0], d: [-60, 0] }[k.toLowerCase() as 'w']!; s.pan(d[0], d[1]); } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [dir, play, jump, step, seek, range]);

  /* ---------- texts that follow the clock ---------- */
  const whereNow = useCallback((q: Mission) => (!world ? '' : q.state === 'ended' ? x.result[q.result] : place(world, q, now.current, lang, x)), [world, lang, x]);
  const caption = useMemo(() => {
    if (!world || live) return '';
    let a = null as (typeof marks)[number] | null; for (const q of marks) { if (q.t > t) break; a = q; }
    return a && (chosen.length || t - a.t < 400 * DAY) ? `${chosen.length === 1 ? '' : `${a.m.name}: `}${moment(lang, a.e, a.m)}` : '';
  }, [world, live, marks, t, chosen.length, lang]);
  const under = useMemo(() => (world && !chosen.length ? world.missions.filter((q) => q.id !== 'roadster' && flying(q, t)).length : 0), [world, chosen.length, Math.floor(t / DAY)]); // eslint-disable-line react-hooks/exhaustive-deps
  const here = useMemo(() => (world && isHost(view) ? atBody(world, view, t) : null), [world, view, Math.floor(t / DAY)]); // eslint-disable-line react-hooks/exhaustive-deps
  const onMap = m && ((view === 'sun' && homeView(m) === 'sun') || (view === 'earth' && m.f.view === 'earth')), k = Math.max(0, sel.indexOf(main));
  const V = x.views, tabs: [View, string][] = [['sun', V.sun], ['earth', V.earth]];

  return (
    <div className={`tj${full ? ' is-full' : ''}`} ref={frameEl} onClick={(e) => { // after a click with the mouse the space bar belongs to the film again
      if (e.detail > 0) (e.target as HTMLElement).closest('button')?.blur(); }}>
      <div className="tj-main">
        <div className="tj-bar">
          <div className="tj-seg tj-seg--views" role="group" aria-label={V.label}>
            {tabs.map(([v, label]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => look(v)}>{label}</button>)}
            {isHost(view) && <button type="button" aria-pressed="true">{body(lang, view)}</button>}
          </div>
          {view === 'earth' && <label className="tj-frame"><span>{x.frame.label}</span><select value={frame} onChange={(e) => { const f = e.target.value as Frame; setFrame(f); scene.current?.set({ frame: f }); }}>{(['stars', 'sun', 'moon'] as const).map((f) => <option key={f} value={f}>{x.frame[f]}</option>)}</select></label>}
        </div>
        <div className="tj-stage">
          <canvas ref={canvas} tabIndex={0} role="img" aria-label={x.map} />
          {!world && <div className="tj-load" role="status">{error ? <><p>{x.failed}</p><button type="button" className="tj-btn" onClick={() => setTries(tries + 1)}>{x.retry}</button></> : <><i aria-hidden="true" /><p>{x.loading}</p></>}</div>}
          {view === 'sun' && <div className="tj-seg tj-scale" role="group" aria-label={x.scale.label}><button type="button" aria-pressed={squeezed} onClick={() => setScale(true)} title={x.scale.squeezedNote}>{x.scale.squeezed}</button><button type="button" aria-pressed={!squeezed} onClick={() => setScale(false)} title={x.scale.realNote}>{x.scale.real}</button></div>}
          {world && <div className="tj-tools">
            <Tool label={x.tools.in} d="M12 5v14M5 12h14" run={() => scene.current?.zoom(1.6, undefined, undefined, true)} /><Tool label={x.tools.out} d="M5 12h14" run={() => scene.current?.zoom(1 / 1.6, undefined, undefined, true)} />
            <Tool label={x.tools.fit} d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" run={() => scene.current?.fit()} /><Tool label={x.tools.tilt} d="M3 12c0-2.8 4-5 9-5s9 2.2 9 5-4 5-9 5-9-2.2-9-5zM12 3v18" run={() => scene.current?.tilt()} />
            {canFull && <Tool label={full ? x.tools.exit : x.tools.full} d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7'} run={fullscreen} />}
          </div>}
          {world && view === 'sun' && <p className="tj-note">{squeezed ? x.scale.squeezedNote : x.scale.realNote}</p>}
        </div>
        {world && <Player lang={lang} t={x} time={t} range={range} dir={dir} speed={speed} live={live} film={film && !!dir} ticks={chosen.length ? marks : []} caption={caption || (under ? (under === 1 ? x.time.inFlight1 : x.time.inFlight(count(lang, under))) : '')} play={play} seek={(v) => { if (dir) stop(); seek(v); }} step={step} jump={jump} setSpeed={changeSpeed} now={toNow} startFilm={startFilm} />}
      </div>
      <aside className="tj-side">
        {chosen.length > 1 && <ul className="tj-on" aria-label={x.panel.compared}>{sel.map((id, i) => id && <li key={id} className={`tj-c${i}${id === main ? ' is-main' : ''}`}><button type="button" onClick={() => setMain(id)} aria-pressed={id === main}><i aria-hidden="true" />{world!.by.get(id)!.name}</button><button type="button" onClick={() => toggle(id)} aria-label={`${x.find.drop}: ${world!.by.get(id)!.name}`}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></svg></button></li>)}</ul>}
        {world && here && <HostPanel lang={lang} x={x} host={view as Host} here={here} sel={sel} pick={pick} back={() => look(view === 'moon' ? 'earth' : 'sun')} />}
        {world && m && <MissionPanel lang={lang} x={x} w={world} m={m} k={k} t={t} about={about[m.id]} archive={archive[m.id]} follow={follow} canFollow={!!onMap && (!!m.f.view || m.legs.length > 0)} seek={(v) => { stop(); seek(v); }} close={() => choose([])} setFollow={changeFollow} openHost={(h) => look(h)} broken={broken.includes(m.id)} />}
        {world && !m && !here && <Overview lang={lang} x={x} w={world} t={t} pick={pick} />}
      </aside>
      {world && <MissionList lang={lang} t={x} all={world.missions} filter={filter} setFilter={setFilter} sel={sel} pick={pick} toggle={toggle} whereOf={whereNow} />}
    </div>
  );
}
const atAny = (w: World, h: Host, t: number) => { const a = atBody(w, h, t); return a.orbits.length + a.ground.length + a.blind.length > 0; };
const Tool = ({ label, d, run }: { label: string; d: string; run: () => void }) => <button type="button" title={label} aria-label={label} onClick={run}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg></button>;
