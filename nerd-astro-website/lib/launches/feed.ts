'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fromApi, type Launch } from './data.mjs';

/**
 * Fresh launches from Launch Library 2 (The Space Devs), straight from the visitor's browser.
 * The free API allows 15 requests per hour per address, so every answer is kept in localStorage and shared by all
 * pages of the section: 15 minutes normally, 5 minutes around a launch. When the API is down or the limit is used up,
 * the last stored answer or the data built into the page is shown, with its date.
 */
const API = 'https://ll.thespacedevs.com/2.3.0/launches/';
const KEY = 'na-launches-1';
const MIN = 60_000;
type Part = { at: number; list: Launch[]; total: number };
type Store = { feed?: Part; gap?: Part & { since: number }; retryAt?: number };
export type Source = { state: 'loading' | 'live' | 'saved' | 'limited'; at: number };

const load = (): Store => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store; } catch { return {}; } };
let memory: Store | null = null; // private mode: no localStorage
const save = (s: Store) => { memory = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* full or blocked */ } };
const read = () => (memory ? { ...load(), ...memory } : load());
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16) + ':00Z';

class Limited extends Error { constructor(public wait: number) { super('limit'); } }

async function ask(q: Record<string, string>): Promise<Part> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20_000);
  try {
    const r = await fetch(`${API}?${new URLSearchParams({ mode: 'detailed', ...q })}`, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.status === 429) throw new Limited(Number(r.headers.get('retry-after')) || 900);
    if (!r.ok) throw new Error(String(r.status));
    const d = await r.json() as { count: number; results: unknown[] };
    return { at: Date.now(), list: d.results.map(fromApi), total: d.count };
  } finally { clearTimeout(timer); }
}

const busyTime = (list: Launch[]) => { const t = Date.now() / 1000; return list.some((l) => l.live || (l.net > t - 3600 && l.net < t + 2700)); };
let running: Promise<'ok' | 'limited' | 'down'> | null = null;

function refresh(covered: number): Promise<'ok' | 'limited' | 'down'> {
  running ??= (async () => {
    const s = read(), now = Date.now();
    if (s.retryAt && s.retryAt > now) return 'limited';
    try {
      if (!s.feed || now - s.feed.at > (busyTime(s.feed.list) ? 5 : 15) * MIN) {
        s.feed = await ask({ ordering: 'net', net__gte: iso(now - 2 * 86400_000), limit: '40' });
        save({ ...s, retryAt: 0 });
      }
      // launches flown since the archive file was made; results often change for a few days, hence the margin
      const since = covered - 5 * 86400_000;
      if (!s.gap || s.gap.since !== since || now - s.gap.at > 360 * MIN) {
        s.gap = { ...await ask({ ordering: '-net', net__gte: iso(since), net__lt: iso(now), limit: '60' }), since };
        save({ ...s, retryAt: 0 });
      }
      return 'ok';
    } catch (e) {
      const limited = e instanceof Limited;
      save({ ...s, retryAt: now + (limited ? Math.min(e.wait, 3600) * 1000 : 2 * MIN) });
      return limited ? 'limited' : 'down';
    }
  })().finally(() => { running = null; });
  return running;
}

/**
 * base: launches built into the page (or the archive). Returns them with the newer API records on top, ordered by time.
 * covered: the end of the saved archive, earlier than `synced` while its first download is not finished.
 * Scheduled launches the API no longer lists in its time range were moved or cancelled, so they are dropped.
 */
export function useFeed(base: Launch[], synced: number, covered = synced) {
  const [store, setStore] = useState<Store>({});
  const [state, setState] = useState<Source['state']>('loading');
  const last = useRef('');
  useEffect(() => {
    let dead = false;
    const run = async () => {
      if (document.hidden) return;
      const s0 = read();
      if (s0.feed) setStore(s0);
      const r = await refresh(covered);
      if (dead) return;
      const s = read();
      const sig = `${s.feed?.at}/${s.gap?.at}`;
      if (sig !== last.current) { last.current = sig; setStore(s); }
      // a short failure is not worth a warning while the stored answer is still recent
      const recent = s.feed && Date.now() - s.feed.at < 30 * MIN;
      setState(r === 'ok' || recent ? 'live' : r === 'limited' ? 'limited' : 'saved');
    };
    run();
    const id = setInterval(run, MIN);
    document.addEventListener('visibilitychange', run);
    return () => { dead = true; clearInterval(id); document.removeEventListener('visibilitychange', run); };
  }, [covered]);

  return useMemo(() => {
    const feed = store.feed && store.feed.at > synced ? store.feed : undefined;
    const gap = store.gap && store.gap.at > synced ? store.gap : undefined;
    const m = new Map(base.map((l) => [l.id, l]));
    if (feed?.list.length) {
      const a = feed.at / 1000 - 2 * 86400, b = feed.list[feed.list.length - 1].net;
      for (const l of base) if (l.net > a && l.net < b) m.delete(l.id);
    }
    for (const l of gap?.list ?? []) m.set(l.id, l);
    for (const l of feed?.list ?? []) m.set(l.id, l);
    const list = [...m.values()].sort((x, y) => x.net - y.net);
    const hole: [number, number] | null = gap ? (gap.total > gap.list.length ? [covered, gap.list[gap.list.length - 1].net * 1000] : null) : covered < synced ? [covered, synced] : null;
    return { list, source: { state, at: feed?.at ?? synced } as Source, hole };
  }, [base, store, state, synced, covered]);
}

/** Seconds since 1970, ticking; 0 until the page is running in the browser (the first render must match the server). */
export function useNow(every = 1000) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    tick();
    const id = setInterval(tick, every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}
