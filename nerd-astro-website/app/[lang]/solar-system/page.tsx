import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Page, { meta } from '@/components/solar/Page';
import { BELT_LINKS, beltsText } from '@/lib/solar/belts-text';
import PlanetsApp from '@/components/solar/PlanetsApp';
import { planetsText } from '@/lib/solar/planets-text';
import { LANGS, isLang } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> { const { lang } = await params; return isLang(lang) ? meta(lang, '/solar-system/', planetsText(lang).meta) : {}; }
const LINKS = [['astronomy-engine (Don Cross, MIT)', 'https://github.com/cosinekitty/astronomy'], ['NASA/JPL Horizons', 'https://ssd.jpl.nasa.gov/horizons/'], ['NASA: transits of Venus and Mercury', 'https://eclipse.gsfc.nasa.gov/transit/transit.html'], ['Bright Star Catalogue', 'https://cdsarc.cds.unistra.fr/viz-bin/cat/V/50']] as const;

export default async function PlanetsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params; if (!isLang(lang)) notFound(); const x = planetsText(lang);
  return <Page lang={lang} h1={x.h1} lead={x.lead} about={{ ...x.about, items: [...x.about.items, beltsText(lang)] }} links={[...LINKS, ...BELT_LINKS]} sources={x.about.sources} keys><PlanetsApp lang={lang} /></Page>;
}
