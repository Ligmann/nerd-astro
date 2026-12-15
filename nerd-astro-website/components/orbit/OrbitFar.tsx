'use client';
// The list "Farther away" and the panel of one craft from it (lib/orbit/far.ts). Loaded only when the list is opened.
import { useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';
import { u, type Lang } from '@/lib/site';
import { FAR_GROUPS, farNumbers, type FarGroup, type FarItem } from '@/lib/orbit/far';
import type { FarText } from '@/lib/orbit/far-text';
import { norm } from '@/lib/orbit/search';
import { sourcesOf } from '@/data/trajectory/sources';
import { AU, LIGHT } from '@/lib/trajectory/path.mjs';
import type { World } from '@/lib/trajectory/data';
import type { Clock } from '@/lib/orbit/clock';

/** Colours of the groups on the globe and in the list. */
export const FAR_COLOR: Record<FarGroup, string> = { l1: '#ffd166', l2: '#ff8ac4', high: '#7ee787', moon: '#c9d1d9', planets: '#ff9e64', sun: '#6cb6ff', out: '#d2a8ff', retired: '#8b98a8', soon: '#e3b341' };
/** What the server gives: descriptions of the probes page and the state texts of the telescopes page, in the language of the page. */
export type FarInfo = { text: FarText; about: Record<string, string>; scope: Record<string, { status: string; what: string; src: string }>; /** for the search of the page: id, name, agency */ names: [string, string, string][] };

export function distance(lang: Lang, x: FarText, km: number): [string, string] {
  const nf = (v: number, d: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
  const au = km / AU, sub = au >= 0.01 ? `${nf(au, au < 10 ? 3 : 1)} ${x.au}` : '';
  if (km < 2e6) return [`${nf(Math.round(km), 0)} km`, sub];
  if (km < 1e9) return [`${nf(km / 1e6, km < 1e8 ? 2 : 1)} ${x.mkm}`, sub];
  return [`${nf(km / 1e9, 2)} ${x.bkm}`, sub];
}
export function signal(x: FarText, km: number, lang: Lang): string {
  const s = km / LIGHT, m = Math.round(s / 60);
  if (s < 60) return `${new Intl.NumberFormat(lang, { maximumFractionDigits: s < 10 ? 1 : 0 }).format(s)} ${x.s}`;
  if (s < 3600) { const r = Math.round(s); return `${Math.floor(r / 60)} ${x.min} ${r % 60} ${x.s}`; }
  return `${Math.floor(m / 60)} ${x.h} ${m % 60} ${x.min}`;
}
const tick = (x: number) => x + 1;

type ListProps = { lang: Lang; info: FarInfo; world: World | null; failed: boolean; items: FarItem[]; clock: Clock; sel: string; group: FarGroup | ''; q: string;
  onGroup: (g: FarGroup | '') => void; onQ: (q: string) => void; onPick: (id: string) => void; onBack: () => void; onRetry: () => void; onFit: () => void };

/** Groups as filters, a search, and every craft with its distance from Earth right now (the clock of the page). */
export function FarList({ lang, info, world, failed, items, clock, sel, group, q, onGroup, onQ, onPick, onBack, onRetry, onFit }: ListProps) {
  const x = info.text, [, bump] = useReducer(tick, 0), head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { head.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { const k = setInterval(() => { if (!document.hidden) bump(); }, 2000); return () => clearInterval(k); }, []);
  const words = norm(q).split(/\s+/).filter(Boolean);
  const hit = (it: FarItem) => words.every((w) => norm(`${it.name} ${it.by} ${it.id}`).includes(w));
  const count = useMemo(() => { const n = new Map<FarGroup, number>(); for (const it of items) if (hit(it)) n.set(it.group, (n.get(it.group) ?? 0) + 1); return n; }, [items, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = clock.now();
  const shown = items.filter((it) => (!group || it.group === group) && hit(it));
  const rank = (it: FarItem) => { const n = world ? farNumbers(world, it, now) : null; return n ? n.earth : Infinity; };
  const list = shown.map((it) => ({ it, d: rank(it) })).sort((a, b) => FAR_GROUPS.indexOf(a.it.group) - FAR_GROUPS.indexOf(b.it.group) || a.d - b.d || a.it.name.localeCompare(b.it.name));
  return (
    <div className="orb__lbody orb-l orb-far" style={{ ['--c' as string]: group ? FAR_COLOR[group] : '#d2a8ff' } as CSSProperties}>
      <button type="button" className="orb-l__back" onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>{x.back}</button>
      <h3 ref={head} tabIndex={-1}><i aria-hidden="true" />{x.title}</h3>
      <p className="orb-l__p">{x.lead}</p>
      {!world && !failed && <p className="orb-l__p" role="status">{x.loading}</p>}
      {failed && <p className="orb-l__p" role="alert">{x.failed} <button type="button" className="orb-far__retry" onClick={onRetry}>{x.retry}</button></p>}
      {world && <>
        <div className="orb-l__acts"><button type="button" onClick={onFit}>{x.shown}</button></div>
        <ul className="orb-l__groups" aria-label={x.title}>
          <li><button type="button" aria-pressed={!group} onClick={() => onGroup('')}><span>{x.all}</span><em>{[...count.values()].reduce((a, b) => a + b, 0)}</em></button></li>
          {FAR_GROUPS.filter((k) => count.get(k)).map((k) => (
            <li key={k} style={{ ['--c' as string]: FAR_COLOR[k] } as CSSProperties}><button type="button" aria-pressed={group === k} onClick={() => onGroup(group === k ? '' : k)}>
              <span>{x.group[k]}</span><em>{count.get(k)}</em><i aria-hidden="true" style={{ width: '100%' }} />
            </button></li>
          ))}
        </ul>
        <div className="orb-l__bar">
          <div className="orb-l__q">
            <input type="text" inputMode="search" enterKeyHint="search" value={q} placeholder={x.search} aria-label={x.search} autoComplete="off" autoCorrect="off" spellCheck={false}
                   onChange={(e) => onQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && q) onQ(''); }} />
            {q && <button type="button" className="orb__x" aria-label={x.close} onClick={() => onQ('')}>×</button>}
          </div>
        </div>
        <ul className="orb-far__list">
          {list.map(({ it, d }) => {
            const far = Number.isFinite(d) ? distance(lang, x, d) : null;
            return (
              <li key={it.id} style={{ ['--c' as string]: FAR_COLOR[it.group] } as CSSProperties}>
                <button type="button" aria-pressed={it.id === sel} onClick={() => onPick(it.id)}>
                  <i aria-hidden="true" /><b>{it.name}</b>
                  <small>{[group ? '' : x.group[it.group], it.planned ? `${x.planned}: ${it.planned}` : far ? `${x.fromEarth}: ${far[0]}` : it.m?.f.view || it.m?.legs.length ? x.outside : x.noPos].filter(Boolean).join(' · ')}</small>
                </button>
              </li>
            );
          })}
        </ul>
        {!list.length && <p className="orb-l__p" role="status">{x.none}</p>}
      </>}
    </div>
  );
}

type PanelProps = { lang: Lang; info: FarInfo; world: World; it: FarItem; clock: Clock; onClose: () => void; onShow: () => void };

/** Agency, launch, what it does, its state, the distance now and the sources of one craft. */
export function FarPanel({ lang, info, world, it, clock, onClose, onShow }: PanelProps) {
  const x = info.text, [, bump] = useReducer(tick, 0);
  const [, setReady] = useState(0);
  useEffect(() => { const k = setInterval(() => { if (!document.hidden) bump(); }, 500); return () => clearInterval(k); }, []);
  // the exact path instead of the simplified one, for exact numbers
  useEffect(() => { let off = false; if (it.m?.f.view) import('@/lib/trajectory/data').then((d) => d.loadPath(world, it.id)).then(() => { if (!off) setReady((n) => n + 1); }).catch(() => {}); return () => { off = true; }; }, [world, it]);
  const now = clock.now(), n = farNumbers(world, it, now), sc = it.scope ? info.scope[it.scope] : undefined, ex = x.extra[it.id];
  const what = info.about[it.id] ?? sc?.what ?? ex?.what ?? '', status = sc?.status ?? ex?.status ?? '';
  const date = (ms: number) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(ms);
  const e = n && distance(lang, x, n.earth), s = n && distance(lang, x, n.sun);
  const sources: [string, string][] = [...(it.m ? sourcesOf(it.m) : []), ...(sc ? [[it.scope === 'srg' ? 'RussianSpaceWeb' : x.onScopes, sc.src] as [string, string]] : []), ...(it.extra && !sc ? [[new URL(it.extra.src).hostname.replace(/^www\./, ''), it.extra.src] as [string, string]] : [])]
    .filter((v, i, a) => a.findIndex((w) => w[1] === v[1]) === i);
  const onMoon = it.group === 'moon', drawn = ['l1', 'l2', 'high'].includes(it.group) && !!n;
  return (
    <aside className="orb__panel orb-far__panel" aria-label={it.name} style={{ ['--c' as string]: FAR_COLOR[it.group] }}>
      <header>
        <p><i aria-hidden="true" />{x.group[it.group]}</p>
        <button type="button" className="orb__x" aria-label={x.close} onClick={onClose}>×</button>
        <h2>{it.name}</h2>
      </header>
      <p className={`orb-far__state is-${it.state}`}>{x.state[it.state]}</p>
      {what && <p className="orb-far__what">{what}</p>}
      {status && status !== what && <p className="orb-far__what"><b>{x.status}:</b> {status}</p>}
      {it.planned ? null : n ? (
        <dl className="orb__live4">
          <div><dt>{x.fromEarth}</dt><dd>{e![0]}{e![1] && <small> {e![1]}</small>}</dd></div>
          <div><dt>{x.fromSun}</dt><dd>{s![0]}{s![1] && <small> {s![1]}</small>}</dd></div>
          <div><dt>{x.light}</dt><dd>{signal(x, n.earth, lang)}</dd></div>
        </dl>
      ) : <p className="orb__warn">{it.m?.f.view || it.m?.legs.length ? x.outside : x.noPos}</p>}
      <div className="orb__acts">
        {drawn && <button type="button" onClick={onShow}>{x.shown}</button>}
        {it.m && <a href={u(`/${lang}/launches/trajectories/?m=${it.id}`)}>{x.onMap}</a>}
        {onMoon && <a href={u(`/${lang}/moon/`)}>{x.onMoon}</a>}
        {it.scope && <a href={u(`/${lang}/orbit/telescopes/?obj=${it.scope}`)}>{x.onScopes}</a>}
      </div>
      <dl className="orb__rows">
        <div><dt>{x.agency}</dt><dd>{it.by === 'USSR' ? (lang === 'pl' ? 'ZSRR' : lang === 'de' ? 'UdSSR' : 'USSR') : it.by}</dd></div>
        {it.planned ? <div><dt>{x.planned}</dt><dd>{it.planned}</dd></div> : Number.isFinite(it.launch) && <div><dt>{x.launch}</dt><dd>{date(it.launch)}</dd></div>}
        {it.rocket && <div><dt>{x.rocket}</dt><dd>{it.rocket}</dd></div>}
        {it.m?.f.view && <div><dt>{x.position.split(':')[0]}</dt><dd><a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener">NASA/JPL Horizons</a></dd></div>}
        {sources.length > 0 && <div><dt>{x.source}</dt><dd>{sources.map(([name, h], i) => <span key={h}>{i > 0 && ', '}<a href={h} target="_blank" rel="noopener">{name}</a></span>)}</dd></div>}
      </dl>
    </aside>
  );
}
