import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import OrbitApp from '@/components/orbit/OrbitApp';
import type { FarInfo } from '@/components/orbit/OrbitFar';
import { ORBIT_TEXT } from '@/lib/orbit/text';
import { EXTRA, RETIRED, SCOPE_OF } from '@/lib/orbit/far';
import { farText } from '@/lib/orbit/far-text';
import { items } from '@/lib/orbit/telescopes';
import { about } from '@/data/trajectory/about';
import { CATALOG } from '@/data/trajectory/catalog.mjs';
import { LANGS, isLang, type Lang } from '@/lib/site';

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

/** Texts of the list "Farther away" in one language: only the craft it can show. */
function farInfo(lang: Lang): FarInfo {
  const ids = new Set(CATALOG.filter((c) => c.state !== 'ended' || RETIRED.includes(c.id)).map((c) => c.id)), all = about(lang);
  const keys = new Set([...Object.values(SCOPE_OF), ...EXTRA.flatMap((e) => (e.scope ? [e.scope] : []))]);
  return {
    text: farText(lang),
    about: Object.fromEntries(Object.entries(all).filter(([k]) => ids.has(k))),
    scope: Object.fromEntries(items(lang).filter((i) => keys.has(i.key)).map((i) => [i.key, { status: i.status, what: i.what, src: i.src }])),
    names: [...CATALOG.filter((c) => ids.has(c.id)).map((c): [string, string, string] => [c.id, c.name, c.by]), ...EXTRA.map((e): [string, string, string] => [e.id, e.name, e.by])],
  };
}

export default async function OrbitPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <OrbitApp lang={lang} far={farInfo(lang)} />;
}
