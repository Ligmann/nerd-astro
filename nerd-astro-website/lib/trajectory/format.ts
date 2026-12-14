// Numbers and dates of the solar system page.
import { AU, LIGHT } from './path.mjs';
import type { Lang } from '../site';
import type { Moment } from './data';
import type { Text } from './text';

export const LOCALE: Record<Lang, string> = { en: 'en-GB', pl: 'pl-PL', de: 'de-DE' };
const cache = new Map<string, Intl.DateTimeFormat>();
function dtf(lang: Lang, o: Intl.DateTimeFormatOptions) { const k = lang + JSON.stringify(o); let f = cache.get(k); if (!f) cache.set(k, (f = new Intl.DateTimeFormat(LOCALE[lang], { timeZone: 'UTC', ...o }))); return f; }
export const day = (lang: Lang, t: number, short = false) => dtf(lang, { day: 'numeric', month: short ? 'short' : 'long', year: 'numeric' }).format(t);
export const clock = (lang: Lang, t: number) => dtf(lang, { hour: '2-digit', minute: '2-digit' }).format(t);
/** Date of an event with the precision of its source. */
export function when(lang: Lang, m: Moment): string {
  const n = m.text.length;
  if (n === 4) return m.text;
  if (n === 7) return dtf(lang, { month: 'long', year: 'numeric' }).format(m.t);
  return n > 10 ? `${day(lang, m.t, true)}, ${clock(lang, m.t)} UTC` : day(lang, m.t, true);
}
const nf = (lang: Lang, x: number, d: number) => x.toLocaleString(LOCALE[lang], { minimumFractionDigits: d, maximumFractionDigits: d });
/** Distance as [number, unit, second line]. */
export function far(lang: Lang, t: Text, km: number): [string, string, string] {
  const au = `${nf(lang, km / AU, km > 10 * AU ? 1 : km > 0.1 * AU ? 2 : 4)} ${t.unit.au}`;
  if (km < 2e6) return [nf(lang, km < 1e5 ? Math.round(km) : Math.round(km / 100) * 100, 0), t.unit.km, km > 1e6 ? au : ''];
  return [nf(lang, km / 1e6, km < 1e8 ? 1 : 0), t.unit.mkm, au];
}
export const kms = (lang: Lang, v: number) => nf(lang, v, v < 10 ? 2 : 1);
/** Time a radio signal needs. */
export function signal(lang: Lang, t: Text, km: number): [string, string] {
  const s = km / LIGHT, U = t.unit;
  if (s < 1) return [U.under, ''];
  if (s < 90) return [nf(lang, s, s < 10 ? 1 : 0), U.s];
  if (s < 5400) return [nf(lang, s / 60, s < 600 ? 1 : 0), U.min];
  const m = Math.round(s / 60); return [`${Math.floor(m / 60)} ${U.hh} ${m % 60}`, U.min];
}
export const count = (lang: Lang, n: number) => nf(lang, n, 0);
/** Small letters without marks, for the search. */
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ'ʻ’]/g, '').replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/[-–/().]/g, ' ');
