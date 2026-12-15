import Link from 'next/link';
import { dict } from '@/lib/i18n';
import { PLUGINS } from '@/lib/plugins';
import { AUTHOR, REPO, type Lang } from '@/lib/site';
import Logo from './Logo';
import { PWA_T } from '@/lib/pwa';

export default function Footer({ lang }: { lang: Lang }) {
  const t = dict(lang).footer;
  return (
    <footer className="footer">
      <div className="wrap footer__in">
        <div>
          <Link href={`/${lang}/`} className="logo"><Logo id="lg-foot" /></Link>
          <p className="muted footer__tag">{t.tagline}</p>
          <p className="footer__author"><a href={AUTHOR.url} target="_blank" rel="noopener author">{t.author}</a></p>
        </div>
        <ul className="footer__col">
          <li><Link href={`/${lang}/plugins/`}><b>{dict(lang).nav.plugins}</b></Link></li>
          {PLUGINS.map((p) => <li key={p.slug}><Link href={`/${lang}/plugins/${p.slug}/`}>{p.name}</Link></li>)}
        </ul>
        <ul className="footer__col">
          <li><a href={REPO} target="_blank" rel="noopener">{t.source}</a></li>
          <li><a href={`${REPO}/issues`} target="_blank" rel="noopener">{t.issues}</a></li>
          <li><a href={`${REPO}/blob/main/LICENSE`} target="_blank" rel="noopener">{t.license}</a></li>
          <li><Link href={`/${lang}/notifications/`}>{PWA_T[lang].push.title}</Link></li>
        </ul>
      </div>
      <p className="footer__mark" aria-hidden="true">nerd·astro</p>
      <div className="wrap footer__legal muted">© {new Date().getFullYear()} {AUTHOR.name} · {t.license} · {t.notAffiliated}</div>
    </footer>
  );
}
