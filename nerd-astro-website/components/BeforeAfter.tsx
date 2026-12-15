'use client';
import { useEffect, useRef, useState } from 'react';
import { reducedMotion, useInView } from './useInView';

/** Before/after comparison: drag (mouse, touch) or use the arrow keys on the handle. */
export default function BeforeAfter({ before, after, labels, alt }: {
  before: string; after: string; labels: [string, string]; alt: string;
}) {
  const [pos, setPos] = useState(50);
  const [box, seen] = useInView<HTMLDivElement>(0.5);
  const touched = useRef(false);
  // first time in view: sweep the handle once to show that it moves
  useEffect(() => {
    if (!seen || reducedMotion()) return;
    const keys = [50, 18, 82, 50], dur = 2600, t0 = performance.now();
    let raf = 0;
    const ease = (x: number) => (x < .5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
    const step = (t: number) => {
      if (touched.current) return;
      const k = Math.min(1, (t - t0) / dur) * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(k));
      setPos(keys[i] + (keys[i + 1] - keys[i]) * ease(k - i));
      if (k < keys.length - 1) raf = requestAnimationFrame(step);
    };
    const id = setTimeout(() => { raf = requestAnimationFrame(step); }, 500);
    return () => { clearTimeout(id); cancelAnimationFrame(raf); };
  }, [seen]);
  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setPos(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  };
  return (
    <div className="ba" ref={box}
         onPointerDown={(e) => { touched.current = true; try { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* Safari can refuse */ } move(e.clientX); }}
         onPointerMove={(e) => { if (e.buttons) move(e.clientX); }}>
      <img src={after} alt={alt} draggable={false} loading="lazy" />
      <div className="ba__before" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={before} alt="" draggable={false} loading="lazy" />
      </div>
      <span className="ba__tag ba__tag--l">{labels[0]}</span>
      <span className="ba__tag ba__tag--r">{labels[1]}</span>
      <div className="ba__handle" style={{ left: `${pos}%` }} role="slider" tabIndex={0}
           aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos)} aria-label={`${labels[0]} / ${labels[1]}`}
           onKeyDown={(e) => { touched.current = true;
             if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 5));
             if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + 5));
           }}>
        <span aria-hidden="true">‹ ›</span>
      </div>
    </div>
  );
}
