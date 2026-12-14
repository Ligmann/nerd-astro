import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Archive from '@/components/launches/Archive';
import { tx } from '@/lib/launches/i18n';
import { covered, filmed, launchMeta, meta, milestones, synced, years } from '@/lib/launches/server';
import { LANGS, isLang } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? launchMeta(lang, 'archive') : {};
}

export default async function ArchivePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = tx(lang).head.archive;
  return (
    <>
      <header className="lx-head"><div className="wrap"><h1>{t.title}</h1><p>{t.lead}</p></div></header>
      <Archive lang={lang} version={meta().version} synced={synced()} covered={covered()} miles={milestones(lang)} films={filmed()}
        years={years().map(({ year, total, failed }) => ({ year, total, failed }))} />
    </>
  );
}
