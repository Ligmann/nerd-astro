// Choosing a place without asking any server: towns from GeoNames in a file of this site, the world map from Natural Earth.
import { loadJson, once } from './data';
import type { Place } from './ephem';
import { fold, near } from './objects';
import type { Lang } from '../site';
import { RAD } from './vec';

const IX = { en: 0, pl: 1, de: 2 };
type Raw = { tz: string[]; cc: string[]; a1: string[]; n: string; alt: string; la: number[]; lo: number[]; el: number[]; t: number[]; c: number[]; a: number[]; p: number[] };
export type Towns = { n: number; name: string[]; alt: string[]; key: string[]; raw: Raw };
export const loadTowns = (): Promise<Towns> => once('towns', async () => { const raw = await loadJson<Raw>('places-v1.bin'), name = raw.n.split('\n'), alt = raw.alt.split('\n'); return { n: name.length, name, alt, key: name.map((x, i) => `|${fold(x)}|${alt[i] ? `${fold(alt[i])}|` : ''}`), raw }; });
const nameOf = (t: Towns, i: number, l: Lang) => t.alt[i]?.split('|')[IX[l]] || t.name[i];
const countries = new Map<Lang, Intl.DisplayNames>();
const country = (cc: string, l: Lang) => { let d = countries.get(l); if (!d) countries.set(l, d = new Intl.DisplayNames(l, { type: 'region' })); try { return d.of(cc) ?? cc; } catch { return cc; } };
export const townPlace = (t: Towns, i: number, l: Lang): Place => ({ lat: t.raw.la[i] / 1000, lon: t.raw.lo[i] / 1000, alt: Math.max(-430, t.raw.el[i]), name: nameOf(t, i, l), tz: t.raw.tz[t.raw.t[i]] });
const SAME = { en: '', pl: 'US CA AU', de: 'US CA AU DE AT CH' };           // region names in the file are English: shown only where they read the same
export const townLine = (t: Towns, i: number, l: Lang) => { const cc = t.raw.cc[t.raw.c[i]], la = t.raw.la[i] / 1000, lo = t.raw.lo[i] / 1000, d = (x: number) => Math.abs(x).toLocaleString(l, { maximumFractionDigits: 1 }); return [l === 'en' || SAME[l].includes(cc) ? t.raw.a[i] >= 0 && t.raw.a1[t.raw.a[i]] : '', country(cc, l), `${d(la)}° ${la < 0 ? 'S' : 'N'} ${d(lo)}° ${lo < 0 ? 'W' : l === 'de' ? 'O' : 'E'}`].filter(Boolean).join(', '); };
/** Towns are sorted by size, so the first matches are the biggest. */
export function findTowns(t: Towns, q: string, max = 8): number[] {
  const [a, b] = q.split(',').map((x) => fold(x.trim())); if (!a) return []; const start: number[] = [], part: number[] = [], ok = (i: number) => !b || (['en', 'pl', 'de'] as const).some((l) => fold(townLine(t, i, l)).includes(b));
  for (let i = 0; i < t.n && start.length < max; i++) { const k = t.key[i]; if (k.includes(`|${a}`)) { if (ok(i)) (k.includes(`|${a}|`) ? start.splice(start.filter((x) => t.key[x].includes(`|${a}|`)).length, 0, i) : start.push(i)); } else if (a.length > 2 && part.length < max && k.includes(a) && ok(i)) part.push(i); }
  const out = [...start, ...part].slice(0, max); if (out.length || a.length < 4) return out;
  const L: [number, number][] = []; for (let i = 0; i < t.n; i++) for (const w of t.key[i].split('|')) if (w && Math.abs(w.length - a.length) < 3) { const d = near(a, w, a.length < 7 ? 1 : 2); if (d < 3) { L.push([d + i / t.n, i]); break; } } return L.sort((x, y) => x[0] - y[0]).slice(0, max).map((x) => x[1]);
}
/** The nearest town gives the time zone and the name for a point of the map or from GPS. */
export function nearest(t: Towns, lat: number, lon: number): { i: number; km: number } { let b = 0, d = -2; const s = Math.sin(lat * RAD), c = Math.cos(lat * RAD); for (let i = 0; i < t.n; i++) { const la = t.raw.la[i] / 1000 * RAD, q = s * Math.sin(la) + c * Math.cos(la) * Math.cos((t.raw.lo[i] / 1000 - lon) * RAD); if (q > d) { d = q; b = i; } } return { i: b, km: Math.acos(Math.min(1, d)) * 6371 }; }
/** On the open sea there is no town near: use the time zone of the longitude. */
export async function placeAt(lat: number, lon: number, alt: number | null, l: Lang, near: (n: string) => string, mine: string): Promise<Place> { const t = await loadTowns(), { i, km } = nearest(t, lat, lon), h = -Math.round(lon / 15); return { lat, lon, alt: Math.round(alt ?? (km < 30 ? Math.max(0, t.raw.el[i]) : 0)), name: km < 60 ? near(nameOf(t, i, l)) : mine, tz: km < 600 ? t.raw.tz[t.raw.t[i]] : h ? `Etc/GMT${h > 0 ? '+' : ''}${h}` : 'UTC' }; }

const HOME: Record<Lang, Place> = { pl: { lat: 52.23, lon: 21.01, alt: 110, name: 'Warszawa', tz: 'Europe/Warsaw', guess: true }, de: { lat: 52.52, lon: 13.41, alt: 40, name: 'Berlin', tz: 'Europe/Berlin', guess: true }, en: { lat: 51.51, lon: -0.13, alt: 25, name: 'London', tz: 'Europe/London', guess: true } };
/** First visit: the largest town in the time zone of the browser. */
export async function guessPlace(l: Lang): Promise<Place> {
  try { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; if (tz === HOME[l].tz) return HOME[l]; const z = (await once('zones', () => loadJson<Record<string, [string, number, number, number]>>('zones-v1.bin')))[tz]; if (z) return { lat: z[1], lon: z[2], alt: Math.max(0, z[3]), name: z[0].split('|')[IX[l]], tz, guess: true }; } catch { /* the default of the language */ }
  return HOME[l];
}
export type World = { land: Float32Array[]; edge: Float32Array[] };
const open = (k: number) => (l: number[]) => { const o = new Float32Array(l.length); let x = 0, y = 0; for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; o[i] = x / k; o[i + 1] = y / k; } return o; };
export const loadWorld = (): Promise<World> => once('world', async () => { const d = await loadJson<{ k: number; land: number[][]; edge: number[][] }>('world-v1.bin'); return { land: d.land.map(open(d.k)), edge: d.edge.map(open(d.k)) }; });
