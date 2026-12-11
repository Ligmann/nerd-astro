'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Plugin } from '@/lib/plugins';
import { u, type Lang } from '@/lib/site';
import PluginIcon from './PluginIcon';

/**
 * Home: the plugins as an observing log. One row per plugin; on desktop a live preview
 * (the same animated art as on the plugins page) floats next to the cursor while a row is hovered.
 */
export default function PluginLog({ plugins, lang, arts, more, download }: {
  plugins: Plugin[]; lang: Lang; arts: ReactNode[]; more: string; download: string;
}) {
  const [on, setOn] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const prev = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current, p = prev.current;
    if (!el || !p || !window.matchMedia('(pointer: fine)').matches) return;
    let x = 0, y = 0, tx = 0, ty = 0, raf = 0;
    const loop = () => { x += (tx - x) * 0.14; y += (ty - y) * 0.14; p.style.transform = `translate(${x}px, ${y}px)`; raf = requestAnimationFrame(loop); };
    const move = (e: PointerEvent) => { const b = el.getBoundingClientRect(); tx = e.clientX - b.left + 36; ty = e.clientY - b.top - 250; };
    el.addEventListener('pointermove', move);
    raf = requestAnimationFrame(loop);
    return () => { el.removeEventListener('pointermove', move); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className="plog" ref={box} onPointerLeave={() => setOn(-1)}>
      <ol className="plog__list">
        {plugins.map((p, i) => (
          <li key={p.slug} className="plog__row reveal" data-on={on === i ? '' : undefined} style={{ ['--accent' as string]: p.accent, ['--delay' as string]: `${i * 70}ms` }}
              onPointerEnter={() => setOn(i)}>
            <span className="plog__n">{String(i + 1).padStart(2, '0')}</span>
            <span className="plog__icon"><PluginIcon kind={p.icon} /></span>
            <h3 className="plog__name"><Link href={`/${lang}/plugins/${p.slug}/`} className="stretched">{p.name}</Link></h3>
            <p className="plog__tag">{p.tagline[lang]}</p>
            <span className="plog__go" aria-hidden="true">{more} <span className="arrow">→</span></span>
            <a className="plog__dl" href={u(`/downloads/${p.file}`)} download aria-label={`${download}: ${p.file}`}>↓ {p.file}</a>
          </li>
        ))}
      </ol>
      <div className={`plog__prev${on >= 0 ? ' is-on' : ''}`} ref={prev} aria-hidden="true">
        {arts.map((a, i) => <div key={i} className={`plog__art${on === i ? ' is-on' : ''}`}>{a}</div>)}
      </div>
    </div>
  );
}
