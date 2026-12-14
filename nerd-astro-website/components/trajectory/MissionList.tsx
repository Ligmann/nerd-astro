'use client';
import { memo, useMemo } from 'react';
import type { Dest } from '@/data/trajectory/catalog.mjs';
import type { Mission } from '@/lib/trajectory/data';
import { count, plain } from '@/lib/trajectory/format';
import { body, type Text } from '@/lib/trajectory/text';
import type { Lang } from '@/lib/site';

export type StateFilter = 'active' | 'ended' | 'any';
export interface Filter { q: string; dest: Dest | ''; state: StateFilter }
const DESTS: Dest[] = ['sun', 'mercury', 'venus', 'moon', 'mars', 'small', 'outer', 'space'];
const MAX = 6;

export function filterMissions(list: Mission[], f: Filter, lang: Lang, t: Text): Mission[] {
  const words = plain(f.q).split(/\s+/).filter(Boolean);
  const hit = (m: Mission) => {
    if (f.dest && m.dest !== f.dest) return false;
    if (f.state === 'active' ? m.state === 'ended' : f.state === 'ended' && m.state !== 'ended') return false;
    if (!words.length) return true;
    const s = plain([m.name, m.by, m.rocket, t.dest[m.dest], new Date(m.launch).getUTCFullYear(), ...m.moments.map((x) => (x.body ? body(lang, x.body) : ''))].join(' '));
    return words.every((w) => s.includes(w));
  };
  return list.filter(hit).sort((a, b) => b.launch - a.launch);
}

const Row = memo(function Row({ m, t, where, k, full, pick, toggle }: { m: Mission; t: Text; where: string; k: number; full: boolean; pick: (id: string) => void; toggle: (id: string) => void }) {
  const on = k >= 0;
  return (
    <li className={on ? `is-on tj-c${k}` : undefined}>
      <button type="button" className="tj-item" onClick={() => pick(m.id)} aria-current={on || undefined}>
        <i aria-hidden="true" /><b>{m.name}</b><small>{new Date(m.launch).getUTCFullYear()} · {where}</small>
      </button>
      <button type="button" className="tj-add" onClick={() => toggle(m.id)} disabled={!on && full} aria-pressed={on} title={on ? t.find.drop : full ? t.find.full : t.find.add} aria-label={`${on ? t.find.drop : t.find.add}: ${m.name}`}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d={on ? 'M3.5 8.5l3 3 6-7' : 'M8 3.5v9M3.5 8h9'} /></svg>
      </button>
    </li>
  );
});

/** Search, filters and every mission since 1958. */
export default function MissionList({ lang, t, all, filter, setFilter, sel, pick, toggle, whereOf }: { lang: Lang; t: Text; all: Mission[]; filter: Filter; setFilter: (f: Filter) => void; sel: string[]; pick: (id: string) => void; toggle: (id: string) => void; whereOf: (m: Mission) => string }) {
  const F = t.find, shown = useMemo(() => filterMissions(all, filter, lang, t), [all, filter, lang, t]);
  const set = (x: Partial<Filter>) => setFilter({ ...filter, ...x });
  return (
    <section className="tj-list" aria-labelledby="tj-list-t">
      <h2 id="tj-list-t" className="sr-only">{F.title}</h2>
      <div className="tj-find">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
        <input type="search" value={filter.q} placeholder={F.ph} aria-label={F.label} onChange={(e) => set({ q: e.target.value, ...(e.target.value && !filter.q ? { state: 'any' } : {}) })} autoComplete="off" spellCheck={false} />
        {filter.q && <button type="button" onClick={() => set({ q: '' })} aria-label={F.clear}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg></button>}
      </div>
      <div className="tj-seg" role="group" aria-label={F.state}>{(['active', 'ended', 'any'] as const).map((s) => <button key={s} type="button" aria-pressed={filter.state === s} onClick={() => set({ state: s })}>{t.states[s]}</button>)}</div>
      <div className="tj-chips" role="group" aria-label={F.dest}>{DESTS.map((d) => <button key={d} type="button" aria-pressed={filter.dest === d} onClick={() => set({ dest: filter.dest === d ? '' : d })}>{t.dest[d]}</button>)}</div>
      <p className="tj-count" role="status">{shown.length === 1 ? F.one : F.count(count(lang, shown.length))}</p>
      {shown.length ? <ul tabIndex={-1}>{shown.map((m) => <Row key={m.id} m={m} t={t} where={whereOf(m)} k={sel.indexOf(m.id)} full={sel.length >= MAX} pick={pick} toggle={toggle} />)}</ul> : <p className="tj-none">{F.none}</p>}
    </section>
  );
}
