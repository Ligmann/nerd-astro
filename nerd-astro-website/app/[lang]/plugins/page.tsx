import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import Starfield from '@/components/Starfield';
import PluginIcon from '@/components/PluginIcon';
import { dict } from '@/lib/i18n';
import { PLUGINS } from '@/lib/plugins';
import { AUTHOR, LANGS, REPO, isLang, jsonLd, u } from '@/lib/site';
import downloads from '@/lib/downloads.json';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const t = dict(lang).list;
  return {
    title: `${t.kicker} · Nerd Astro`,
    description: t.lead,
    alternates: { canonical: `/${lang}/plugins/`, languages: Object.fromEntries(LANGS.map((l) => [l, `/${l}/plugins/`])) },
  };
}

export default async function PluginsIndex({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = dict(lang);
  const files = downloads.plugins as Record<string, { file: string; bytes: number }>;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd({
        '@type': 'ItemList', name: t.list.kicker, author: { '@type': 'Person', name: AUTHOR.name },
        itemListElement: PLUGINS.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name, description: p.tagline[lang] })),
      })} />
      <section className="lhero">
        <Starfield density={0.00012} />
        <div className="wrap">
          <p className="kicker rise" style={{ ['--i' as string]: 0 }}><span className="pulse" />{t.list.kicker}</p>
          <h1 className="lhero__title">
            {t.list.title.split(' ').map((w, i) => (
              <Fragment key={i}><span className="word"><span style={{ ['--i' as string]: i + 1 }}>{w}</span></span>{' '}</Fragment>
            ))}
          </h1>
          <p className="hero__lead rise" style={{ ['--i' as string]: 6 }}>{t.list.lead}</p>
          <nav className="jump rise" style={{ ['--i' as string]: 7 }} aria-label={t.list.kicker}>
            {PLUGINS.map((p) => (
              <a key={p.slug} href={`#${p.slug}`} style={{ ['--accent' as string]: p.accent }}><PluginIcon kind={p.icon} />{p.name}</a>
            ))}
          </nav>
        </div>
      </section>

      <section className="section section--tight">
        <div className="wrap prows">
          {PLUGINS.map((p, i) => (
            <article key={p.slug} id={p.slug} className={`prow reveal${i % 2 ? ' prow--flip' : ''}`} style={{ ['--accent' as string]: p.accent }}>
              <div className="prow__art" aria-hidden="true">
                <span className="orbit orbit--sm">
                  <span className="orbit__ring orbit__ring--1"><i /></span>
                  <span className="orbit__ring orbit__ring--2"><i /></span>
                  <span className="orbit__core"><PluginIcon kind={p.icon} /></span>
                </span>
                <span className="prow__num">0{i + 1}</span>
              </div>
              <div className="prow__body">
                <p className="kicker">nerd-astro · {p.dir.replace('nerd-astro-', '')}</p>
                <h2 className="prow__title"><Link href={`/${lang}/plugins/${p.slug}/`}>{p.name}</Link></h2>
                <p className="card__tag">{p.tagline[lang]}</p>
                <p className="muted">{p.summary[lang]}</p>
                <ul className="prow__stats">
                  {p.stats.map((s, k) => <li key={k}><strong>{s.v}</strong><span>{s.l[lang]}</span></li>)}
                </ul>
                <div className="prow__cta">
                  <Link className="btn btn--primary" href={`/${lang}/plugins/${p.slug}/`}><span>{t.list.open} →</span></Link>
                  <a className="btn btn--line" href={u(`/downloads/${p.file}`)} download>
                    <span>↓ {p.file}</span>{files[p.dir] && <small>{Math.round(files[p.dir].bytes / 1024)} KB</small>}
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="section section--dark section--tight">
        <div className="wrap allzip reveal">
          <div>
            <h2 className="h2 h2--sm">{t.list.allTitle}</h2>
            <p className="lead">{t.list.allText}</p>
          </div>
          <div className="allzip__cta">
            <a className="btn btn--primary" href={u('/downloads/nerd-astro.zip')} download>
              <span>↓ {t.install.zip}</span><small>{Math.round(downloads.zipBytes / 1024)} KB</small>
            </a>
            <a className="btn btn--line" href={REPO} target="_blank" rel="noopener"><span>GitHub ↗</span></a>
          </div>
        </div>
      </section>
    </>
  );
}
