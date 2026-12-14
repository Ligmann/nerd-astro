'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SKY } from '@/lib/sky/text';
import type { Lang } from '@/lib/site';
import { usePlace } from '@/lib/sky/use-place';
import PlaceDialog from './PlaceDialog';
import { Icon } from './ui';

export const SKY_PAGES = [['/sky/', 'map'], ['/sky/tonight/', 'tonight'], ['/sky/calendar/', 'calendar']] as const;
/** Views of the section and the place, which is common to all of them. */
export default function SkyTabs({ lang }: { lang: Lang }) {
  const t = SKY[lang], at = (usePathname() ?? '').replace(/\/?$/, '/'), place = usePlace(lang), [open, setOpen] = useState(false);
  useEffect(() => {                                                 // offline after the first visit; only these pages are under the worker
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return; const b = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
    navigator.serviceWorker.register(`${b}/sky-sw.js`, { scope: `${b}/${lang}/sky/` }).then(() => navigator.serviceWorker.ready).then((r) => setTimeout(() => { void import('@/lib/sky/work').then((m) => m.workRts({ place: { lat: 0, lon: 0, alt: 0, name: '', tz: 'UTC' }, t: 0, list: [] })).catch(() => {}); r.active?.postMessage([location.href.split('#')[0], ...performance.getEntriesByType('resource').map((x) => x.name).filter((x) => /_next\/static\/|\/sky\/|telescopes/.test(x)), ...SKY_PAGES.map(([p]) => `${location.origin}${b}/${lang}${p}`)]); }, 4000)).catch(() => { /* works without it, only not offline */ });
  }, [lang]);
  return (
    <div className="sk-tabs">
      <div className="sk-tabs__in">
        <nav aria-label={t.tabs.nav}>{SKY_PAGES.map(([p, k]) => <Link key={p} href={`/${lang}${p}`} prefetch={false} aria-current={at.endsWith(`/${lang}${p}`) ? 'page' : undefined}>{t.tabs[k]}</Link>)}</nav>
        <button type="button" className="sk-place" onClick={() => setOpen(true)} title={place?.guess ? t.place.guess : t.place.change}><Icon n="pin" size={18} /><span>{place ? place.name : '…'}</span>{place?.guess && <em>?</em>}<span className="sr-only">{t.place.change}</span></button>
      </div>
      {open && place && <PlaceDialog lang={lang} place={place} onClose={() => setOpen(false)} />}
    </div>
  );
}
