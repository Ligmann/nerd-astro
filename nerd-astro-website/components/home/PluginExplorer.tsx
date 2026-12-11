'use client';
import Link from 'next/link';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Plugin } from '@/lib/plugins';
import { u, type Lang } from '@/lib/site';
import PluginIcon from '../PluginIcon';

/**
 * Plugins as a master–detail explorer: the list on the left says what exists,
 * the panel on the right explains the selected one (what it does, how it looks, how to get it).
 */
export default function PluginExplorer({ plugins, lang, arts, t }: {
  plugins: Plugin[]; lang: Lang; arts: ReactNode[];
  t: { details: string; can: string; download: string };
}) {
  const [i, setI] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const p = plugins[i];

  const onKey = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + plugins.length) % plugins.length;
    setI(n); tabs.current[n]?.focus();
  };

  return (
    <div className="hx" style={{ ['--accent' as string]: p.accent }}>
      <div className="hx__list" role="tablist" aria-orientation="vertical" onKeyDown={onKey}>
        {plugins.map((q, k) => (
          <button key={q.slug} ref={(el) => { tabs.current[k] = el; }} role="tab" id={`hx-t-${q.slug}`} aria-controls="hx-panel"
                  aria-selected={k === i} tabIndex={k === i ? 0 : -1} className="hx__tab" style={{ ['--accent' as string]: q.accent }}
                  onClick={() => setI(k)}>
            <span className="hx__icon"><PluginIcon kind={q.icon} /></span>
            <span className="hx__txt"><b>{q.name}</b><small>{q.tagline[lang]}</small></span>
            <span className="hx__chev" aria-hidden="true">→</span>
          </button>
        ))}
      </div>

      <div className="hx__panel" role="tabpanel" id="hx-panel" aria-labelledby={`hx-t-${p.slug}`} key={p.slug}>
        <div className="hx__stage"><div className="hx__art">{arts[i]}</div></div>
        <div className="hx__body">
          <div className="hx__head">
            <h3>{p.name}</h3>
            <p>{p.summary[lang]}</p>
          </div>
          <div className="hx__cols">
            <div>
              <p className="hx__cap">{t.can}</p>
              <ul className="hx__feat">{p.features[lang].slice(0, 4).map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
            <dl className="hx__stats">
              {p.stats.map((s) => <div key={s.v + s.l.en}><dt>{s.v}</dt><dd>{s.l[lang]}</dd></div>)}
            </dl>
          </div>
          <div className="hx__act">
            <Link className="btn btn--primary" href={`/${lang}/plugins/${p.slug}/`}><span>{t.details} →</span></Link>
            <a className="btn btn--soft" href={u(`/downloads/${p.file}`)} download><span>↓ {p.file}</span></a>
          </div>
        </div>
      </div>
    </div>
  );
}
