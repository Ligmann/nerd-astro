import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import OrbitTabs from '@/components/orbit/OrbitTabs';
import { LANGS, type Lang } from '@/lib/site';
import { text } from '@/lib/trajectory/text';

export const meta = (lang: Lang, page: string, [title, description]: readonly string[]): Metadata => ({ title: `${title} · Nerd Astro`, description, alternates: { canonical: `/${lang}${page}`, languages: Object.fromEntries(LANGS.map((l) => [l, `/${l}${page}`])) }, openGraph: { title, description, images: ['/img/hero.jpg'], type: 'website', siteName: 'Nerd Astro' } });
/** Heading with the tabs of the section, the tool, and below it how it works and the sources. */
export default function Page({ lang, h1, lead, children, about, links, sources, fresh, keys }: { lang: Lang; h1: string; lead: string; children: ReactNode; about: { title: string; items: [string, string][] }; links: (readonly [string, string])[]; sources: string; fresh?: string; keys?: boolean }) {
  const help = text(lang).help;
  return (
    <div className="tj-sec">
      <div className="wrap">
        <header className="tj-head"><div><h1>{h1}</h1><p>{lead}</p></div><OrbitTabs lang={lang} /></header>
        {children}
      </div>
      <section className="wrap" aria-labelledby="so-more-t">
        <div className="tj-more">
          <h2 id="so-more-t">{about.title}</h2>
          {about.items.map(([h, p]) => <div key={h}><h3>{h}</h3><p>{p}</p></div>)}
          {keys && <div className="tj-kb"><h3>{help.title}</h3><dl className="tj-keys">{help.rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></div>}
          <div><h3>{sources}</h3><ul>{links.map(([n, h]) => <li key={h}><a href={h} target="_blank" rel="noopener">{n}</a></li>)}</ul>{fresh && <p>{fresh}</p>}</div>
        </div>
      </section>
    </div>
  );
}
