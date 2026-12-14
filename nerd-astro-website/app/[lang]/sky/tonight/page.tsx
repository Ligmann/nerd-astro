import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Tonight from '@/components/sky/Tonight';
import { skyMeta } from '@/lib/sky/meta';
import { SKY } from '@/lib/sky/text';
import { LANGS, isLang } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
type P = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? skyMeta(lang, '/sky/tonight/', SKY[lang].meta.tonightT, SKY[lang].meta.tonightD) : {};
}
export default async function Page({ params }: P) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <Tonight lang={lang} />;
}
