'use client';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { SkyEngine, type Snapshot, type Target } from '@/lib/sky/engine';
import { loadSmall } from '@/lib/sky/data';
import { day, deg, num, time } from '@/lib/sky/fmt';
import { whereOf } from '@/lib/sky/info';
import { SHOWERS, isActive, showerName } from '@/lib/sky/meteors';
import { Catalog, storeKey } from '@/lib/sky/objects';
import { Sats } from '@/lib/sky/sats';
import { fieldsOf, useSaved } from '@/lib/sky/store';
import { SKY } from '@/lib/sky/text';
import { usePlace } from '@/lib/sky/use-place';
import { lonlat, sph } from '@/lib/sky/vec';
import type { Lang } from '@/lib/site';
import Info from './Info';
import { KitPanel, LayersPanel, ListsPanel, Up } from './Panels';
import Search from './Search';
import TimeBar from './TimeBar';
import { Btn, Icon } from './ui';
import { useCamera, camSave, camSaved } from './use-camera';
import { useCompass } from './use-compass';

type Panel = 'find' | 'up' | 'layers' | 'kit' | 'lists';
const NONE: Snapshot = { ms: 0, rate: 1, live: true, fov: 75, az: 180, alt: 25, lim: 6, follow: false, compass: false, sunAlt: 0, pending: 0, fl: 0 };
const noSub = () => () => {}, noSnap = () => NONE;

/** The sky map. The picture itself is drawn by SkyEngine; React draws only what lies around it. */
export default function SkyApp({ lang }: { lang: Lang }) {
  const t = SKY[lang], place = usePlace(lang), saved = useSaved(), root = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), gl = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null), eng = useRef<SkyEngine | null>(null), vid = useRef<HTMLVideoElement>(null), fullBefore = useRef(false);
  const [e, setE] = useState<SkyEngine | null>(null), [cat, setCat] = useState<Catalog | null>(null), [sel, setSel] = useState<Target | null>(null), [panel, setPanel] = useState<Panel | null>(null), [bad, setBad] = useState<'' | 'gl' | 'lost' | 'data'>(''), [full, setFull] = useState(false), [toast, setToast] = useState(''), [night, setNight] = useState(false), [sats] = useState(() => new Sats()), [try_, setTry] = useState(0), [touch, setTouch] = useState(false), [tall, setTall] = useState(false);
  const s = useSyncExternalStore(e ? e.subscribe : noSub, e ? e.snapshot : noSnap, noSnap), say = useCallback((m: string) => { setToast(m); }, []);
  useEffect(() => { if (!toast) return; const i = setTimeout(() => setToast(''), 4200); return () => clearTimeout(i); }, [toast]);

  /* ---------- engine */
  const ready = !!place;
  useEffect(() => {
    if (!ready || !gl.current || !over.current || !stage.current) return; let en: SkyEngine;
    try { en = new SkyEngine(gl.current, over.current, place!); } catch (x) { console.warn('SkyNightStar', x); setBad('gl'); return; }
    eng.current = en; en.lang = lang; en.onLost = () => setBad('lost'); if (process.env.NODE_ENV !== 'production' || location.hash.includes('debug')) (window as unknown as { sky: SkyEngine }).sky = en; const st = stage.current, fit = () => { const r = st.getBoundingClientRect(); en.resize(r.width, r.height, Math.min(2, window.devicePixelRatio || 1)); }, ro = new ResizeObserver(fit); ro.observe(st); fit(); document.addEventListener('visibilitychange', en.wake);
    en.setView(place!.lat >= 0 ? 180 : 0, 33, 78); en.sats = sats; setTouch(matchMedia('(pointer: coarse)').matches); setE(en);
    return () => { ro.disconnect(); document.removeEventListener('visibilitychange', en.wake); en.destroy(); eng.current = null; setE(null); };
  }, [ready, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!e) return; let on = true; setBad('');
    void (async () => { try { await e.loadStars(); const c = await Catalog.open((i) => e.starTarget(i)); if (!on) return; e.setCore(c.core); e.addDso(c.dso); c.onMore = (d) => { if (on) e.addDso(d); }; setCat(c); const m = await loadSmall(); if (!on) return; c.addSmall(m.list, m.date); e.small = m.list; e.draw(); } catch { if (on) setBad('data'); } })();
    return () => { on = false; };
  }, [e, try_]);
  useEffect(() => { if (e && place) e.setPlace(place); }, [e, place]);
  useEffect(() => { if (!e) return; e.layers = { ...saved.layers }; e.bortle = saved.bortle; if (e.eq !== saved.eq) e.setEq(saved.eq); e.setLand(saved.land); e.fields = fieldsOf(saved.kit, { bino: t.kit.bino, finder: t.kit.finder }); e.draw(); }, [e, saved.layers, saved.bortle, saved.eq, saved.land, saved.kit, t]);
  useEffect(() => { if (e && saved.layers.sats) sats.small().then(() => { e.draw(); return sats.all(); }).then(() => e.draw(), () => say(t.offline)); }, [e, saved.layers.sats, sats, say, t]);
  const dayNo = Math.floor(s.ms / 864e5);
  useEffect(() => { if (e) { e.radiants = SHOWERS.map((m) => ({ code: m.code, name: showerName(m.code, lang), dir: sph(m.ra, m.de), active: isActive(m, dayNo * 864e5) })); e.draw(); } }, [e, dayNo, lang]);
  useEffect(() => { if (e && cat && s.lim > 9.5) void cat.more(); }, [e, cat, s.lim > 9.5]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const d = document.documentElement, f = () => setNight(d.dataset.night === '1'); f(); const m = new MutationObserver(f); m.observe(d, { attributes: true, attributeFilter: ['data-night'] }); return () => m.disconnect(); }, []);
  useEffect(() => { if (e) { e.night = night; e.draw(); } }, [e, night]);
  const flipNight = () => { const d = document.documentElement, v = !night; if (v) d.dataset.night = '1'; else delete d.dataset.night; try { localStorage.setItem('na-night', v ? '1' : '0'); } catch { /* private mode */ } };

  /* ---------- selecting */
  const choose = useCallback((x: Target | null, go = false) => { const en = eng.current; if (!en) return; setSel(x); if (!x) { en.select(null); return; } if (x.kind === 'sat' && !sats.has(x.id)) void sats.small().then(() => { en.draw(); setSel({ ...x }); if (go) en.goTo(x); }, () => say(t.offline)); if (go) { const wide = x.kind === 'con' ? 60 : x.kind === 'meteor' ? 80 : Math.min(en.fov, 60); en.goTo(x, wide); } else en.select(x); }, [sats, say, t]);
  const pick = (x: Target) => { setPanel(null); choose(x, true); };
  const byKey = useCallback(async (k: string, go = true) => { const x = await cat?.byKey(k); if (x) choose(x, go); return x; }, [cat, choose]);
  useEffect(() => {                                                  // address: #o=M31&t=…&f=…  It stays in the browser: the part after # is not sent to the server
    if (!e || !cat) return; const read = () => { const h = new URLSearchParams(location.hash.slice(1)), o = h.get('o'), tt = Number(h.get('t')), f = Number(h.get('f')), c = h.get('c')?.split(',').map(Number); if (h.get('t') && Number.isFinite(tt)) e.setTime(tt, 1); if (o) void byKey(o).then((x) => { if (x && f > 0) e.goTo(x, f); }); else if (c?.length === 2 && c.every(Number.isFinite)) e.goTo({ kind: 'point', dir: sph(c[0], c[1]) }, f > 0 ? f : undefined); };
    read(); window.addEventListener('hashchange', read); return () => window.removeEventListener('hashchange', read);
  }, [e, cat, byKey]);
  const share = async () => {
    if (!e) return; const h = new URLSearchParams(); if (sel && sel.kind !== 'point') h.set('o', storeKey(sel)); else { const r = stage.current!.getBoundingClientRect(), c = lonlat(e.under(r.width / 2, r.height / 2)); h.set('c', c.map((x) => x.toFixed(3)).join()); } h.set('t', String(Math.round(e.ms / 6e4) * 6e4)); h.set('f', String(+s.fov.toPrecision(3)));
    const url = `${location.origin}${location.pathname}#${h}`; try { if (touch && navigator.share) { await navigator.share({ url, title: 'SkyNightStar' }); return; } await navigator.clipboard.writeText(url); say(t.shared); } catch (x) { if ((x as Error).name !== 'AbortError') prompt(t.shareFail, url); }
  };
  /* ---------- camera view: the map over the picture of the rear camera */
  // camera refused or missing: leave the full window and the compass as they were before the tap
  const camFail = useRef<() => void>(() => {});
  const cam = useCamera(vid, useCallback((er) => { say(t.cam.err[er]); camFail.current(); }, [say, t])), camRef = useRef(cam); camRef.current = cam;
  const camOff = useCallback(() => { const c = camRef.current, en = eng.current; if (!c.on) return; if (en?.cam) camSave(en.cam.fl, en.compassOff); c.stop(); setFull(fullBefore.current); }, []);
  const compass = useCompass(eng, useCallback(() => { say(t.compassNo); camOff(); }, [say, t, camOff]));
  const camStart = () => { const en = eng.current; if (!en) return; const ownCompass = !s.compass; if (ownCompass) { en.compassOff = camSaved().off; void compass.start(); } camFail.current = () => { if (ownCompass) compass.stop(); setFull(fullBefore.current); }; cam.start(); fullBefore.current = full; setFull(true); };   // both permissions inside this one tap (iOS)
  useEffect(() => { if (e) e.setCam(cam.on ? camSaved().fl : null); }, [e, cam.on]);
  useEffect(() => { if (e?.cam && s.fl) camSave(s.fl, e.compassOff); }, [e, s.fl]);
  const fit = () => { const v = vid.current; if (v && v.videoWidth) eng.current?.camVideo(v.videoWidth, v.videoHeight); };
  useEffect(() => { document.documentElement.classList.toggle('sk-lock', full); return () => document.documentElement.classList.remove('sk-lock'); }, [full]);

  /* ---------- fingers, mouse, keyboard */
  useEffect(() => {
    const el = over.current; if (!e || !el) return; const P = new Map<number, { x: number; y: number }>(); let moved = 0, t0 = 0, lastTap = { t: 0, x: 0, y: 0 }, v = { x: 0, y: 0, t: 0 }, multi = false;
    const at = (q: PointerEvent | WheelEvent) => { const r = el.getBoundingClientRect(); return { x: q.clientX - r.left, y: q.clientY - r.top }; };
    const down = (q: PointerEvent) => { if (q.button > 0) return; const p = at(q); P.set(q.pointerId, p); try { el.setPointerCapture(q.pointerId); } catch { /* Safari can refuse (NotFoundError): the drag must go on without capture */ } e.stop(); if (P.size === 1) { moved = 0; multi = false; t0 = q.timeStamp; v = { x: 0, y: 0, t: q.timeStamp }; } else multi = true; };
    const move = (q: PointerEvent) => {
      const a = P.get(q.pointerId); if (!a) return; const b = at(q), d = Math.hypot(b.x - a.x, b.y - a.y);
      if (P.size === 1) { moved += d; if (moved > (q.pointerType === 'touch' ? 8 : 4)) { e.drag(a.x, a.y, b.x, b.y); const dt = Math.max(1, q.timeStamp - v.t); v = { x: v.x * 0.6 + (b.x - a.x) / dt * 0.4, y: v.y * 0.6 + (b.y - a.y) / dt * 0.4, t: q.timeStamp }; P.set(q.pointerId, b); } return; }
      if (P.size === 2) { const o = [...P.entries()].find(([i]) => i !== q.pointerId)![1], d0 = Math.hypot(a.x - o.x, a.y - o.y), d1 = Math.hypot(b.x - o.x, b.y - o.y), m0 = { x: (a.x + o.x) / 2, y: (a.y + o.y) / 2 }, m1 = { x: (b.x + o.x) / 2, y: (b.y + o.y) / 2 }; if (d0 > 12 && d1 > 12) e.zoom(d0 / d1, m1.x, m1.y); if (!e.follow) e.drag(m0.x, m0.y, m1.x, m1.y); }
      P.set(q.pointerId, b);
    };
    const up = (q: PointerEvent) => {
      const a = P.get(q.pointerId); if (!a) return; P.delete(q.pointerId); if (P.size || multi) return;
      if (moved <= (q.pointerType === 'touch' ? 8 : 4)) { if (q.timeStamp - t0 > 700) return; const two = q.timeStamp - lastTap.t < 320 && Math.hypot(a.x - lastTap.x, a.y - lastTap.y) < 28; lastTap = { t: two ? 0 : q.timeStamp, ...a }; if (two) { if (!e.cam) e.zoom(0.5, a.x, a.y); return; } const x = e.pick(a.x, a.y, q.pointerType === 'touch'); choose(x); setPanel(null); }
      else if (q.timeStamp - v.t < 60) e.fling(v.x, v.y);
    };
    const cancel = (q: PointerEvent) => { P.delete(q.pointerId); }, wheel = (q: WheelEvent) => { q.preventDefault(); const p = at(q), k = q.deltaMode === 1 ? 16 : 1; e.zoom(Math.exp(Math.max(-60, Math.min(60, q.deltaY * k)) * (q.ctrlKey ? 0.012 : 0.0022)), p.x, p.y); };
    // iOS Safari: besides touch-action, the page must not scroll or zoom under the map, or it takes the gesture away (pointercancel)
    const block = (q: Event) => { if (q.cancelable) q.preventDefault(); }, T = ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'gestureend'];
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', cancel); el.addEventListener('wheel', wheel, { passive: false }); T.forEach((n) => el.addEventListener(n, block, { passive: false }));
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', cancel); el.removeEventListener('wheel', wheel); T.forEach((n) => el.removeEventListener(n, block)); };
  }, [e, choose]);
  useEffect(() => {
    if (!e) return; const on = (q: KeyboardEvent) => {
      const el = q.target as HTMLElement, typing = el.closest?.('input, textarea, select, dialog, [contenteditable]'); if (q.key === 'Escape') { if (typing && el.closest('dialog')) return; if (panel) setPanel(null); else if (sel) choose(null); else if (full) setFull(false); return; }
      if (typing || q.metaKey || q.ctrlKey || q.altKey) return; const inMap = root.current?.contains(el) || el === document.body, r = stage.current!.getBoundingClientRect(); if (!inMap) return; const onCanvas = el === over.current, W = r.width / 2, H = r.height / 2, st = Math.min(W, H) * (q.shiftKey ? 0.6 : 0.2), go = (dx: number, dy: number) => { q.preventDefault(); e.drag(W, H, W + dx, H + dy); };
      switch (q.key) { case 'ArrowLeft': if (onCanvas) go(st, 0); break; case 'ArrowRight': if (onCanvas) go(-st, 0); break; case 'ArrowUp': if (onCanvas) go(0, st); break; case 'ArrowDown': if (onCanvas) go(0, -st); break; case '+': case '=': e.zoom(0.8); break; case '-': e.zoom(1.25); break; case '/': q.preventDefault(); setPanel('find'); break; case 'Enter': if (onCanvas) choose(e.pick(W, H, true)); break;
        case 'c': case 'C': if (sel) { if (e.follow) e.unfollow(); else e.goTo(sel); } break; case ' ': if (onCanvas) { q.preventDefault(); e.setRate(!e.live && e.rate === 0 ? 1 : 0); } break; case '[': e.setTime(e.ms - 36e5, e.live ? 1 : e.rate); break; case ']': e.setTime(e.ms + 36e5, e.live ? 1 : e.rate); break; case 'n': case 'N': e.now(); break; case 'l': case 'L': setPanel('up'); break; case 'f': case 'F': setFull((x) => !x); break; }
    }; window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
  }, [e, panel, sel, full, choose]);

  const where = useMemo(() => (sel ? whereOf(sel) : null), [sel]), close = () => { setPanel(null); over.current?.focus({ preventScroll: true }); }, bar: [Panel, string, string][] = [['find', 'find', t.bar.find], ['up', 'up', t.bar.up], ['layers', 'layers', t.bar.layers], ['kit', 'kit', t.bar.kit], ['lists', 'lists', t.bar.lists]];
  return (
    <div ref={root} className={`sk${full ? ' sk--full' : ''}${cam.on ? ' sk--cam' : ''}${panel || sel ? ' has-side' : ''}`}>
      <h1 className="sr-only">{t.meta.title}</h1>
      <div ref={stage} className="sk-stage">
        <video ref={vid} className="sk-video" hidden={!cam.on} playsInline muted autoPlay disablePictureInPicture aria-hidden="true" onLoadedMetadata={fit} onResize={fit} />{cam.on && <div className="sk-scrim" aria-hidden="true" />}
        <canvas ref={gl} className="sk-cv" aria-hidden="true" /><canvas ref={over} className="sk-cv sk-cv--top" tabIndex={0} role="application" aria-label={t.mapLabel} />
        {!cat && !bad && <p className="sk-load" role="status"><i />{t.loading}</p>}
        {bad && <div className="sk-msg" role="alert"><p>{bad === 'gl' ? t.noGl : bad === 'lost' ? t.lost : t.offline}</p>{bad === 'lost' && <button type="button" className="sk-do sk-do--main" onClick={() => location.reload()}>{t.reload}</button>}{bad === 'data' && <button type="button" className="sk-do sk-do--main" onClick={() => setTry(try_ + 1)}>{t.retry}</button>}</div>}
        {e && <div className="sk-tools">{touch && <Btn icon="compass" label={s.compass ? t.compassOff : t.compass} on={s.compass} onClick={() => { if (s.compass) { compass.stop(); camOff(); } else void compass.start(); }} />}{touch && <Btn icon="camera" label={cam.on ? t.cam.off : t.cam.on} on={cam.on} onClick={() => (cam.on ? camOff() : camStart())} />}<Btn icon="plus" label={t.zoomIn} onClick={() => e.zoom(0.62)} /><Btn icon="minus" label={t.zoomOut} onClick={() => e.zoom(1.6)} /><Btn icon="full" label={full ? t.unfull : t.full} on={full} onClick={() => setFull(!full)} /><Btn icon="red" label={t.red} on={night} className="sk-btn--red" onClick={flipNight} /><Btn icon="share" label={t.share} onClick={() => void share()} /></div>}
        {e && <p className="sk-fov" aria-hidden="true">{s.fov >= 1 ? deg(s.fov, lang, s.fov < 10 ? 1 : 0) : `${num(s.fov * 60, lang, 1)}′`}{s.compass && <small>{t.compassHint}</small>}</p>}
        {cam.on && s.fl > 0 && <div className="sk-cam"><label><span>{t.cam.fov}: <b>{num(s.fl, lang, 0)}°</b></span><input type="range" min={30} max={110} step={0.5} value={s.fl} onChange={(q) => e?.setCamFl(+q.target.value)} /></label><p>{t.cam.hint}</p><button type="button" className="sk-do" onClick={camOff}>{t.cam.off}</button></div>}
        {toast && <p className="sk-toast" role="status">{toast}</p>}
        <p className="sr-only" aria-live="polite">{s.rate === 0 ? `${day(s.ms, place?.tz ?? 'UTC', lang)}, ${time(s.ms, place?.tz ?? 'UTC', lang)}` : ''}</p>
      </div>
      {e && panel && <aside className={`sk-side sk-side--l${panel === 'find' ? ' sk-side--find' : ''}`}>{panel === 'find' ? <Search e={e} cat={cat} lang={lang} t={t} onPick={pick} onClose={close} /> : panel === 'up' ? cat && <Up e={e} s={s} cat={cat} lang={lang} t={t} onClose={close} onPick={pick} /> : panel === 'layers' ? <LayersPanel e={e} lang={lang} t={t} onClose={close} night={night} onNight={flipNight} /> : panel === 'kit' ? <KitPanel e={e} lang={lang} t={t} onClose={close} /> : <ListsPanel e={e} lang={lang} t={t} onClose={close} say={say} onKey={(k) => { setPanel(null); void byKey(k); }} />}</aside>}
      {e && sel && <aside className={`sk-side sk-side--r${panel ? ' is-under' : ''}${tall ? ' is-tall' : ''}`}><button type="button" className="sk-grip" aria-expanded={tall} aria-label={tall ? t.info.less : t.info.more} onClick={() => setTall(!tall)} /><Info e={e} s={s} sel={sel} cat={cat} sats={sats} lang={lang} t={t} onClose={() => choose(null)} say={say} /></aside>}
      <div className="sk-foot">{e && s.ms > 0 && <TimeBar e={e} s={s} where={where} lang={lang} t={t} />}
        <div className="sk-bar" role="toolbar" aria-label={t.tools}>{bar.map(([k, ic, l]) => <button key={k} type="button" aria-expanded={panel === k} disabled={!e || (!cat && k !== 'layers' && k !== 'kit')} onClick={() => setPanel(panel === k ? null : k)}><Icon n={ic} /><span>{l}</span></button>)}</div></div>
    </div>
  );
}
