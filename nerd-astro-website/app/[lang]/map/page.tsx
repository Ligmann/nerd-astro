import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Starfield from '@/components/Starfield';
import SpotMap from '@/components/SpotMap';
import { LANGS, isLang, type Lang } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

const TXT: Record<Lang, { kicker: string; title: string; lead: string; facts: [string, string][] }> = {
  en: { kicker: 'Community map', title: 'Dark sky spots in Poland', lead: 'Where do people shoot the sky? Click any place to see how dark it is (light pollution atlas), then add your own spot with a photo.', facts: [['Atlas', 'VIIRS 2025 · D. Lorenz'], ['Field', '49°–55°N · 14°–24°E'], ['Scale', 'Bortle 1–9 · SQM']] },
  pl: { kicker: 'Mapa społeczności', title: 'Ciemne miejscówki w Polsce', lead: 'Gdzie ludzie fotografują niebo? Kliknij dowolne miejsce, żeby zobaczyć, jak jest tam ciemno (atlas zanieczyszczenia światłem), i dodaj swoją miejscówkę ze zdjęciem.', facts: [['Atlas', 'VIIRS 2025 · D. Lorenz'], ['Pole', '49°–55°N · 14°–24°E'], ['Skala', 'Bortle 1–9 · SQM']] },
  de: { kicker: 'Community-Karte', title: 'Dunkle Plätze in Polen', lead: 'Wo fotografieren Leute den Himmel? Klicke auf einen Ort, um zu sehen, wie dunkel er ist (Lichtverschmutzungsatlas), und trage deinen Platz mit Foto ein.', facts: [['Atlas', 'VIIRS 2025 · D. Lorenz'], ['Feld', '49°–55°N · 14°–24°E'], ['Skala', 'Bortle 1–9 · SQM']] },
};

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const x = TXT[lang];
  return {
    title: `${x.title} · Nerd Astro`, description: x.lead,
    alternates: { canonical: `/${lang}/map/`, languages: Object.fromEntries(LANGS.map((l) => [l, `/${l}/map/`])) },
    openGraph: { title: x.title, description: x.lead, images: ['/img/hero.jpg'], type: 'website', siteName: 'Nerd Astro' },
  };
}

export default async function MapPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const x = TXT[lang];
  return (
    <>
      <section className="lhero lhero--map">
        <Starfield density={0.00012} />
        <div className="wrap mhero">
          <div>
            <p className="kicker rise" style={{ ['--i' as string]: 0 }}><span className="pulse" />{x.kicker}</p>
            <h1 className="lhero__title lhero__title--map rise" style={{ ['--i' as string]: 1 }}>{x.title}</h1>
            <p className="hero__lead rise" style={{ ['--i' as string]: 2 }}>{x.lead}</p>
          </div>
          <dl className="mhero__facts rise" style={{ ['--i' as string]: 3 }}>
            {x.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </div>
      </section>
      <section className="section section--tight spots-sec">
        <div className="wrap wrap--wide"><SpotMap lang={lang} /></div>
      </section>
    </>
  );
}
