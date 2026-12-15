import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import FullMoons from '@/components/moon/FullMoons';
import Sources from '@/components/moon/Sources';
import { moonMeta } from '@/lib/moon/meta';
import { EVENT_SOURCES, EVENT_TEXT } from '@/lib/moon/text-events';
import { LANGS, isLang } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? moonMeta(lang, '/moon/full-moons/', EVENT_TEXT[lang].names.meta) : {};
}
export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <><FullMoons lang={lang} /><section className="section"><div className="wrap"><Sources lang={lang} title={EVENT_TEXT[lang].sources} list={[...EVENT_SOURCES.names, ...EVENT_SOURCES.all]} /></div></section></>;
}
