'use client';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { expand, yearOf, type Launch, type PackedList, type PackedWords } from '@/lib/launches/data.mjs';
import { archiveFile, useDetail } from '@/lib/launches/details';
import { useFeed, useNow } from '@/lib/launches/feed';
import { nLaunches, tx, typeName } from '@/lib/launches/i18n';
import { FINAL, dateText } from '@/lib/launches/format';
import { buildIndex, search } from '@/lib/launches/search';
import type { Milestone } from '@/lib/launches/server';
import type { Lang } from '@/lib/site';
import LaunchDialog from './LaunchDialog';
import YearGrid, { type YearSum } from './YearGrid';
import { LaunchRow, SourceLine, num, useOpenLaunch } from './ui';

type Filters = { q: string; year: string; agency: string; rocket: string; type: string; outcome: string; when: 'past' | 'soon' | 'all'; video: boolean; sort: string };
const EMPTY: Filters = { q: '', year: '', agency: '', rocket: '', type: '', outcome: '', when: 'past', video: false, sort: '' };
const PAGE = 30;
const NOTHING: Launch[] = [];

function fromUrl(): Filters {
  const p = new URLSearchParams(location.search), g = (k: string) => p.get(k) ?? '';
  return { q: g('q'), year: g('year'), agency: g('agency'), rocket: g('rocket'), type: g('type'), outcome: g('outcome'), when: g('when') === 'soon' || g('when') === 'all' ? g('when') as 'soon' | 'all' : 'past', video: g('video') === '1', sort: g('sort') };
}
function toUrl(f: Filters) {
  const url = new URL(location.href);
  for (const k of Object.keys(EMPTY) as (keyof Filters)[]) {
    const v = f[k];
    if (v === EMPTY[k]) url.searchParams.delete(k); else url.searchParams.set(k, v === true ? '1' : String(v));
  }
  if (url.href !== location.href) try { history.replaceState(null, '', url); } catch { /* changed too often */ }
}
/** The year filter: 1969, or 1960s for a decade. */
const inYear = (l: Launch, f: string) => { const y = yearOf(l); return f.endsWith('s') ? Math.floor(y / 10) * 10 === parseInt(f) : String(y) === f; };
const NO_MARKS = new Map<string, string>();

/** The archive: files are loaded when the page opens, search and filters run in the browser and live in the address. */
export default function Archive({ lang, version, synced, covered, years, miles, films }: { lang: Lang; version: string; synced: number; covered: number; years: YearSum[]; miles: Milestone[]; films: string[] }) {
  const t = tx(lang), s = t.search;
  const [f, setF] = useState<Filters>(EMPTY);
  const [ready, setReady] = useState(false);
  const [index, setIndex] = useState<PackedList | null>(null);
  const [text, setText] = useState<PackedWords | null>(null);
  const [textFailed, setTextFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState(PAGE);
  const [more, setMore] = useState(false); // filters on small screens
  const input = useRef<HTMLInputElement>(null);
  const { id, open, close } = useOpenLaunch();
  const now = useNow(30_000);

  useEffect(() => {
    const read = () => { setF(fromUrl()); setReady(true); };
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  // a short delay: browsers limit how often the address may change while someone types
  useEffect(() => { if (!ready) return; const id = setTimeout(() => toUrl(f), 200); return () => clearTimeout(id); }, [f, ready]);

  useEffect(() => {
    let dead = false;
    setFailed(false);
    archiveFile<PackedList>('list.json', version).then((x) => !dead && setIndex(x)).catch(() => !dead && setFailed(true));
    return () => { dead = true; };
  }, [version, attempt]);
  // words of all descriptions, crews and payloads: only when somebody searches
  const asked = !!f.q.trim();
  useEffect(() => {
    if (!asked || text) return;
    let dead = false;
    setTextFailed(false);
    archiveFile<PackedWords>('words.json', version).then((x) => !dead && x.version === version && setText(x)).catch(() => !dead && setTextFailed(true));
    return () => { dead = true; };
  }, [asked, text, version, attempt]);

  const base = useMemo(() => { if (!index) return NOTHING; const has = new Set(films); return expand(index).map((l) => ({ ...l, film: has.has(l.id) })); }, [index, films]);
  const { list, source, hole } = useFeed(base, synced, covered);
  const marks = useMemo(() => (miles.length ? new Map(miles.map((m) => [m.id, m.title])) : NO_MARKS), [miles]);
  const ix = useMemo(() => (asked ? buildIndex(list, base, text, marks) : null), [asked, list, base, text, marks]);
  const set = (x: Partial<Filters>) => { setF((o) => ({ ...o, ...x })); setShown(PAGE); };

  const q = useDeferredValue(f.q);
  const found = useMemo(() => (ix ? search(ix, q) : null), [ix, q]);
  const limit = now || Math.floor(synced / 1000);

  const view = useMemo(() => {
    const hits = found ? [...found.score].map(([i, s]) => ({ l: list[i], s })) : list.map((l) => ({ l, s: 0 }));
    const test: Record<string, (l: Launch) => boolean> = {
      year: (l) => !f.year || inYear(l, f.year),
      agency: (l) => !f.agency || String(l.agency.id) === f.agency,
      rocket: (l) => !f.rocket || l.rocket.name === f.rocket,
      type: (l) => !f.type || l.type === f.type,
      outcome: (l) => !f.outcome || l.status === f.outcome,
      video: (l) => !f.video || l.videos.length > 0 || (l.videoCount ?? 0) > 0 || !!l.film,
      when: (l) => f.when === 'all' || (f.when === 'past') === (FINAL.includes(l.status) || l.net <= limit),
    };
    const keys = Object.keys(test);
    // numbers next to every choice: launches that match all the other filters
    const count = (key: string, of: (l: Launch) => string) => {
      const m = new Map<string, number>();
      for (const { l } of hits) if (keys.every((k) => k === key || test[k](l))) m.set(of(l), (m.get(of(l)) ?? 0) + 1);
      return m;
    };
    const out = hits.filter(({ l }) => keys.every((k) => test[k](l)));
    const sort = f.sort || (found ? 'best' : f.when === 'soon' ? 'oldest' : 'newest');
    out.sort((a, b) => (sort === 'best' ? b.s - a.s : 0) || (sort === 'oldest' ? a.l.net - b.l.net : b.l.net - a.l.net));
    const ahead = found && f.when === 'past' ? hits.filter(({ l }) => keys.every((k) => k === 'when' || test[k](l))).length - out.length : 0;
    return {
      out: out.map((x) => x.l), sort, ahead,
      years: count('year', (l) => String(yearOf(l))), agencies: count('agency', (l) => String(l.agency.id)), rockets: count('rocket', (l) => l.rocket.name), types: count('type', (l) => l.type), outcomes: count('outcome', (l) => l.status),
    };
  }, [list, found, f, limit]);

  const names = useMemo(() => new Map(list.map((l) => [String(l.agency.id), l.agency.name])), [list]);
  const byCount = (m: Map<string, number>, keep: string) => { const a = [...m].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])); if (keep && !m.has(keep)) a.unshift([keep, 0]); return a; };
  const active = (['year', 'agency', 'rocket', 'type', 'outcome'] as const).filter((k) => f[k]);
  const yearName = (y: string) => (y.endsWith('s') ? t.decade(parseInt(y)) : y);
  const chipName = { year: yearName(f.year), agency: names.get(f.agency) ?? f.agency, rocket: f.rocket, type: typeName(lang, f.type), outcome: t.status[f.outcome as 'success'] ?? f.outcome };
  const wanted = useMemo(() => (id ? list.find((l) => l.id === id) ?? null : null), [id, list]);
  const opened = useDetail(wanted, version);
  const decades = [...new Set([...view.years.keys()].map((y) => Math.floor(Number(y) / 10) * 10))].sort((a, b) => b - a);
  const near = f.year ? Math.floor(parseInt(f.year) / 10) * 10 : 0;
  const shownMiles = miles.filter((m) => { const y = new Date(m.net * 1000).getUTCFullYear(); return !near || (y >= near && y < near + 10); });
  // history to browse, while nobody is searching
  const browse = !asked && f.when !== 'soon' && !f.agency && !f.rocket && !f.type && !f.outcome && !f.video;
  const loading = !index && !failed;
  const searching = asked && !text && !textFailed; // names are searched already, descriptions still load

  const Select = ({ k, label, opts }: { k: 'agency' | 'rocket' | 'type' | 'outcome'; label: string; opts: [string, string, number][] }) => (
    <label className={`lx-sel${f[k] ? ' is-on' : ''}`}>
      <span>{label}</span>
      <select value={f[k]} onChange={(e) => set({ [k]: e.target.value })}>
        <option value="">{s.any}</option>
        {opts.map(([v, name, n]) => <option key={v} value={v}>{name} ({num(lang, n)})</option>)}
      </select>
    </label>
  );

  return (
    <>
      <section className="lx-find">
        <div className="wrap">
          <form role="search" className="lx-search" onSubmit={(e) => { e.preventDefault(); input.current?.blur(); }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></svg>
            <input ref={input} type="search" value={f.q} onChange={(e) => set({ q: e.target.value, sort: '' })} placeholder={s.ph} aria-label={s.label} autoComplete="off" spellCheck={false} enterKeyHint="search" />
            {f.q && <button type="button" onClick={() => { set({ q: '', sort: '' }); input.current?.focus(); }}>{s.clear}</button>}
          </form>
          {!f.q && <p className="lx-try"><span>{s.try}</span>{s.chips.map((c) => <button key={c} type="button" onClick={() => set({ q: c, sort: '' })}>{c}</button>)}</p>}

          <div className="lx-bar">
            <div className="lx-seg" role="group" aria-label={s.when}>
              {(['past', 'soon', 'all'] as const).map((w) => <button key={w} type="button" aria-pressed={f.when === w} onClick={() => set({ when: w })}>{s[w]}</button>)}
            </div>
            <button type="button" className="lx-btn lx-bar__more" aria-expanded={more} aria-controls="lx-filters" onClick={() => setMore((m) => !m)}>{s.filters}{active.length > 0 && ` (${active.length})`}</button>
          </div>
          <div className={`lx-filters${more ? ' is-open' : ''}`} id="lx-filters">
            <label className={`lx-sel${f.year ? ' is-on' : ''}`}>
              <span>{s.year}</span>
              <select value={f.year} onChange={(e) => set({ year: e.target.value })}>
                <option value="">{s.any}</option>
                {f.year && !view.years.size && <option value={f.year}>{yearName(f.year)} (0)</option>}
                {decades.map((d) => {
                  const of = [...view.years].filter(([y]) => Math.floor(Number(y) / 10) * 10 === d).sort((a, b) => Number(b[0]) - Number(a[0]));
                  return <optgroup key={d} label={t.decade(d)}><option value={`${d}s`}>{t.decade(d)} ({num(lang, of.reduce((n, [, c]) => n + c, 0))})</option>{of.map(([y, n]) => <option key={y} value={y}>{y} ({num(lang, n)})</option>)}</optgroup>;
                })}
              </select>
            </label>
            {Select({ k: 'agency', label: s.agency, opts: byCount(view.agencies, f.agency).map(([a, n]) => [a, names.get(a) ?? a, n]) })}
            {Select({ k: 'rocket', label: s.rocket, opts: byCount(view.rockets, f.rocket).map(([r, n]) => [r, r, n]) })}
            {Select({ k: 'type', label: s.type, opts: byCount(view.types, f.type).map(([x, n]) => [x, typeName(lang, x), n]) })}
            {Select({ k: 'outcome', label: s.outcome, opts: byCount(view.outcomes, f.outcome).filter(([x]) => x === f.outcome || FINAL.includes(x as 'success')).map(([x, n]) => [x, t.status[x as 'success'] ?? x, n]) })}
            <label className="lx-check"><input type="checkbox" checked={f.video} onChange={(e) => set({ video: e.target.checked })} /><span>{s.video}</span></label>
          </div>
        </div>
      </section>

      {browse && <section className="lx-history">
        <div className="wrap">
          <YearGrid years={years} lang={lang} on={f.year} pick={(year) => set({ year })} />
          {shownMiles.length > 0 && <>
            <h2>{t.miles.title} <small>{near ? t.decade(near) : t.miles.all}</small></h2>
            <ol className="lx-miles" key={near} tabIndex={0} aria-label={t.miles.title}>
              {shownMiles.map((m) => <li key={m.id}><button type="button" onClick={() => open(m.id)}>
                <small>{dateText({ net: m.net, prec: 'day' } as Launch, lang, false)}</small><b>{m.title}</b><span>{m.mission} · {m.rocket}</span>
              </button></li>)}
            </ol>
          </>}
        </div>
      </section>}

      <section className="lx-results">
        <div className="wrap">
          <div className="lx-results__top">
            <h2 aria-live="polite">{loading ? t.loading : failed && !index ? '' : nLaunches(lang, view.out.length)}</h2>
            {index && <label className="lx-sort"><span>{s.sort}</span>
              <select value={view.sort} aria-label={s.sort} onChange={(e) => set({ sort: e.target.value })}>
                {found && <option value="best">{s.best}</option>}<option value="newest">{s.newest}</option><option value="oldest">{s.oldest}</option>
              </select></label>}
          </div>
          {(active.length > 0 || f.video) && (
            <p className="lx-active">
              {active.map((k) => <button key={k} type="button" onClick={() => set({ [k]: '' })}>{chipName[k]}<span aria-hidden="true">×</span></button>)}
              {f.video && <button type="button" onClick={() => set({ video: false })}>{s.video}<span aria-hidden="true">×</span></button>}
              <button type="button" className="lx-active__all" onClick={() => set({ ...EMPTY, q: f.q, sort: f.sort })}>{s.reset}</button>
            </p>
          )}
          {failed && <div className="lx-msg" role="alert"><p>{s.failed}</p><button type="button" className="btn btn--soft" onClick={() => setAttempt((n) => n + 1)}>{s.retry}</button></div>}
          {asked && textFailed && <div className="lx-msg" role="alert"><p>{s.partial}</p><button type="button" className="btn btn--soft" onClick={() => setAttempt((n) => n + 1)}>{s.retry}</button></div>}
          {found?.loose && view.out.length > 0 && <p className="lx-msg">{s.loose}</p>}
          {view.ahead > 0 && <p className="lx-ahead">{s.soonHits} <button type="button" onClick={() => set({ when: 'soon' })}>{nLaunches(lang, view.ahead)} →</button></p>}
          {loading && <ol className="lx-list" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <li key={i} className="lx-row lx-row--ghost"><i /><i /><i /></li>)}</ol>}
          {searching && index && <p className="lx-ahead" role="status">{s.reading}</p>}
          {index && !searching && view.out.length === 0 && <div className="lx-msg lx-msg--none"><b>{s.none}</b><p>{s.noneText}</p>
            {(active.length > 0 || f.video) && <button type="button" className="btn btn--soft" onClick={() => set({ ...EMPTY, q: f.q })}>{s.reset}</button>}</div>}
          <ol className="lx-list">{view.out.slice(0, shown).map((l) => <LaunchRow key={l.id} l={l} lang={lang} now={now} open={open} found={found?.words} version={version} />)}</ol>
          {view.out.length > PAGE && <div className="lx-pager">
            <p>{s.showing} {num(lang, Math.min(shown, view.out.length))} {s.of} {num(lang, view.out.length)}</p>
            {shown < view.out.length && <button type="button" className="btn btn--soft" onClick={() => setShown((n) => n + PAGE)}>{s.more}</button>}
          </div>}
          {id && !opened && index && source.state !== 'loading' && <p className="lx-msg" role="alert">{t.notFound}</p>}
          <SourceLine source={source} lang={lang} now={now} hole={hole} />
        </div>
      </section>
      <LaunchDialog l={opened} lang={lang} now={limit} close={close} />
    </>
  );
}
