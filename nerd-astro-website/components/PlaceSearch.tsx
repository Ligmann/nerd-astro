'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { searchPlaces, type Place } from '@/lib/geocode';

type Txt = { ph: string; locate: string; none: string; err: string; locating: string };

/** Address / place search with suggestions while typing (combobox), plus a "my location" button. */
export default function PlaceSearch({ lang, near, onPick, onLocate, locating, t }: {
  lang: string; near: () => { lat: number; lng: number } | null; onPick: (p: Place) => void; onLocate: () => void; locating: boolean; t: Txt;
}) {
  const id = useId();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(-1);
  const [state, setState] = useState<'' | 'busy' | 'none' | 'err'>('');
  const ctl = useRef<AbortController | null>(null);
  const skip = useRef(false);

  useEffect(() => {
    if (skip.current) { skip.current = false; return; }
    const s = q.trim();
    ctl.current?.abort();
    if (s.length < 3) { setItems([]); setState(''); return; }
    const c = new AbortController();
    ctl.current = c;
    setState('busy');
    const timer = setTimeout(() => {
      searchPlaces(s, lang, near(), c.signal)
        .then((r) => { setItems(r); setAct(r.length ? 0 : -1); setState(r.length ? '' : 'none'); setOpen(true); })
        .catch((e) => { if ((e as Error).name !== 'AbortError') { setItems([]); setState('err'); setOpen(true); } });
    }, 320);
    return () => { clearTimeout(timer); c.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, lang]);

  const pick = (p: Place) => {
    skip.current = true;
    setQ(p.short); setOpen(false); setItems([]); setState('');
    onPick(p);
  };

  return (
    <div className="psearch">
      <div className="psearch__row">
        <div className="psearch__box">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
          <input
            type="search" value={q} placeholder={t.ph} aria-label={t.ph} autoComplete="off" spellCheck={false}
            role="combobox" aria-expanded={open && items.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list"
            aria-activedescendant={open && act >= 0 ? `${id}-${act}` : undefined}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => items.length && setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAct((a) => Math.min(items.length - 1, a + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setAct((a) => Math.max(0, a - 1)); }
              else if (e.key === 'Enter') { e.preventDefault(); const p = items[act >= 0 ? act : 0]; if (p) pick(p); }
              else if (e.key === 'Escape') setOpen(false);
            }}
          />
          {state === 'busy' && <span className="psearch__spin" aria-hidden="true" />}
          {open && (items.length > 0 || state === 'none' || state === 'err') && (
            <ul className="psearch__list" id={`${id}-list`} role="listbox">
              {items.map((p, i) => (
                <li key={`${p.lat},${p.lng},${i}`} id={`${id}-${i}`} role="option" aria-selected={i === act}
                    onMouseDown={(e) => { e.preventDefault(); pick(p); }} onMouseEnter={() => setAct(i)}>
                  <b>{p.main}</b>{p.sub && <small>{p.sub}</small>}
                </li>
              ))}
              {state === 'none' && <li className="psearch__msg">{t.none}</li>}
              {state === 'err' && <li className="psearch__msg">{t.err}</li>}
            </ul>
          )}
        </div>
        <button type="button" className="psearch__me" onClick={onLocate} disabled={locating} title={t.locate} aria-label={t.locate}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="8" /></svg>
          <span>{locating ? t.locating : t.locate}</span>
        </button>
      </div>
    </div>
  );
}
