import type { Metadata } from 'next';
import { LANGS, type Lang } from '../site';
export const moonMeta = (lang: Lang, path: string, x: { title: string; description: string }): Metadata => ({
  title: `${x.title} · Nerd Astro`, description: x.description,
  alternates: { canonical: `/${lang}${path}`, languages: Object.fromEntries(LANGS.map((l) => [l, `/${l}${path}`])) },
  openGraph: { title: x.title, description: x.description, images: ['/img/hero.jpg'], type: 'website', siteName: 'Nerd Astro' },
});
