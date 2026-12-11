import { Fragment } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Starfield from '@/components/Starfield';
import PluginIcon from '@/components/PluginIcon';
import PluginWindow from '@/components/PluginWindow';
import BeforeAfter from '@/components/BeforeAfter';
import NavigatorDemo from '@/components/NavigatorDemo';
import ChatDemo from '@/components/ChatDemo';
import PixelDemo from '@/components/PixelDemo';
import Console from '@/components/Console';
import PlanetDemo from '@/components/PlanetDemo';
import { dict } from '@/lib/i18n';
import { DEMO } from '@/lib/demos';
import { PLUGINS, pluginBySlug } from '@/lib/plugins';
import { AUTHOR, LANGS, REPO, SITE_URL, isLang, jsonLd, u } from '@/lib/site';
import downloads from '@/lib/downloads.json';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.flatMap((lang) => PLUGINS.map((p) => ({ lang, slug: p.slug })));

export async function generateMetadata({ params }: { params: Promise<{ lang: string; slug: string }> }): Promise<Metadata> {
  const { lang, slug } = await params;
  const p = pluginBySlug(slug);
  if (!p || !isLang(lang)) return {};
  const title = `${p.name}: ${p.tagline[lang]} · Nerd Astro`;
  const description = `${p.summary[lang]}`.slice(0, 300);
  return {
    title, description,
    alternates: {
      canonical: `/${lang}/plugins/${p.slug}/`,
      languages: Object.fromEntries(LANGS.map((l) => [l, `/${l}/plugins/${p.slug}/`])),
    },
    openGraph: { title, description, images: ['/img/hero.jpg'], type: 'website', siteName: 'Nerd Astro' },
  };
}

export default async function PluginPage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang, slug } = await params;
  const p = pluginBySlug(slug);
  if (!p || !isLang(lang)) notFound();
  const t = dict(lang);
  const d = DEMO[lang];
  const info = (downloads.plugins as Record<string, { file: string; bytes: number }>)[p.dir];
  const others = PLUGINS.filter((x) => x.slug !== p.slug);

  const demo = {
    clodeai: <ChatDemo msgs={d.chat} title={d.example} you={d.you} />,
    cockpit: <NavigatorDemo src={u('/img/gradient-after.jpg')} label="Cockpit navigator demo" />,
    hotpixels: <PixelDemo labels={d.pixel} />,
    background: <BeforeAfter before={u('/img/gradient-before.jpg')} after={u('/img/gradient-after.jpg')}
                             labels={[t.compare.before, t.compare.after]} alt={t.hero.photo} />,
    planets: <PlanetDemo labels={d.planet} />,
  }[p.slug];

  return (
    <div style={{ ['--accent' as string]: p.accent }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd({
        '@type': 'SoftwareApplication', name: `Nerd Astro ${p.name}`, applicationCategory: 'MultimediaApplication',
        operatingSystem: 'macOS, Windows, Linux', description: p.summary[lang], inLanguage: lang, softwareRequirements: 'Siril 1.4+',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, license: 'https://www.gnu.org/licenses/gpl-3.0.html',
        author: { '@type': 'Person', name: AUTHOR.name, url: AUTHOR.url }, codeRepository: `${REPO}/tree/main/${p.dir}`,
        ...(SITE_URL ? { url: `${SITE_URL}/${lang}/plugins/${p.slug}/` } : {}),
      })} />

      <section className="phero">
        <div className="phero__bg" style={{ backgroundImage: `url(${u('/img/hero.jpg')})` }} aria-hidden="true" />
        <Starfield density={0.00012} />
        <div className="wrap phero__grid">
          <div>
            <Link href={`/${lang}/plugins/`} className="back rise" style={{ ['--i' as string]: 0 }}>← {t.page.back}</Link>
            <p className="kicker rise" style={{ ['--i' as string]: 1 }}><span className="pulse" />nerd-astro · {p.dir.replace('nerd-astro-', '')}</p>
            <h1 className="phero__title">
              {p.name.split(' ').map((w, i) => <Fragment key={i}><span className="word"><span style={{ ['--i' as string]: i + 2 }}>{w}</span></span>{' '}</Fragment>)}
            </h1>
            <p className="hero__lead rise" style={{ ['--i' as string]: 4 }}>{p.tagline[lang]}</p>
            <div className="hero__cta rise" style={{ ['--i' as string]: 5 }}>
              <a className="btn btn--primary" href={u(`/downloads/${p.file}`)} download>
                <span>↓ {t.page.single}</span><small>{p.file}{info ? ` · ${Math.round(info.bytes / 1024)} KB` : ''}</small>
              </a>
              <a className="btn btn--line" href={u('/downloads/nerd-astro.zip')} download><span>{t.page.all}</span></a>
            </div>
          </div>
          <div className="phero__art rise" style={{ ['--i' as string]: 3 }}>
            <PluginWindow p={p} lang={lang} img={u('/img/gradient-after.jpg')} before={u('/img/gradient-before.jpg')}
                          chat={{ you: d.chat[0].text, tool: d.chat[1].text, ai: d.chat[4].text }} />
          </div>
        </div>
      </section>

      <section className="statsbar">
        <div className="wrap">
          <h2 className="sr-only">{t.page.stats}</h2>
          <ul className="stats">
            {p.stats.map((s, i) => (
              <li key={i} className="reveal" style={{ ['--delay' as string]: `${i * 120}ms` }}>
                <strong>{s.v}</strong><span>{s.l[lang]}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="wrap split split--top">
          <div className="reveal">
            <p className="label">{t.page.features}</p>
            <p className="lead lead--ink">{p.summary[lang]}</p>
            <ul className="ticks ticks--ink stagger">
              {p.features[lang].map((f, i) => <li key={f} style={{ ['--delay' as string]: `${300 + i * 90}ms` }}>{f}</li>)}
            </ul>
          </div>
          <div className="reveal sticky">
            <p className="label">{d.try}</p>
            {demo}
          </div>
        </div>
      </section>

      {p.guide && (
        <section className="section section--alt">
          <div className="wrap">
            <div className="head reveal">
              <p className="label">{t.page.guide}</p>
            </div>
            <div className="guide">
              {p.guide.map((g) => (
                <div key={g.t.en} className="guide__card reveal">
                  <h3>{g.t[lang]}</h3>
                  <ul className="ticks ticks--ink">
                    {g.items[lang].map((it) => <li key={it}>{it}</li>)}
                  </ul>
                </div>
              ))}
            </div>
            {p.uses && (
              <>
                <div className="head reveal guide__head">
                  <p className="label">{t.page.uses}</p>
                </div>
                <div className="uses">
                  {p.uses.map((x) => (
                    <div key={x.t.en} className="uses__item reveal">
                      <h3>{x.t[lang]}</h3>
                      <p>{x.d[lang]}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      <section className={p.guide ? 'section' : 'section section--alt'}>
        <div className="wrap">
          <div className="head reveal">
            <p className="label">{t.page.how}</p>
          </div>
          <ol className="flow reveal">
            {p.how[lang].map((h, i) => (
              <li key={h} style={{ ['--delay' as string]: `${200 + i * 260}ms` }}>
                <span className="flow__n">{i + 1}</span>
                <p>{h}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section section--dark">
        <div className="wrap split">
          <div className="reveal">
            <p className="label">{t.page.usage}</p>
            <h2 className="h2 h2--sm">{t.page.window}: <span className="accent-text">{p.window[lang]}</span></h2>
            <p className="lead">{t.install.steps[1].d} {t.install.steps[2].d}</p>
            <a className="btn btn--line" href={`${REPO}/tree/main/${p.dir}#readme`} target="_blank" rel="noopener"><span>{t.page.readme} ↗</span></a>
          </div>
          <div className="reveal">
            <Console title={t.page.console} lines={p.console} copy={t.page.copy} copied={t.page.copied} />
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <p className="label reveal">{t.page.other}</p>
          <div className="cards cards--3">
            {others.map((o, i) => (
              <article key={o.slug} className="card reveal" data-tilt style={{ ['--accent' as string]: o.accent, ['--delay' as string]: `${i * 90}ms` }}>
                <div className="card__icon"><PluginIcon kind={o.icon} /></div>
                <h3 className="card__title"><Link href={`/${lang}/plugins/${o.slug}/`} className="stretched">{o.name}</Link></h3>
                <p className="card__tag">{o.tagline[lang]}</p>
                <span className="card__more">{t.plugins.more} <span className="arrow">→</span></span>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
