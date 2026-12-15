import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import MoonApp from '@/components/moon/MoonApp';
import Sources from '@/components/moon/Sources';
import { archiveLinks } from '@/lib/moon/archive';
import { moonMeta } from '@/lib/moon/meta';
import { MOON_TEXT, SOURCES } from '@/lib/moon/text';
import { LANGS, isLang } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? moonMeta(lang, '/moon/', MOON_TEXT[lang].meta) : {};
}
export default async function MoonPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const x = MOON_TEXT[lang].about;
  return <>
    <MoonApp lang={lang} archive={archiveLinks()} />
    <section className="section"><div className="wrap wrap--wide">
      <h2 className="h2">{x.title}</h2>
      <dl className="mn-about">{x.items.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
      <Sources lang={lang} title={x.sources} list={SOURCES} />
    </div></section>
  </>;
}
