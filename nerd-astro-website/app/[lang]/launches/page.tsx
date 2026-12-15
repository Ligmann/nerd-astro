import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Board from '@/components/launches/Board';
import YearGrid from '@/components/launches/YearGrid';
import { dtf } from '@/lib/launches/format';
import { nLaunches, tx } from '@/lib/launches/i18n';
import { covered, launchMeta, snapshot, synced, years } from '@/lib/launches/server';
import { LANGS, isLang } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? launchMeta(lang, 'next') : {};
}

const level = (n: number) => (n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4);

export default async function LaunchesPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = tx(lang).heat, rows = years();
  return (
    <Board lang={lang} snapshot={snapshot()} synced={synced()} covered={covered()}>
      <section className="hsec lx-sec" id="years">
        <div className="wrap">
          <header className="hh"><p className="hh__eye hh__eye--purple">{t.eye}</p><h2 className="hh__title">{t.title}</h2><p className="hh__text">{t.text}</p></header>
          <YearGrid years={rows.map(({ year, total, failed }) => ({ year, total, failed }))} lang={lang} />
          <h3 className="lx-heat__h">{t.weeks} <small>{t.weeksText}</small></h3>
          <div className="lx-heat">
            {rows.slice(0, 7).map((r) => (
              <Link key={r.year} href={`/${lang}/launches/archive/?year=${r.year}`} prefetch={false} className="lx-heat__row"
                aria-label={`${r.year}: ${nLaunches(lang, r.total)}, ${r.failed} ${t.failures}`}>
                <b>{r.year}</b>
                <span className="lx-heat__cells" aria-hidden="true">{r.weeks.map((n, i) => <i key={i} data-n={level(n)} title={`${t.week} ${i + 1}: ${n}`} />)}</span>
                <span className="lx-heat__sum"><b>{nLaunches(lang, r.total)}</b><small>{r.failed} {t.failures}</small></span>
              </Link>
            ))}
            {covered() < synced() && <p className="lx-note">{tx(lang).src.until(dtf(lang, { day: 'numeric', month: 'long', year: 'numeric' }, false).format(covered()))}</p>}
            <p className="lx-heat__key" aria-hidden="true">{t.less}{[0, 1, 2, 3, 4].map((n) => <i key={n} data-n={n} />)}{t.more}</p>
          </div>
        </div>
      </section>
    </Board>
  );
}
