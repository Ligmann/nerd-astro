import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import MoonTabs from '@/components/moon/MoonTabs';
import { MOON_TEXT } from '@/lib/moon/text';
import { isLang } from '@/lib/site';
import './moon.css';

export default async function MoonLayout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = MOON_TEXT[lang].tabs;
  return <><MoonTabs lang={lang} label={t.label} items={t.items} />{children}</>;
}
