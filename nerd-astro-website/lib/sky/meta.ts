import type { Metadata } from 'next';
import { LANGS, type Lang } from '../site';

export const skyMeta = (lang: Lang, path: string, title: string, description: string): Metadata => ({
  title: `${title} · Nerd Astro`, description, alternates: { canonical: `/${lang}${path}`, languages: Object.fromEntries(LANGS.map((l) => [l, `/${l}${path}`])) },
  openGraph: { title, description, images: ['/img/hero.jpg'], type: 'website', siteName: 'Nerd Astro' },
});
