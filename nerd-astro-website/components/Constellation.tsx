'use client';
import { useEffect, useRef, useState } from 'react';

const Y = [34, 66, 26, 72, 38, 62, 22, 70, 30, 64];   // star heights in %: even = upper row (label above), odd = lower row (label below)

/**
 * Keyword bar drawn as a constellation: every keyword is a star, the lines between them
 * are drawn as the bar scrolls through the viewport. Stars twinkle; hovering one makes it flare.
 */
export default function Constellation({ items }: { items: string[] }) {
  const box = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const [d, setD] = useState('');
  const [hot, setHot] = useState<number | null>(null);

  // build the polyline through the star centres (re-measured on resize)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const pts = Array.from(el.querySelectorAll<HTMLElement>('.cst__star')).map((s) => {
        const b = s.getBoundingClientRect();
        return `${(b.left + b.width / 2 - r.left).toFixed(1)},${(b.top + b.height / 2 - r.top).toFixed(1)}`;
      });
      setD(pts.length ? `M${pts.join(' L')}` : '');
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items]);

  // draw the lines with scroll progress
  useEffect(() => {
    const el = box.current, p = path.current;
    if (!el || !p || !d) return;
    const len = p.getTotalLength();
    p.style.strokeDasharray = `${len}`;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { p.style.strokeDashoffset = '0'; return; }
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect(), vh = window.innerHeight;
        const k = Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.75)));
        p.style.strokeDashoffset = `${len * (1 - k)}`;
        el.style.setProperty('--lit', String(k));
        // narrower screens: pan the whole constellation sideways while the page scrolls
        const outer = el.parentElement?.clientWidth ?? r.width, extra = el.scrollWidth - outer;
        const pan = Math.max(0, Math.min(1, (vh - r.top) / (vh + r.height)));
        el.style.transform = extra > 0 ? `translateX(${-extra * pan}px)` : '';
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, [d]);

  return (
    <div className="cst" aria-label="Nerd Astro">
      <div className="cst__in" ref={box}>
        <svg className="cst__lines" aria-hidden="true"><path ref={path} d={d} /></svg>
        {items.map((it, i) => (
          <span key={it} className={`cst__item${i % 2 ? ' cst__item--low' : ''}${hot === i ? ' is-hot' : ''}`}
                style={{ top: `${Y[i % Y.length]}%`, left: `${7 + (86 / Math.max(1, items.length - 1)) * i}%`, ['--tw' as string]: `${(i * 0.73) % 3}s` }}
                onPointerEnter={() => setHot(i)} onPointerLeave={() => setHot(null)}>
            <i className="cst__star" />
            <span className="cst__label">{it}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
