// The views of the live orbit section and the bar that switches between them.
import type { Lang } from '../site';

/** Address of the "Solar System" view (page path without the language); empty hides the tab. */
export const SOLAR_SYSTEM: string = '/launches/trajectories/';

export const TELESCOPES = '/orbit/telescopes/';
/** Planets with their events, small bodies, meteors (app/[lang]/solar-system). */
export const PLANETS = '/solar-system/', SMALL = '/solar-system/small-bodies/', METEORS = '/solar-system/meteors/';

const LABEL: Record<Lang, { nav: string; earth: string; telescopes: string; solar: string; planets: string; small: string; meteors: string }> = {
  en: { nav: 'Views', earth: 'Around Earth', telescopes: 'Station and telescopes', solar: 'Space probes', planets: 'Planets', small: 'Asteroids and comets', meteors: 'Meteors' },
  pl: { nav: 'Widoki', earth: 'Wokół Ziemi', telescopes: 'Stacja i teleskopy', solar: 'Sondy kosmiczne', planets: 'Planety', small: 'Planetoidy i komety', meteors: 'Meteory' },
  de: { nav: 'Ansichten', earth: 'Rund um die Erde', telescopes: 'Station und Teleskope', solar: 'Raumsonden', planets: 'Planeten', small: 'Asteroiden und Kometen', meteors: 'Meteore' },
};
export function orbitViews(lang: Lang) {
  const t = LABEL[lang];
  return { label: t.nav, items: [['/orbit/', t.earth], [TELESCOPES, t.telescopes], ...(SOLAR_SYSTEM ? [[SOLAR_SYSTEM, t.solar]] : []), [PLANETS, t.planets], [SMALL, t.small], [METEORS, t.meteors]] as [string, string][] };
}
