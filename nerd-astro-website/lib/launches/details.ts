'use client';
import { useEffect, useState, type RefObject } from 'react';
import { u } from '../site';
import { detail, yearOf, type Launch, type YearFile } from './data.mjs';

/** A file of the saved archive. The version keeps files of different downloads apart in the browser cache. */
export async function archiveFile<T>(name: string, version: string): Promise<T> {
  const r = await fetch(u(`/data/launches/${name}?v=${version}`));
  if (!r.ok) throw new Error(String(r.status));
  return await r.json() as T;
}

// descriptions, videos and crews, one file per year, asked for once
const years = new Map<number, Promise<YearFile>>(), ready = new Map<number, YearFile>();
function load(year: number, version: string) {
  if (!years.has(year)) {
    const p = archiveFile<YearFile>(`y/${year}.json`, version).then((f) => { ready.set(year, f); return f; });
    p.catch(() => years.delete(year)); // try again next time
    years.set(year, p);
  }
  return years.get(year)!;
}

/** The launch with its details. They are loaded when `near` comes close to the screen, or at once without it. */
export function useDetail(l: Launch | null, version?: string, near?: RefObject<Element | null>): Launch | null {
  const [, again] = useState(0);
  const missing = !!l && l.loaded === false && !!version, year = l ? yearOf(l) : 0;
  useEffect(() => {
    if (!missing || ready.has(year)) return;
    let dead = false;
    const go = () => { load(year, version!).then(() => !dead && again((n) => n + 1)).catch(() => { /* the row stays without a description */ }); };
    if (!near?.current) { go(); return () => { dead = true; }; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '250px' });
    io.observe(near.current);
    return () => { dead = true; io.disconnect(); };
  }, [missing, year, version, near]);
  return missing ? detail(l, ready.get(year)) : l;
}
