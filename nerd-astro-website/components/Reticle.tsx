'use client';
import { useEffect, useRef } from 'react';

/** Cursor companion: a small telescope reticle that trails the pointer and opens up over links and buttons. Fine pointers only. */
export default function Reticle() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let x = -100, y = -100, tx = -100, ty = -100, raf = 0;
    const loop = () => {
      x += (tx - x) * 0.22; y += (ty - y) * 0.22;
      el.style.transform = `translate(${x}px, ${y}px)`;
      raf = requestAnimationFrame(loop);
    };
    const move = (e: PointerEvent) => {
      tx = e.clientX; ty = e.clientY;
      el.classList.add('is-live');
      const hot = (e.target as Element | null)?.closest?.('a, button, label, input, select, textarea, [role="tab"], .ba, .leaflet-container');
      el.classList.toggle('is-hot', !!hot);
    };
    const out = () => el.classList.remove('is-live');
    const down = () => el.classList.add('is-down');
    const up = () => el.classList.remove('is-down');
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', out);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move); document.removeEventListener('pointerleave', out);
      window.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up);
    };
  }, []);
  return <div className="reticle" ref={ref} aria-hidden="true"><i /></div>;
}
