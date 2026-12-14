'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DAY } from '@/lib/moon/astro';
import { fill, zoneName } from '@/lib/moon/format';
import { EVENT_TEXT } from '@/lib/moon/text-events';
import type { Lang } from '@/lib/site';
import Place from './Place';

/** The current time, known only in the browser (null while the page is built). */
export function useNow() { const [n, set] = useState<number | null>(null); useEffect(() => set(Date.now()), []); return n; }
/** "in 10 days", counted in calendar days. */
export function When({ t, now, lang }: { t: number; now: number; lang: Lang }) {
  const x = EVENT_TEXT[lang], d = Math.round((new Date(t).setHours(12, 0, 0, 0) - new Date(now).setHours(12, 0, 0, 0)) / DAY);
  return <>{d === 0 ? x.now : d === 1 ? x.tomorrow : d > 0 ? fill(x.today, { n: d }) : fill(x.ago, { n: -d })}</>;
}
export function Head({ title, lead, children }: { title: string; lead: string; children?: React.ReactNode }) {
  return <section className="mn-hero section"><div className="wrap"><h1>{title}</h1><p className="lead">{lead}</p>{children}</div></section>;
}
export function PlaceNote({ lang }: { lang: Lang }) {
  const x = EVENT_TEXT[lang], now = useNow();
  return <div className="mn-placebox"><Place lang={lang} hint={x.place} /><p className="mn-small">{now ? fill(x.zone, { z: zoneName() }) : ' '}</p></div>;
}
export const Globe = ({ t, lang }: { t: number; lang: Lang }) => <Link className="mn-btn" prefetch={false} href={`/${lang}/moon/?t=${new Date(t).toISOString().slice(0, 16)}Z`}>{EVENT_TEXT[lang].show}</Link>;
export const pageUrl = (lang: Lang, p: string) => (typeof location === 'undefined' ? '' : `${location.origin}${location.pathname.split(`/${lang}/moon/`)[0]}/${lang}${p}`);
