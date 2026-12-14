// Texts of the categories, their sub-groups and the list of objects, in English, Polish and German.
import type { Lang } from '../site';
import type { Cat, Catalog, Missing } from './catalog';
import type { Dim, Sort } from './groups';
import { ownerName } from './owners';
import { ORBIT_TEXT } from './text';
import { CLOUDS } from './search';

type Where = { visible: number; behind: number; outside: number; lost: number };
/** Counted on 14 December 2026; used until the data file brings its own numbers. */
const MISSING: Missing = { pay: [706, 1504], rocket: [65, 44], debris: [211, 1912] };

const en = {
  open: 'Open the list', toggle: 'Show on the globe', back: 'All categories', search: 'Search this list', find: 'Search…', clear: 'Clear', sort: 'Sort', by: 'Divide by', all: (n: string) => `Show all ${n} groups`, fewer: 'Show fewer groups',
  fit: 'Fit all in view', ghost: 'Through the Earth', ghostHint: 'Also show, faintly, what is behind the Earth', reset: 'Remove filter', list: 'Objects', none: 'No object matches. Remove a filter or change the text.', listHint: 'Up and down arrows choose, Enter shows the object on the globe.',
  obj: { one: 'object', other: 'objects' } as Record<string, string>, spot: { one: 'point', other: 'points' } as Record<string, string>,
  joined: (n: string, d: string) => `${n} share ${d}: what is docked flies in one place.`,
  where: (w: Record<keyof Where, string>, z: Where) => [`${w.visible} visible`, `${w.behind} behind the Earth`, z.outside ? `${w.outside} outside the view` : '', z.lost ? `${w.lost} without a position` : ''].filter(Boolean).join(', '),
  together: 'Joined together, in the same place', toList: 'Back to the list', members: (name: string, n: string) => `${name}: ${n}. Show the list`,
  sorts: { name: 'Name', new: 'Newest first', old: 'Oldest first', low: 'Lowest first', high: 'Highest first', big: 'Largest first', id: 'Number' } as Record<Sort, string>,
  dims: { place: 'Place', role: 'Kind', incl: 'Tilt of the orbit', net: 'Network', system: 'System', series: 'Series', status: 'Status', family: 'Rocket family', type: 'Model', source: 'Where it came from', cause: 'Kind of source', fall: 'Will it fall soon?', orbit: 'Height', owner: 'Country or owner', year: 'Launch year', decade: 'Launch decade', size: 'Size on radar' } as Record<Dim, string>,
  about: {
    station: 'The ISS and Tiangong with everything docked to them. A station and its ships are one dot, so click it or use the list. Only parts with their own catalogue number are here: most ISS modules have none.',
    starlink: 'SpaceX internet satellites. They fly in layers with the same tilt and height.',
    constellation: 'Other large networks: internet, phone and messages. Recognised by the names in the catalogue.',
    nav: 'GPS, Galileo, GLONASS, BeiDou and regional systems, with spares. Also satellites that only send corrections for them.',
    earth: 'Weather, climate, maps and radar images. CelesTrak’s lists, plus other satellites of the same series. Some series, such as Yaogan, are also used by the military.',
    science: 'Telescopes, Earth and Sun research, and mirror balls for laser measurements. CelesTrak’s lists, plus the telescopes from our own page.',
    active: 'Satellites listed as working that are in no other group: television, communication, military, student and test satellites.',
    inactive: 'Satellites that no longer work, and those whose state the catalogue does not know.',
    rocket: 'Upper stages and engines that stayed in orbit after a launch. SL numbers are American names for Soviet and Russian rockets.',
    debris: 'Pieces of satellites and rockets, from explosions, collisions, tests or normal separation. The name says what they came from, not why.',
  } as Record<Cat, string>,
  fallNote: 'An estimate from the height alone, not a forecast.',
  missing: (a: string, b: string, c: string, what: 'all' | 'one') => `${what === 'all' ? 'Not here' : 'In the catalogue, but not here'}: ${a} more tracked ${what === 'all' ? 'objects around the Earth' : 'objects of this kind'}. ${b} have no public orbit, mostly military ones, and the orbits of ${c} are not in the data sets we download.`,
  g: {
    place: { iss: 'International Space Station', css: 'Tiangong', free: 'Flying on their own' },
    role: { module: 'Station modules', crew: 'Ships for people', cargo: 'Cargo ships', left: 'Discarded modules of Shenzhou' },
    status: { '+': 'Working', P: 'Working in part', B: 'Backup', S: 'Spare', X: 'Extended mission', '-': 'Not working', '?': 'State unknown', unid: 'Not identified' },
    cause: { rocket: 'Rockets', sat: 'Satellites', reactor: 'Nuclear reactors: cores and coolant' },
    fall: { soon: 'Whole orbit below 400 km: usually months', dips: 'Dips below 400 km: slowly', stays: 'Higher: years to centuries' },
    orbit: { l1: 'Below 450 km', l2: '450 to 700 km', l3: '700 to 1,000 km', l4: '1,000 to 2,000 km', mid: '2,000 to 34,000 km', geo: 'Around the geostationary ring, 35,800 km', high: 'Higher than 38,000 km', ell: 'Long, stretched orbits' },
    size: { l: 'Large, over 1 m²', m: 'Medium, 0.1 to 1 m²', s: 'Small, under 0.1 m²', '?': 'Not given' },
    system: { gps: 'GPS (USA)', glonass: 'GLONASS (Russia)', galileo: 'Galileo (EU)', beidou: 'BeiDou (China)', qzss: 'QZSS (Japan)', navic: 'NavIC (India)', sbas: 'Correction signals (SBAS)' },
    family: { kick: 'Extra engines (AKM, PAM, IUS)', longmarch: 'Long March (China)', kosmos: 'Kosmos-3M', proton: 'Proton', rokot: 'Rokot', tsyklon: 'Tsyklon', zenit: 'Zenit', fregat: 'Fregat, stage of Soyuz and Zenit', r7: 'Vostok, Molniya, Soyuz', dnepr: 'Dnepr', ariane: 'Ariane', vega: 'Vega', falcon: 'Falcon', electron: 'Electron', atlas: 'Atlas', titan: 'Titan', delta: 'Delta', thor: 'Thor', scout: 'Scout', pegasus: 'Pegasus, Taurus, Minotaur', japan: 'Japanese rockets', india: 'Indian rockets', china: 'Other Chinese rockets', other: 'Other rockets', none: 'Not from a rocket' },
    rest: 'Others, one or two of a kind', unknown: 'Unknown', many: 'Over the poles',
  },
};
export type GroupText = typeof en;

const pl: GroupText = {
  open: 'Otwórz listę', toggle: 'Pokaż na globusie', back: 'Wszystkie kategorie', search: 'Szukaj na tej liście', find: 'Szukaj…', clear: 'Wyczyść', sort: 'Kolejność', by: 'Podziel według', all: (n) => `Pokaż wszystkie grupy (${n})`, fewer: 'Pokaż mniej grup',
  fit: 'Zmieść wszystko', ghost: 'Przez Ziemię', ghostHint: 'Pokaż blado także to, co jest za Ziemią', reset: 'Usuń filtr', list: 'Obiekty', none: 'Nic nie pasuje. Usuń filtr albo zmień tekst.', listHint: 'Strzałki w górę i w dół wybierają, Enter pokazuje obiekt na globusie.',
  obj: { one: 'obiekt', few: 'obiekty', many: 'obiektów', other: 'obiektu' }, spot: { one: 'punkcie', few: 'punktach', many: 'punktach', other: 'punktu' },
  joined: (n, d) => `${n} w ${d}: to, co zadokowane, leci w jednym miejscu.`,
  where: (w, z) => [`Widoczne: ${w.visible}`, `za Ziemią: ${w.behind}`, z.outside ? `poza kadrem: ${w.outside}` : '', z.lost ? `bez pozycji: ${w.lost}` : ''].filter(Boolean).join(', '),
  together: 'Połączone, w tym samym miejscu', toList: 'Wróć do listy', members: (name, n) => `${name}: ${n}. Pokaż listę`,
  sorts: { name: 'Nazwa', new: 'Od najnowszych', old: 'Od najstarszych', low: 'Od najniższych', high: 'Od najwyższych', big: 'Od największych', id: 'Numer' },
  dims: { place: 'Miejsce', role: 'Rodzaj', incl: 'Nachylenie orbity', net: 'Sieć', system: 'System', series: 'Seria', status: 'Stan', family: 'Rodzina rakiet', type: 'Model', source: 'Z czego pochodzi', cause: 'Rodzaj źródła', fall: 'Czy wkrótce spadnie?', orbit: 'Wysokość', owner: 'Kraj lub właściciel', year: 'Rok startu', decade: 'Dekada startu', size: 'Rozmiar na radarze' },
  about: {
    station: 'ISS i Tiangong razem ze wszystkim, co jest do nich zadokowane. Stacja i jej statki to jedna kropka, więc kliknij ją albo użyj listy. Są tu tylko części z własnym numerem w katalogu, a większość modułów ISS go nie ma.',
    starlink: 'Satelity internetowe SpaceX. Latają w warstwach o tym samym nachyleniu i wysokości.',
    constellation: 'Inne duże sieci: internet, telefon i wiadomości. Rozpoznane po nazwach z katalogu.',
    nav: 'GPS, Galileo, GLONASS, BeiDou i systemy regionalne, razem z zapasowymi. Są tu też satelity, które nadają tylko poprawki do nich.',
    earth: 'Pogoda, klimat, mapy i zdjęcia radarowe. Listy CelesTrak oraz inne satelity z tych samych serii. Niektóre serie, np. Yaogan, służą też wojsku.',
    science: 'Teleskopy, badania Ziemi i Słońca oraz lustrzane kule do pomiarów laserem. Listy CelesTrak oraz teleskopy z naszej strony o nich.',
    active: 'Satelity opisane jako działające, które nie pasują do innych grup: telewizja, łączność, wojsko, satelity studenckie i testowe.',
    inactive: 'Satelity, które już nie działają, oraz te, których stanu katalog nie zna.',
    rocket: 'Górne stopnie i silniki, które po starcie zostały na orbicie. Numery SL to amerykańskie nazwy rakiet radzieckich i rosyjskich.',
    debris: 'Kawałki satelitów i rakiet po wybuchach, zderzeniach, testach albo zwykłym oddzieleniu. Nazwa mówi, z czego pochodzą, ale nie dlaczego.',
  },
  fallNote: 'To oszacowanie tylko z wysokości, a nie prognoza.',
  missing: (a, b, c, what) => `${what === 'all' ? 'Czego tu nie ma' : 'Są w katalogu, ale nie tutaj'}: jeszcze ${a} śledzonych obiektów ${what === 'all' ? 'wokół Ziemi' : 'tego rodzaju'}. Bez publicznej orbity, głównie wojskowe: ${b}. Z orbitą spoza zestawów danych, które pobieramy: ${c}.`,
  g: {
    place: { iss: 'Międzynarodowa Stacja Kosmiczna', css: 'Tiangong', free: 'Lecą osobno' },
    role: { module: 'Moduły stacji', crew: 'Statki załogowe', cargo: 'Statki towarowe', left: 'Odrzucone moduły Shenzhou' },
    status: { '+': 'Działa', P: 'Działa częściowo', B: 'Rezerwa', S: 'Zapasowy', X: 'Przedłużona misja', '-': 'Nie działa', '?': 'Stan nieznany', unid: 'Niezidentyfikowane' },
    cause: { rocket: 'Rakiety', sat: 'Satelity', reactor: 'Reaktory jądrowe: rdzenie i chłodziwo' },
    fall: { soon: 'Cała orbita poniżej 400 km: zwykle miesiące', dips: 'Schodzi poniżej 400 km: powoli', stays: 'Wyżej: od lat do stuleci' },
    orbit: { l1: 'Poniżej 450 km', l2: '450–700 km', l3: '700–1000 km', l4: '1000–2000 km', mid: '2000–34 000 km', geo: 'Okolice orbity geostacjonarnej, 35 800 km', high: 'Wyżej niż 38 000 km', ell: 'Długie, wydłużone orbity' },
    size: { l: 'Duże, ponad 1 m²', m: 'Średnie, 0,1–1 m²', s: 'Małe, poniżej 0,1 m²', '?': 'Brak danych' },
    system: { gps: 'GPS (USA)', glonass: 'GLONASS (Rosja)', galileo: 'Galileo (UE)', beidou: 'BeiDou (Chiny)', qzss: 'QZSS (Japonia)', navic: 'NavIC (Indie)', sbas: 'Sygnały poprawek (SBAS)' },
    family: { kick: 'Dodatkowe silniki (AKM, PAM, IUS)', longmarch: 'Długi Marsz (Chiny)', kosmos: 'Kosmos-3M', proton: 'Proton', rokot: 'Rokot', tsyklon: 'Cyklon', zenit: 'Zenit', fregat: 'Fregat, stopień Sojuza i Zenita', r7: 'Wostok, Mołnia, Sojuz', dnepr: 'Dniepr', ariane: 'Ariane', vega: 'Vega', falcon: 'Falcon', electron: 'Electron', atlas: 'Atlas', titan: 'Titan', delta: 'Delta', thor: 'Thor', scout: 'Scout', pegasus: 'Pegasus, Taurus, Minotaur', japan: 'Rakiety japońskie', india: 'Rakiety indyjskie', china: 'Inne rakiety chińskie', other: 'Inne rakiety', none: 'Nie z rakiety' },
    rest: 'Inne, po jednym lub dwa', unknown: 'Nieznane', many: 'Nad biegunami',
  },
};

const de: GroupText = {
  open: 'Liste öffnen', toggle: 'Auf dem Globus zeigen', back: 'Alle Kategorien', search: 'In dieser Liste suchen', find: 'Suchen…', clear: 'Löschen', sort: 'Sortierung', by: 'Aufteilen nach', all: (n) => `Alle ${n} Gruppen zeigen`, fewer: 'Weniger Gruppen zeigen',
  fit: 'Alles ins Bild', ghost: 'Durch die Erde', ghostHint: 'Auch blass zeigen, was hinter der Erde ist', reset: 'Filter entfernen', list: 'Objekte', none: 'Nichts passt. Entferne einen Filter oder ändere den Text.', listHint: 'Pfeiltasten wählen, Enter zeigt das Objekt auf dem Globus.',
  obj: { one: 'Objekt', other: 'Objekte' }, spot: { one: 'Punkt', other: 'Punkten' },
  joined: (n, d) => `${n} an ${d}: Was angedockt ist, fliegt an einem Ort.`,
  where: (w, z) => [`${w.visible} sichtbar`, `${w.behind} hinter der Erde`, z.outside ? `${w.outside} außerhalb des Bildes` : '', z.lost ? `${w.lost} ohne Position` : ''].filter(Boolean).join(', '),
  together: 'Verbunden, am selben Ort', toList: 'Zurück zur Liste', members: (name, n) => `${name}: ${n}. Liste zeigen`,
  sorts: { name: 'Name', new: 'Neueste zuerst', old: 'Älteste zuerst', low: 'Niedrigste zuerst', high: 'Höchste zuerst', big: 'Größte zuerst', id: 'Nummer' },
  dims: { place: 'Ort', role: 'Art', incl: 'Bahnneigung', net: 'Netz', system: 'System', series: 'Serie', status: 'Zustand', family: 'Raketenfamilie', type: 'Modell', source: 'Woher es stammt', cause: 'Art der Quelle', fall: 'Stürzt es bald ab?', orbit: 'Höhe', owner: 'Land oder Eigentümer', year: 'Startjahr', decade: 'Startjahrzehnt', size: 'Größe im Radar' },
  about: {
    station: 'Die ISS und Tiangong mit allem, was angedockt ist. Eine Station und ihre Schiffe sind ein einziger Punkt: Klick ihn an oder nutze die Liste. Hier sind nur Teile mit eigener Katalognummer, die meisten ISS-Module haben keine.',
    starlink: 'Internetsatelliten von SpaceX. Sie fliegen in Schichten mit gleicher Neigung und Höhe.',
    constellation: 'Andere große Netze für Internet, Telefon und Nachrichten. Erkannt an den Namen im Katalog.',
    nav: 'GPS, Galileo, GLONASS, BeiDou und regionale Systeme, samt Reserve. Dazu Satelliten, die nur Korrekturen dafür senden.',
    earth: 'Wetter, Klima, Karten und Radarbilder. Listen von CelesTrak und weitere Satelliten derselben Serien. Manche Serien, etwa Yaogan, nutzt auch das Militär.',
    science: 'Teleskope, Erd- und Sonnenforschung und Spiegelkugeln für Lasermessungen. Listen von CelesTrak und die Teleskope von unserer eigenen Seite.',
    active: 'Als aktiv geführte Satelliten, die in keine andere Gruppe passen: Fernsehen, Kommunikation, Militär, Studenten- und Testsatelliten.',
    inactive: 'Satelliten, die nicht mehr arbeiten, und solche, deren Zustand der Katalog nicht kennt.',
    rocket: 'Oberstufen und Motoren, die nach dem Start im Orbit geblieben sind. SL-Nummern sind amerikanische Namen für sowjetische und russische Raketen.',
    debris: 'Teile von Satelliten und Raketen nach Explosionen, Kollisionen, Tests oder normaler Trennung. Der Name sagt, woher sie stammen, aber nicht warum.',
  },
  fallNote: 'Nur aus der Höhe geschätzt, keine Vorhersage.',
  missing: (a, b, c, what) => `${what === 'all' ? 'Was hier fehlt' : 'Im Katalog, aber nicht hier'}: ${a} weitere verfolgte Objekte ${what === 'all' ? 'um die Erde' : 'dieser Art'}. Ohne öffentliche Bahndaten, meist militärisch: ${b}. Mit Bahndaten, die nicht in unseren Datensätzen sind: ${c}.`,
  g: {
    place: { iss: 'Internationale Raumstation', css: 'Tiangong', free: 'Fliegen allein' },
    role: { module: 'Stationsmodule', crew: 'Bemannte Schiffe', cargo: 'Frachter', left: 'Abgetrennte Shenzhou-Module' },
    status: { '+': 'Arbeitet', P: 'Arbeitet teilweise', B: 'Reserve', S: 'Ersatz', X: 'Verlängerte Mission', '-': 'Arbeitet nicht', '?': 'Zustand unbekannt', unid: 'Nicht identifiziert' },
    cause: { rocket: 'Raketen', sat: 'Satelliten', reactor: 'Kernreaktoren: Kerne und Kühlmittel' },
    fall: { soon: 'Ganze Bahn unter 400 km: meist Monate', dips: 'Taucht unter 400 km: langsam', stays: 'Höher: Jahre bis Jahrhunderte' },
    orbit: { l1: 'Unter 450 km', l2: '450 bis 700 km', l3: '700 bis 1000 km', l4: '1000 bis 2000 km', mid: '2000 bis 34.000 km', geo: 'Um den geostationären Ring, 35.800 km', high: 'Höher als 38.000 km', ell: 'Lange, gestreckte Bahnen' },
    size: { l: 'Groß, über 1 m²', m: 'Mittel, 0,1 bis 1 m²', s: 'Klein, unter 0,1 m²', '?': 'Keine Angabe' },
    system: { gps: 'GPS (USA)', glonass: 'GLONASS (Russland)', galileo: 'Galileo (EU)', beidou: 'BeiDou (China)', qzss: 'QZSS (Japan)', navic: 'NavIC (Indien)', sbas: 'Korrektursignale (SBAS)' },
    family: { kick: 'Zusatzmotoren (AKM, PAM, IUS)', longmarch: 'Langer Marsch (China)', kosmos: 'Kosmos-3M', proton: 'Proton', rokot: 'Rokot', tsyklon: 'Zyklon', zenit: 'Zenit', fregat: 'Fregat, Stufe von Sojus und Zenit', r7: 'Wostok, Molnija, Sojus', dnepr: 'Dnepr', ariane: 'Ariane', vega: 'Vega', falcon: 'Falcon', electron: 'Electron', atlas: 'Atlas', titan: 'Titan', delta: 'Delta', thor: 'Thor', scout: 'Scout', pegasus: 'Pegasus, Taurus, Minotaur', japan: 'Japanische Raketen', india: 'Indische Raketen', china: 'Andere chinesische Raketen', other: 'Andere Raketen', none: 'Nicht von einer Rakete' },
    rest: 'Andere, je ein oder zwei', unknown: 'Unbekannt', many: 'Über die Pole',
  },
};
export const GROUP_TEXT: Record<Lang, GroupText> = { en, pl, de };

/** SL numbers used by the catalogue and the names the rockets have at home. */
const SL: Record<string, string> = { 'SL-3': 'Vostok', 'SL-4': 'Soyuz', 'SL-6': 'Molniya', 'SL-8': 'Kosmos-3M', 'SL-11': 'Tsyklon-2', 'SL-12': 'Proton-K', 'SL-14': 'Tsyklon-3', 'SL-16': 'Zenit-2', 'SL-18': 'Start-1', 'SL-19': 'Rokot', 'SL-23': 'Zenit-3', 'SL-24': 'Dnepr' };
const NETS: Record<string, string> = { ONEWEB: 'OneWeb', KUIPER: 'Kuiper (Amazon)', QIANFAN: 'Qianfan', HULIANWANG: 'Hulianwang (Guowang)', IRIDIUM: 'Iridium', GLOBALSTAR: 'Globalstar', ORBCOMM: 'ORBCOMM', GEESAT: 'Geesat', RASSVET: 'Rassvet', O3B: 'O3b' };

export function groupLabel(dim: Dim, key: string, lang: Lang): string {
  const g = GROUP_TEXT[lang].g;
  if (dim === 'owner') return key === '?' ? g.unknown : ownerName(key, lang) || key;
  if (dim === 'net') return NETS[key] ?? key;
  if (dim === 'incl') return `${key}°${Number(key) > 90 ? ` (${g.many.toLowerCase()})` : ''}`;
  if (dim === 'decade') return key === '?' ? g.unknown : `${key}–${Number(key) + 9}`;
  if (dim === 'year') return key === '?' ? g.unknown : key;
  if (dim === 'series') return key === '~' ? g.rest : key;
  if (dim === 'type' || dim === 'source') {
    const cloud = dim === 'source' && CLOUDS.find((x) => x.test === key);
    if (cloud) return ORBIT_TEXT[lang].clouds[cloud.key];
    const sl = /^SL-\d+/.exec(key)?.[0], m = /^(.*) (\d{4}-\d{3})$/.exec(key);
    const name = (m ? m[1] : key).replace(/^SL-\d+/, (x) => (sl && SL[sl] ? `${SL[sl]} (${x})` : x));
    return m ? `${name}, ${ORBIT_TEXT[lang].panel.launch.toLowerCase()} ${m[2]}` : name;
  }
  return (g[dim as 'place'] as Record<string, string>)[key] ?? key;
}

export function missingText(c: Catalog, lang: Lang, nf: Intl.NumberFormat, cat?: Cat): string {
  const m = c.missing ?? MISSING, one = cat === 'rocket' ? m.rocket : cat === 'debris' ? m.debris : null;
  const [a, b] = one ?? [m.pay[0] + m.rocket[0] + m.debris[0], m.pay[1] + m.rocket[1] + m.debris[1]];
  return GROUP_TEXT[lang].missing(nf.format(a + b), nf.format(a), nf.format(b), one ? 'one' : 'all');
}
/** "5 objects" with the right plural form. */
export const count = (n: number, words: Record<string, string>, lang: Lang, nf: Intl.NumberFormat) => `${nf.format(n)} ${words[new Intl.PluralRules(lang).select(n)] ?? words.other}`;
