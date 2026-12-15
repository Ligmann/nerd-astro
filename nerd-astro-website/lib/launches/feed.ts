'use client';
import { useEffect, useMemo, useState } from 'react';
import { fromApi, type Launch } from './data.mjs';

/**
 * Fresh launches from our own server: scripts/fetch-launches-live.mjs asks Launch Library 2 (The Space Devs) every 15 minutes
 * (every 10 around a launch) and writes launches-live.json next to the orbit data. Visitors never contact The Space Devs.
 * The file is read again every 3 minutes (every minute around a launch); the server answers 304 when nothing changed.
 * A file older than an hour is still used when it is newer than the data built into the page, with its date on the page.
 * Without the file, or when it cannot be read, the page shows the data built into it, also with its date.
 */
const ORBIT = process.env.NEXT_PUBLIC_ORBIT_DATA || '';
export const LIVE = process.env.NEXT_PUBLIC_LAUNCHES_DATA || (ORBIT.includes('/') ? ORBIT.replace(/[^/]*$/, 'launches-live.json') : '');
const MIN = 60_000;
/** The server writes the file every 15 minutes: up to three missed runs still count as live. */
const FRESH = 60 * MIN;
type Part = { at: number; list: Launch[]; total: number };
type Store = { feed?: Part; gap?: Part & { since: number } };
export type Source = { state: 'loading' | 'live' | 'saved'; at: number };

/** Throws on a file that is not ours; skips single records that cannot be read. */
function parse(d: unknown): Store {
  const f = d as { v?: number; next?: { at?: number; total?: number; list?: unknown[] }; recent?: { at?: number; total?: number; since?: number; list?: unknown[] } | null };
  const part = (p: typeof f.next) => {
    if (!p || !Number.isFinite(p.at) || !Array.isArray(p.list)) return undefined;
    const list = p.list.flatMap((r) => { try { const l = fromApi(r); return l.id.length === 8 && Number.isFinite(l.net) ? [l] : []; } catch { return []; } });
    return { at: p.at as number, list, total: Number.isFinite(p.total) ? p.total as number : list.length };
  };
  const feed = f?.v === 1 ? part(f.next) : undefined;
  if (!feed?.list.length) throw new Error('not a launch file');
  const gap = part(f.recent ?? undefined);
  return { feed: { ...feed, list: feed.list.sort((a, b) => a.net - b.net) }, gap: gap && Number.isFinite(f.recent?.since) ? { ...gap, since: f.recent!.since as number } : undefined };
}

// one copy for all pages of the section that are open in this tab
let memory: Store = {};
let checked = 0;
let running: Promise<boolean> | null = null;
const busyTime = (list: Launch[]) => { const t = Date.now() / 1000; return list.some((l) => l.live || (l.net > t - 3600 && l.net < t + 2700)); };

function refresh(): Promise<boolean> {
  if (!LIVE) return Promise.resolve(false);
  running ??= (async () => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20_000);
    try {
      const r = await fetch(LIVE, { signal: ctl.signal, cache: 'no-cache' });
      if (!r.ok) throw new Error(String(r.status));
      memory = parse(await r.json());
      return true;
    } catch { return false; } finally { clearTimeout(timer); checked = Date.now(); }
  })().finally(() => { running = null; });
  return running;
}

/**
 * base: launches built into the page (or the archive). Returns them with the newer API records on top, ordered by time.
 * covered: the end of the saved archive, earlier than `synced` while its first download is not finished.
 * Scheduled launches the API no longer lists in its time range were moved or cancelled, so they are dropped.
 */
export function useFeed(base: Launch[], synced: number, covered = synced) {
  const [store, setStore] = useState<Store>(memory);
  const [state, setState] = useState<Source['state']>('loading');
  useEffect(() => {
    let dead = false;
    try { localStorage.removeItem('na-launches-1'); } catch { /* blocked */ } // answers kept by the old version of the page
    const fresh = () => !!memory.feed && Date.now() - memory.feed.at < FRESH;
    const run = async () => {
      if (document.hidden) return;
      const wait = (memory.feed && busyTime(memory.feed.list) ? 1 : 3) * MIN;
      if (!checked || Date.now() - checked >= wait) await refresh(); else if (running) await running;
      if (dead) return;
      setStore(memory);
      setState(fresh() ? 'live' : 'saved');
    };
    run();
    const id = setInterval(run, MIN);
    document.addEventListener('visibilitychange', run);
    return () => { dead = true; clearInterval(id); document.removeEventListener('visibilitychange', run); };
  }, []);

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
    // the file covers the last 45 days: older launches missing from the archive of the page are a hole
    const hole: [number, number] | null = gap
      ? (gap.total > gap.list.length && gap.list.length ? [covered, gap.list[gap.list.length - 1].net * 1000] : gap.since > covered ? [covered, gap.since] : null)
      : covered < synced ? [covered, synced] : null;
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
