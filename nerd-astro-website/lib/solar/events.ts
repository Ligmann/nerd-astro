// Events of the planets 1700 to 2200 (public/data/planets/events.bin.gz, made by scripts/make-planet-events.mjs) and calendar files made from them.
import { Reader } from '../trajectory/path.mjs';
import type { Planet } from '../trajectory/sky';
import type { Wanderer } from './skymap';
import type { Sight } from './map';

export const KINDS = ['opposition', 'conjunction', 'inferior', 'east', 'west', 'transit', 'meeting', 'group', 'perihelion', 'aphelion', 'rings', 'ringsun', 'closest'] as const;
export type EventKind = (typeof KINDS)[number];
const BITS: Planet[] = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
/** v: distance in au, angle or width in degrees; sun: angle from the Sun; first, last: minutes from the start of a transit to its middle and from there to its end */
export interface PlanetEvent { id: string; kind: EventKind; t: number; b: Planet[]; v: number; sun?: number; first?: number; last?: number }
export type Category = 'meeting' | 'opposition' | 'elongation' | 'sun' | 'transit' | 'group' | 'rings' | 'orbit';
export const CATEGORY: Record<EventKind, Category> = { opposition: 'opposition', conjunction: 'sun', inferior: 'sun', east: 'elongation', west: 'elongation', transit: 'transit', meeting: 'meeting', group: 'group', perihelion: 'orbit', aphelion: 'orbit', rings: 'rings', ringsun: 'rings', closest: 'opposition' };
export const CATEGORIES: Category[] = ['meeting', 'opposition', 'elongation', 'transit', 'group', 'rings', 'sun', 'orbit'];

/** A .gz file from this site. Some servers unpack it on the way: look at the first bytes. */
export async function load(path: string, v = '1'): Promise<Uint8Array> {
  const r = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}${path}?v=${v}`); if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  return b[0] === 0x1f && b[1] === 0x8b ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b;
}
export async function loadEvents(): Promise<PlanetEvent[]> {
  const r = new Reader(await load('/data/planets/events.bin.gz', '2')), n = r.int(), out: PlanetEvent[] = []; let m = 0;
  for (let i = 0; i < n; i++) {
    const kind = KINDS[r.int()], bits = r.int(); m += r.int(); const b = BITS.filter((_, k) => bits >> k & 1), e: PlanetEvent = { id: `${kind}-${b.join('-')}-${new Date(Date.UTC(1700, 0, 1) + m * 6e4).toISOString().slice(0, 10)}`, kind, t: Date.UTC(1700, 0, 1) + m * 6e4, b, v: r.int() / 1e4 };
    if (kind === 'meeting' || kind === 'group') e.sun = r.int() / 10; else if (kind === 'transit') { e.first = r.int() / 10; e.last = r.int() / 10; } else if (kind.startsWith('ring')) { e.sun = e.v; e.v = 0; }
    out.push(e);
  }
  return out;
}
/** Where to look on the map and in the sky for an event. */
export function look(e: PlanetEvent): { sight: Sight | null; focus: Wanderer[]; wide: number } {
  const b = e.b.filter((x) => x !== 'earth') as Wanderer[], to = [...b] as string[];
  switch (e.kind) {
    case 'opposition': case 'closest': return { sight: { to, sun: true }, focus: b, wide: 50 };
    case 'conjunction': case 'inferior': return { sight: { to, sun: true }, focus: [...b, 'sun'], wide: 24 };
    case 'east': case 'west': return { sight: { to, sun: true }, focus: [...b, 'sun'], wide: Math.max(50, e.v * 1.7) };
    case 'transit': return { sight: { to, sun: true }, focus: ['sun', ...b], wide: 1.3 };
    case 'meeting': return { sight: { to }, focus: b, wide: Math.max(0.12, e.v * 5) };
    case 'group': return { sight: { to }, focus: b, wide: Math.max(16, e.v * 1.5) };
    case 'rings': case 'ringsun': return { sight: { to, sun: true }, focus: b, wide: 0.06 };
    default: return b.length ? { sight: { to }, focus: b, wide: 40 } : { sight: null, focus: [], wide: 120 };
  }
}
/** Can it be seen with the naked eye, away from the light of the Sun? */
export const visible = (e: PlanetEvent) => !e.b.some((x) => x === 'uranus' || x === 'neptune') && (e.sun === undefined || e.sun > 15);

/* ---------- calendar ---------- */
const two = (n: number) => String(n).padStart(2, '0'), stamp = (t: number) => { const d = new Date(t); return `${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}T${two(d.getUTCHours())}${two(d.getUTCMinutes())}00Z`; };
const safe = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
/** Lines of at most 75 bytes, as RFC 5545 asks. */
const fold = (line: string) => { const enc = new TextEncoder(); let out = '', n = 0; for (const ch of line) { const k = enc.encode(ch).length; if (n + k > 73) { out += '\r\n '; n = 1; } out += ch; n += k; } return out; };
export interface Entry { id: string; title: string; text: string; from: number; to?: number; /** a whole day, in UTC */ day?: boolean; url?: string }
export function ics(list: Entry[], name: string, now = Date.now()): string {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nerd Astro//Solar System//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${safe(name)}`];
  for (const e of list) L.push('BEGIN:VEVENT', `UID:${e.id}@nerd-astro`, `DTSTAMP:${stamp(now)}`, ...(e.day ? [`DTSTART;VALUE=DATE:${stamp(e.from).slice(0, 8)}`, `DTEND;VALUE=DATE:${stamp(e.from + 864e5).slice(0, 8)}`] : [`DTSTART:${stamp(e.from)}`, `DTEND:${stamp(e.to ?? e.from + 36e5)}`]), `SUMMARY:${safe(e.title)}`, `DESCRIPTION:${safe(e.text)}`, ...(e.url ? [`URL:${e.url}`] : []), 'TRANSP:TRANSPARENT', 'END:VEVENT');
  return [...L, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
export function download(name: string, text: string) { const a = document.createElement('a'), h = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' })); a.href = h; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(h), 2000); }
export function nearest(list: { t: number }[], t: number): number { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m].t < t) a = m + 1; else b = m; } return a; }
