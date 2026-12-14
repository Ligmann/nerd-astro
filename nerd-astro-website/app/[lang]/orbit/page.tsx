import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import OrbitApp from '@/components/orbit/OrbitApp';
import { ORBIT_TEXT } from '@/lib/orbit/text';
import { LANGS, isLang } from '@/lib/site';
import './orbit.css';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const x = ORBIT_TEXT[lang].meta;
  return {
    title: `${x.title} · Nerd Astro`, description: x.description,
    alternates: { canonical: `/${lang}/orbit/`, languages: Object.fromEntries(LANGS.map((l) => [l, `/${l}/orbit/`])) },
    openGraph: { title: x.title, description: x.description, images: ['/img/hero.jpg'], type: 'website', siteName: 'Nerd Astro' },
  };
}

export default async function OrbitPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <OrbitApp lang={lang} />;
}
