import type { Metadata } from 'next';
import Link from 'next/link';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { notFound } from 'next/navigation';
import './trajectories.css';
import TrajectoryApp from '@/components/trajectory/TrajectoryApp';
import { about } from '@/data/trajectory/about';
import rows from '@/data/trajectory/launches.json';
import { launches } from '@/lib/launches/server';
import { LANGS, isLang, type Lang } from '@/lib/site';
import { missionsOf, type Row } from '@/lib/trajectory/match';
import { CHECKED, text } from '@/lib/trajectory/text';
import { LOCALE } from '@/lib/trajectory/format';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
const path = (l: Lang) => `/${l}/launches/trajectories/`;
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const { title, description } = text(lang).meta;
  return { title: `${title} · Nerd Astro`, description, alternates: { canonical: path(lang), languages: Object.fromEntries(LANGS.map((l) => [l, path(l)])) }, openGraph: { title, description, images: ['/img/hero.jpg'], type: 'website', siteName: 'Nerd Astro' } };
}
/** Mission -> its launch in the archive (found by time, rocket and name). */
let archive: Record<string, string> | null = null;
const inArchive = () => (archive ??= Object.fromEntries(launches().flatMap((l) => missionsOf(l, rows as unknown as Row[]).map((r) => [r[0], l.id]))));
const LINKS = [['NASA/JPL Horizons', 'https://ssd.jpl.nasa.gov/horizons/'], ['NASA NAIF (SPICE)', 'https://naif.jpl.nasa.gov/naif/data_archived.html'], ['Beyond Earth, NASA SP-2018-4041', 'https://www.nasa.gov/wp-content/uploads/2018/09/beyond-earth-tagged.pdf'], ['GCAT, J. McDowell (CC BY)', 'https://planet4589.org/space/gcat/'], ['NASA NSSDCA', 'https://nssdc.gsfc.nasa.gov/planetary/'], ['NASA Science', 'https://science.nasa.gov/missions/'], ['ESA', 'https://www.cosmos.esa.int/'], ['JAXA ISAS', 'https://www.isas.jaxa.jp/en/missions/'], ['ISRO', 'https://www.isro.gov.in/']] as const;

export default async function TrajectoriesPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = text(lang), o = t.orbitTabs, made = JSON.parse(readFileSync(join(process.cwd(), 'public/data/trajectories/index.json'), 'utf8')).made as string;
  const d = (s: string) => new Date(s).toLocaleDateString(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const telescopes = existsSync(join(process.cwd(), 'app/[lang]/orbit/telescopes/page.tsx'));
  return (
    <div className="tj-sec">
      <div className="wrap">
        <header className="tj-head">
          <div><h1>{t.h1}</h1><p>{t.lead}</p></div>
          <nav className="tj-views" aria-label={o.label}><Link href={`/${lang}/orbit/`} prefetch={false}>{o.earth}</Link>{telescopes && <Link href={`/${lang}/orbit/telescopes/`} prefetch={false}>{o.station}</Link>}<a aria-current="page">{o.solar}</a></nav>
        </header>
        <TrajectoryApp lang={lang} about={about(lang)} archive={inArchive()} />
      </div>
      <section className="wrap" aria-labelledby="tj-more-t">
        <div className="tj-more">
          <h2 id="tj-more-t">{t.about.title}</h2>
          {t.about.items.map(([h, p]) => <div key={h}><h3>{h}</h3><p>{p}</p></div>)}
          <div className="tj-kb"><h3>{t.help.title}</h3><dl className="tj-keys">{t.help.rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></div>
          <div><h3>{t.about.links}</h3><ul>{LINKS.map(([n, h]) => <li key={h}><a href={h} target="_blank" rel="noopener">{n}</a></li>)}</ul><p>{t.about.fresh(d(made), d(CHECKED))}</p></div>
        </div>
      </section>
    </div>
  );
}
