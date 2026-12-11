import Link from 'next/link';
import { notFound } from 'next/navigation';
import Starfield from '@/components/Starfield';
import BeforeAfter from '@/components/BeforeAfter';
import IdeaForm from '@/components/IdeaForm';
import PluginIcon from '@/components/PluginIcon';
import CopyButton from '@/components/CopyButton';
import { GitHubMark } from '@/components/Nav';
import { dict } from '@/lib/i18n';
import { PLUGINS } from '@/lib/plugins';
import { REPO, isLang, u } from '@/lib/site';
import downloads from '@/lib/downloads.json';

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = dict(lang);
  const zipKb = Math.round(downloads.zipBytes / 1024);

  return (
    <>
      {/* ---------- hero ---------- */}
      <section className="hero">
        <div className="hero__photo" style={{ backgroundImage: `url(${u('/img/hero.jpg')})` }} aria-hidden="true" />
        <Starfield />
        <div className="wrap hero__in">
          <p className="kicker">{t.hero.kicker}</p>
          <h1 className="hero__title">
            <span>{t.hero.title1}</span>
            <span className="grad-text">{t.hero.title2}</span>
          </h1>
          <p className="hero__lead">{t.hero.lead}</p>
          <div className="hero__cta">
            <a className="btn btn--grad" href={u('/downloads/nerd-astro.zip')} download>
              <span>↓ {t.hero.download}</span><small>ZIP · {zipKb} KB</small>
            </a>
            <a className="btn btn--line" href={REPO} target="_blank" rel="noopener"><GitHubMark /> <span>{t.hero.github}</span></a>
          </div>
          <ul className="badges">{t.hero.badges.map((b) => <li key={b}>{b}</li>)}</ul>
        </div>
        <p className="hero__caption">{t.hero.photo}</p>
      </section>

      {/* ---------- plugins ---------- */}
      <section className="section" id="plugins">
        <div className="wrap">
          <div className="head reveal">
            <p className="label">{t.plugins.label}</p>
            <h2 className="h2">{t.plugins.title}</h2>
          </div>
          <div className="cards">
            {PLUGINS.map((p, i) => (
              <article key={p.slug} className="card reveal" style={{ ['--accent' as string]: p.accent, transitionDelay: `${i * 70}ms` }}>
                <div className="card__icon"><PluginIcon kind={p.icon} /></div>
                <h3 className="card__title">
                  <Link href={`/${lang}/plugins/${p.slug}/`} className="stretched">{p.name}</Link>
                </h3>
                <p className="card__tag">{p.tagline[lang]}</p>
                <p className="card__sum">{p.summary[lang]}</p>
                <div className="card__foot">
                  <span className="card__more">{t.plugins.more} →</span>
                  <a className="card__dl" href={u(`/downloads/${p.file}`)} download>{t.plugins.download}</a>
                </div>
              </article>
            ))}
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
            <p className="stat">{t.compare.stat}</p>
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
              <li key={it.t} className="reveal" style={{ transitionDelay: `${(i % 3) * 70}ms` }}>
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
          <ol className="steps">
            {t.install.steps.map((s, i) => (
              <li key={s.t} className="reveal" style={{ transitionDelay: `${i * 90}ms` }}>
                <span className="steps__n">{i + 1}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </li>
            ))}
          </ol>
          <div className="install__cta reveal">
            <a className="btn btn--grad" href={u('/downloads/nerd-astro.zip')} download><span>↓ {t.install.zip}</span><small>{zipKb} KB</small></a>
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
