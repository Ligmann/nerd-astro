import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import { LANGS, type Lang } from '../site';
import { expand, yearOf, type Launch, type PackedList, type Rocket } from './data.mjs';
import type { Film } from './films';
import { tx } from './i18n';
import { MILESTONES } from './milestones';

// Build time only: files written by scripts/fetch-launches.mjs. The build never touches the network.
const read = <T,>(p: string) => JSON.parse(readFileSync(join(process.cwd(), p), 'utf8')) as T;

export type Meta = { version: string; from: string; synced: string; until?: string; past: number; upcoming: number };
export type AgencyInfo = { id: number; name: string; founded: number | null; about: string; site: string; wiki: string; total: number; ok: number };
export const meta = () => read<Meta>('data/launches/meta.json');
export const synced = () => Date.parse(meta().synced);
/** End of the saved archive: the download date, or earlier when the download was not finished. */
export const covered = () => { const m = meta(); return Date.parse(m.until ?? m.synced); };
export const snapshot = () => read<Launch[]>('data/launches/snapshot.json');
export const agencyInfo = () => read<AgencyInfo[]>('data/launches/agencies.json');
let all: Launch[] | null = null;
/** Every launch without descriptions. */
export const launches = () => (all ??= expand(read<PackedList>('public/data/launches/list.json')));

/** Ids of launches with a checked archive film (public/data/launches/films.json, kept by hand). */
export const filmed = () => [...new Set(read<{ films: Film[] }>('public/data/launches/films.json').films.map((f) => f.launch))];

export const FIRST = 1957;
export type YearRow = { year: number; total: number; failed: number; weeks: number[] };
export function years(): YearRow[] {
  const now = synced() / 1000, rows = new Map<number, YearRow>();
  for (const l of launches()) {
    if (l.net > now) continue;
    const d = new Date(l.net * 1000), year = d.getUTCFullYear();
    if (!rows.has(year)) rows.set(year, { year, total: 0, failed: 0, weeks: Array(53).fill(0) });
    const r = rows.get(year)!;
    r.total++;
    if (l.status === 'failure') r.failed++;
    r.weeks[Math.min(52, Math.floor((d.getTime() - Date.UTC(year, 0, 1)) / (7 * 86400_000)))]++;
  }
  return [...rows.values()].sort((a, b) => b.year - a.year);
}

export type AgencyRow = AgencyInfo & { kind: string; countries: string[]; flown: number; ok20: number; known: number; planned: number; since: number; last: number; perYear: number[]; rockets: { rocket: Rocket; n: number; planned: number }[] };
export function agencies(): AgencyRow[] {
  const now = synced() / 1000, first = FIRST, span = new Date(now * 1000).getUTCFullYear() - first + 1;
  const info = new Map(agencyInfo().map((a) => [a.id, a]));
  const rows = new Map<number, AgencyRow>();
  for (const l of launches()) {
    const i = info.get(l.agency.id);
    if (!i) continue;
    if (!rows.has(i.id)) rows.set(i.id, { ...i, name: l.agency.name, kind: l.agency.kind, countries: l.agency.countries, flown: 0, ok20: 0, known: 0, planned: 0, since: 9999, last: 0, perYear: Array(span).fill(0), rockets: [] });
    const r = rows.get(i.id)!;
    let v = r.rockets.find((x) => x.rocket.id === l.rocket.id);
    if (!v) r.rockets.push((v = { rocket: l.rocket, n: 0, planned: 0 }));
    if (l.net > now) { r.planned++; v.planned++; continue; }
    r.flown++; v.n++; r.last = Math.max(r.last, yearOf(l)); r.since = Math.min(r.since, yearOf(l));
    r.perYear[new Date(l.net * 1000).getUTCFullYear() - first]++;
    if (['success', 'failure', 'partial'].includes(l.status)) r.known++;
    if (l.status === 'success') r.ok20++;
  }
  for (const r of rows.values()) r.rockets.sort((a, b) => b.n - a.n || b.planned - a.planned);
  return [...rows.values()].sort((a, b) => b.flown - a.flown || b.planned - a.planned || a.name.localeCompare(b.name));
}

export type Milestone = { id: string; net: number; title: string; mission: string; rocket: string };
/** Milestones that are in the archive, with captions in one language. */
export function milestones(lang: Lang): Milestone[] {
  const at = new Map(launches().map((l) => [l.id, l])), k = ({ en: 0, pl: 1, de: 2 } as const)[lang];
  return Object.entries(MILESTONES).flatMap(([id, text]) => { const l = at.get(id); return l ? [{ id, net: l.net, title: text[k], mission: l.mission, rocket: l.rocket.name }] : []; }).sort((a, b) => a.net - b.net);
}

export function launchMeta(lang: Lang, page: 'next' | 'archive' | 'agencies'): Metadata {
  const [title, description] = tx(lang).meta[page];
  const path = (l: Lang) => `/${l}/launches/${page === 'next' ? '' : `${page}/`}`;
  return {
    title: `${title} · Nerd Astro`, description,
    alternates: { canonical: path(lang), languages: Object.fromEntries(LANGS.map((l) => [l, path(l)])) },
    openGraph: { title, description, images: ['/img/hero.jpg'], type: 'website', siteName: 'Nerd Astro' },
  };
}
