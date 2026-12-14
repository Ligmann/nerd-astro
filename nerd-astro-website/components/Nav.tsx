'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LANGS, LANG_NAMES, type Lang } from '@/lib/site';
import { dict } from '@/lib/i18n';
import Logo from './Logo';
import PluginIcon from './PluginIcon';
import NightMode from './NightMode';
import ThemeToggle from './ThemeToggle';
import { PLUGINS } from '@/lib/plugins';
import { SPACE_ICONS, SPACE_LABEL, SPACE_MENU, spaceAt } from '@/lib/space-menu';

/** Top bar: transparent over the hero, frosted after scrolling; burger menu on small screens. */
export default function Nav({ lang }: { lang: Lang }) {
  const t = dict(lang).nav;
  const pathname = usePathname() || `/${lang}/`;
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setSolid(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  useEffect(() => setOpen(false), [pathname]);

  // same page in another language: replace the first path segment
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
  const rest = pathname.replace(base, '').replace(/^\/(en|pl|de)(?=\/|$)/, '') || '/';
  const home = `/${lang}/`;
  const onPlugins = rest.startsWith('/plugins');
  const space = spaceAt(rest);
  const links = [
    { href: `/${lang}/map/`, label: t.map },
    { href: `${home}#install`, label: t.install },
    { href: `${home}#contribute`, label: t.contribute },
  ];
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  return (
    <header className={`nav${solid || open ? ' nav--solid' : ''}${open ? ' nav--open' : ''}`}>
      <div className="nav__in">
        <Link href={home} className="logo" aria-label="Nerd Astro"><Logo /></Link>
        <nav className="nav__links" aria-label="Main">
          <div className="dd">
            <Link href={`/${lang}/plugins/`} className="dd__top" aria-current={onPlugins ? 'page' : undefined}>
              {t.plugins} <span className="dd__chev" aria-hidden="true" />
            </Link>
            <div className="dd__panel">
              {PLUGINS.map((p) => (
                <Link key={p.slug} href={`/${lang}/plugins/${p.slug}/`} className="dd__item" style={{ ['--accent' as string]: p.accent }}
                      aria-current={rest === `/plugins/${p.slug}/` ? 'page' : undefined}>
                  <span className="dd__icon"><PluginIcon kind={p.icon} /></span>
                  <span><b>{p.name}</b><small>{p.tagline[lang]}</small></span>
                </Link>
              ))}
            </div>
          </div>
          <div className="dd">
            <Link href={`/${lang}${SPACE_MENU[0].path}`} className="dd__top" aria-current={space ? 'page' : undefined}>
              {SPACE_LABEL[lang]} <span className="dd__chev" aria-hidden="true" />
            </Link>
            <div className="dd__panel">
              {SPACE_MENU.map((p) => (
                <Link key={p.path} href={`/${lang}${p.path}`} prefetch={false} className="dd__item" style={{ ['--accent' as string]: p.accent }} aria-current={space === p ? 'page' : undefined}>
                  <span className="dd__icon"><svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={SPACE_ICONS[p.icon]} /></svg></span>
                  <span><b>{p.name[lang]}</b><small>{p.text[lang]}</small></span>
                </Link>
              ))}
            </div>
          </div>
          {links.map((l) => <Link key={l.href} href={l.href} aria-current={!l.href.includes('#') && rest.startsWith(l.href.replace(`/${lang}`, '')) ? 'page' : undefined}>{l.label}</Link>)}
          <a href="https://github.com/Ligmann/nerd-astro" className="pill" target="_blank" rel="noopener">
            <GitHubMark /> <span className="pill__txt">{t.github}</span>
          </a>
          <ThemeToggle label={t.theme} />
          <NightMode label={t.night} />
          <div className="langs" role="group" aria-label={t.lang}>
            {LANGS.map((l) => (
              <Link key={l} href={`/${l}${rest}`} hrefLang={l} lang={l} aria-current={l === lang ? 'true' : undefined}
                    title={LANG_NAMES[l]} prefetch={false}>{l.toUpperCase()}</Link>
            ))}
          </div>
        </nav>
        <button className="burger" aria-label={t.menu} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span /><span />
        </button>
      </div>
    </header>
  );
}

export function GitHubMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}
