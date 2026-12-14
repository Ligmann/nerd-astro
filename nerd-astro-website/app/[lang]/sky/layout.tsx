import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import SkyTabs from '@/components/sky/SkyTabs';
import { isLang } from '@/lib/site';
import './sky.css';

export default async function SkyLayout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <><SkyTabs lang={lang} />{children}</>;
}
