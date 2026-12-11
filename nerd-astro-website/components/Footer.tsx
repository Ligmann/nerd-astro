import Link from 'next/link';
import { dict } from '@/lib/i18n';
import { PLUGINS } from '@/lib/plugins';
import { REPO, type Lang } from '@/lib/site';
import Logo from './Logo';

export default function Footer({ lang }: { lang: Lang }) {
  const t = dict(lang).footer;
  return (
    <footer className="footer">
      <div className="wrap footer__in">
        <div>
          <Link href={`/${lang}/`} className="logo"><Logo id="lg-foot" /></Link>
          <p className="muted footer__tag">{t.tagline}</p>
        </div>
        <ul className="footer__col">
          {PLUGINS.map((p) => <li key={p.slug}><Link href={`/${lang}/plugins/${p.slug}/`}>{p.name}</Link></li>)}
        </ul>
        <ul className="footer__col">
          <li><a href={REPO} target="_blank" rel="noopener">{t.source}</a></li>
          <li><a href={`${REPO}/issues`} target="_blank" rel="noopener">{t.issues}</a></li>
          <li><a href={`${REPO}/blob/main/LICENSE`} target="_blank" rel="noopener">{t.license}</a></li>
        </ul>
      </div>
      <div className="wrap footer__legal muted">{t.notAffiliated}</div>
    </footer>
  );
}
