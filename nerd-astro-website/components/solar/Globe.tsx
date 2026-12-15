'use client';
// A planet up close: the 3D globe (lib/solar/globe.ts, loaded on opening) with the facts and the source of the picture.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { u, type Lang } from '@/lib/site';
import { FACTS, FACT_LINK, RING_TEXTURE, TEXTURES, globeText, picOf, type GlobeBody } from '@/lib/solar/globe-text';
import { name } from '@/lib/solar/names';
import { LOCALE } from '@/lib/trajectory/format';
import type { GlobeView } from '@/lib/solar/globe';
import PlanetIcon from './PlanetIcon';
import { Cross } from './ui';

const SPEEDS = [['pause', 0], ['real', 1], ['hour', 3600], ['lap', 0]] as const;
type Speed = (typeof SPEEDS)[number][0];

export default function Globe({ lang, k, close }: { lang: Lang; k: GlobeBody; close: () => void }) {
  const x = globeText(lang), f = FACTS[k], pic = picOf(k), canvas = useRef<HTMLCanvasElement>(null), view = useRef<GlobeView | null>(null), shut = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<'load' | 'ok' | 'fail' | 'nogl'>('load'), [speed, setSpeed] = useState<Speed>('lap'), [axis, setAxis] = useState(true);
  const n = (v: number, d = 0) => v.toLocaleString(LOCALE[lang], { minimumFractionDigits: d, maximumFractionDigits: d }), dec = (v: number) => { const s = String(v), i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; };
  const title = x.title(name(lang, k));

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null, html = document.documentElement, was = html.style.overflow; html.style.overflow = 'hidden'; shut.current?.focus();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches; if (still) setSpeed('pause');
    let off = false;
    (async () => {
      const probe = document.createElement('canvas'), pgl = probe.getContext('webgl2') || probe.getContext('webgl'); pgl?.getExtension('WEBGL_lose_context')?.loseContext(); if (!pgl) { setState('nogl'); return; }
      const { GlobeView } = await import('@/lib/solar/globe'); if (off || !canvas.current) return;
      try {
        const g = new GlobeView(canvas.current, { still }); view.current = g; (window as unknown as { __globe?: unknown }).__globe = g; g.speed = still ? 0 : Math.abs(f.spin) * 3600 / 10;
        const big = !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData && Math.min(innerWidth, innerHeight) * Math.min(2, devicePixelRatio || 1) > 800, t = TEXTURES[k];
        await g.show(k, { color: u(big ? t.big : t.small), night: t.night && u(t.night), ring: k === 'saturn' ? u(RING_TEXTURE) : undefined }); if (!off) setState('ok');
      } catch { if (!off) setState('fail'); }
    })();
    const key = (e: KeyboardEvent) => { const g = view.current; if (e.key === 'Escape') { e.preventDefault(); close(); } else if (!g || (e.target as HTMLElement).closest('select, input')) return; else if (e.key === 'ArrowLeft') g.turn(0.15, 0); else if (e.key === 'ArrowRight') g.turn(-0.15, 0); else if (e.key === 'ArrowUp') g.turn(0, -0.12); else if (e.key === 'ArrowDown') g.turn(0, 0.12); else if (e.key === '+' || e.key === '=') g.zoom(1.25); else if (e.key === '-') g.zoom(0.8); else return; e.preventDefault(); };
    addEventListener('keydown', key);
    return () => { off = true; removeEventListener('keydown', key); view.current?.destroy(); view.current = null; html.style.overflow = was; opener?.focus?.(); };
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const g = view.current; if (g) g.speed = speed === 'lap' ? Math.abs(f.spin) * 3600 / 10 : SPEEDS.find((s) => s[0] === speed)![1]; }, [speed, state, f.spin]);
  useEffect(() => { const g = view.current; if (g) g.axis = axis; }, [axis, state]);

  const hours = (h: number) => (Math.abs(h) >= 100 ? `${n(Math.abs(h) / 24, 1)} ${x.d}` : `${n(Math.abs(h), dec(h))} ${x.h}`);
  const rows: [string, string, string?][] = [
    [x.diameter, `${n(f.km)} ${x.km}`], [x.mass, `${n(f.mass, dec(f.mass))} × 10²⁴ kg`], [x.rot, hours(f.rot), f.rot < 0 ? x.back : undefined], [x.day, hours(f.day)],
    [k === 'moon' ? x.orbitMoon : x.year, f.year >= 1000 ? `${n(f.year / 365.25, 1)} ${lang === 'en' ? 'years' : lang === 'pl' ? 'lat' : 'Jahre'}` : `${n(f.year, dec(f.year))} ${x.d}`, f.year >= 1000 ? `${n(f.year)} ${x.d}` : undefined],
    [x.tilt, `${n(f.tilt, dec(f.tilt))}°`], [x.temp, `${f.temp > 0 ? '' : '−'}${n(Math.abs(f.temp))} °C`, ['jupiter', 'saturn', 'uranus', 'neptune'].includes(k) ? x.giant : undefined], [x.moons, n(f.moons)],
  ];
  // on the body: the page around may make its own stacking layer, and the globe has to cover everything but the red light
  return createPortal(
    <div className="so-globe" role="dialog" aria-modal="true" aria-labelledby="so-globe-t">
      <header className="so-globe__head"><PlanetIcon k={k} size={30} /><h2 id="so-globe-t">{title}</h2><button type="button" ref={shut} className="so-globe__x" onClick={close} aria-label={x.close} title={x.close}><Cross /></button></header>
      <div className="so-globe__stage">
        <canvas ref={canvas} aria-label={`${title}. ${x.help}`} role="img" />
        {state === 'load' && <p className="so-globe__msg" role="status"><PlanetIcon k={k} size={56} />{x.loading}</p>}
        {(state === 'fail' || state === 'nogl') && <p className="so-globe__msg" role="alert"><PlanetIcon k={k} size={96} />{state === 'nogl' ? x.noGl : x.failed}</p>}
        <div className="so-globe__zoom tj-tools">
          <button type="button" aria-label={x.zin} title={x.zin} onClick={() => view.current?.zoom(1.35)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
          <button type="button" aria-label={x.zout} title={x.zout} onClick={() => view.current?.zoom(1 / 1.35)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg></button>
          <button type="button" aria-label={x.reset} title={x.reset} onClick={() => view.current?.reset()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg></button>
        </div>
        <p className="so-globe__help">{x.help}</p>
      </div>
      <aside className="so-globe__side">
        <div className="so-globe__ctl">
          <label><span>{x.speed}</span><select value={speed} onChange={(e) => setSpeed(e.target.value as Speed)}>{SPEEDS.map(([s]) => <option key={s} value={s}>{x[s]}</option>)}</select></label>
          <label className="so-check"><input type="checkbox" checked={axis} onChange={(e) => setAxis(e.target.checked)} />{x.axis}</label>
        </div>
        <h3>{x.facts}</h3>
        <dl className="so-globe__facts">{rows.map(([a, b, c]) => <div key={a}><dt>{a}</dt><dd><b>{b}</b>{c && <small>{c}</small>}</dd></div>)}</dl>
        <p className="so-globe__who"><b>{x.missions}:</b> {f.missions.replace(/ and /g, { en: ' and ', pl: ' i ', de: ' und ' }[lang])}</p>
        <p className="so-globe__src"><b>{x.picture}:</b> <a href={pic.url} target="_blank" rel="noopener">{pic.name}</a>, {pic.licenceUrl ? <a href={pic.licenceUrl} target="_blank" rel="noopener">{pic.licence}</a> : pic.licence}. {pic.note[lang]}</p>
        <p className="so-globe__src"><a href={FACT_LINK} target="_blank" rel="noopener">{x.facts2}</a></p>
        <p className="so-globe__src tj-dim">{x.helpKeys}</p>
      </aside>
    </div>, document.body);
}
