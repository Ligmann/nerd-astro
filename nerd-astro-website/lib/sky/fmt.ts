// Numbers, angles and local times. Times are always for the time zone of the chosen place, not of the device.
import type { Lang } from '../site';

export const num = (x: number, l: Lang, d = 0) => x.toLocaleString(l, { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: Math.abs(x) >= 10000 }).replace('-', '−');
/** A value with a sensible number of digits. */
export const sig = (x: number, l: Lang, n = 3) => x.toLocaleString(l, { maximumSignificantDigits: n, useGrouping: Math.abs(x) >= 10000 }).replace('-', '−');
export const deg = (x: number, l: Lang, d = 0) => `${num(x, l, d)}°`;
export const raText = (deg: number, s = true) => { const t = Math.round(((deg % 360 + 360) % 360) / 15 * (s ? 3600 : 60)) % (s ? 86400 : 1440), p = (x: number) => String(x).padStart(2, '0'); return s ? `${p(Math.floor(t / 3600))}h ${p(Math.floor(t / 60) % 60)}m ${p(t % 60)}s` : `${p(Math.floor(t / 60))}h ${p(t % 60)}m`; };
export const decText = (d: number, s = true) => { const t = Math.round(Math.abs(d) * (s ? 3600 : 60)), p = (x: number) => String(x).padStart(2, '0'), g = d < 0 ? '−' : '+'; return s ? `${g}${p(Math.floor(t / 3600))}° ${p(Math.floor(t / 60) % 60)}′ ${p(t % 60)}″` : `${g}${p(Math.floor(t / 60))}° ${p(t % 60)}′`; };
export const size = (arcmin: number, l: Lang) => (arcmin >= 90 ? `${sig(arcmin / 60, l, 2)}°` : arcmin >= 1 ? `${sig(arcmin, l, 3)}′` : `${sig(arcmin * 60, l, 3)}″`);
const DIRS = { en: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'], de: ['N', 'NNO', 'NO', 'ONO', 'O', 'OSO', 'SO', 'SSO', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'] };
export const compass = (az: number, l: Lang) => DIRS[l === 'de' ? 'de' : 'en'][Math.round(az / 22.5) % 16];

const cache = new Map<string, Intl.DateTimeFormat>();
const df = (l: string, tz: string, o: Intl.DateTimeFormatOptions) => { const k = l + tz + JSON.stringify(o); let f = cache.get(k); if (!f) { f = new Intl.DateTimeFormat(l === 'en' ? 'en-GB' : l, { ...o, timeZone: tz, hourCycle: o.hour ? 'h23' : undefined }); cache.set(k, f); } return f; };
export const time = (ms: number, tz: string, l: Lang, sec = false) => df(l, tz, { hour: '2-digit', minute: '2-digit', ...(sec ? { second: '2-digit' } : {}) }).format(ms);
export const day = (ms: number, tz: string, l: Lang, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) => df(l, tz, o).format(ms);
export const dayTime = (ms: number, tz: string, l: Lang) => `${day(ms, tz, l, { day: 'numeric', month: 'short' })}, ${time(ms, tz, l)}`;

export type Local = { y: number; mo: number; d: number; h: number; mi: number; s: number };
export function toLocal(ms: number, tz: string): Local {
  const p = Object.fromEntries(df('en-US', tz, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', era: 'short' }).formatToParts(ms).map((x) => [x.type, x.value]));
  return { y: p.era === 'BC' ? 1 - +p.year : +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
}
const utc = (x: Local) => { const t = new Date(0); t.setUTCFullYear(x.y, x.mo - 1, x.d); t.setUTCHours(x.h, x.mi, x.s, 0); return t.getTime(); };
/** Moment of a local clock time. In the hour that a clock change skips, the time after it. */
export function fromLocal(x: Local, tz: string): number { const w = utc(x); let t = w; for (let i = 0; i < 3; i++) t = w - (utc(toLocal(t, tz)) - Math.floor(t / 1000) * 1000); return t; }
const pad = (x: number, n = 2) => String(Math.abs(x)).padStart(n, '0');
export const isoLocal = (ms: number, tz: string) => { const x = toLocal(ms, tz); return { date: `${pad(x.y, 4)}-${pad(x.mo)}-${pad(x.d)}`, time: `${pad(x.h)}:${pad(x.mi)}` }; };
export function fromIso(date: string, clock: string, tz: string): number | null { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date), t = /^(\d\d):(\d\d)/.exec(clock); return m && t && +m[1] > 0 ? fromLocal({ y: +m[1], mo: +m[2], d: +m[3], h: +t[1], mi: +t[2], s: 0 }, tz) : null; }
/** Offset from UTC like "UTC+1". */
export const offset = (ms: number, tz: string) => { const m = Math.round((utc(toLocal(ms, tz)) - ms) / 6e4), a = Math.abs(m); return m ? `UTC${m < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? `:${pad(a % 60)}` : ''}` : 'UTC'; };
