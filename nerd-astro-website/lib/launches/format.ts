import type { Lang } from '../site';
import type { Launch, Status } from './data.mjs';
import { LOCALE, tx } from './i18n';

export const FINAL: Status[] = ['success', 'failure', 'partial'];
/** Time known well enough for a clock and a countdown. */
export const hasClock = (l: Launch) => l.prec === 'second' || l.prec === 'minute' || l.prec === 'hour';

/** What to show as the state: a planned launch whose time has passed is waiting for its result. */
export function shownStatus(l: Launch, now: number): Status | 'wait' {
  return ['go', 'tbc', 'tbd', 'hold'].includes(l.status) && hasClock(l) && l.net < now ? 'wait' : l.status;
}
export const tone = (s: Status | 'wait') => (s === 'success' || s === 'go' || s === 'deployed' ? 'good' : s === 'failure' ? 'bad' : s === 'partial' || s === 'hold' ? 'warn' : s === 'flight' ? 'live' : 'idle');

const cache = new Map<string, Intl.DateTimeFormat>();
/** local=false keeps UTC: used for the first render (same on the server) and for dates without a clock. */
export function dtf(lang: Lang, o: Intl.DateTimeFormatOptions, local: boolean) {
  const k = lang + local + JSON.stringify(o);
  if (!cache.has(k)) cache.set(k, new Intl.DateTimeFormat(LOCALE[lang], local ? o : { ...o, timeZone: 'UTC' }));
  return cache.get(k)!;
}

/** Date in the precision the source really has: never a made-up day or hour. */
export function dateText(l: Launch, lang: Lang, local: boolean): string {
  const d = new Date(l.net * 1000), y = d.getUTCFullYear(), t = tx(lang);
  if (hasClock(l)) return dtf(lang, { day: 'numeric', month: 'long', year: 'numeric' }, local).format(d);
  if (l.prec === 'day') return dtf(lang, { day: 'numeric', month: 'long', year: 'numeric' }, false).format(d);
  if (l.prec === 'week') return `${t.week} ${dtf(lang, { day: 'numeric', month: 'long', year: 'numeric' }, false).format(d)}`;
  if (l.prec === 'month') return dtf(lang, { month: 'long', year: 'numeric' }, false).format(d);
  if (l.prec === 'quarter') return t.q(Math.floor(d.getUTCMonth() / 3) + 1, y);
  if (l.prec === 'half') return t.half(d.getUTCMonth() < 6 ? 1 : 2, y);
  return String(y);
}
export function clockText(l: Launch, lang: Lang, local: boolean): string {
  if (!hasClock(l)) return '';
  return `${l.prec === 'hour' ? '~' : ''}${dtf(lang, { hour: '2-digit', minute: '2-digit' }, local).format(l.net * 1000)}`;
}
export function zoneText(lang: Lang, local: boolean, at: number): string {
  return dtf(lang, { timeZoneName: 'short', hour: 'numeric' }, local).formatToParts(at * 1000).find((p) => p.type === 'timeZoneName')?.value ?? 'UTC';
}
export const countryName = (lang: Lang, code: string) => { try { return new Intl.DisplayNames([LOCALE[lang]], { type: 'region' }).of(code) ?? code; } catch { return code; } };

/** The broadcast to offer first, and how to call it. */
export function mainVideo(l: Launch, now: number) {
  const v = l.videos.find((x) => x.live) ?? l.videos[0];
  if (!v) return null;
  const live = l.live || v.live;
  const past = FINAL.includes(l.status) || l.net < now - 6 * 3600;
  return { v, live, label: live ? 'live' as const : past ? (v.kind === 'recap' ? 'summary' as const : 'replay' as const) : 'stream' as const };
}
