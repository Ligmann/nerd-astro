import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import '../globals.css';
import Nav from '@/components/Nav';
import Footer from '@/components/Footer';
import Fx from '@/components/Fx';
import Reticle from '@/components/Reticle';
import { dict } from '@/lib/i18n';
import { AUTHOR, LANGS, NIGHT_INIT, SITE_URL, isLang, u } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const t = dict(lang).meta;
  return {
    ...(SITE_URL ? { metadataBase: new URL(SITE_URL) } : {}),
    title: t.title,
    description: t.description,
    authors: [AUTHOR],
    creator: AUTHOR.name,
    publisher: AUTHOR.name,
    applicationName: 'Nerd Astro',
    keywords: ['Siril', 'Siril plugins', 'astrophotography', 'Claude', 'AI', 'hot pixels', 'gradient removal', 'Damian Ligmann', 'Nerd Astro'],
    alternates: {
      canonical: `/${lang}/`,
      languages: Object.fromEntries(LANGS.map((l) => [l, `/${l}/`])),
    },
    icons: { icon: [{ url: u('/favicon.svg'), type: 'image/svg+xml' }] },
    openGraph: { title: t.title, description: t.description, images: ['/img/hero.jpg'], type: 'website', siteName: 'Nerd Astro', locale: { en: 'en_US', pl: 'pl_PL', de: 'de_DE' }[lang] },
    twitter: { card: 'summary_large_image' },
  };
}

export const viewport: Viewport = { themeColor: '#05060d', width: 'device-width', initialScale: 1 };

export default async function LangLayout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <html lang={lang} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: NIGHT_INIT }} /></head>
      <body>
        <a href="#main" className="skip">{{ en: 'Skip to content', pl: 'Przejdź do treści', de: 'Zum Inhalt' }[lang]}</a>
        <Nav lang={lang} />
        <main id="main">{children}</main>
        <Footer lang={lang} />
        <Fx />
        <Reticle />
        <div className="redlight" aria-hidden="true" />
        <div className="noise" aria-hidden="true" />
      </body>
    </html>
  );
}
