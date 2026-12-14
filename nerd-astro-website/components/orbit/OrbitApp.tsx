'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { SatRec } from 'satellite.js';
import { u, type Lang } from '@/lib/site';
import { ORBIT_TEXT } from '@/lib/orbit/text';
import { CATS, CAT_COLOR, satrecOf, type Catalog, type CatalogInfo } from '@/lib/orbit/catalog';
import { CLOUDS, buildIndex, cloudMask, type SearchIndex } from '@/lib/orbit/search';
import { Clock } from '@/lib/orbit/clock';
import type { OrbitScene } from '@/lib/orbit/scene';
import type { PassResult } from '@/lib/orbit/astro';
import type { FromWorker, ToWorker } from '@/lib/orbit/protocol';
import OrbitSearch from './OrbitSearch';
import OrbitPanel from './OrbitPanel';
import OrbitPasses, { type Site } from './OrbitPasses';
import OrbitTime from './OrbitTime';
import { ago } from './format';

// Fresh elements written by scripts/fetch-orbit-data.mjs on the server; without it (or when it fails) the dated copy in public/orbit/ is used.
const LIVE = process.env.NEXT_PUBLIC_ORBIT_DATA || '';
const SNAPSHOT = u('/orbit/catalog-snapshot.json.gz');
const PINNED = [25544, 48274, 20580];
const PIN_NAME: Record<number, string> = { 25544: 'ISS', 48274: 'Tiangong', 20580: 'Hubble' };
const WIDE = '(min-width: 1000px)';

/** The whole live orbit page: globe, search, switches, object panel, time control, passes. */
export default function OrbitApp({ lang }: { lang: Lang }) {
  const t = ORBIT_TEXT[lang];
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
  const [cloud, setCloud] = useState<string>('');
  const [names, setNames] = useState(true);
  const [light, setLight] = useState<boolean | null>(null);    // null = chosen automatically
  const [legend, setLegend] = useState(false);
  const [wide, setWide] = useState(true);
  const [site, setSite] = useState<Site | null>(null);
  const [glReady, setGlReady] = useState(0);
  const [full, setFull] = useState({ can: false, on: false });

  const ix = useMemo<SearchIndex | null>(() => (c ? buildIndex(c) : null), [c]);
  const counts = useMemo(() => { const a = CATS.map(() => 0); c?.cat.forEach((k) => a[k]++); return a; }, [c]);
  const clouds = useMemo(() => (c ? CLOUDS.map((k) => ({ ...k, n: cloudMask(c, k.key).reduce((s, x) => s + x, 0) })) : []), [c]);
  const rec = useMemo<SatRec | null>(() => { try { return c && sel >= 0 ? satrecOf(c, sel) : null; } catch { return null; } }, [c, sel]);
  const pinned = useMemo(() => (ix ? PINNED.map((id) => ix.byId.get(id)).filter((i): i is number => i !== undefined) : []), [ix]);

  const choose = useCallback((i: number, opts: { follow?: boolean } = {}) => {
    setSel(i);
    if (opts.follow !== undefined) setFollow(opts.follow);
  }, []);
  const writeUrl = useCallback((id: number | null) => {
    const q = new URL(window.location.href);
    if (id === null) q.searchParams.delete('sat'); else q.searchParams.set('sat', String(id));
    window.history.replaceState(window.history.state, '', q);
  }, []);
  const userPick = useCallback((i: number) => { choose(i, { follow: true }); if (c) writeUrl(i < 0 ? null : c.id[i]); }, [c, choose, writeUrl]);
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
            for (const m of list) {
              const d = marks.current.get(m.id); if (!d) continue;
              d.style.opacity = m.visible ? '1' : '0';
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
  useEffect(() => { scene.current?.setCategories(on); }, [on, c, glReady]);
  useEffect(() => { scene.current?.setMask(c && cloud ? cloudMask(c, cloud) : null); }, [cloud, c, glReady]);
  useEffect(() => { scene.current?.setPinned(names ? pinned : []); }, [names, pinned, glReady]);
  useEffect(() => { scene.current?.setSite(site); }, [site, glReady]);
  useEffect(() => { if (wide) scene.current?.setInsets(legend ? 300 : 0, rec ? 350 : 0, 0, 96); else scene.current?.setInsets(0, 0, 64, 0); }, [wide, legend, rec, glReady]);
  useEffect(() => {
    if (!scene.current || !c) return;
    scene.current.select(sel, rec, sel >= 0);
  }, [sel, rec, c, glReady]);
  useEffect(() => { scene.current?.setFollow(follow && sel >= 0); }, [follow, sel, glReady]);

  /* first selection: from the address, otherwise the ISS */
  useEffect(() => {
    if (!ix) return;
    const id = Number(new URLSearchParams(window.location.search).get('sat'));
    const i = ix.byId.get(id);
    if (i !== undefined && id) choose(i, { follow: true });
    else { const iss = ix.byId.get(25544); if (iss !== undefined) choose(iss, { follow: true }); }
  }, [ix, choose]);

  // keep the selected object's category visible
  useEffect(() => { if (c && sel >= 0) { const k = c.cat[sel]; setOn((o) => (o[k] ? o : o.map((v, i) => v || i === k))); setCloud((x) => (x && !cloudMask(c, x)[sel] ? '' : x)); } }, [sel, c]);

  edge.current = wide && rec ? 560 : wide ? 240 : 190;

  const passes = useCallback((index: number, where: Site, done: (r: PassResult) => void) => {
    const seq = ++passReq.current.seq;
    passReq.current.done = done;
    worker.current?.postMessage({ type: 'passes', seq, index, from: Date.now(), observer: where } satisfies ToWorker);
  }, []);

  const only = (k: number) => setOn((o) => (o.every((v, i) => v === (i === k)) ? CATS.map(() => true) : CATS.map((_, i) => i === k)));
  const setMark = (id: string) => (el: HTMLElement | null) => { if (el) marks.current.set(id, el); else marks.current.delete(id); };
  const flipLight = () => { const v = !light; setLight(v); try { localStorage.setItem('na-orbit-light', v ? '1' : '0'); } catch { /* private mode */ } };
  const date = (ms: number) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
  const stale = c && info?.source === 'live' && Date.now() - c.generated > 2 * 864e5;
  const shown = c ? (cloud ? clouds.find((x) => x.key === cloud)?.n ?? 0 : counts.reduce((s, n, i) => s + (on[i] ? n : 0), 0)) : 0;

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
                  <i /><span>{c && sel >= 0 ? (PIN_NAME[c.id[sel]] ?? c.name[sel]) : ''}</span>
                </div>
                {c && names && pinned.map((i) => i !== sel && (
                  <div key={i} ref={setMark(`p${i}`)} className="orb__mark" style={{ ['--c' as string]: CAT_COLOR[CATS[c.cat[i]]], opacity: 0 }}><span>{PIN_NAME[c.id[i]]}</span></div>
                ))}
                {site && <div ref={setMark('site')} className="orb__mark orb__mark--site" style={{ opacity: 0 }}><i /></div>}
                <div ref={tip} className="orb__tip" hidden />
              </div>
              {!c && !fail && gl !== 'none' && <div className="orb__load" role="status"><i /><span>{t.loading}</span></div>}
              {fail && <div className="orb__msg" role="alert"><p>{t.err.data}</p><button type="button" className="orb__btn" onClick={() => setAttempt((a) => a + 1)}>{t.err.retry}</button></div>}
              {gl !== 'ok' && !fail && <div className="orb__msg" role="alert"><p>{gl === 'none' ? t.err.webgl : t.err.lost}</p></div>}
            </div>

            <OrbitSearch t={t} nf={nf} ix={ix} onPick={userPick} />

            <div className="orb__tools" role="group">
              <Tool label={t.tools.in} onClick={() => scene.current?.zoom(0.75)} d="M12 5v14M5 12h14" />
              <Tool label={t.tools.out} onClick={() => scene.current?.zoom(1.33)} d="M5 12h14" />
              <Tool label={t.tools.all} onClick={() => { setFollow(false); scene.current?.overview(); }} d="M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M4 12h16M12 4c5 5 5 11 0 16M12 4c-5 5-5 11 0 16" />
              <Tool label={t.tools.names} pressed={names} onClick={() => setNames((v) => !v)} d="M4 5h9l7 7-8 8-8-8zM8.5 9.5h.01" />
              <Tool label={t.tools.light} pressed={!!light} onClick={flipLight} d="M13 3 5 14h6l-1 7 8-11h-6z" />
              {full.can && <Tool label={t.tools.full} pressed={full.on} onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void frame.current?.requestFullscreen(); }} d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
            </div>

            <OrbitTime t={t} lang={lang} clock={clock.current} />

            {c && rec && <OrbitPanel key={sel} t={t} lang={lang} nf={nf} c={c} index={sel} rec={rec} clock={clock.current} follow={follow} onFollow={setFollow} onClose={() => userPick(-1)} />}

            <div className={`orb__legend${legend ? '' : ' is-off'}`}>
              <button type="button" className="orb__lhead" aria-expanded={legend} aria-label={legend ? t.legend.hide : t.legend.show} onClick={() => setLegend((v) => !v)}>
                <b>{t.legend.title}</b><span>{c ? nf.format(shown) : ''}</span><i aria-hidden="true" />
              </button>
              {legend && (
                <div className="orb__lbody">
                  <div className="orb__lall">
                    <button type="button" onClick={() => { setCloud(''); setOn(CATS.map(() => true)); }}>{t.legend.all}</button>
                    <button type="button" onClick={() => { setCloud(''); setOn(CATS.map(() => false)); }}>{t.legend.none}</button>
                  </div>
                  <ul>
                    {CATS.map((k, i) => (
                      <li key={k}>
                        <button type="button" role="switch" aria-checked={on[i]} className="orb__sw" style={{ ['--c' as string]: CAT_COLOR[k] } as CSSProperties}
                                onClick={() => { setCloud(''); setOn((o) => o.map((v, j) => (j === i ? !v : v))); }}>
                          <i aria-hidden="true" /><span>{t.cats[k]}</span><em>{nf.format(counts[i])}</em>
                        </button>
                        <button type="button" className="orb__only" title={t.legend.only} aria-label={`${t.legend.only}: ${t.cats[k]}`} onClick={() => { setCloud(''); only(i); }}>
                          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /></svg>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {clouds.length > 0 && (
                    <div className="orb__clouds">
                      <b>{t.legend.clouds}</b><small>{t.legend.cloudsHint}</small>
                      {clouds.filter((k) => k.n > 0).map((k) => (
                        <button type="button" key={k.key} aria-pressed={cloud === k.key} onClick={() => { const next = cloud === k.key ? '' : k.key; setCloud(next); setOn(CATS.map(() => true)); if (next) { setFollow(false); scene.current?.overview(); } }}>
                          <span>{t.clouds[k.key]}</span><em>{nf.format(k.n)}</em>
                        </button>
                      ))}
                      {cloud && <button type="button" className="orb__back" onClick={() => setCloud('')}>{t.legend.back}</button>}
                    </div>
                  )}
                  <small className="orb__lnote">{t.legend.shadow}</small>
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

function Tool({ label, d, onClick, pressed }: { label: string; d: string; onClick: () => void; pressed?: boolean }) {
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={pressed} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
    </button>
  );
}
