// Shared constants and helpers.
export const REPO = 'https://github.com/Ligmann/nerd-astro';
export const REPO_ZIP = `${REPO}/archive/refs/heads/main.zip`;
// Public address of the site (canonical links, sitemap). Set NEXT_PUBLIC_SITE_URL when building.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/$/, '');

export const LANGS = ['en', 'pl', 'de'] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_NAMES: Record<Lang, string> = { en: 'English', pl: 'Polski', de: 'Deutsch' };
export const isLang = (x: string): x is Lang => (LANGS as readonly string[]).includes(x);

/** basePath prefix for plain links and files (next/link adds it by itself). */
export const u = (p: string) => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}${p}`;

/** Page path inside the site, e.g. path('pl', '/plugins/cockpit/'). */
export const path = (lang: Lang, p = '/') => `/${lang}${p}`;
