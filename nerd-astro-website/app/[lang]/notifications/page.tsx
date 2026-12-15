import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PushPanel from '@/components/pwa/PushPanel';
import { LANGS, isLang } from '@/lib/site';
import { PWA_T } from '@/lib/pwa';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const t = PWA_T[lang].push;
  return { title: `${t.title} · Nerd Astro`, description: t.lead, robots: { index: false }, alternates: { canonical: `/${lang}/notifications/`, languages: Object.fromEntries(LANGS.map((l) => [l, `/${l}/notifications/`])) } };
}

export default async function NotificationsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = PWA_T[lang].push;
  return (
    <section className="wrap" style={{ paddingTop: 'clamp(96px, 14vw, 140px)' }}>
      <h1>{t.title}</h1>
      <p className="lead">{t.lead}</p>
      <PushPanel lang={lang} />
    </section>
  );
}
