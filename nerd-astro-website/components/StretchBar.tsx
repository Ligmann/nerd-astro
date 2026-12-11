'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Plugin } from '@/lib/plugins';
import type { Lang } from '@/lib/site';

// Midtones transfer function, the same curve Siril's autostretch uses.
const mtf = (x: number, m: number) => (x <= 0 ? 0 : x >= 1 ? 1 : ((m - 1) * x) / ((2 * m - 1) * x - m));
const N = 160;

/**
 * "Histogram stretch" bar: a raw, nearly black frame that stretches as the page scrolls.
 * The plugin names surface from the dark and the RGB histogram below slides to the right.
 */
export default function StretchBar({ img, plugins, lang, labels }: {
  img: string; plugins: Plugin[]; lang: Lang; labels: { raw: string; done: string; hint: string };
}) {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setK(1); return; }
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect(), vh = window.innerHeight;
        // 0 when the bar enters at the bottom, 1 when it reaches ~35 % from the top
        setK(Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.65 + r.height * 0.2))));
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);

  const ease = 1 - (1 - k) ** 2;
  const m = 0.5 - 0.47 * ease;                // midtones balance 0.50 (linear) → 0.03 (stretched)

  // raw histogram: narrow sky peak near black + faint tail (nebula, stars), one curve per channel
  const curves = useMemo(() => {
    const ch = [{ mu: 0.030, s: 0.010, c: '#ff6b6b' }, { mu: 0.036, s: 0.011, c: '#5fe39a' }, { mu: 0.028, s: 0.012, c: '#6ea8ff' }];
    return ch.map(({ mu, s, c }) => ({
      c,
      pts: Array.from({ length: N }, (_, i) => {
        const x = (i / (N - 1)) ** 2;           // finer sampling near black
        const w = Math.exp(-((x - mu) ** 2) / (2 * s * s)) + 0.06 * Math.exp(-x * 9);
        return { x, w };
      }),
    }));
  }, []);
  const path = (pts: { x: number; w: number }[]) => {
    const max = Math.max(...pts.map((p) => p.w));
    return 'M0,100 ' + pts.map((p) => `L${(mtf(p.x, m) * 1000).toFixed(1)},${(100 - (p.w / max) * 88).toFixed(1)}`).join(' ') + ' L1000,100 Z';
  };

  return (
    <section className="sbar-sec" aria-label={labels.hint}>
      <div className="wrap">
        <div className="sbar" ref={box}>
          <div className="sbar__top">
            <span className="sbar__dots" aria-hidden="true"><i /><i /><i /></span>
            <span className="sbar__tag">{ease > 0.98 ? labels.done : labels.raw}</span>
            <span className="sbar__mtf">STF · m = {m.toFixed(3)}</span>
          </div>
          <div className="sbar__view">
            <div className="sbar__img" style={{ backgroundImage: `url(${img})`, filter: `brightness(${0.14 + 0.86 * ease}) contrast(${1.5 - 0.4 * ease}) saturate(${0.3 + 0.9 * ease})` }} />
            <ul className="sbar__names">
              {plugins.map((p, i) => {
                const v = Math.max(0, Math.min(1, ease * 1.6 - i * 0.18));
                return (
                  <li key={p.slug} style={{ opacity: 0.15 + 0.85 * v, transform: `translateY(${(1 - v) * 10}px)`, ['--accent' as string]: p.accent }}>
                    <Link href={`/${lang}/plugins/${p.slug}/`}>{p.name}</Link>
                  </li>
                );
              })}
            </ul>
          </div>
          <svg className="sbar__hist" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            {[0.25, 0.5, 0.75].map((g) => <line key={g} x1={g * 1000} x2={g * 1000} y1="0" y2="100" />)}
            {curves.map((cv) => <path key={cv.c} d={path(cv.pts)} style={{ fill: cv.c, stroke: cv.c }} />)}
          </svg>
        </div>
      </div>
    </section>
  );
}
