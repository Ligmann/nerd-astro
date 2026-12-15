'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { u, type Lang } from '@/lib/site';
import { useEffect, useRef } from 'react';

/** Switch between the pages of the Moon section. */
export default function MoonTabs({ lang, label, items }: { lang: Lang; label: string; items: [string, string][] }) {
  const at = (usePathname() ?? '').replace(/\/?$/, '/'), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = box.current, a = b?.querySelector<HTMLElement>('[aria-current]'); if (b && a && b.scrollWidth > b.clientWidth) b.scrollLeft = a.offsetLeft - 24; }, [at]);
  return (
    <nav className="mn-tabs" aria-label={label}>
      <div className="wrap wrap--wide" ref={box}>
        {items.map(([p, name]) => {
          const href = `/${lang}${p}`;
          return at.endsWith(href) ? <a key={p} href={u(href)} aria-current="page">{name}</a> : <Link key={p} href={href} prefetch={false}>{name}</Link>;
        })}
      </div>
    </nav>
  );
}
