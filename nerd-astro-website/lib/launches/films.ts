'use client';
import { useEffect, useState } from 'react';
import { u } from '../site';
import type { Launch } from './data.mjs';

/**
 * Archive films about launches, chosen and checked by hand: public/data/launches/films.json.
 * The file is separate from the launch data, so `npm run launches` never changes it. Films stay with their owners; we only link to them.
 */
export type Film = {
  /** 8 characters, the launch id of the archive */ launch: string;
  /** for the reader of the file only */ flight: string;
  kind: 'launch' | 'mission' | 'newsreel' | 'documentary' | 'press' | 'memorial';
  title: string; source: string; licence: string; url: string; lang?: string;
  /** flights with deaths: the film never starts by itself */ quiet?: boolean;
};

/** Address of the player, or '' when the film can only be opened on its own page. */
export function embedUrl(f: Film, lang: string): string {
  const yt = /youtube\.com\/watch\?v=([\w-]{11})$/.exec(f.url)?.[1], ia = /archive\.org\/details\/([\w.-]+)$/.exec(f.url)?.[1];
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt}?autoplay=${f.quiet ? 0 : 1}&rel=0&hl=${lang}`;
  return ia ? `https://archive.org/embed/${ia}` : '';
}

let file: Promise<Map<string, Film[]>> | null = null;
const load = () => (file ??= fetch(u('/data/launches/films.json'), { cache: 'no-cache' }).then(async (r) => {
  if (!r.ok) throw new Error(String(r.status));
  const by = new Map<string, Film[]>();
  for (const f of (await r.json() as { films: Film[] }).films) by.set(f.launch, [...(by.get(f.launch) ?? []), f]);
  return by;
}).catch((e) => { file = null; throw e; }));

const NONE: Film[] = [];
/** Films of one launch. `null` while the file loads, 'failed' when it could not be read. */
export function useFilms(l: Launch, now: number): Film[] | null | 'failed' {
  const ask = l.film !== false && l.net < now;
  const [films, setFilms] = useState<Film[] | null | 'failed'>(ask ? null : NONE);
  useEffect(() => {
    if (!ask) { setFilms(NONE); return; }
    let dead = false;
    setFilms(null);
    load().then((m) => !dead && setFilms(m.get(l.id) ?? NONE)).catch(() => !dead && setFilms('failed'));
    return () => { dead = true; };
  }, [ask, l.id]);
  return films;
}
