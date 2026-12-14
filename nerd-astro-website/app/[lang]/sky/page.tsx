import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import SkyApp from '@/components/sky/SkyApp';
import About from '@/components/sky/About';
import { skyMeta } from '@/lib/sky/meta';
import { SKY } from '@/lib/sky/text';
import { LANGS, isLang } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
type P = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? skyMeta(lang, '/sky/', SKY[lang].meta.title, SKY[lang].meta.desc) : {};
}
export default async function Page({ params }: P) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <><SkyApp lang={lang} /><About lang={lang} /></>;
}
