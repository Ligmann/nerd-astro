import type { MetadataRoute } from 'next';
import { LANGS, SITE_URL } from '@/lib/site';
import { PLUGINS } from '@/lib/plugins';

export const dynamic = 'force-static';

// Needs NEXT_PUBLIC_SITE_URL (absolute addresses); without it the sitemap is empty.
export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  const pages = ['/', '/plugins/', '/map/', '/sky/', '/sky/tonight/', '/sky/calendar/', '/orbit/', '/orbit/telescopes/', '/moon/', '/moon/events/', '/moon/supermoon/', '/moon/eclipses/', '/moon/full-moons/', '/moon/observing/', '/launches/', '/launches/archive/', '/launches/agencies/', '/launches/trajectories/', '/solar-system/', '/solar-system/small-bodies/', '/solar-system/meteors/', ...PLUGINS.map((p) => `/plugins/${p.slug}/`)];
  return pages.flatMap((p) => LANGS.map((l) => ({
    url: `${SITE_URL}/${l}${p}`,
    alternates: { languages: Object.fromEntries(LANGS.map((x) => [x, `${SITE_URL}/${x}${p}`])) },
  })));
}
