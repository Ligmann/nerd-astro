import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import TelescopesApp from '@/components/orbit/telescopes/App';
import Mirrors from '@/components/orbit/telescopes/Mirrors';
import { CHECKED, items } from '@/lib/orbit/telescopes';
import { TELESCOPES_TEXT } from '@/lib/orbit/telescopes-text';
import { TELESCOPES } from '@/lib/orbit/views';
import { LANGS, isLang } from '@/lib/site';
import './telescopes.css';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const x = TELESCOPES_TEXT[lang].meta;
  return {
    title: `${x.title} · Nerd Astro`, description: x.description,
    alternates: { canonical: `/${lang}${TELESCOPES}`, languages: Object.fromEntries(LANGS.map((l) => [l, `/${l}${TELESCOPES}`])) },
    openGraph: { title: x.title, description: x.description, images: ['/img/hero.jpg'], type: 'website', siteName: 'Nerd Astro' },
  };
}

export default async function TelescopesPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = TELESCOPES_TEXT[lang], all = items(lang), c = t.about.c;
  const years = (d: string) => new Date(d).getUTCFullYear();
  return (
    <>
      <TelescopesApp lang={lang} t={t} items={all} checked={CHECKED} />

      <section className="section tel-mirrors">
        <div className="wrap">
          <h2 className="h2">{t.mirrors.title}</h2><p className="lead">{t.mirrors.lead}</p>
          <Mirrors items={all} t={t} />
        </div>
      </section>

      <section className="section tel-over">
        <div className="wrap">
          <h2 className="h2">{t.over.title}</h2><p className="lead">{t.over.lead}</p>
          <ul className="tel-cards" role="list">
            {all.filter((i) => i.group === 'ended').map((i) => (
              <li key={i.key}>
                <h3>{i.name}</h3><small>{i.who}, {years(i.date)}</small>
                <p>{i.what}</p><p>{i.status}</p>
                <div>{i.view !== 'none' && <button type="button" data-show={i.key}>{t.over.show}</button>}<a href={i.src} target="_blank" rel="noopener">{t.facts2.src}</a></div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section orb-about">
        <div className="wrap">
          <h2 className="h2 tel-h2">{t.about.title}</h2>
          <ul className="orb-about__list">{t.about.items.map(([h, p]) => <li key={h}><h3>{h}</h3><p>{p}</p></li>)}</ul>
          <div className="orb-about__cred">
            <b>{t.about.credits}</b>
            <p>{c.gp}: <a href="https://celestrak.org" target="_blank" rel="noopener">CelesTrak</a>. {c.far}: <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener">NASA/JPL Horizons</a>. {c.map}: <a href="https://www.naturalearthdata.com" target="_blank" rel="noopener">Natural Earth</a>. {c.earth}: <a href="https://earthobservatory.nasa.gov/features/BlueMarble" target="_blank" rel="noopener">NASA Earth Observatory</a>. {c.crew}: <a href="https://thespacedevs.com/" target="_blank" rel="noopener">Launch Library 2, The Space Devs</a>. {c.draw} {c.status}</p>
          </div>
        </div>
      </section>
    </>
  );
}
