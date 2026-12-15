'use client';
import { useEffect, useRef, useState } from 'react';
import PluginIcon from './PluginIcon';
import type { Plugin } from '@/lib/plugins';
import type { Lang } from '@/lib/site';
import { reducedMotion, useInView } from './useInView';

type Slug = 'background' | 'hotpixels' | 'cockpit' | 'clodeai';
const ORDER: Slug[] = ['background', 'hotpixels', 'cockpit', 'clodeai'];
const STEP_MS = 6000;
const PAUSE = { en: 'Pause', pl: 'Pauza', de: 'Pause' } as const;
const PLAY = { en: 'Play', pl: 'Odtwórz', de: 'Abspielen' } as const;
// illustrative hot pixel spots (fractions of the image)
const HOT = [[0.22, 0.18], [0.71, 0.3], [0.38, 0.74], [0.86, 0.66]];

/**
 * Stylised Siril window that plays what each plugin does on the author's M42 stack.
 * Auto-advances while visible; the tabs below pick a step (and stop the autoplay).
 */
export default function SirilDemo({ plugins, before, after, t, lang }: {
  plugins: Plugin[]; before: string; after: string; lang: Lang;
  t: { file: string; note: string; steps: Record<Slug, { log: string; extra?: string }> };
}) {
  const [ref, seen] = useInView<HTMLDivElement>(0.3);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState(0);      // sub-step inside a plugin's scene (0..2)
  const [auto, setAuto] = useState(true);
  const [run, setRun] = useState(0);          // bump to restart the scene
  const still = useRef(false);

  useEffect(() => { still.current = reducedMotion(); }, []);

  // scene timeline
  useEffect(() => {
    if (!seen) return;
    setPhase(still.current ? 2 : 0);
    if (still.current) return;
    const a = setTimeout(() => setPhase(1), 900);
    const b = setTimeout(() => setPhase(2), 2700);
    const c = auto ? setTimeout(() => setStep((s) => (s + 1) % ORDER.length), STEP_MS) : undefined;
    return () => { clearTimeout(a); clearTimeout(b); if (c) clearTimeout(c); };
  }, [seen, step, auto, run]);

  const slug = ORDER[step];
  const bySlug = Object.fromEntries(plugins.map((p) => [p.slug, p])) as Record<Slug, Plugin>;
  const cur = bySlug[slug];
  const clean = slug !== 'background' || phase >= 1;          // background removed?
  const zoom = slug === 'cockpit' ? (phase === 0 ? { s: 1, x: 0.5, y: 0.5 } : phase === 1 ? { s: 2.4, x: 0.5, y: 0.48 } : { s: 2.4, x: 0.12, y: 0.8 }) : { s: 1, x: 0.5, y: 0.5 };
  const tx = (0.5 - zoom.x) * 100 * zoom.s, ty = (0.5 - zoom.y) * 100 * zoom.s;
  const vw = 1 / zoom.s;

  return (
    <div className="sdemo" ref={ref} style={{ ['--accent' as string]: cur.accent }}>
      <div className="swin" role="img" aria-label={`Siril · ${cur.name}: ${t.steps[slug].log}`}>
        <div className="swin__bar">
          <span className="code__dots"><i /><i /><i /></span>
          <span className="swin__title">Siril 1.4 · {t.file}</span>
          <span className="swin__mode">{slug === 'cockpit' && phase ? '240 %' : 'Fit'} · AutoStretch</span>
        </div>
        <div className="swin__body">
          <div className="swin__tools" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} />)}</div>
          <div className="swin__view">
            <div className="swin__img" style={{ transform: `translate(${tx}%, ${ty}%) scale(${zoom.s})` }}>
              <img src={before} alt="" draggable={false} />
              <img src={after} alt="" draggable={false} className={`swin__after${clean ? ' is-on' : ''}${slug === 'background' && phase === 1 ? ' is-wiping' : ''}`} />
              {slug === 'hotpixels' && HOT.map(([x, y], i) => (
                <span key={i} className={`swin__hp${phase >= 1 ? ' is-found' : ''}${phase >= 2 ? ' is-fixed' : ''}`}
                      style={{ left: `${x * 100}%`, top: `${y * 100}%`, transitionDelay: `${i * 140}ms` }} />
              ))}
            </div>
            {slug === 'background' && phase === 1 && <span className="swin__scan" />}
            {slug === 'cockpit' && (
              <div className={`swin__nav${phase ? ' is-on' : ''}`}>
                <img src={after} alt="" />
                <span style={{ width: `${vw * 100}%`, height: `${vw * 100}%`, left: `${(zoom.x - vw / 2) * 100}%`, top: `${(zoom.y - vw / 2) * 100}%` }} />
              </div>
            )}
            {slug === 'clodeai' && t.steps.clodeai.extra && (
              <div className={`swin__chat${phase >= 1 ? ' is-on' : ''}`}>
                <b>Claude</b>
                {phase >= 2 ? <p>{t.steps.clodeai.extra}</p> : <p className="swin__dots"><i /><i /><i /></p>}
              </div>
            )}
          </div>
        </div>
        <div className="swin__log"><span>&gt;</span> <span key={`${step}-${run}`} className="swin__logline">{t.steps[slug].log}</span></div>
      </div>

      <div className="stabs">
        <div role="tablist" aria-label="Siril demo" style={{ display: 'contents' }}>
        {ORDER.map((s, i) => {
          const p = bySlug[s];
          return (
            <button key={s} role="tab" aria-selected={i === step} className={`stab${i === step ? ' is-on' : ''}`} style={{ ['--accent' as string]: p.accent }}
                    onClick={() => { setStep(i); setAuto(false); setRun((r) => r + 1); }}>
              <span className="stab__icon"><PluginIcon kind={p.icon} /></span>
              <span className="stab__txt"><b>{p.name}</b><small>{p.tagline[lang]}</small></span>
              {i === step && auto && seen && <i key={`${step}-${run}`} className="stab__bar" style={{ animationDuration: `${STEP_MS}ms` }} />}
            </button>
          );
        })}
        </div>
        <button type="button" className={`stabs__play${auto ? ' is-on' : ''}`} onClick={() => { setAuto((v) => !v); setRun((r) => r + 1); }}
                aria-label={auto ? PAUSE[lang] : PLAY[lang]} title={auto ? PAUSE[lang] : PLAY[lang]}>
          {auto ? <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3" width="3" height="10" rx="1" /><rect x="9" y="3" width="3" height="10" rx="1" /></svg>
                : <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5z" /></svg>}
        </button>
      </div>
      <p className="sdemo__note muted">{t.note}</p>
    </div>
  );
}
