// The views of the live orbit section and the bar that switches between them.
import type { Lang } from '../site';

/** Address of the "Solar System" view (page path without the language); empty hides the tab. */
export const SOLAR_SYSTEM: string = '/launches/trajectories/';

export const TELESCOPES = '/orbit/telescopes/';

const LABEL: Record<Lang, { nav: string; earth: string; telescopes: string; solar: string }> = {
  en: { nav: 'Views', earth: 'Around Earth', telescopes: 'Station and telescopes', solar: 'Solar System' },
  pl: { nav: 'Widoki', earth: 'Wokół Ziemi', telescopes: 'Stacja i teleskopy', solar: 'Układ Słoneczny' },
  de: { nav: 'Ansichten', earth: 'Rund um die Erde', telescopes: 'Station und Teleskope', solar: 'Sonnensystem' },
};
export function orbitViews(lang: Lang) {
  const t = LABEL[lang];
  return { label: t.nav, items: [['/orbit/', t.earth], [TELESCOPES, t.telescopes], ...(SOLAR_SYSTEM ? [[SOLAR_SYSTEM, t.solar]] : [])] as [string, string][] };
}
