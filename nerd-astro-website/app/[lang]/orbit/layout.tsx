import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import OrbitTabs from '@/components/orbit/OrbitTabs';
import { isLang } from '@/lib/site';
import './orbit.css';

export default async function OrbitLayout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <><OrbitTabs lang={lang} />{children}</>;
}
