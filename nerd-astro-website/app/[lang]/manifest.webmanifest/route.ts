// Web app manifest per language: /<lang>/manifest.webmanifest. Same app id everywhere, so it is one app;
// the start page and the shortcuts follow the language the app was installed from.
import { LANGS, isLang, u, type Lang } from '@/lib/site';
import { MANIFEST_T } from '@/lib/pwa';

export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

const BG = '#0a0c0f'; // --bg of the dark palette in app/nerdlife.css

export async function GET(_: Request, { params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const l: Lang = isLang(lang) ? lang : 'en';
  const t = MANIFEST_T[l];
  const icon = (src: string, size: number, purpose: string) => ({ src: u(`/icons/${src}`), sizes: `${size}x${size}`, type: 'image/png', purpose });
  const body = {
    id: u('/'),
    name: 'Nerd Astro',
    short_name: 'Nerd Astro',
    description: t.description,
    lang: l,
    dir: 'ltr',
    start_url: u(`/${l}/?source=pwa`),
    scope: u('/'),
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'any',
    background_color: BG,
    theme_color: BG,
    categories: ['education', 'science', 'utilities'],
    icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('maskable-192.png', 192, 'maskable'), icon('maskable-512.png', 512, 'maskable')],
    shortcuts: [
      { name: t.sky, url: u(`/${l}/sky/tonight/?source=pwa`), icons: [icon('icon-192.png', 192, 'any')] },
      { name: t.launches, url: u(`/${l}/launches/?source=pwa`), icons: [icon('icon-192.png', 192, 'any')] },
      { name: t.moon, url: u(`/${l}/moon/?source=pwa`), icons: [icon('icon-192.png', 192, 'any')] },
    ],
  };
  return new Response(JSON.stringify(body, null, 2), { headers: { 'Content-Type': 'application/manifest+json' } });
}
