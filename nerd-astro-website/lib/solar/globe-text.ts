// The close-up of a planet (components/solar/Globe.tsx): facts, pictures and their licences, words in English, Polish and German.
//
// Facts: NASA Planetary Fact Sheet (https://nssdc.gsfc.nasa.gov/planetary/factsheet/, updated 13 November 2026): diameter, mass, rotation, length of day,
// orbital period, obliquity to orbit, mean temperature (for the giant planets: at the level of 1 bar), number of moons.
// The turning of the globes uses the more exact sidereal periods of the fact sheets of the single planets (same site): spin, hours, minus = backwards.
import type { Lang } from '../site';

export type GlobeBody = 'mercury' | 'venus' | 'earth' | 'moon' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';
export const GLOBES: GlobeBody[] = ['mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
type Pic = 'sss' | 'earth' | 'moon';
export interface Facts { km: number; mass: number; rot: number; day: number; year: number; tilt: number; temp: number; moons: number; spin: number; pic: Pic; missions: string }
/** mass: 10^24 kg; rot, day, spin: hours; year: days */
export const FACTS: Record<GlobeBody, Facts> = {
  mercury: { km: 4879, mass: 0.330, rot: 1407.6, day: 4222.6, year: 88.0, tilt: 0.034, temp: 167, moons: 0, spin: 1407.6, pic: 'sss', missions: 'Mariner 10, MESSENGER, BepiColombo' },
  venus: { km: 12104, mass: 4.87, rot: -5832.5, day: 2802.0, year: 224.7, tilt: 177.4, temp: 464, moons: 0, spin: -5832.6, pic: 'sss', missions: 'Mariner 10, Pioneer Venus, Venera 9, 10, 13 and 14, Magellan, Venus Express, Akatsuki' },
  earth: { km: 12756, mass: 5.97, rot: 23.9, day: 24.0, year: 365.2, tilt: 23.4, temp: 15, moons: 1, spin: 23.9345, pic: 'earth', missions: 'Apollo, Terra, Aqua, Suomi NPP, DSCOVR' },
  moon: { km: 3475, mass: 0.073, rot: 655.7, day: 708.7, year: 27.3, tilt: 6.7, temp: -20, moons: 0, spin: 655.72, pic: 'moon', missions: 'Lunar Orbiter, Apollo, Clementine, Lunar Reconnaissance Orbiter, Chang’e' },
  mars: { km: 6792, mass: 0.642, rot: 24.6, day: 24.7, year: 687.0, tilt: 25.2, temp: -65, moons: 2, spin: 24.6229, pic: 'sss', missions: 'Mariner 4, Mariner 9, Viking 1 and 2, Mars Global Surveyor, Mars Express, Mars Reconnaissance Orbiter' },
  jupiter: { km: 142984, mass: 1898, rot: 9.9, day: 9.9, year: 4331, tilt: 3.1, temp: -110, moons: 95, spin: 9.925, pic: 'sss', missions: 'Pioneer 10 and 11, Voyager 1 and 2, Galileo, Cassini, New Horizons, Juno' },
  saturn: { km: 120536, mass: 568, rot: 10.7, day: 10.7, year: 10747, tilt: 26.7, temp: -140, moons: 274, spin: 10.656, pic: 'sss', missions: 'Pioneer 11, Voyager 1 and 2, Cassini' },
  uranus: { km: 51118, mass: 86.8, rot: -17.2, day: 17.2, year: 30589, tilt: 97.8, temp: -195, moons: 28, spin: -17.24, pic: 'sss', missions: 'Voyager 2' },
  neptune: { km: 49528, mass: 102, rot: 16.1, day: 16.1, year: 59800, tilt: 28.3, temp: -200, moons: 16, spin: 16.11, pic: 'sss', missions: 'Voyager 2' },
};
export const FACT_LINK = 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/';
/** Files of the globes: colour (2k and 1k), Earth also by night. */
export const TEXTURES: Record<GlobeBody, { big: string; small: string; night?: string }> = {
  ...(Object.fromEntries((['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const).map((k) => [k, { big: `/planets/${k}-2k-v1.webp`, small: `/planets/${k}-1k-v1.webp` }])) as Record<'mercury', { big: string; small: string }>),
  earth: { big: '/orbit/earth-day-2k-v1.webp', small: '/orbit/earth-day-2k-v1.webp', night: '/orbit/earth-night-2k-v1.webp' },
  moon: { big: '/moon/base-color-v1.webp', small: '/moon/base-color-v1.webp' },
} as Record<GlobeBody, { big: string; small: string; night?: string }>;
export const RING_TEXTURE = '/planets/saturn-ring-v1.webp';

const PICS: Record<Pic, { name: string; url: string; licence: string; licenceUrl?: string; note: Record<Lang, string> }> = {
  sss: { name: 'Solar System Scope (INOVE)', url: 'https://www.solarsystemscope.com/textures/', licence: 'CC BY 4.0', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/', note: {
    en: 'Map made from NASA imagery and elevation data, colours matched to photographs of MESSENGER, Viking, Cassini and Hubble. Parts never photographed are filled in by the authors. Rings of Saturn from the same set. Converted to WebP.',
    pl: 'Mapa z obrazów i danych wysokościowych NASA, barwy dopasowane do zdjęć sond MESSENGER, Viking, Cassini i Teleskopu Hubble’a. Miejsca, których nikt nie sfotografował, autorzy uzupełnili. Pierścienie Saturna z tego samego zestawu. Zamienione na WebP.',
    de: 'Karte aus Bildern und Höhendaten der NASA, Farben an Fotos von MESSENGER, Viking, Cassini und Hubble angepasst. Nie fotografierte Stellen haben die Autoren ergänzt. Saturnringe aus demselben Satz. In WebP umgewandelt.' } },
  earth: { name: 'NASA Visible Earth: Blue Marble and Black Marble', url: 'https://visibleearth.nasa.gov/', licence: 'public domain', note: {
    en: 'Earth by day from Terra and Aqua (MODIS), city lights at night from Suomi NPP (VIIRS).', pl: 'Ziemia w dzień z satelitów Terra i Aqua (MODIS), światła miast nocą z Suomi NPP (VIIRS).', de: 'Erde bei Tag von Terra und Aqua (MODIS), Lichter der Städte bei Nacht von Suomi NPP (VIIRS).' } },
  moon: { name: 'NASA SVS, CGI Moon Kit', url: 'https://svs.gsfc.nasa.gov/4720/', licence: 'public domain', note: {
    en: 'Colours from the Lunar Reconnaissance Orbiter Camera (LROC WAC), by Ernie Wright.', pl: 'Barwy z kamery Lunar Reconnaissance Orbiter (LROC WAC), oprac. Ernie Wright.', de: 'Farben der Kamera des Lunar Reconnaissance Orbiter (LROC WAC), von Ernie Wright.' } },
};
export const picOf = (k: GlobeBody) => PICS[FACTS[k].pic];

const W = {
  en: { open: 'Close-up', openNote: 'Globe you can turn', close: 'Close', title: (n: string) => `${n} up close`, help: 'Drag to turn, pinch or scroll to zoom.', helpKeys: 'Arrows turn, plus and minus zoom, Esc closes.',
    speed: 'Turning', pause: 'Stop', real: 'Real speed', hour: '1 hour per second', lap: '1 turn in 10 s', axis: 'Show the axis', zin: 'Zoom in', zout: 'Zoom out', reset: 'Start view',
    facts: 'Facts', diameter: 'Diameter', mass: 'Mass', rot: 'One turn (sidereal)', day: 'Length of day', year: 'One orbit', orbitMoon: 'Orbit around Earth', tilt: 'Axial tilt', temp: 'Mean temperature', giant: 'at the level of 1 bar', moons: 'Known moons', missions: 'Photographed up close by', back: 'turns backwards',
    picture: 'Picture', facts2: 'Facts: NASA Planetary Fact Sheet', noGl: 'This browser cannot draw the 3D globe (WebGL is off).', loading: 'Loading the map…', failed: 'The map could not be loaded.', h: 'h', d: 'days', km: 'km' },
  pl: { open: 'Z bliska', openNote: 'Obracany glob', close: 'Zamknij', title: (n: string) => `${n} z bliska`, help: 'Przeciągnij, aby obrócić; rozsuń palce lub przewiń, aby przybliżyć.', helpKeys: 'Strzałki obracają, plus i minus przybliżają, Esc zamyka.',
    speed: 'Obrót', pause: 'Stop', real: 'Prawdziwe tempo', hour: '1 godzina na sekundę', lap: '1 obrót w 10 s', axis: 'Pokaż oś', zin: 'Przybliż', zout: 'Oddal', reset: 'Widok początkowy',
    facts: 'Dane', diameter: 'Średnica', mass: 'Masa', rot: 'Jeden obrót (gwiazdowy)', day: 'Długość doby', year: 'Jeden obieg', orbitMoon: 'Obieg wokół Ziemi', tilt: 'Nachylenie osi', temp: 'Średnia temperatura', giant: 'na poziomie ciśnienia 1 bara', moons: 'Znane księżyce', missions: 'Z bliska fotografowały', back: 'obraca się wstecz',
    picture: 'Obraz', facts2: 'Dane: NASA Planetary Fact Sheet', noGl: 'Ta przeglądarka nie narysuje globu 3D (WebGL jest wyłączony).', loading: 'Wczytywanie mapy…', failed: 'Nie udało się wczytać mapy.', h: 'godz.', d: 'dni', km: 'km' },
  de: { open: 'Aus der Nähe', openNote: 'Drehbarer Globus', close: 'Schließen', title: (n: string) => `${n} aus der Nähe`, help: 'Ziehen dreht, Finger spreizen oder scrollen zoomt.', helpKeys: 'Pfeiltasten drehen, Plus und Minus zoomen, Esc schließt.',
    speed: 'Drehung', pause: 'Stopp', real: 'Echtes Tempo', hour: '1 Stunde pro Sekunde', lap: '1 Drehung in 10 s', axis: 'Achse zeigen', zin: 'Vergrößern', zout: 'Verkleinern', reset: 'Startansicht',
    facts: 'Daten', diameter: 'Durchmesser', mass: 'Masse', rot: 'Eine Drehung (siderisch)', day: 'Tageslänge', year: 'Ein Umlauf', orbitMoon: 'Umlauf um die Erde', tilt: 'Achsneigung', temp: 'Mittlere Temperatur', giant: 'auf Höhe von 1 bar Druck', moons: 'Bekannte Monde', missions: 'Aus der Nähe fotografiert von', back: 'dreht sich rückwärts',
    picture: 'Bild', facts2: 'Daten: NASA Planetary Fact Sheet', noGl: 'Dieser Browser kann den 3D-Globus nicht zeichnen (WebGL ist aus).', loading: 'Karte wird geladen…', failed: 'Die Karte konnte nicht geladen werden.', h: 'Std.', d: 'Tage', km: 'km' },
} satisfies Record<Lang, unknown>;
export const globeText = (lang: Lang) => W[lang];
