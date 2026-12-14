import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import MeteorsApp from '@/components/solar/MeteorsApp';
import Page, { meta } from '@/components/solar/Page';
import { meteorsText } from '@/lib/solar/meteors-text';
import { LANGS, isLang } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> { const { lang } = await params; return isLang(lang) ? meta(lang, '/solar-system/meteors/', meteorsText(lang).meta) : {}; }
const LINKS = [['International Meteor Organization: Meteor Shower Calendar 2027', 'https://www.imo.net/files/meteor-shower/cal2027.pdf'], ['NASA/JPL CNEOS: Fireballs', 'https://cneos.jpl.nasa.gov/fireballs/'], ['NASA Open Data: Meteorite Landings (The Meteoritical Society)', 'https://data.nasa.gov/dataset/meteorite-landings'], ['M. M. M. Meier: Meteorite Orbits', 'https://www.meteoriteorbits.info/'], ['Earth Impact Database', 'https://passc.net/EarthImpactDatabase/'], ['NASA Blue Marble', 'https://visibleearth.nasa.gov/collection/1484/blue-marble']] as const;

export default async function MeteorsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params; if (!isLang(lang)) notFound(); const x = meteorsText(lang);
  return <Page lang={lang} h1={x.h1} lead={x.lead} about={x.about} links={[...LINKS]} sources={x.about.sources}><MeteorsApp lang={lang} /></Page>;
}
