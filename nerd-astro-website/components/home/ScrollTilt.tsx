'use client';
import { useEffect, useRef, type ReactNode } from 'react';

/** The hero window starts tilted back and straightens as you scroll (sets --k 0..1 on the wrapper). */
export default function ScrollTilt({ children, className = '' }: { children: ReactNode; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { node.style.setProperty('--k', '1'); return; }
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = node.getBoundingClientRect(), vh = window.innerHeight;
        node.style.setProperty('--k', String(Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.75)))));
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);
  return <div ref={el} className={className}>{children}</div>;
}
