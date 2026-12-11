import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Starfield from '@/components/Starfield';
import PluginIcon from '@/components/PluginIcon';
import CopyButton from '@/components/CopyButton';
import BeforeAfter from '@/components/BeforeAfter';
import NavigatorDemo from '@/components/NavigatorDemo';
import { dict } from '@/lib/i18n';
import { PLUGINS, pluginBySlug } from '@/lib/plugins';
import { LANGS, REPO, isLang, u } from '@/lib/site';
import downloads from '@/lib/downloads.json';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.flatMap((lang) => PLUGINS.map((p) => ({ lang, slug: p.slug })));

export async function generateMetadata({ params }: { params: Promise<{ lang: string; slug: string }> }): Promise<Metadata> {
  const { lang, slug } = await params;
  const p = pluginBySlug(slug);
  if (!p || !isLang(lang)) return {};
  return { title: `${p.name} · Nerd Astro`, description: `${p.tagline[lang]}. ${p.summary[lang]}`.slice(0, 300) };
}

export default async function PluginPage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang, slug } = await params;
  const p = pluginBySlug(slug);
  if (!p || !isLang(lang)) notFound();
  const t = dict(lang);
  const info = (downloads.plugins as Record<string, { file: string; bytes: number }>)[p.dir];
  const others = PLUGINS.filter((x) => x.slug !== p.slug);
  const consoleText = p.console.join('\n');

  return (
    <div style={{ ['--accent' as string]: p.accent }}>
      <section className="phero">
        <Starfield density={0.00012} />
        <div className="wrap phero__in">
          <Link href={`/${lang}/#plugins`} className="back">← {t.page.back}</Link>
          <div className="phero__icon"><PluginIcon kind={p.icon} /></div>
          <p className="kicker">nerd-astro · {p.dir.replace('nerd-astro-', '')}</p>
          <h1 className="phero__title">{p.name}</h1>
          <p className="hero__lead">{p.tagline[lang]}</p>
          <div className="hero__cta">
            <a className="btn btn--grad" href={u(`/downloads/${p.file}`)} download>
              <span>↓ {t.page.single}</span><small>{p.file}{info ? ` · ${Math.round(info.bytes / 1024)} KB` : ''}</small>
            </a>
            <a className="btn btn--line" href={u('/downloads/nerd-astro.zip')} download><span>{t.page.all}</span></a>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap split split--top">
          <div className="reveal">
            <p className="label">{t.page.features}</p>
            <p className="lead lead--ink">{p.summary[lang]}</p>
            <ul className="ticks ticks--ink">{p.features[lang].map((f) => <li key={f}>{f}</li>)}</ul>
          </div>
          <div className="reveal">
            {p.slug === 'cockpit' && <NavigatorDemo src={u('/img/gradient-after.jpg')} label="Cockpit navigator demo" />}
            {p.slug === 'background' && (
              <BeforeAfter before={u('/img/gradient-before.jpg')} after={u('/img/gradient-after.jpg')}
                           labels={[t.compare.before, t.compare.after]} alt={t.hero.photo} />
            )}
            {(p.slug === 'clodeai' || p.slug === 'hotpixels') && (
              <div className="howbox">
                <p className="label">{t.page.how}</p>
                <ol className="how">{p.how[lang].map((h) => <li key={h}>{h}</li>)}</ol>
              </div>
            )}
          </div>
        </div>
      </section>

      {(p.slug === 'cockpit' || p.slug === 'background') && (
        <section className="section section--alt">
          <div className="wrap reveal">
            <p className="label">{t.page.how}</p>
            <ol className="how how--wide">{p.how[lang].map((h) => <li key={h}>{h}</li>)}</ol>
          </div>
        </section>
      )}

      <section className="section section--dark">
        <div className="wrap split split--top">
          <div className="reveal">
            <p className="label label--light">{t.page.usage}</p>
            <h2 className="h2">{t.page.window}: <span className="grad-text">{p.window[lang]}</span></h2>
            <p className="lead">{t.install.steps[1].d} {t.install.steps[2].d}</p>
            <a className="btn btn--line" href={`${REPO}/tree/main/${p.dir}#readme`} target="_blank" rel="noopener"><span>{t.page.readme} ↗</span></a>
          </div>
          <div className="reveal">
            <div className="code">
              <div className="code__bar"><span>{t.page.console}</span><CopyButton text={consoleText} label={t.page.copy} done={t.page.copied} /></div>
              <pre>{p.console.map((l) => <code key={l}>{l}</code>)}</pre>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <p className="label reveal">{t.page.other}</p>
          <div className="cards cards--3">
            {others.map((o) => (
              <article key={o.slug} className="card reveal" style={{ ['--accent' as string]: o.accent }}>
                <div className="card__icon"><PluginIcon kind={o.icon} /></div>
                <h3 className="card__title"><Link href={`/${lang}/plugins/${o.slug}/`} className="stretched">{o.name}</Link></h3>
                <p className="card__tag">{o.tagline[lang]}</p>
                <span className="card__more">{t.plugins.more} →</span>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
