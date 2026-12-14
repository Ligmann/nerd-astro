import type { ReactNode } from 'react';
import './launches.css';
import { Credit, SubNav } from '@/components/launches/ui';
import { isLang } from '@/lib/site';
import { notFound } from 'next/navigation';

export default async function LaunchesLayout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <div className="lx">
      <SubNav lang={lang} />
      {children}
      <div className="wrap"><Credit lang={lang} /></div>
    </div>
  );
}
