'use client';
import { useId, useMemo, useRef, useState } from 'react';
import type { OrbitText } from '@/lib/orbit/text';
import { CATS, CAT_COLOR } from '@/lib/orbit/catalog';
import { norm, search, type SearchIndex } from '@/lib/orbit/search';

const QUICK = { iss: 25544, hubble: 20580, tiangong: 48274, chandra: 25867 } as const;

/** Combobox over the whole catalogue plus quick picks. */
/** far: craft that are not in the catalogue (Webb, Voyager...), found by name and opened in the list "Farther away". */
export type FarNames = { names: [id: string, name: string, place: string][]; label: string; onPick: (id: string) => void };
export default function OrbitSearch({ t, nf, ix, onPick, far }: { t: OrbitText; nf: Intl.NumberFormat; ix: SearchIndex | null; onPick: (i: number) => void; far?: FarNames }) {
  const id = useId(), input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(0);
  const res = useMemo(() => (ix && q.trim().length > 1 ? search(ix, q) : null), [ix, q]);
  const items = res?.items ?? [];
  const words = q.trim().length > 1 ? norm(q) : '';
  const farHits = useMemo(() => (far && words ? far.names.filter(([id, name]) => norm(name).includes(words) || norm(id).includes(words)).slice(0, 5) : []), [far, words]);
  const pickFar = (id: string) => { setOpen(false); setQ(''); far?.onPick(id); input.current?.blur(); };
  const pick = (i: number) => { setOpen(false); setQ(''); onPick(i); input.current?.blur(); };
  const move = (d: number) => {
    setOpen(true);
    const n = Math.min(items.length - 1, Math.max(0, act + d)); setAct(n);
    document.getElementById(`${id}-${n}`)?.scrollIntoView({ block: 'nearest' });
  };
  const show = open && !!res;

  return (
    <div className="orb__search">
      <div className="orb__box">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
        <input ref={input} type="text" inputMode="search" enterKeyHint="search" value={q} placeholder={t.search.ph} aria-label={t.search.label} autoComplete="off" autoCorrect="off" spellCheck={false} disabled={!ix}
               role="combobox" aria-expanded={show} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={show && items.length ? `${id}-${act}` : undefined}
               onChange={(e) => { setQ(e.target.value); setAct(0); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
               onKeyDown={(e) => {
                 if (e.key === 'ArrowDown') { e.preventDefault(); move(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
                 else if (e.key === 'Enter') { e.preventDefault(); if (items.length) pick(items[act] ?? items[0]); else if (farHits.length) pickFar(farHits[0][0]); }
                 else if (e.key === 'Escape') { if (q) setQ(''); else input.current?.blur(); }
               }} />
        {q && <button type="button" className="orb__x" aria-label={t.search.clear} onMouseDown={(e) => e.preventDefault()} onClick={() => { setQ(''); input.current?.focus(); }}>×</button>}
      </div>
      {show && ix && res && (
        <div className="orb__res">
          {res.near && <p>{t.search.near}</p>}
          {res.corrected && <p>{t.search.corrected} <b>{res.corrected}</b></p>}
          <ul id={`${id}-l`} role="listbox" aria-label={t.search.label}>
            {items.map((i, n) => {
              const k = CATS[ix.c.cat[i]];
              return (
                <li key={i} id={`${id}-${n}`} role="option" aria-selected={n === act} style={{ ['--c' as string]: CAT_COLOR[k] }}
                    onMouseDown={(e) => { e.preventDefault(); pick(i); }} onMouseEnter={() => setAct(n)}>
                  <i aria-hidden="true" /><b>{ix.c.name[i]}</b><small>{t.one[k]} · {ix.c.id[i]}{ix.c.intl[i] ? ` · ${ix.c.intl[i]}` : ''}</small>
                </li>
              );
            })}
          </ul>
          {farHits.length > 0 && <>
            <p>{far!.label}</p>
            <ul aria-label={far!.label}>
              {farHits.map(([fid, name, place]) => <li key={fid} role="option" aria-selected={false} style={{ ['--c' as string]: '#d2a8ff' }} onMouseDown={(e) => { e.preventDefault(); pickFar(fid); }}><i aria-hidden="true" /><b>{name}</b><small>{place}</small></li>)}
            </ul>
          </>}
          {!items.length && !farHits.length && <p role="status">{t.search.none}</p>}
          {!res.near && res.total > items.length && <p>{t.search.more(nf.format(res.total - items.length))}</p>}
        </div>
      )}
      <div className="orb__quick" role="group" aria-label={t.search.quick}>
        {(Object.keys(QUICK) as (keyof typeof QUICK)[]).map((k) => {
          const i = ix?.byId.get(QUICK[k]);
          return i === undefined ? null : <button type="button" key={k} onClick={() => pick(i)}>{t.quick[k]}</button>;
        })}
      </div>
    </div>
  );
}
