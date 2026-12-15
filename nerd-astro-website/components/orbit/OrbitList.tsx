'use client';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Lang } from '@/lib/site';
import type { OrbitText } from '@/lib/orbit/text';
import { CATS, CAT_COLOR, type Catalog } from '@/lib/orbit/catalog';
import { SORTS, filterView, groupsOf, heights, sortItems, type Dim, type Facets, type Sort, type View } from '@/lib/orbit/groups';
import { GROUP_TEXT, count, groupLabel, missingText } from '@/lib/orbit/groups-text';
import type { Where } from '@/lib/orbit/scene';

const ROW = 46, FEW = 5;
type Props = {
  t: OrbitText; lang: Lang; nf: Intl.NumberFormat; c: Catalog; facets: Facets; names: string[]; named: (i: number) => string;
  view: View; onView: (v: View) => void; items: number[]; spots: number; sel: number; onPick: (i: number) => void; onBack: () => void;
  where: () => Where | null; ghost: boolean; onGhost: (v: boolean) => void; onFit: () => void;
};

/** One category: how many objects there are and where, its groups as filters, and every object in a list. Only the rows in view are drawn. */
export default function OrbitList({ t, lang, nf, c, facets, names, named, view, onView, items, spots, sel, onPick, onBack, where, ghost, onGhost, onFit }: Props) {
  const g = GROUP_TEXT[lang], cat = CATS[view.cat], id = useId();
  const dims = facets.dims(view.cat);
  const [by, setBy] = useState<Dim>(() => (Object.keys(view.f)[0] as Dim) ?? dims[0]);
  const [every, setEvery] = useState(false);
  const [sort, setSort] = useState<Sort>(cat === 'starlink' || cat === 'debris' || cat === 'rocket' ? 'new' : 'name');
  const [act, setAct] = useState(0);
  const [top, setTop] = useState({ y: 0, h: 800 });
  const [pos, setPos] = useState<Where | null>(null);
  const box = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), head = useRef<HTMLHeadingElement>(null);

  const groups = useMemo(() => groupsOf(facets, view.cat, by, filterView(facets, names, view, named, by)), [facets, names, named, view, by]);
  const sorted = useMemo(() => sortItems(c, items, sort), [c, items, sort]);
  const shownGroups = every || groups.length <= FEW + 1 ? groups : groups.filter((x, i) => i < FEW || x.key === view.f[by]);
  const set = (d: Dim, k: string | null) => { const f = { ...view.f }; if (k === null) delete f[d]; else f[d] = k; onView({ ...view, f }); };

  useEffect(() => { head.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const f = () => { if (!document.hidden) setPos(where()); };
    const a = setTimeout(f, 60), i = setInterval(f, 1000);
    return () => { clearTimeout(a); clearInterval(i); };
  }, [where, items]);

  /* scrolling: the list is part of the panel, so its own offset counts */
  const measure = () => { const b = box.current, l = list.current; if (b && l) setTop({ y: b.scrollTop - l.offsetTop, h: b.clientHeight }); };
  useLayoutEffect(measure, [sorted, groups, every, by, pos === null]);
  useEffect(() => { const ro = new ResizeObserver(measure); ro.observe(box.current!); return () => ro.disconnect(); }, []);
  // a new filter or order starts at the top of the list; a chosen object keeps the keyboard there
  useEffect(() => { const i = sorted.indexOf(sel); setAct(Math.max(0, i)); const b = box.current, l = list.current, h = bar.current; if (b && l && h && b.scrollTop > l.offsetTop - h.offsetHeight) b.scrollTop = l.offsetTop - h.offsetHeight; }, [sorted]);      // eslint-disable-line react-hooks/exhaustive-deps
  const reveal = (n: number) => {
    const b = box.current!, y = list.current!.offsetTop + n * ROW, pad = bar.current!.offsetHeight;
    if (y < b.scrollTop + pad) b.scrollTop = y - pad; else if (y + ROW > b.scrollTop + b.clientHeight) b.scrollTop = y + ROW - b.clientHeight;
  };
  const go = (n: number) => { const k = Math.min(sorted.length - 1, Math.max(0, n)); setAct(k); reveal(k); measure(); };

  const from = Math.max(0, Math.floor(top.y / ROW) - 4), to = Math.min(sorted.length, Math.max(8, Math.ceil((top.y + top.h) / ROW) + 4));      // a few rows also while the list is below the edge
  const label = facets.keys(view.cat, cat === 'station' ? 'role' : dims[0]);
  const about = (i: number) => {
    const h = heights(c, i), a = Math.round(h.per), b = Math.round(h.apo), y = c.launch[i], k = label.get(i) ?? '', d: Dim = cat === 'station' ? 'role' : dims[0];
    return [k === '~' || k === c.name[i] ? '' : groupLabel(d, k, lang), b - a < 30 ? `${nf.format(Math.round(h.mean))} km` : `${nf.format(a)}–${nf.format(b)} km`, Number.isFinite(y) ? new Date(y).getUTCFullYear() : ''].filter(Boolean).join(' · ');
  };
  const num = (w: Where) => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, nf.format(v)])) as Record<keyof Where, string>;

  return (
    <div className="orb__lbody orb-l" ref={box} onScroll={measure} style={{ ['--c' as string]: CAT_COLOR[cat] } as CSSProperties}>
      <button type="button" className="orb-l__back" onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>{g.back}</button>
      <h3 ref={head} tabIndex={-1}><i aria-hidden="true" />{t.cats[cat]}</h3>
      <p className="orb-l__n"><b>{count(items.length, g.obj, lang, nf)}</b>{pos && items.length > 0 && <span>{g.where(num(pos), pos)}</span>}</p>
      {spots < items.length && <p className="orb-l__p">{g.joined(count(items.length, g.obj, lang, nf), count(spots, g.spot, lang, nf))}</p>}
      <div className="orb-l__acts">
        <button type="button" onClick={onFit}>{g.fit}</button>
        <button type="button" aria-pressed={ghost} title={g.ghostHint} onClick={() => onGhost(!ghost)}>{g.ghost}</button>
      </div>
      <p className="orb-l__p">{g.about[cat]}</p>

      {(Object.entries(view.f) as [Dim, string][]).length > 0 && (
        <div className="orb-l__chips">
          {(Object.entries(view.f) as [Dim, string][]).map(([d, k]) => <button type="button" key={d} aria-label={`${g.reset}: ${groupLabel(d, k, lang)}`} onClick={() => set(d, null)}><span>{groupLabel(d, k, lang)}</span><b aria-hidden="true">×</b></button>)}
        </div>
      )}
      <label className="orb-l__sel"><span>{g.by}</span>
        <select value={by} onChange={(e) => { setBy(e.target.value as Dim); setEvery(false); }}>{dims.map((d) => <option key={d} value={d}>{g.dims[d]}</option>)}</select>
      </label>
      <ul className="orb-l__groups" aria-label={g.dims[by]}>
        {shownGroups.map((x) => (
          <li key={x.key}><button type="button" aria-pressed={view.f[by] === x.key} onClick={() => set(by, view.f[by] === x.key ? null : x.key)}>
            <span>{groupLabel(by, x.key, lang)}</span><em>{nf.format(x.n)}</em><i aria-hidden="true" style={{ width: `${Math.max(1, (100 * x.n) / Math.max(...groups.map((y) => y.n)))}%` }} />
          </button></li>
        ))}
      </ul>
      {groups.length > FEW + 1 && <button type="button" className="orb-l__more" aria-expanded={every} onClick={() => setEvery((v) => !v)}>{every ? g.fewer : g.all(nf.format(groups.length))}</button>}
      {by === 'fall' && <p className="orb-l__p">{g.fallNote}</p>}

      <div className="orb-l__bar" ref={bar}>
        <div className="orb-l__q">
          <input type="text" inputMode="search" enterKeyHint="search" value={view.q} placeholder={g.find} aria-label={`${g.search}: ${t.cats[cat]}`} autoComplete="off" autoCorrect="off" spellCheck={false}
                 onChange={(e) => onView({ ...view, q: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape' && view.q) onView({ ...view, q: '' }); else if (e.key === 'ArrowDown') { e.preventDefault(); list.current?.focus({ preventScroll: true }); reveal(act); } }} />
          {view.q && <button type="button" className="orb__x" aria-label={g.clear} onClick={() => onView({ ...view, q: '' })}>×</button>}
        </div>
        <select value={sort} aria-label={g.sort} onChange={(e) => setSort(e.target.value as Sort)}>{SORTS.map((s) => <option key={s} value={s}>{g.sorts[s]}</option>)}</select>
      </div>
      <p id={`${id}-h`} hidden>{g.listHint}</p>
      <div ref={list} className="orb-l__list" role="listbox" tabIndex={0} aria-label={`${g.list}: ${t.cats[cat]}, ${nf.format(sorted.length)}`} aria-describedby={`${id}-h`} aria-activedescendant={sorted.length && act >= from && act < to ? `${id}-${act}` : undefined}
           style={{ height: sorted.length * ROW }}
           onKeyDown={(e) => {
             const page = Math.max(1, Math.floor(top.h / ROW) - 2);
             const step = { ArrowDown: 1, ArrowUp: -1, PageDown: page, PageUp: -page, Home: -1e9, End: 1e9 }[e.key];
             if (step !== undefined) { e.preventDefault(); go(act + step); }
             else if ((e.key === 'Enter' || e.key === ' ') && sorted.length) { e.preventDefault(); onPick(sorted[act]); }
           }}>
        {sorted.slice(from, to).map((i, k) => {
          const n = from + k;
          return (
            <div key={i} id={`${id}-${n}`} role="option" aria-selected={i === sel} aria-setsize={sorted.length} aria-posinset={n + 1} className={n === act ? 'is-act' : undefined}
                 style={{ transform: `translateY(${n * ROW}px)` }} onClick={() => { setAct(n); onPick(i); }}>
              <b>{c.name[i]}</b><small>{about(i)}</small>
            </div>
          );
        })}
      </div>
      {!sorted.length && <p className="orb-l__p" role="status">{g.none}</p>}
      {(cat === 'rocket' || cat === 'debris' || cat === 'inactive') && <p className="orb-l__p orb-l__miss">{missingText(c, lang, nf, cat)}</p>}
    </div>
  );
}
