import Link from 'next/link';
import type { MouseEvent } from 'react';
import { nLaunches, tx } from '@/lib/launches/i18n';
import type { Lang } from '@/lib/site';

export type YearSum = { year: number; total: number; failed: number };
const level = (n: number) => (n === 0 ? 0 : n < 60 ? 1 : n < 100 ? 2 : n < 150 ? 3 : 4);

/** One row per decade, one square per year. Every square is a link to the archive; the archive itself filters in place. */
export default function YearGrid({ years, lang, on = '', pick }: { years: YearSum[]; lang: Lang; on?: string; pick?: (year: string) => void }) {
  const t = tx(lang), at = new Map(years.map((y) => [y.year, y]));
  const first = Math.floor(Math.min(...at.keys()) / 10) * 10, last = Math.floor(Math.max(...at.keys()) / 10) * 10;
  const link = (year: string) => ({
    href: `/${lang}/launches/archive/?year=${year}`, prefetch: false, 'aria-current': on === year ? 'true' as const : undefined,
    onClick: pick && ((e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); pick(on === year ? '' : year); }),
  });
  return (
    <div className="lx-grid">
      <ol>
        {Array.from({ length: (last - first) / 10 + 1 }, (_, i) => first + i * 10).map((d) => {
          const sum = years.reduce((n, y) => (y.year >= d && y.year < d + 10 ? n + y.total : n), 0);
          return (
            <li key={d}>
              <Link className="lx-grid__d" {...link(`${d}s`)} aria-label={`${t.decade(d)}: ${nLaunches(lang, sum)}`}><b>{t.decadeShort(d)}</b><small>{nLaunches(lang, sum)}</small></Link>
              {Array.from({ length: 10 }, (_, k) => at.get(d + k) ?? d + k).map((y) => (typeof y === 'number'
                ? <i key={y} aria-hidden="true" />
                : <Link key={y.year} className="lx-grid__y" data-n={level(y.total)} {...link(String(y.year))} aria-label={`${y.year}: ${nLaunches(lang, y.total)}, ${t.heat.failures}: ${y.failed}`} title={`${y.year}: ${nLaunches(lang, y.total)}, ${t.heat.failures}: ${y.failed}`}>
                  <small>{`’${String(y.year).slice(2)}`}</small><b>{y.total}</b>
                </Link>))}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
