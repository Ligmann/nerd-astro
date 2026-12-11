'use client';
import { useEffect, useMemo, useState } from 'react';
import Planet from './Planet';
import { reducedMotion, useInView } from './useInView';

/**
 * Illustration of the planets plugin: a jittery, blurred video frame, the stack of the best frames,
 * then the wavelets. The bars are frame grades; the highlighted ones are kept.
 */
export default function PlanetDemo({ labels }: { labels: { frame: string; stack: string; sharp: string; keep: string; note: string } }) {
  const [ref, seen] = useInView<HTMLDivElement>(0.3);
  const [stage, setStage] = useState(0);
  const [auto, setAuto] = useState(true);
  const [keep, setKeep] = useState(25);
  const [tick, setTick] = useState(0);

  const grades = useMemo(() => Array.from({ length: 48 }, (_, i) => 0.25 + 0.75 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1)), []);
  const sorted = useMemo(() => [...grades].sort((a, b) => b - a), [grades]);
  const cut = sorted[Math.max(0, Math.round((grades.length * keep) / 100) - 1)];

  useEffect(() => {
    if (!seen) return;
    if (reducedMotion()) { setStage(2); return; }
    const a = auto ? setInterval(() => setStage((s) => (s + 1) % 3), 3200) : undefined;
    const b = setInterval(() => setTick((t) => t + 1), 140);
    return () => { if (a) clearInterval(a); clearInterval(b); };
  }, [seen, auto]);

  // seeing: a random offset and blur on every "video frame"
  const r = Math.sin(tick * 78.233) * 43758.5453 % 1;
  const jit = stage === 0 ? { transform: `translate(${(r * 10).toFixed(1)}px, ${((r * 7.3 % 1) * 8 - 4).toFixed(1)}px)` } : undefined;
  const blur = stage === 0 ? 2.2 + Math.abs(r) * 2.2 : stage === 1 ? 1.1 : 0.35;
  const names = [labels.frame, labels.stack, labels.sharp];

  return (
    <div className="pdemo" ref={ref}>
      <div className="pdemo__view">
        <Planet blur={blur} sharp={stage === 2} style={jit} />
        <span className="pdemo__tag">{names[stage]}</span>
        {stage === 0 && <span className="pdemo__rec">● REC · SER</span>}
      </div>
      <div className="pdemo__bars" aria-hidden="true">
        {grades.map((g, i) => <i key={i} className={g >= cut ? 'is-kept' : undefined} style={{ height: `${g * 100}%` }} />)}
      </div>
      <label className="pdemo__keep">
        <span>{labels.keep}</span>
        <input type="range" min={5} max={60} step={5} value={keep} onChange={(e) => setKeep(Number(e.target.value))} />
        <b>{keep} %</b>
      </label>
      <div className="pdemo__tabs" role="tablist">
        {names.map((n, i) => (
          <button key={n} role="tab" aria-selected={stage === i} className={stage === i ? 'is-on' : undefined}
                  onClick={() => { setStage(i); setAuto(false); }}>{i + 1}. {n}</button>
        ))}
      </div>
      <p className="pdemo__note muted">{labels.note}</p>
    </div>
  );
}
