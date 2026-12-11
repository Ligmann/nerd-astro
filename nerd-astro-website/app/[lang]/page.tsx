import Link from 'next/link';
import { notFound } from 'next/navigation';
import PluginArt from '@/components/PluginArt';
import BeforeAfter from '@/components/BeforeAfter';
import IdeaForm from '@/components/IdeaForm';
import CopyButton from '@/components/CopyButton';
import GradientMeter from '@/components/GradientMeter';
import SirilDemo from '@/components/SirilDemo';
import PluginExplorer from '@/components/home/PluginExplorer';
import CountUp from '@/components/home/CountUp';
import ScrollTilt from '@/components/home/ScrollTilt';
import { DEMO } from '@/lib/demos';
import { GitHubMark } from '@/components/Nav';
import { dict } from '@/lib/i18n';
import { PLUGINS } from '@/lib/plugins';
import { AUTHOR, REPO, SITE_URL, isLang, jsonLd, u, type Lang } from '@/lib/site';
import downloads from '@/lib/downloads.json';

/** Copy that only the home page uses. */
const H: Record<Lang, {
  news: string; browse: string;
  stats: { v: number; pre?: string; suf?: string; l: string }[];
  tour: { eye: string; title: string; text: string };
  explore: { eye: string; title: string; text: string; details: string; can: string; download: string; all: string };
  proof: string; install: string; requires: string;
  community: { eye: string; cards: { t: string; d: string; cta: string }[] };
  final: { title: string; text: string; source: string };
}> = {
  en: {
    news: 'New: Planets 1.1 for planetary video', browse: 'Browse the plugins',
    stats: [{ v: 5, l: 'plugins in one ZIP' }, { v: 0, pre: '€', l: 'free, no account, no ads' }, { v: 3, l: 'systems: macOS, Windows, Linux' }, { v: 100, suf: ' %', l: 'open source, GPL-3.0' }],
    tour: { eye: 'How it works', title: 'One window, one night of processing.', text: 'Every plugin lives inside Siril. Watch them work on a real M42 stack, or pick a step.' },
    explore: { eye: 'Plugins', title: 'A tool for every step of the night.', text: 'Pick a plugin to see what it does, how it looks and how to get it.', details: 'Open the plugin page', can: 'What it does', download: 'Download', all: 'Compare all plugins' },
    proof: 'Proof', install: 'Install', requires: 'Requires',
    community: { eye: 'Community', cards: [
      { t: 'Dark sky spots map', d: 'Check the Bortle class anywhere in Poland and add your own spot with a photo.', cta: 'Open the map' },
      { t: 'Code on GitHub', d: 'Report bugs, send fixes and translations, or build a plugin of your own.', cta: 'Open the repository' },
    ] },
    final: { title: 'Ready for tonight’s session?', text: 'Download all plugins, install them in a minute and get back to the sky.', source: 'View the source' },
  },
  pl: {
    news: 'Nowość: Planets 1.1 do filmów planetarnych', browse: 'Przeglądaj pluginy',
    stats: [{ v: 5, l: 'pluginów w jednym ZIP-ie' }, { v: 0, suf: ' zł', l: 'za darmo, bez konta i reklam' }, { v: 3, l: 'systemy: macOS, Windows, Linux' }, { v: 100, suf: ' %', l: 'open source, GPL-3.0' }],
    tour: { eye: 'Jak to działa', title: 'Jedno okno, jedna noc obróbki.', text: 'Każdy plugin działa w środku Siril. Zobacz, jak pracują na prawdziwym stacku M42, albo wybierz krok.' },
    explore: { eye: 'Pluginy', title: 'Narzędzie na każdy etap nocy.', text: 'Wybierz plugin, żeby zobaczyć, co robi, jak wygląda i jak go zdobyć.', details: 'Otwórz stronę pluginu', can: 'Co potrafi', download: 'Pobierz', all: 'Porównaj wszystkie pluginy' },
    proof: 'Dowód', install: 'Instalacja', requires: 'Wymaga',
    community: { eye: 'Społeczność', cards: [
      { t: 'Mapa ciemnych miejscówek', d: 'Sprawdź klasę Bortle w dowolnym miejscu Polski i dodaj swoją miejscówkę ze zdjęciem.', cta: 'Otwórz mapę' },
      { t: 'Kod na GitHubie', d: 'Zgłaszaj błędy, wysyłaj poprawki i tłumaczenia albo zbuduj własny plugin.', cta: 'Otwórz repozytorium' },
    ] },
    final: { title: 'Gotowy na dzisiejszą sesję?', text: 'Pobierz wszystkie pluginy, zainstaluj w minutę i wracaj do nieba.', source: 'Zobacz kod' },
  },
  de: {
    news: 'Neu: Planets 1.1 für Planetenvideos', browse: 'Plugins ansehen',
    stats: [{ v: 5, l: 'Plugins in einem ZIP' }, { v: 0, suf: ' €', l: 'kostenlos, ohne Konto und Werbung' }, { v: 3, l: 'Systeme: macOS, Windows, Linux' }, { v: 100, suf: ' %', l: 'Open Source, GPL-3.0' }],
    tour: { eye: 'So funktioniert es', title: 'Ein Fenster, eine Nacht Bearbeitung.', text: 'Jedes Plugin läuft direkt in Siril. Sieh zu, wie sie an einem echten M42-Stack arbeiten, oder wähle einen Schritt.' },
    explore: { eye: 'Plugins', title: 'Ein Werkzeug für jeden Schritt der Nacht.', text: 'Wähle ein Plugin, um zu sehen, was es macht, wie es aussieht und wie du es bekommst.', details: 'Plugin-Seite öffnen', can: 'Was es kann', download: 'Herunterladen', all: 'Alle Plugins vergleichen' },
    proof: 'Beweis', install: 'Installation', requires: 'Benötigt',
    community: { eye: 'Community', cards: [
      { t: 'Karte dunkler Plätze', d: 'Prüfe die Bortle-Klasse überall in Polen und trage deinen Platz mit Foto ein.', cta: 'Karte öffnen' },
      { t: 'Code auf GitHub', d: 'Melde Fehler, schick Korrekturen und Übersetzungen oder baue ein eigenes Plugin.', cta: 'Repository öffnen' },
    ] },
    final: { title: 'Bereit für die Session heute Nacht?', text: 'Lade alle Plugins herunter, installiere sie in einer Minute und zurück zum Himmel.', source: 'Quellcode ansehen' },
  },
};

function Head({ eye, title, text, center = false, tone = 'blue' }: { eye: string; title: string; text?: string; center?: boolean; tone?: string }) {
  return (
    <header className={`hh reveal${center ? ' hh--center' : ''}`}>
      <p className={`hh__eye hh__eye--${tone}`}>{eye}</p>
      <h2 className="hh__title">{title}</h2>
      {text && <p className="hh__text">{text}</p>}
    </header>
  );
}

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = dict(lang);
  const h = H[lang];
  const zipKb = Math.round(downloads.zipBytes / 1024);
  const zip = u('/downloads/nerd-astro.zip');

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd({
        '@type': 'SoftwareApplication', name: 'Nerd Astro', applicationCategory: 'MultimediaApplication',
        operatingSystem: 'macOS, Windows, Linux', description: t.meta.description, inLanguage: lang,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, license: 'https://www.gnu.org/licenses/gpl-3.0.html',
        author: { '@type': 'Person', name: AUTHOR.name, url: AUTHOR.url }, codeRepository: REPO,
        ...(SITE_URL ? { url: `${SITE_URL}/${lang}/` } : {}),
      })} />

      {/* 1 · what it is */}
      <section className="hero2">
        <div className="hero2__glow" aria-hidden="true" />
        <div className="wrap hero2__in">
          <Link href={`/${lang}/plugins/planets/`} className="pill rise" style={{ ['--i' as string]: 0 }}>
            <span className="pill__new">{lang === 'pl' ? 'Nowe' : lang === 'de' ? 'Neu' : 'New'}</span>{h.news.split(': ')[1]}<span aria-hidden="true">→</span>
          </Link>
          <h1 className="hero2__title rise" style={{ ['--i' as string]: 1 }}>{t.hero.title1} <span className="grad">{t.hero.title2}</span></h1>
          <p className="hero2__lead rise" style={{ ['--i' as string]: 2 }}>{t.hero.lead}</p>
          <div className="hero2__cta rise" style={{ ['--i' as string]: 3 }}>
            <a className="btn btn--primary btn--lg" href={zip} download><span>↓ {t.hero.download}</span><small>ZIP · {zipKb} KB</small></a>
            <a className="btn btn--soft btn--lg" href="#plugins"><span>{h.browse}</span></a>
          </div>
          <ul className="hero2__meta rise" style={{ ['--i' as string]: 4 }}>
            {t.hero.badges.map((b) => <li key={b}>{b}</li>)}
            <li><a href={REPO} target="_blank" rel="noopener"><GitHubMark /> GitHub</a></li>
          </ul>
        </div>
      </section>

      {/* 2 · see it work */}
      <section className="hsec hsec--tour" id="tour">
        <div className="wrap">
          <Head eye={h.tour.eye} title={h.tour.title} text={h.tour.text} center tone="green" />
          <ScrollTilt className="tilt">
            <SirilDemo plugins={PLUGINS} before={u('/img/gradient-before.jpg')} after={u('/img/gradient-after.jpg')} t={DEMO[lang].siril} lang={lang} />
          </ScrollTilt>
        </div>
      </section>

      {/* 3 · in numbers */}
      <section className="hstats" aria-label="Nerd Astro">
        <div className="wrap">
          <dl className="hstats__row">
            {h.stats.map((s, i) => (
              <div key={s.l} className="reveal" style={{ ['--delay' as string]: `${i * 80}ms` }}>
                <dt><CountUp to={s.v} prefix={s.pre} suffix={s.suf} /></dt>
                <dd>{s.l}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* 4 · what each plugin is for */}
      <section className="hsec" id="plugins">
        <div className="wrap">
          <div className="hsec__top">
            <Head eye={h.explore.eye} title={h.explore.title} text={h.explore.text} tone="purple" />
            <Link href={`/${lang}/plugins/`} className="tlink reveal">{h.explore.all} →</Link>
          </div>
          <div className="reveal">
            <PluginExplorer plugins={PLUGINS} lang={lang} t={{ details: h.explore.details, can: h.explore.can, download: h.explore.download }}
                            arts={PLUGINS.map((p) => (
                              <PluginArt key={p.slug} p={p} before={u('/img/gradient-before.jpg')} after={u('/img/gradient-after.jpg')}
                                         chat={{ you: DEMO[lang].chat[0].text, tool: DEMO[lang].chat[1].text, ai: DEMO[lang].chat[4].text }} />
                            ))} />
          </div>
        </div>
      </section>

      {/* 5 · proof on real data */}
      <section className="hsec hsec--alt">
        <div className="wrap hsplit">
          <div>
            <Head eye={`${h.proof} · ${t.compare.label}`} title={t.compare.title} text={t.compare.text} tone="orange" />
            <div className="reveal hproof">
              <GradientMeter from={42.3} to={0.3} label={t.compare.stat} lang={lang} />
              <Link className="tlink" href={`/${lang}/plugins/background/`}>nerd-astro-background →</Link>
            </div>
          </div>
          <div className="reveal hframe">
            <BeforeAfter before={u('/img/gradient-before.jpg')} after={u('/img/gradient-after.jpg')}
                         labels={[t.compare.before, t.compare.after]} alt={t.hero.photo} />
          </div>
        </div>
      </section>

      {/* 6 · install */}
      <section className="hsec" id="install">
        <div className="wrap">
          <Head eye={h.install} title={t.install.title} tone="blue" />
          <ol className="hsteps reveal">
            {t.install.steps.map((s, i) => (
              <li key={s.t} style={{ ['--d' as string]: `${i * 180}ms` }}>
                <span className="hsteps__n">{i + 1}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </li>
            ))}
          </ol>
          <div className="hinstall reveal">
            <a className="btn btn--primary" href={zip} download><span>↓ {t.install.zip}</span><small>{zipKb} KB</small></a>
            <span className="hinstall__or">{t.install.repo}</span>
            <div className="hcode"><code>git clone {REPO}.git</code><CopyButton text={`git clone ${REPO}.git`} label={t.page.copy} done={t.page.copied} /></div>
          </div>
          <p className="hreq reveal"><b>{h.requires}:</b> {t.install.req}</p>
        </div>
      </section>

      {/* 7 · community */}
      <section className="hsec hsec--alt" id="contribute">
        <div className="wrap hsplit hsplit--top">
          <div>
            <Head eye={h.community.eye} title={t.contribute.title} text={t.contribute.text} tone="pink" />
            <div className="hcards">
              <Link href={`/${lang}/map/`} className="hcard hcard--map reveal">
                <span className="hcard__vis" aria-hidden="true"><i /><i /><i /><i /><i /></span>
                <b>{h.community.cards[0].t}</b><span>{h.community.cards[0].d}</span><em>{h.community.cards[0].cta} →</em>
              </Link>
              <a href={REPO} target="_blank" rel="noopener" className="hcard reveal" style={{ ['--delay' as string]: '90ms' }}>
                <span className="hcard__gh" aria-hidden="true"><GitHubMark /></span>
                <b>{h.community.cards[1].t}</b><span>{h.community.cards[1].d}</span><em>{h.community.cards[1].cta} ↗</em>
              </a>
            </div>
          </div>
          <div className="reveal"><IdeaForm t={t.form} /></div>
        </div>
      </section>

      {/* 8 · go */}
      <section className="hfinal">
        <div className="hfinal__sky" aria-hidden="true" />
        <div className="wrap hfinal__in reveal">
          <h2>{h.final.title}</h2>
          <p>{h.final.text}</p>
          <div className="hero2__cta">
            <a className="btn btn--primary btn--lg" href={zip} download><span>↓ {t.hero.download}</span><small>ZIP · {zipKb} KB</small></a>
            <a className="btn btn--soft btn--lg" href={REPO} target="_blank" rel="noopener"><GitHubMark /> <span>{h.final.source}</span></a>
          </div>
        </div>
      </section>
    </>
  );
}
