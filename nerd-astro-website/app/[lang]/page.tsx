import Link from 'next/link';
import { notFound } from 'next/navigation';
import Starfield from '@/components/Starfield';
import Eyepiece from '@/components/Eyepiece';
import Ticker from '@/components/Ticker';
import PluginLog from '@/components/PluginLog';
import PluginArt from '@/components/PluginArt';
import BeforeAfter from '@/components/BeforeAfter';
import IdeaForm from '@/components/IdeaForm';
import CopyButton from '@/components/CopyButton';
import GradientMeter from '@/components/GradientMeter';
import StretchBar from '@/components/StretchBar';
import SirilDemo from '@/components/SirilDemo';
import { DEMO } from '@/lib/demos';
import { GitHubMark } from '@/components/Nav';
import { dict } from '@/lib/i18n';
import { PLUGINS } from '@/lib/plugins';
import { AUTHOR, REPO, SITE_URL, isLang, jsonLd, u } from '@/lib/site';
import downloads from '@/lib/downloads.json';

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = dict(lang);
  const zipKb = Math.round(downloads.zipBytes / 1024);

  return (
    <>
      {/* ---------- hero ---------- */}
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd({
        '@type': 'SoftwareApplication', name: 'Nerd Astro', applicationCategory: 'MultimediaApplication',
        operatingSystem: 'macOS, Windows, Linux', description: t.meta.description, inLanguage: lang,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, license: 'https://www.gnu.org/licenses/gpl-3.0.html',
        author: { '@type': 'Person', name: AUTHOR.name, url: AUTHOR.url }, codeRepository: REPO,
        ...(SITE_URL ? { url: `${SITE_URL}/${lang}/` } : {}),
      })} />
      <Eyepiece img={u('/img/hero.jpg')} lang={lang}>
        <div className="wrap eye__in">
          <p className="kicker rise" style={{ ['--i' as string]: 0 }}><span className="pulse" />{t.hero.kicker}</p>
          <h1 className="hero__title">
            <span className="line"><span style={{ ['--i' as string]: 1 }}>{t.hero.title1}</span></span>
            <span className="line"><em style={{ ['--i' as string]: 2 }}>{t.hero.title2}</em></span>
          </h1>
          <p className="hero__lead rise" style={{ ['--i' as string]: 5 }}>{t.hero.lead}</p>
          <div className="hero__cta rise" style={{ ['--i' as string]: 6 }}>
            <a className="btn btn--primary" href={u('/downloads/nerd-astro.zip')} download>
              <span>↓ {t.hero.download}</span><small>ZIP · {zipKb} KB</small>
            </a>
            <a className="btn btn--line" href={REPO} target="_blank" rel="noopener"><GitHubMark /> <span>{t.hero.github}</span></a>
          </div>
          <ul className="specs rise" style={{ ['--i' as string]: 7 }}>{t.hero.badges.map((b) => <li key={b}>{b}</li>)}</ul>
        </div>
        <p className="hero__caption">{t.hero.photo}</p>
      </Eyepiece>

      <Ticker />

      <StretchBar img={u('/img/gradient-after.jpg')} plugins={PLUGINS} lang={lang} labels={DEMO[lang].stretch} />

      {/* ---------- plugins ---------- */}
      <section className="section" id="plugins">
        <div className="wrap">
          <div className="head reveal">
            <p className="label">{t.plugins.label}</p>
            <h2 className="h2">{t.plugins.title}</h2>
            <Link href={`/${lang}/plugins/`} className="more-link">{t.list.kicker} <span className="arrow">→</span></Link>
          </div>
          <PluginLog plugins={PLUGINS} lang={lang} more={t.plugins.more} download={t.plugins.download}
                     arts={PLUGINS.map((p) => (
                       <PluginArt key={p.slug} p={p} before={u('/img/gradient-before.jpg')} after={u('/img/gradient-after.jpg')}
                                  chat={{ you: DEMO[lang].chat[0].text, tool: DEMO[lang].chat[1].text, ai: DEMO[lang].chat[4].text }} />
                     ))} />
        </div>
      </section>

      {/* ---------- Siril window demo ---------- */}
      <section className="section section--alt">
        <div className="wrap">
          <div className="head head--center reveal">
            <p className="label">{DEMO[lang].siril.label}</p>
            <h2 className="h2">{DEMO[lang].siril.title}</h2>
            <p className="lead">{DEMO[lang].siril.text}</p>
          </div>
          <div className="reveal">
            <SirilDemo plugins={PLUGINS} before={u('/img/gradient-before.jpg')} after={u('/img/gradient-after.jpg')} t={DEMO[lang].siril} lang={lang} />
          </div>
        </div>
      </section>

      {/* ---------- before / after ---------- */}
      <section className="section section--dark">
        <div className="wrap split">
          <div className="reveal">
            <p className="label label--light">{t.compare.label}</p>
            <h2 className="h2">{t.compare.title}</h2>
            <p className="lead">{t.compare.text}</p>
            <GradientMeter from={42.3} to={0.3} label={t.compare.stat} lang={lang} />
            <Link className="btn btn--line" href={`/${lang}/plugins/background/`}><span>nerd-astro-background →</span></Link>
          </div>
          <div className="reveal">
            <BeforeAfter before={u('/img/gradient-before.jpg')} after={u('/img/gradient-after.jpg')}
                         labels={[t.compare.before, t.compare.after]} alt={t.hero.photo} />
          </div>
        </div>
      </section>

      {/* ---------- why ---------- */}
      <section className="section">
        <div className="wrap">
          <div className="head reveal">
            <p className="label">{t.why.label}</p>
            <h2 className="h2">{t.why.title}</h2>
          </div>
          <ol className="why">
            {t.why.items.map((it, i) => (
              <li key={it.t} className="reveal" style={{ ['--delay' as string]: `${(i % 3) * 90}ms` }}>
                <span className="why__n">{String(i + 1).padStart(2, '0')}</span>
                <h3>{it.t}</h3>
                <p>{it.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- install ---------- */}
      <section className="section section--alt" id="install">
        <div className="wrap">
          <div className="head reveal">
            <p className="label">{t.install.label}</p>
            <h2 className="h2">{t.install.title}</h2>
          </div>
          <ol className="steps reveal">
            {t.install.steps.map((s, i) => (
              <li key={s.t} style={{ ['--delay' as string]: `${200 + i * 220}ms` }}>
                <span className="steps__n">{i + 1}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </li>
            ))}
          </ol>
          <div className="install__cta reveal">
            <a className="btn btn--primary" href={u('/downloads/nerd-astro.zip')} download><span>↓ {t.install.zip}</span><small>{zipKb} KB</small></a>
            <div className="code code--inline">
              <code>git clone {REPO}.git</code>
              <CopyButton text={`git clone ${REPO}.git`} label={t.page.copy} done={t.page.copied} />
            </div>
          </div>
          <p className="muted install__req reveal">{t.install.req}</p>
        </div>
      </section>

      {/* ---------- contribute ---------- */}
      <section className="section section--dark" id="contribute">
        <Starfield density={0.00008} />
        <div className="wrap split split--top">
          <div className="reveal">
            <p className="label label--light">{t.contribute.label}</p>
            <h2 className="h2">{t.contribute.title}</h2>
            <p className="lead">{t.contribute.text}</p>
            <ul className="ticks">{t.contribute.points.map((p) => <li key={p}>{p}</li>)}</ul>
            <a className="btn btn--line" href={REPO} target="_blank" rel="noopener"><GitHubMark /> <span>{t.contribute.repo}</span></a>
          </div>
          <div className="reveal"><IdeaForm t={t.form} /></div>
        </div>
      </section>
    </>
  );
}
