import type { Lang } from '../site';
const LOCALE: Record<Lang, string> = { en: 'en-GB', pl: 'pl-PL', de: 'de-DE' };
const made = new Map<string, Intl.DateTimeFormat>();
const dtf = (lang: Lang, o: Intl.DateTimeFormatOptions) => { const k = lang + JSON.stringify(o); let f = made.get(k); if (!f) made.set(k, (f = new Intl.DateTimeFormat(LOCALE[lang], o))); return f; };
/** Numbers with a real minus sign and the separators of the language. */
export const num = (lang: Lang, v: number, d = 0) => v.toLocaleString(LOCALE[lang], { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: Math.abs(v) >= 1e4 || lang === 'en' }).replace('-', '−');
export const day = (lang: Lang, t: number, year = true) => dtf(lang, { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) }).format(t);
export const dayShort = (lang: Lang, t: number) => dtf(lang, { weekday: 'short', day: 'numeric', month: 'short' }).format(t);
export const time = (lang: Lang, t: number) => dtf(lang, { hour: '2-digit', minute: '2-digit' }).format(Math.round(t / 60e3) * 60e3);
export const dayTime = (lang: Lang, t: number, year = false) => `${year ? day(lang, t) : dayShort(lang, t)}, ${time(lang, t)}`;
export const monthKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}`; };
export const month = (lang: Lang, m: number) => dtf(lang, { month: 'long' }).format(new Date(2026, m, 15));
export const zoneName = () => Intl.DateTimeFormat().resolvedOptions().timeZone?.replace(/_/g, ' ') ?? 'UTC';
/** 12°34′ N */
export const coord = (lang: Lang, lat: number, lon: number, d = 1) => {
  const w = { en: 'NSEW', pl: 'NSEW', de: 'NSOW' }[lang], a = (v: number, p: string, m: string) => `${num(lang, Math.abs(v), d)}° ${v < 0 ? m : p}`;
  return `${a(lat, w[0], w[1])}, ${a(lon, w[2], w[3])}`;
};
export const fill = (s: string, o: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
