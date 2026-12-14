// The "Space" group of the main menu: one list for every language, phone and desktop. A page that is not on main yet stays at ready: false and is not shown.
import type { Lang } from './site';

type Entry = { path: string; icon: string; accent: string; ready: boolean; name: Record<Lang, string>; text: Record<Lang, string>; part?: string[] };
export const SPACE: Entry[] = [
  { path: '/sky/', icon: 'sky', accent: '#4493f8', ready: true, name: { en: 'SkyNightStar', pl: 'SkyNightStar', de: 'SkyNightStar' }, text: { en: 'Sky map, tonight and events', pl: 'Mapa nieba, dziś w nocy, zjawiska', de: 'Himmelskarte, heute Nacht, Ereignisse' } },
  { path: '/orbit/', icon: 'orbit', accent: '#39c5bb', ready: true, name: { en: 'Live orbit', pl: 'Orbita na żywo', de: 'Orbit live' }, text: { en: 'Satellites, stations, telescopes', pl: 'Satelity, stacje, teleskopy', de: 'Satelliten, Stationen, Teleskope' } },
  { path: '/launches/', icon: 'rocket', accent: '#e5534b', ready: true, name: { en: 'Rocket launches', pl: 'Starty rakiet', de: 'Raketenstarts' }, text: { en: 'Countdown, schedule, archive', pl: 'Odliczanie, plan, archiwum', de: 'Countdown, Zeitplan, Archiv' } },
  { path: '/launches/trajectories/', icon: 'solar', accent: '#d4a72c', ready: true, name: { en: 'Solar system', pl: 'Układ Słoneczny', de: 'Sonnensystem' }, text: { en: 'Paths of space missions', pl: 'Trasy misji kosmicznych', de: 'Bahnen der Raumsonden' } },
  { path: '/solar-system/', icon: 'asteroid', accent: '#ab7df8', ready: false, name: { en: 'Asteroids and planets', pl: 'Planetoidy i planety', de: 'Asteroiden und Planeten' }, text: { en: 'Close approaches, events', pl: 'Bliskie przeloty, zjawiska', de: 'Nahe Vorbeiflüge, Ereignisse' } },
  { path: '/moon/', icon: 'moon', accent: '#9aa7b6', ready: false, name: { en: 'Moon', pl: 'Księżyc', de: 'Mond' }, text: { en: 'Phase, map and calendar', pl: 'Faza, mapa i kalendarz', de: 'Phase, Karte und Kalender' } },
];
export const SPACE_MENU = SPACE.filter((x) => x.ready);
export const SPACE_LABEL: Record<Lang, string> = { en: 'Space', pl: 'Kosmos', de: 'Weltraum' };
/** The entry of the open page: the longest path wins, so /launches/trajectories/ does not light up two entries. */
export const spaceAt = (rest: string) => SPACE_MENU.filter((x) => rest.startsWith(x.path)).sort((a, b) => b.path.length - a.path.length)[0];
export const SPACE_ICONS: Record<string, string> = {
  sky: 'M3 22h22M6 22a8 8 0 0 1 16 0M14 3l1.3 3.2L18.5 7.5l-3.2 1.3L14 12l-1.3-3.2L9.5 7.5l3.2-1.3ZM5 10h.01M23 11h.01M22 4h.01', orbit: 'M14 9a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM5 20c-3 4-1 5 3 3 5-2.5 11-8 14-12.5 2.5-4 1-5-3-3M23 20h.01', rocket: 'M14 3c4 3 5 8 5 13h-10c0-5 1-10 5-13ZM9 13l-4 5v3l4-2M19 13l4 5v3l-4-2M12 20v4M16 20v4M14 10h.01', solar: 'M14 11a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM14 5a9 9 0 1 0 9 9M14 2a12 12 0 0 1 12 12M21 7h.01', asteroid: 'M9 5l8-1 6 6 1 7-5 7-9 1-6-6 1-8ZM12 11h.01M18 13h.01M13 18h.01', moon: 'M22 17A9.5 9.5 0 1 1 12 5a7.5 7.5 0 0 0 10 12Z',
};
