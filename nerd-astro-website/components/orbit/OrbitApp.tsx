'use client';
import { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { SatRec } from 'satellite.js';
import { u, type Lang } from '@/lib/site';
import { ORBIT_TEXT } from '@/lib/orbit/text';
import { CATS, CAT_COLOR, satrecOf, type Catalog, type CatalogInfo } from '@/lib/orbit/catalog';
import { CLOUDS, buildIndex, norm, type SearchIndex } from '@/lib/orbit/search';
import { CSS, DIMS, Facets, ISS, clusters, filterView, type Dim, type View } from '@/lib/orbit/groups';
import { GROUP_TEXT, count, groupLabel, missingText } from '@/lib/orbit/groups-text';
import { Clock } from '@/lib/orbit/clock';
import type { FarDot, OrbitScene } from '@/lib/orbit/scene';
import type { FarGroup, FarItem } from '@/lib/orbit/far';
import type { World } from '@/lib/trajectory/data';
import type { FarInfo } from './OrbitFar';
import type { PassResult } from '@/lib/orbit/astro';
import type { FromWorker, ToWorker } from '@/lib/orbit/protocol';
import OrbitSearch from './OrbitSearch';
import OrbitList from './OrbitList';
import OrbitPanel from './OrbitPanel';
import OrbitPasses, { type Site } from './OrbitPasses';
import OrbitTime from './OrbitTime';
import { ago } from './format';

// Fresh elements written by scripts/fetch-orbit-data.mjs on the server; without it (or when it fails) the dated copy in public/orbit/ is used.
const LIVE = process.env.NEXT_PUBLIC_ORBIT_DATA || '';
const SNAPSHOT = u('/orbit/catalog-snapshot.json.gz');
const PINNED = [ISS, CSS, 20580];
const PIN_NAME: Record<number, string> = { 25544: 'ISS', 48274: 'Tiangong', 20580: 'Hubble' };
const STATION = CATS.indexOf('station'), DEBRIS = CATS.indexOf('debris'), NONE: number[] = [];
const WIDE = '(min-width: 1000px)';
// the list of craft beyond the catalogue, with its panel and its data, comes only when it is opened
const FarList = lazy(() => import('./OrbitFar').then((m) => ({ default: m.FarList })));
const FarPanel = lazy(() => import('./OrbitFar').then((m) => ({ default: m.FarPanel })));
type FarData = { world: World; far: typeof import('@/lib/orbit/far'); color: Record<FarGroup, string> };

/** The whole live orbit page: globe, search, switches, object panel, time control, passes. */
export default function OrbitApp({ lang, far }: { lang: Lang; far: FarInfo }) {
  const t = ORBIT_TEXT[lang], g = GROUP_TEXT[lang];
  const nf = useMemo(() => new Intl.NumberFormat(lang), [lang]);
  const frame = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<OrbitScene | null>(null), worker = useRef<Worker | null>(null);
  const clock = useRef<Clock | null>(null);
  if (!clock.current) clock.current = new Clock();
  const marks = useRef(new Map<string, HTMLElement>()), tip = useRef<HTMLDivElement>(null);
  const edge = useRef(0);      // labels closer than this to the right side are drawn to the left of the dot
  const passReq = useRef({ seq: 0, done: (_: PassResult) => {} });

  const [c, setC] = useState<Catalog | null>(null);
  const [info, setInfo] = useState<CatalogInfo | null>(null);
  const [fail, setFail] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [gl, setGl] = useState<'ok' | 'none' | 'lost'>('ok');
  const [sel, setSel] = useState(-1);
  const [follow, setFollow] = useState(false);
  const [on, setOn] = useState<boolean[]>(() => CATS.map(() => true));
  const [view, setView] = useState<View | null>(null);          // one category opened as a list; null = the switches
  const [ghost, setGhost] = useState(true);
  const [names, setNames] = useState(true);
  const [light, setLight] = useState<boolean | null>(null);    // null = chosen automatically
  const [legend, setLegend] = useState(false);
  const [wide, setWide] = useState(true);
  const [site, setSite] = useState<Site | null>(null);
  const [glReady, setGlReady] = useState(0);
  const [full, setFull] = useState({ can: false, on: false });
  // craft beyond the catalogue: is the list open, the chosen one, its data, the filters of the list
  const [farOpen, setFarOpen] = useState(false);
  const [farSel, setFarSel] = useState('');
  const [farData, setFarData] = useState<FarData | null>(null);
  const [farFail, setFarFail] = useState(false);
  const [farTry, setFarTry] = useState(0);
  const [farGroup, setFarGroup] = useState<FarGroup | ''>('');
  const [farQ, setFarQ] = useState('');
  const [farHour, setFarHour] = useState(0);

  const ix = useMemo<SearchIndex | null>(() => (c ? buildIndex(c) : null), [c]);
  const counts = useMemo(() => { const a = CATS.map(() => 0); c?.cat.forEach((k) => a[k]++); return a; }, [c]);
  const facets = useMemo(() => (c ? new Facets(c) : null), [c]);
  const clouds = useMemo(() => {
    const n = new Map<string, number>();
    if (facets) for (const k of facets.keys(DEBRIS, 'source').values()) n.set(k, (n.get(k) ?? 0) + 1);
    return CLOUDS.map((k) => ({ ...k, n: n.get(k.test) ?? 0 })).filter((k) => k.n > 0);
  }, [facets]);
  // "proton" or "rosja" in the search of a list also find objects of that family or owner
  const named = useMemo(() => {
    const seen = new Map<string, string>();
    return (i: number) => {
      const k = c!.cat[i], o = c!.owners[c!.own[i]] ?? '?', f = DIMS[CATS[k]].includes('family') ? facets!.keys(k, 'family').get(i)! : '', id = `${o} ${f}`;
      let v = seen.get(id);
      if (v === undefined) seen.set(id, v = norm(`${groupLabel('owner', o, lang)} ${f ? groupLabel('family', f, lang) : ''}`));
      return v;
    };
  }, [c, facets, lang]);
  // the list and the globe use the same selection, so their numbers always agree
  const lazy = useDeferredValue(view);
  const items = useMemo(() => (lazy && facets && ix ? filterView(facets, ix.names, lazy, named) : null), [lazy, facets, ix, named]);
  const mask = useMemo(() => {
    if (!c) return null;
    const m = new Uint8Array(c.n);
    if (items) for (const i of items) m[i] = 1; else for (let i = 0; i < c.n; i++) m[i] = on[c.cat[i]] ? 1 : 0;
    return m;
  }, [c, items, on]);
  const shown = useMemo(() => (mask ? mask.reduce((a, b) => a + b, 0) : 0), [mask]);
  const groups = useMemo(() => (c && mask ? clusters(c, mask) : []), [c, mask]);
  const spots = shown - groups.reduce((a, k) => a + k.n - 1, 0);
  const rec = useMemo<SatRec | null>(() => { try { return c && sel >= 0 ? satrecOf(c, sel) : null; } catch { return null; } }, [c, sel]);
  const pinned = useMemo(() => (ix ? PINNED.map((id) => ix.byId.get(id)).filter((i): i is number => i !== undefined) : []), [ix]);

  /** Names on the globe: joined objects with their number (always, they are one dot), and the best known ones. */
  const labels = useMemo(() => {
    if (!c || !mask) return [];
    const own = sel >= 0 && c.same ? c.same[sel] : -1, joined = new Set(groups.map((k) => k.head));
    return [
      ...groups.filter((k) => (view || (names && pinned.includes(k.head))) && k.head !== own).slice(0, 12).map((k) => ({ id: `c${k.head}`, i: k.i, head: k.head, n: k.n })),
      ...(names ? pinned.filter((i) => i !== sel && mask[i] && !joined.has(i)) : []).map((i) => ({ id: `p${i}`, i, head: i, n: 1 })),
    ];
  }, [c, mask, groups, names, view, pinned, sel]);

  const choose = useCallback((i: number, opts: { follow?: boolean } = {}) => {
    setSel(i);
    if (opts.follow !== undefined) setFollow(opts.follow);
  }, []);
  const writeUrl = useCallback((id: number | null) => setParams({ sat: id === null ? '' : String(id) }), []);
  const userPick = useCallback((i: number) => { choose(i, { follow: true }); if (i >= 0) setFarSel(''); if (c) writeUrl(i < 0 ? null : c.id[i]); }, [c, choose, writeUrl]);
  const mobile = (el: Element | null | undefined) => { if (!wide) el?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const mobileRef = useRef(mobile);
  mobileRef.current = mobile;
  /** Opens a category (with an optional filter) or goes back to the switches. */
  const open = useCallback((cat: number, f: View['f'] = {}) => {
    setView({ cat, f, q: '' }); setLegend(true); setFollow(false); fitNext.current = 0.9;
    requestAnimationFrame(() => mobileRef.current(frame.current?.querySelector('.orb__legend')));
    if (c && sel >= 0 && c.cat[sel] !== cat) { setSel(-1); writeUrl(null); }
  }, [c, sel, writeUrl]);
  const close = () => { setView(null); setOn(CATS.map(() => true)); scene.current?.overview(); };
  const fitNext = useRef(0);
  const where = useCallback(() => scene.current?.where() ?? null, []);
  const pickRef = useRef(userPick);
  pickRef.current = userPick;

  /* worker: downloads the data and computes positions */
  useEffect(() => {
    setFail(false);
    const w = new Worker(new URL('../../lib/orbit/orbit.worker.ts', import.meta.url));
    worker.current = w;
    w.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.type === 'catalog') { setC(m.catalog); setInfo(m.info); }
      else if (m.type === 'failed') setFail(true);
      else if (m.type === 'key') scene.current?.onWorker(m);
      else if (m.seq === passReq.current.seq) passReq.current.done(m.result);
    };
    w.onerror = () => setFail(true);
    w.postMessage({ type: 'init', live: LIVE, snapshot: SNAPSHOT } satisfies ToWorker);
    return () => { w.terminate(); worker.current = null; };
  }, [attempt]);

  /* screen size, preferences */
  useEffect(() => {
    const m = window.matchMedia(WIDE), f = () => { setWide(m.matches); setLegend(m.matches); };
    f(); m.addEventListener('change', f);
    const fs = () => setFull({ can: !!document.fullscreenEnabled, on: !!document.fullscreenElement });
    fs(); document.addEventListener('fullscreenchange', fs);
    try { const v = localStorage.getItem('na-orbit-light'); if (v) setLight(v === '1'); } catch { /* private mode */ }
    return () => { m.removeEventListener('change', f); document.removeEventListener('fullscreenchange', fs); };
  }, []);

  /* 3D scene, loaded only here */
  useEffect(() => {
    const el = canvas.current!;
    let dead = false, s: OrbitScene | null = null, slow = 0, checked = 0;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let stored: string | null = null;
    try { stored = localStorage.getItem('na-orbit-light'); } catch { /* private mode */ }
    const weak = (navigator as Navigator & { deviceMemory?: number }).deviceMemory !== undefined && (navigator as Navigator & { deviceMemory?: number }).deviceMemory! <= 2;
    const start = stored ? stored === '1' : weak || still;
    if (start && !stored) setLight(true);
    import('@/lib/orbit/scene').then(({ OrbitScene }) => {
      if (dead) return;
      try {
        s = new OrbitScene({
          canvas: el, clock: clock.current!, quality: start ? 'light' : 'high', still, asset: (n) => u(`/orbit/${n}`),
          onPick: (i) => pickRef.current(i),
          onLost: (l) => setGl(l ? 'lost' : 'ok'),
          onHover: (i, x, y) => {
            const d = tip.current; if (!d) return;
            d.hidden = i < 0;
            if (i >= 0) { d.textContent = nameOf.current(i); d.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y + 12)}px)`; }
          },
          onFrame: (list, fps) => {
            // names of far craft: the chosen one first, then any that does not cover a name already placed (craft near L1 sit close together)
            const boxes: [number, number, number, number][] = [], chosen = farSelRef.current;
            const far = list.filter((m) => m.id[0] === 'f' && m.visible).sort((a, b) => Number(b.id === `f:${chosen}`) - Number(a.id === `f:${chosen}`));
            const hide = new Set<string>();
            for (const m of far) {
              const d = marks.current.get(m.id), w = (d?.textContent?.length ?? 6) * 7.4 + 22, left = m.x > el.clientWidth - edge.current + 60;
              const b: [number, number, number, number] = [left ? m.x - w : m.x, m.y - 14, left ? m.x : m.x + w, m.y + 14];
              if (boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) hide.add(m.id); else boxes.push(b);
            }
            for (const m of list) {
              if (hide.has(m.id)) { m.visible = false; }
              const d = marks.current.get(m.id); if (!d) continue;
              d.style.opacity = m.visible ? '1' : '0';
              if (m.id[0] === 'c' || m.id[0] === 'f') d.style.visibility = m.visible ? 'visible' : 'hidden';      // hidden buttons must not take the focus
              if (m.visible && (m.id[0] === 'c' || m.id[0] === 'f')) d.classList.toggle('is-left', m.x > el.clientWidth - edge.current + 60);
              if (m.visible && m.id === 'sel') d.classList.toggle('is-left', m.x > el.clientWidth - edge.current);
              if (m.visible) d.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`;
            }
            // too slow for several seconds: switch to the light mode once, unless the visitor decided
            const now = performance.now();
            if (!stored && !start && slow >= 0 && now - checked > 1000) { checked = now; slow = fps > 0 && fps < 22 ? slow + 1 : 0; if (slow >= 5) { slow = -1; setLight((v) => v ?? true); } }
          },
        });
        scene.current = s;
        setGlReady((n) => n + 1);
      } catch { setGl('none'); }
    }).catch(() => setGl('none'));
    return () => { dead = true; s?.dispose(); scene.current = null; };
  }, []);
  const nameOf = useRef((_: number): string => '');
  nameOf.current = (i) => c?.name[i] ?? '';

  useEffect(() => { if (c && worker.current && scene.current) scene.current.setCatalog(c, worker.current); }, [c, glReady]);
  useEffect(() => { if (light !== null) scene.current?.setQuality(light ? 'light' : 'high'); }, [light, glReady]);
  useEffect(() => {
    if (!scene.current || !mask) return;
    scene.current.setMask(mask);
    if (items && fitNext.current) { scene.current.fitShown(fitNext.current); fitNext.current = 0; }
  }, [mask, items, glReady]);
  useEffect(() => { scene.current?.setGhost(!!view && ghost); }, [view, ghost, c, glReady]);
  useEffect(() => { scene.current?.setLabels(labels); }, [labels, glReady]);
  useEffect(() => { if (started.current) setParams(view ? { cat: CATS[view.cat], f: Object.entries(view.f).map((x) => x.join(':')).join(',') } : { cat: '', f: '' }); }, [view]);
  useEffect(() => { scene.current?.setSite(site); }, [site, glReady]);
  useEffect(() => {
    if (!scene.current || !c) return;
    scene.current.select(sel, rec, sel >= 0);
  }, [sel, rec, c, glReady]);
  useEffect(() => { scene.current?.setFollow(follow && sel >= 0); }, [follow, sel, glReady]);

  /* craft beyond the catalogue */
  useEffect(() => {
    if (!farOpen || farData) return;
    let off = false; setFarFail(false);
    Promise.all([import('@/lib/trajectory/data'), import('@/lib/orbit/far'), import('./OrbitFar')])
      .then(([d, f, k]) => d.loadWorld().then((world) => { if (!off) setFarData({ world, far: f, color: k.FAR_COLOR }); }))
      .catch(() => { if (!off) setFarFail(true); });
    return () => { off = true; };
  }, [farOpen, farTry, farData]);
  useEffect(() => {
    if (!farOpen) return;
    const f = () => setFarHour(Math.floor(clock.current!.now() / 36e5));
    f(); const k = setInterval(f, 3000); return () => clearInterval(k);
  }, [farOpen]);
  const farList = useMemo<FarItem[]>(() => (farData ? farData.far.farItems(farData.world, farHour ? farHour * 36e5 : clock.current!.now()) : []), [farData, farHour]);
  const farNear = useMemo(() => (farData ? farList.filter((it) => it.m && farData.far.NEAR_GROUPS.includes(it.group)) : []), [farData, farList]);
  const farFitted = useRef(false);
  const atMoon = (id: string) => farList.find((it) => it.id === id)?.group === 'moon';
  const farSelRef = useRef(farSel);
  farSelRef.current = farSel;
  useEffect(() => {
    const s = scene.current; if (!s) return;
    if (!farOpen || !farData) { s.setFar(null, null); farFitted.current = false; return; }
    const { world, far: f, color } = farData;
    s.setFar(farNear.map((it): FarDot => ({ id: it.id, color: color[it.group], at: (ms) => f.geoEquator(world, it.m!, ms), span: it.group === 'high' ? 14 : 100 })), (ms) => f.moonEquator(world, ms));
    s.selectFar(farSel, false);
    if (!farFitted.current) { farFitted.current = true; if (farSel) s.selectFar(farSel, true, atMoon(farSel)); else s.fitFar(); }
  }, [farOpen, farData, farNear, glReady]);      // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scene.current?.selectFar(farSel, false); }, [farSel, glReady]);
  useEffect(() => { if (started.current) setParams({ far: farOpen ? farSel || '1' : '' }); }, [farOpen, farSel]);
  const pickFar = (id: string) => {
    setFarSel(id); if (sel >= 0) userPick(-1); setFollow(false);
    scene.current?.selectFar(id, true, atMoon(id));
    if (!wide) mobile(frame.current);
  };
  const openFar = () => { setFarOpen(true); setView(null); setLegend(true); requestAnimationFrame(() => mobileRef.current(frame.current?.querySelector('.orb__legend'))); };
  const closeFar = () => { setFarOpen(false); setFarSel(''); setFarGroup(''); setFarQ(''); scene.current?.overview(); };
  const farItem = farSel ? farList.find((it) => it.id === farSel) : undefined;
  const farNames = useMemo(() => ({ names: far.names, label: far.text.open, onPick: (id: string) => { openFar(); pickFarRef.current(id); } }), [far]);      // eslint-disable-line react-hooks/exhaustive-deps
  const pickFarRef = useRef(pickFar);
  pickFarRef.current = pickFar;
  const panelOpen = !!rec || !!farItem;
  useEffect(() => { if (wide) scene.current?.setInsets(legend ? 320 : 0, panelOpen ? 350 : 0, 0, 96); else scene.current?.setInsets(0, 0, 64, 0); }, [wide, legend, panelOpen, glReady]);

  /* first view: from the address (?cat=rocket&f=family:proton and ?sat=25544), otherwise everything with the ISS chosen */
  const started = useRef(false);
  useEffect(() => {
    if (!ix || !facets || started.current) return;
    const q = new URLSearchParams(window.location.search), id = Number(q.get('sat')), i = id ? ix.byId.get(id) : undefined, cat = CATS.findIndex((k) => k === q.get('cat'));
    if (cat >= 0) {
      const f: View['f'] = {};
      for (const x of (q.get('f') ?? '').split(',')) {
        const p = x.indexOf(':'), d = x.slice(0, p) as Dim, k = x.slice(p + 1);
        if (p > 0 && facets.dims(cat).includes(d) && [...facets.keys(cat, d).values()].includes(k)) f[d] = k;
      }
      setView({ cat, f, q: '' }); setLegend(true); fitNext.current = i === undefined ? 0.9 : 0;
    }
    started.current = true;
    const fq = q.get('far');
    if (fq && cat < 0 && i === undefined) { setFarOpen(true); setLegend(true); if (fq !== '1') setFarSel(fq); return; }
    if (i !== undefined) choose(i, { follow: true });
    else if (cat < 0) { const iss = ix.byId.get(ISS); if (iss !== undefined) choose(iss, { follow: true }); }
  }, [ix, facets, choose]);

  // an object chosen elsewhere (search, globe, address) must be among the shown ones
  useEffect(() => {
    if (!c || sel < 0) return;
    const k = c.cat[sel];
    setView((v) => (!v || (facets && ix && filterView(facets, ix.names, v, named).includes(sel)) ? v : v.cat === k ? { ...v, f: {}, q: '' } : null));
    setOn((o) => (o[k] ? o : o.map((v, i) => v || i === k)));
  }, [sel, c]);      // eslint-disable-line react-hooks/exhaustive-deps

  edge.current = wide && rec ? 560 : wide ? 240 : 190;

  const passes = useCallback((index: number, where: Site, done: (r: PassResult) => void) => {
    const seq = ++passReq.current.seq;
    passReq.current.done = done;
    worker.current?.postMessage({ type: 'passes', seq, index, from: Date.now(), observer: where } satisfies ToWorker);
  }, []);

  const setMark = (id: string) => (el: HTMLElement | null) => { if (el) marks.current.set(id, el); else marks.current.delete(id); };
  const flipLight = () => { const v = !light; setLight(v); try { localStorage.setItem('na-orbit-light', v ? '1' : '0'); } catch { /* private mode */ } };
  const date = (ms: number) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
  const stale = c && info?.source === 'live' && Date.now() - c.generated > 2 * 864e5;
  const twins = c?.same && sel >= 0 && c.same[sel] >= 0 ? [...c.same.keys()].filter((i) => i !== sel && c.same![i] === c.same![sel]) : [];
  const titleOf = (i: number) => (c ? PIN_NAME[c.id[i]] ?? c.name[i] : '');
  /** A dot that stands for several objects: a station opens its list, other pairs show the first object. */
  const openJoined = (l: { i: number; head: number }) => {
    const id = c!.id[l.head];
    if (id !== ISS && id !== CSS) { userPick(l.i); return; }
    open(STATION, { place: id === ISS ? 'iss' : 'css' });
  };

  return (
    <>
      <section className="lhero orb-hero">
        <div className="wrap wrap--wide mhero">
          <div>
            <p className="kicker rise" style={{ ['--i' as string]: 0 }}><span className="pulse" />{t.kicker}</p>
            <h1 className="lhero__title orb-hero__title rise" style={{ ['--i' as string]: 1 }}>{t.title}</h1>
            <p className="hero__lead rise" style={{ ['--i' as string]: 2 }}>{t.lead}</p>
          </div>
          <dl className="mhero__facts rise" style={{ ['--i' as string]: 3 }}>
            <div><dt>{t.facts.objects}</dt><dd>{c ? nf.format(shown) : '–'}</dd></div>
            <div><dt>{t.facts.age}</dt><dd title={c ? date(c.generated) : undefined}>{c ? ago(Date.now() - c.generated, t.ago, nf) : '–'}</dd></div>
            <div><dt>{t.facts.source}</dt><dd>CelesTrak</dd></div>
          </dl>
        </div>
      </section>

      <section className="section orb-sec">
        <div className="wrap wrap--wide">
          {info?.source === 'snapshot' && LIVE && c && <p className="orb-note" role="status">{t.err.snapshot} {date(c.generated)}.</p>}
          {stale && c && <p className="orb-note" role="status">{t.err.stale} {date(c.generated)}.</p>}
          <div className={`orb${rec ? ' orb--sel' : ''}${light ? ' orb--light' : ''}`} ref={frame}>
            <div className="orb__stage">
              <canvas ref={canvas} className="orb__canvas" tabIndex={0} role="application" aria-label={t.earth} />
              <div className="orb__marks" aria-hidden="true">
                <div ref={setMark('sel')} className="orb__mark orb__mark--sel" style={{ ['--c' as string]: c && sel >= 0 ? CAT_COLOR[CATS[c.cat[sel]]] : '#fff', display: rec && gl === 'ok' ? undefined : 'none' }}>
                  <i /><span>{sel >= 0 ? titleOf(sel) : ''}{twins.length > 0 && <small> +{twins.length}</small>}</span>
                </div>
                {c && labels.filter((l) => l.n === 1).map((l) => (
                  <div key={l.id} ref={setMark(l.id)} className="orb__mark" style={{ ['--c' as string]: CAT_COLOR[CATS[c.cat[l.i]]], opacity: 0 }}><span>{titleOf(l.i)}</span></div>
                ))}
                {site && <div ref={setMark('site')} className="orb__mark orb__mark--site" style={{ opacity: 0 }}><i /></div>}
                <div ref={tip} className="orb__tip" hidden />
              </div>
              <div className="orb__marks">
                {c && labels.filter((l) => l.n > 1).map((l) => {
                  const name = titleOf(l.head), n = count(l.n, g.obj, lang, nf);
                  return <div key={l.id} ref={setMark(l.id)} className="orb__mark orb__mark--many" style={{ ['--c' as string]: CAT_COLOR[CATS[c.cat[l.i]]], opacity: 0, visibility: 'hidden' }}><button type="button" aria-label={g.members(name, n)} title={g.members(name, n)} onClick={() => openJoined(l)}>{name}<b>{l.n}</b></button></div>;
                })}
                {farOpen && farData && farNear.map((it) => (
                  <div key={it.id} ref={setMark(`f:${it.id}`)} className={`orb__mark orb__mark--far${it.id === farSel ? ' is-on' : ''}`} style={{ ['--c' as string]: farData.color[it.group], opacity: 0, visibility: 'hidden' }}>
                    <button type="button" aria-pressed={it.id === farSel} onClick={() => pickFar(it.id)}>{shortName(it.name)}</button>
                  </div>
                ))}
                {farOpen && farData && <div ref={setMark('f:moon')} className="orb__mark orb__mark--far orb__mark--moon" style={{ opacity: 0, visibility: 'hidden' }}><span>{far.text.moon}</span></div>}
              </div>
              {!c && !fail && gl !== 'none' && <div className="orb__load" role="status"><i /><span>{t.loading}</span></div>}
              {fail && <div className="orb__msg" role="alert"><p>{t.err.data}</p><button type="button" className="orb__btn" onClick={() => setAttempt((a) => a + 1)}>{t.err.retry}</button></div>}
              {gl !== 'ok' && !fail && <div className="orb__msg" role="alert"><p>{gl === 'none' ? t.err.webgl : t.err.lost}</p></div>}
            </div>

            <OrbitSearch t={t} nf={nf} ix={ix} onPick={userPick} far={farNames} />

            <div className="orb__tools" role="group">
              <Tool label={t.tools.in} onClick={() => scene.current?.zoom(0.75)} d="M12 5v14M5 12h14" />
              <Tool label={t.tools.out} onClick={() => scene.current?.zoom(1.33)} d="M5 12h14" />
              <Tool label={t.tools.all} onClick={() => { setFollow(false); scene.current?.overview(); }} d="M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M4 12h16M12 4c5 5 5 11 0 16M12 4c-5 5-5 11 0 16" />
              <Tool label={t.tools.names} pressed={names} onClick={() => setNames((v) => !v)} d="M4 5h9l7 7-8 8-8-8zM8.5 9.5h.01" />
              <Tool label={t.tools.light} pressed={!!light} onClick={flipLight} d="M13 3 5 14h6l-1 7 8-11h-6z" />
              {full.can && <Tool label={t.tools.full} pressed={full.on} onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void frame.current?.requestFullscreen(); }} d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
            </div>

            <OrbitTime t={t} lang={lang} clock={clock.current} />

            {farItem && farData && !rec && <Suspense fallback={null}><FarPanel key={farItem.id} lang={lang} info={far} world={farData.world} it={farItem} clock={clock.current} onClose={() => setFarSel('')} onShow={() => scene.current?.selectFar(farItem.id, true, farItem.group === 'moon')} /></Suspense>}

            {c && rec && <OrbitPanel key={sel} t={t} lang={lang} nf={nf} c={c} index={sel} rec={rec} clock={clock.current} follow={follow} onFollow={setFollow} onClose={() => userPick(-1)} twins={twins} onPick={userPick} onList={view ? () => mobile(frame.current?.querySelector('.orb__legend')) : undefined} />}

            <div className={`orb__legend${legend ? '' : ' is-off'}`}>
              <button type="button" className="orb__lhead" aria-expanded={legend} aria-label={legend ? t.legend.hide : t.legend.show} onClick={() => setLegend((v) => !v)}>
                <b>{t.legend.title}</b><span>{c ? nf.format(shown) : ''}</span><i aria-hidden="true" />
              </button>
              {legend && farOpen && (
                <Suspense fallback={<div className="orb__lbody"><p className="orb-l__p" role="status">{far.text.loading}</p></div>}>
                  <FarList lang={lang} info={far} world={farData?.world ?? null} failed={farFail} items={farList} clock={clock.current} sel={farSel} group={farGroup} q={farQ}
                           onGroup={setFarGroup} onQ={setFarQ} onPick={pickFar} onBack={closeFar} onRetry={() => setFarTry((n) => n + 1)} onFit={() => { setFollow(false); scene.current?.fitFar(); mobile(frame.current); }} />
                </Suspense>
              )}
              {legend && !farOpen && view && c && facets && ix && (
                <OrbitList key={view.cat} t={t} lang={lang} nf={nf} c={c} facets={facets} names={ix.names} named={named} view={view} onView={(v) => { if (v.f !== view.f && !follow) fitNext.current = 0.9; setView(v); }} items={items ?? NONE} spots={spots} sel={sel}
                           onPick={(i) => { userPick(i); mobile(frame.current); }} onBack={close} where={where} ghost={ghost} onGhost={setGhost}
                           onFit={() => { setFollow(false); scene.current?.fitShown(1); mobile(frame.current); }} />
              )}
              {legend && !view && !farOpen && (
                <div className="orb__lbody">
                  <div className="orb__lall">
                    <button type="button" onClick={() => setOn(CATS.map(() => true))}>{t.legend.all}</button>
                    <button type="button" onClick={() => setOn(CATS.map(() => false))}>{t.legend.none}</button>
                  </div>
                  <ul>
                    {CATS.map((k, i) => (
                      <li key={k} style={{ ['--c' as string]: CAT_COLOR[k] } as CSSProperties}>
                        <button type="button" role="switch" aria-checked={on[i]} className="orb__sw" title={g.toggle} aria-label={`${g.toggle}: ${t.cats[k]}`} onClick={() => setOn((o) => o.map((v, j) => (j === i ? !v : v)))}><i aria-hidden="true" /></button>
                        <button type="button" className="orb__cat" title={g.open} disabled={!c} onClick={() => open(i)}>
                          <span>{t.cats[k]}</span><em>{nf.format(counts[i])}</em><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="orb__farbtn" onClick={openFar}><span><b>{far.text.open}</b><small>{far.text.openHint}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
                  {clouds.length > 0 && (
                    <div className="orb__clouds">
                      <b>{t.legend.clouds}</b><small>{t.legend.cloudsHint}</small>
                      {clouds.map((k) => <button type="button" key={k.key} onClick={() => open(DEBRIS, { source: k.test })}><span>{t.clouds[k.key]}</span><em>{nf.format(k.n)}</em></button>)}
                    </div>
                  )}
                  <small className="orb__lnote">{t.legend.shadow}</small>
                  {c && <small className="orb__lnote">{missingText(c, lang, nf)}</small>}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <OrbitPasses t={t} lang={lang} nf={nf} c={c} index={sel} site={site} onSite={setSite} compute={passes} />

      <section className="section orb-about">
        <div className="wrap">
          <ul className="orb-about__list">{t.about.items.map(([h, p]) => <li key={h}><h3>{h}</h3><p>{p}</p></li>)}</ul>
          <div className="orb-about__cred">
            <b>{t.about.credits}</b>
            <p>{t.about.c.elements}: <a href="https://celestrak.org" target="_blank" rel="noopener">CelesTrak</a>. {t.about.c.earth}: <a href="https://earthobservatory.nasa.gov/features/BlueMarble" target="_blank" rel="noopener">NASA Earth Observatory</a>. <span lang="en">{t.about.c.gibs}</span> {t.about.c.stars}.</p>
          </div>
        </div>
      </section>
    </>
  );
}

/** Names on the globe: short, the list and the panel have the full ones. */
const shortName = (n: string) => n.replace(/ \(.*/, '').replace(/^Nancy Grace Roman Space Telescope$/, 'Roman').replace(/^James Webb Space Telescope$/, 'Webb').replace(/ Geocorona Observatory$/, '');

/** Changes the address without a new entry in the history; an empty value removes the parameter. */
function setParams(p: Record<string, string>) {
  const q = new URL(window.location.href);
  for (const [k, v] of Object.entries(p)) if (v) q.searchParams.set(k, v); else q.searchParams.delete(k);
  window.history.replaceState(window.history.state, '', q);
}

function Tool({ label, d, onClick, pressed }: { label: string; d: string; onClick: () => void; pressed?: boolean }) {
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={pressed} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
    </button>
  );
}
