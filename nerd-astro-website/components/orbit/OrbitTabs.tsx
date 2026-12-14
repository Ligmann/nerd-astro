'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { u, type Lang } from '@/lib/site';
import { orbitViews } from '@/lib/orbit/views';

/** Switch between the views of the orbit section. Every view has its own address. */
export default function OrbitTabs({ lang }: { lang: Lang }) {
  const at = (usePathname() ?? '').replace(/\/?$/, '/'), v = orbitViews(lang);
  return (
    <nav className="orb-tabs" aria-label={v.label}>
      <div className="wrap wrap--wide">
        {v.items.map(([p, label]) => {
          const href = `/${lang}${p}`;
          // a plain link on the open view: it also clears the object kept in the address
          return at.endsWith(href) ? <a key={p} href={u(href)} aria-current="page">{label}</a> : <Link key={p} href={href} prefetch={false}>{label}</Link>;
        })}
      </div>
    </nav>
  );
}
