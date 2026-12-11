'use client';
import { useEffect, useState } from 'react';
import { reducedMotion, useInView } from './useInView';

/** Animated bar + number: background gradient dropping from `from` % to `to` % when it scrolls into view. */
export default function GradientMeter({ from, to, label, lang }: { from: number; to: number; label: string; lang: string }) {
  const [ref, seen] = useInView<HTMLDivElement>(0.6);
  const [v, setV] = useState(from);
  useEffect(() => {
    if (!seen) return;
    if (reducedMotion()) { setV(to); return; }
    const t0 = performance.now() + 400, dur = 1800;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.max(0, Math.min(1, (t - t0) / dur));
      setV(from + (to - from) * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [seen, from, to]);
  const fmt = (x: number) => x.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <div className="meter" ref={ref}>
      <div className="meter__top"><span>{label}</span><strong aria-live="off">{fmt(v)} %</strong></div>
      <div className="meter__track"><div className="meter__bar" style={{ width: `${(v / from) * 100}%` }} /></div>
      <div className="meter__scale"><span>{fmt(from)} %</span><span>{fmt(to)} %</span></div>
    </div>
  );
}
