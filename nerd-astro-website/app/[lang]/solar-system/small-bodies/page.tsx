import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Page, { meta } from '@/components/solar/Page';
import { BELT_LINKS, beltsText } from '@/lib/solar/belts-text';
import SmallApp from '@/components/solar/SmallApp';
import { smallText } from '@/lib/solar/small-text';
import { visits } from '@/lib/solar/visits';
import { LANGS, isLang } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> { const { lang } = await params; return isLang(lang) ? meta(lang, '/solar-system/small-bodies/', smallText(lang).meta) : {}; }
const LINKS = [['NASA/JPL Small-Body Database', 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html'], ['NASA/JPL Horizons', 'https://ssd.jpl.nasa.gov/horizons/'], ['CNEOS: close approaches', 'https://cneos.jpl.nasa.gov/ca/'], ['CNEOS: Sentry', 'https://cneos.jpl.nasa.gov/sentry/'], ['IAU Minor Planet Center', 'https://www.minorplanetcenter.net/']] as const;

export default async function SmallPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params; if (!isLang(lang)) notFound(); const x = smallText(lang);
  return <Page lang={lang} h1={x.h1} lead={x.lead} about={{ ...x.about, items: [...x.about.items, beltsText(lang)] }} links={[...LINKS, ...BELT_LINKS]} sources={x.about.sources} keys><SmallApp lang={lang} visits={visits()} /></Page>;
}
