import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Plugin } from '@/lib/plugins';
import { u, type Lang } from '@/lib/site';

/** Home: plugins as a ruled grid of product cards. Each card frames the plugin's live art on grid paper. */
export default function PluginGrid({ plugins, lang, arts, more, download }: {
  plugins: Plugin[]; lang: Lang; arts: ReactNode[]; more: string; download: string;
}) {
  return (
    <ul className="pgrid">
      {plugins.map((p, i) => (
        <li key={p.slug} className="pgrid__cell reveal" style={{ ['--accent' as string]: p.accent, ['--delay' as string]: `${(i % 2) * 90}ms` }}>
          <Link href={`/${lang}/plugins/${p.slug}/`} className="pgrid__frame" tabIndex={-1} aria-hidden="true">{arts[i]}</Link>
          <h3><Link href={`/${lang}/plugins/${p.slug}/`}>{p.name}</Link></h3>
          <p>{p.tagline[lang]}</p>
          <div className="pgrid__act">
            <Link className="btn btn--soft" href={`/${lang}/plugins/${p.slug}/`}>{more}</Link>
            <a className="pgrid__dl" href={u(`/downloads/${p.file}`)} download>↓ {p.file}</a>
          </div>
        </li>
      ))}
    </ul>
  );
}
