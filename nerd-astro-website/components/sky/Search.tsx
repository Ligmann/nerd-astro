'use client';
import { useEffect, useRef, useState } from 'react';
import type { SkyEngine, Target } from '@/lib/sky/engine';
import { altaz } from '@/lib/sky/ephem';
import type { Catalog, Entry } from '@/lib/sky/objects';
import { compass } from '@/lib/sky/fmt';
import type { SkyText } from '@/lib/sky/text';
import type { Lang } from '@/lib/site';
import { Btn, Icon } from './ui';

const HINTS = ['Moon', 'Jupiter', 'M 31', 'M 42', 'Albireo', 'Orion', 'ISS'];
/** Search with suggestions: a combobox driven by the keyboard too. */
export default function Search({ e, cat, lang, t, onPick, onClose }: { e: SkyEngine | null; cat: Catalog | null; lang: Lang; t: SkyText; onPick: (x: Target) => void; onClose: () => void }) {
  const [q, setQ] = useState(''), [r, setR] = useState<{ q: string; list: Entry[]; fuzzy: boolean }>({ q: '', list: [], fuzzy: false }), [hints, setHints] = useState<Entry[]>([]), [i, setI] = useState(0), box = useRef<HTMLInputElement>(null), no = useRef(0);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { if (!cat) return; let on = true; void Promise.all(HINTS.map((h) => cat.find(h, 1))).then((x) => { if (on) setHints(x.flatMap((y) => y.list)); }); return () => { on = false; }; }, [cat]);
  useEffect(() => { if (!cat) return; const k = ++no.current, v = q.trim(); if (!v) { setR({ q: '', list: [], fuzzy: false }); return; } const id = setTimeout(() => { void cat.find(v).then((x) => { if (k === no.current) { setR({ q: v, ...x }); setI(0); } }); }, 60); return () => clearTimeout(id); }, [q, cat]);
  const list = q.trim() ? r.list : hints, pick = (x: Entry | undefined) => { if (x) onPick(x.make()); };
  const where = (x: Entry) => { if (!e || x.kind === 'sat') return ''; const d = e.dirOf(x.make()); if (!d) return ''; const h = altaz(e.f, d); return h.alt > 0 ? `${Math.round(h.alt)}° ${compass(h.az, lang)}` : t.info.below; };
  return (
    <div className="sk-search" role="search">
      <div className="sk-search__box"><Icon n="find" /><input ref={box} type="text" role="combobox" aria-expanded={list.length > 0} aria-controls="sk-res" aria-activedescendant={list[i] ? `sk-r${i}` : undefined} aria-label={t.search} placeholder={t.searchPh} value={q} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" onChange={(v) => setQ(v.target.value)}
        onKeyDown={(v) => { if (v.key === 'ArrowDown' || v.key === 'ArrowUp') { v.preventDefault(); setI((x) => (x + (v.key === 'ArrowDown' ? 1 : -1) + list.length) % Math.max(1, list.length)); } else if (v.key === 'Enter') { v.preventDefault(); if (q.trim() && r.q !== q.trim()) void cat?.find(q).then((x) => pick(x.list[0])); else pick(list[i]); } else if (v.key === 'Escape') { v.stopPropagation(); if (q) setQ(''); else onClose(); } }} /><Btn icon="close" label={t.close} onClick={onClose} /></div>
      <p className="sk-lab" role="status">{q.trim() ? (r.q && !list.length ? t.none : r.fuzzy && list.length ? t.fuzzy : '') : t.hints}</p>
      <ul id="sk-res" role="listbox" aria-label={t.search}>{list.map((x, k) => <li key={`${x.kind}${x.name('en')}${k}`} id={`sk-r${k}`} role="option" aria-selected={k === i} onPointerEnter={() => setI(k)} onClick={() => pick(x)}><b>{x.name(lang)}</b><small>{t.kind[x.kind]}{x.sub && x.kind !== 'moon' ? ` · ${x.sub}` : ''}</small><span>{where(x)}</span></li>)}</ul>
    </div>
  );
}
