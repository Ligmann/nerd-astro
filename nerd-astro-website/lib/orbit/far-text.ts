// Texts of the list "Farther away" on the live orbit page (lib/orbit/far.ts) in English, Polish and German.
import type { Lang } from '../site';
import type { FarGroup } from './far';

type L = [en: string, pl: string, de: string];
const T = {
  open: ['Farther away', 'Dalej od Ziemi', 'Weiter entfernt'],
  openHint: ['L1, L2, the Moon, planets, deep space', 'L1, L2, Księżyc, planety, daleki kosmos', 'L1, L2, Mond, Planeten, tiefer Raum'],
  title: ['Farther than the satellite catalogue', 'Dalej niż katalog satelitów', 'Weiter als der Satellitenkatalog'],
  lead: ['Positions from NASA/JPL Horizons, prepared before the page was built. Craft near L1 and L2 and TESS are also drawn on the globe.', 'Położenia z NASA/JPL Horizons, przygotowane przed zbudowaniem strony. Sondy przy L1 i L2 oraz TESS są też narysowane na globie.', 'Positionen aus NASA/JPL Horizons, vor dem Bau der Seite vorbereitet. Sonden bei L1 und L2 sowie TESS sind auch auf dem Globus eingezeichnet.'],
  back: ['Back to the categories', 'Wróć do kategorii', 'Zurück zu den Kategorien'],
  all: ['All', 'Wszystkie', 'Alle'],
  search: ['Name or agency', 'Nazwa albo agencja', 'Name oder Agentur'],
  loading: ['Loading positions…', 'Wczytywanie położeń…', 'Positionen werden geladen…'],
  failed: ['The positions could not be loaded.', 'Nie udało się wczytać położeń.', 'Die Positionen konnten nicht geladen werden.'],
  retry: ['Try again', 'Spróbuj ponownie', 'Erneut versuchen'],
  none: ['Nothing matches.', 'Nic nie pasuje.', 'Nichts passt.'],
  fromEarth: ['From Earth', 'Od Ziemi', 'Von der Erde'],
  fromSun: ['From the Sun', 'Od Słońca', 'Von der Sonne'],
  light: ['Radio signal to Earth', 'Sygnał radiowy do Ziemi', 'Funksignal zur Erde'],
  noPos: ['Position not published', 'Położenia nie opublikowano', 'Position nicht veröffentlicht'],
  outside: ['No position for this moment', 'Brak położenia w tej chwili', 'Für diesen Zeitpunkt keine Position'],
  agency: ['Agency', 'Agencja', 'Agentur'],
  launch: ['Launch', 'Start', 'Start'],
  planned: ['Planned launch', 'Planowany start', 'Geplanter Start'],
  rocket: ['Rocket', 'Rakieta', 'Rakete'],
  status: ['Status', 'Stan', 'Status'],
  source: ['Sources', 'Źródła', 'Quellen'],
  position: ['Position: NASA/JPL Horizons', 'Położenie: NASA/JPL Horizons', 'Position: NASA/JPL Horizons'],
  onMap: ['Show on the map of the probes', 'Pokaż na mapie sond', 'Auf der Karte der Sonden zeigen'],
  onMoon: ['Moon page', 'Strona o Księżycu', 'Seite über den Mond'],
  onScopes: ['Station and telescopes', 'Stacja i teleskopy', 'Station und Teleskope'],
  close: ['Close', 'Zamknij', 'Schließen'],
  shown: ['On the globe', 'Na globie', 'Auf dem Globus'],
  moon: ['Moon', 'Księżyc', 'Mond'],
  mkm: ['million km', 'mln km', 'Mio. km'], bkm: ['billion km', 'mld km', 'Mrd. km'], au: ['au', 'au', 'AE'], h: ['h', 'godz.', 'Std.'], min: ['min', 'min', 'Min.'], s: ['s', 's', 's'],
  count: ['craft', 'sond', 'Sonden'],
} satisfies Record<string, L>;

const GROUP: Record<FarGroup, L> = {
  l1: ['Sun-Earth L1', 'Punkt L1 Słońce-Ziemia', 'Sonne-Erde-L1'],
  l2: ['Sun-Earth L2', 'Punkt L2 Słońce-Ziemia', 'Sonne-Erde-L2'],
  high: ['High Earth orbit', 'Wysoka orbita Ziemi', 'Hohe Erdumlaufbahn'],
  moon: ['At the Moon', 'Przy Księżycu', 'Am Mond'],
  planets: ['At other planets', 'Przy innych planetach', 'Bei anderen Planeten'],
  sun: ['Around the Sun, on the way', 'Wokół Słońca, w drodze', 'Um die Sonne, unterwegs'],
  out: ['Leaving the solar system', 'Opuszczają Układ Słoneczny', 'Verlassen das Sonnensystem'],
  retired: ['Switched off, still out there', 'Wyłączone, wciąż lecą', 'Abgeschaltet, noch unterwegs'],
  soon: ['Not launched yet', 'Jeszcze przed startem', 'Noch nicht gestartet'],
};
const STATE: Record<'active' | 'unknown' | 'ended' | 'planned', L> = {
  active: ['Working', 'Działa', 'In Betrieb'], unknown: ['May still work', 'Może nadal działać', 'Arbeitet vielleicht noch'],
  ended: ['Switched off', 'Wyłączony', 'Abgeschaltet'], planned: ['Planned', 'Planowany', 'Geplant'],
};
/** Texts of the craft in EXTRA (far.ts): what it does and its state. */
const EXTRA_TEXT: Record<string, { what: L; status?: L }> = {
  xuntian: {
    what: ['China’s space telescope with a 2 m mirror. It is to fly near the Tiangong station, which it can visit for servicing.', 'Chiński teleskop kosmiczny z lustrem o średnicy 2 m. Ma krążyć w pobliżu stacji Tiangong i zawijać do niej na przeglądy.', 'Chinas Weltraumteleskop mit 2-m-Spiegel. Es soll nahe der Station Tiangong fliegen und dort gewartet werden können.'],
    status: ['Not launched yet. Launch planned for 2027 on a Long March 5B (Space.com, January 2026).', 'Jeszcze nie wystartował. Start planowany na 2027 rok, rakietą Long March 5B (Space.com, styczeń 2026).', 'Noch nicht gestartet. Start für 2027 mit einer Langer Marsch 5B geplant (Space.com, Januar 2026).'],
  },
};

const pick = <K extends string>(r: Record<K, L>, n: number) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, (v as L)[n]])) as Record<K, string>;
export function farText(lang: Lang) {
  const n = { en: 0, pl: 1, de: 2 }[lang];
  return { ...pick(T, n), group: pick(GROUP, n), state: pick(STATE, n), extra: Object.fromEntries(Object.entries(EXTRA_TEXT).map(([k, v]) => [k, { what: v.what[n], status: v.status?.[n] }])) as Record<string, { what: string; status?: string }> };
}
export type FarText = ReturnType<typeof farText>;
