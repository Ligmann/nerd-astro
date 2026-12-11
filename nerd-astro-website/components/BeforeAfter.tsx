'use client';
import { useRef, useState } from 'react';

/** Before/after comparison: drag (mouse, touch) or use the arrow keys on the handle. */
export default function BeforeAfter({ before, after, labels, alt }: {
  before: string; after: string; labels: [string, string]; alt: string;
}) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r) setPos(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  };
  return (
    <div className="ba" ref={box}
         onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); move(e.clientX); }}
         onPointerMove={(e) => { if (e.buttons) move(e.clientX); }}>
      <img src={after} alt={alt} draggable={false} loading="lazy" />
      <div className="ba__before" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={before} alt="" draggable={false} loading="lazy" />
      </div>
      <span className="ba__tag ba__tag--l">{labels[0]}</span>
      <span className="ba__tag ba__tag--r">{labels[1]}</span>
      <div className="ba__handle" style={{ left: `${pos}%` }} role="slider" tabIndex={0}
           aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos)} aria-label={`${labels[0]} / ${labels[1]}`}
           onKeyDown={(e) => {
             if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 5));
             if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + 5));
           }}>
        <span aria-hidden="true">‹ ›</span>
      </div>
    </div>
  );
}
