import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { RocketShape } from '@/components/launches/RocketFigure';
import { countryName, dtf } from '@/lib/launches/format';
import { LOCALE, nLaunches, tx } from '@/lib/launches/i18n';
import { agencies, covered, launchMeta, synced } from '@/lib/launches/server';
import { LANGS, isLang } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? launchMeta(lang, 'agencies') : {};
}

const FEW = 8; // rockets shown before "more"
const K = 2.5; // pixels per metre in the line-up

export default async function AgenciesPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = tx(lang), a = t.ag, rows = agencies();
  const link = (q: string) => `/${lang}/launches/archive/?${q}`;
  const line = rows.flatMap((r) => r.rockets).filter((r) => r.n > 0 && r.rocket.length > 0 && r.rocket.diameter > 0 && !/^SpaceShip/.test(r.rocket.name))
    .sort((x, y) => y.n - x.n).filter((r, i, l) => l.findIndex((x) => (x.rocket.family || x.rocket.name) === (r.rocket.family || r.rocket.name)) === i).slice(0, 48).sort((x, y) => y.rocket.length - x.rocket.length);
  const recent = new Date(synced()).getUTCFullYear() - 2;
  const groups = [[a.now, a.nowText, rows.filter((r) => r.planned > 0 || r.last >= recent)], [a.past, a.pastText, rows.filter((r) => !r.planned && r.last < recent)]] as const;
  const tall = Math.ceil(line[0].rocket.length * K) + 8;
  const chip = (agency: number, { rocket, n, planned }: (typeof rows)[number]['rockets'][number]) => (
    <li key={rocket.id}><Link href={link(`agency=${agency}&rocket=${encodeURIComponent(rocket.name)}${n ? '' : '&when=soon'}`)} prefetch={false}>{rocket.name}<span>{n || `${planned} ${a.planned}`}</span></Link></li>
  );
  return (
    <>
      <header className="lx-head"><div className="wrap"><h1>{t.head.agencies.title}</h1><p>{t.head.agencies.lead}</p></div></header>

      <section className="lx-lineup">
        <div className="wrap"><header className="hh"><p className="hh__eye hh__eye--orange">{a.eye}</p><h2 className="hh__title">{a.lineup}</h2><p className="hh__text">{a.lineupText}</p></header></div>
        <div className="lx-lineup__scroll" tabIndex={0} role="region" aria-label={a.lineup}>
          <ol style={{ ['--u' as string]: `${20 * K}px` }}>
            <li className="lx-lineup__m" aria-hidden="true">{Array.from({ length: Math.floor(tall / K / 20) + 1 }, (_, i) => <span key={i} style={{ top: tall - i * 20 * K }}>{i * 20} m</span>)}</li>
            {line.map(({ rocket, n }) => (
              <li key={rocket.id}>
                <Link href={link(`rocket=${encodeURIComponent(rocket.name)}`)} prefetch={false}>
                  <svg width="96" height={tall} viewBox={`0 0 96 ${tall}`} aria-hidden="true"><RocketShape rocket={rocket} k={K} x={48} base={tall} id={`r${rocket.id}`} /></svg>
                  <b>{rocket.name}</b>
                  <small>{rocket.length.toLocaleString(LOCALE[lang])} m · {nLaunches(lang, n)}</small>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="hsec lx-sec">
        <div className="wrap">
          <header className="hh"><p className="hh__eye hh__eye--blue">{a.eye2}</p><h2 className="hh__title">{a.list}</h2><p className="hh__text">{a.sortNote}{covered() < synced() && ` ${t.src.until(dtf(lang, { day: 'numeric', month: 'long', year: 'numeric' }, false).format(covered()))}`}</p></header>
          {groups.map(([title, text, list]) => list.length > 0 && <div key={title} className="lx-agg">
          <h3 className="lx-heat__h">{title} <small>{text}</small></h3>
          <ol className="lx-ags">
            {list.map((r) => {
              const top = Math.max(...r.perYear, 1);
              const lead = r.about.replace(/\s+/g, ' ');
              return (
                <li key={r.id} className="lx-ag" id={`a${r.id}`}>
                  <div className="lx-ag__who">
                    <h4><Link href={link(`agency=${r.id}${r.flown ? '' : '&when=soon'}`)} prefetch={false}>{r.name}</Link></h4>
                    <p>{[a.kinds[r.kind] ?? a.kinds.unknown, r.countries.length > 3 ? '' : r.countries.map((c) => countryName(lang, c)).join(', '), r.founded ? `${a.founded} ${r.founded}` : ''].filter(Boolean).join(' · ')}</p>
                    {lead && <p className="lx-ag__about" lang="en">{lead.length > 220 ? `${lead.slice(0, 220).replace(/\s+\S*$/, '')}…` : lead}</p>}
                    {r.site && <a className="lx-ag__site" href={r.site} target="_blank" rel="noopener">{a.site} ↗</a>}
                  </div>
                  <div className="lx-ag__num">
                    <p><b>{r.flown.toLocaleString(LOCALE[lang])}</b><span>{r.flown ? `${t.launches[new Intl.PluralRules(lang).select(r.flown)]} · ${r.since === r.last ? r.last : `${r.since}–${r.last}`}` : a.noFlights}</span></p>
                    {r.flown > 0 && <svg className="lx-bars" viewBox={`0 0 ${r.perYear.length} 100`} preserveAspectRatio="none" aria-hidden="true"><path d={r.perYear.map((n, i) => (n ? `M${i} 100V${100 - Math.max(6, Math.round((n / top) * 100))}h1V100z` : '')).join('')} /></svg>}
                    <small>{[r.known > 0 ? `${Math.round((r.ok20 / r.known) * 100)}% ${a.ok}` : '', r.planned > 0 ? `${r.planned} ${a.planned}` : ''].filter(Boolean).join(' · ')}</small>
                  </div>
                  <div className="lx-ag__veh">
                    <p>{a.vehicles}</p>
                    <ul>{r.rockets.slice(0, FEW).map((v) => chip(r.id, v))}</ul>
                    {r.rockets.length > FEW && <details><summary>{a.moreRockets} ({r.rockets.length - FEW})</summary><ul>{r.rockets.slice(FEW).map((v) => chip(r.id, v))}</ul></details>}
                  </div>
                </li>
              );
            })}
          </ol>
          </div>)}
        </div>
      </section>
    </>
  );
}
