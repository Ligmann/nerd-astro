// Texts for the spacecraft around the Moon and for the other moons, in English, Polish and German.
import type { Lang } from '../site';

const en = {
  pick: 'Choose a moon', moon: 'Moon', ours: 'our Moon',
  craft: {
    tool: 'Spacecraft in orbit', title: 'Spacecraft around the Moon now', none: 'For this moment we have no orbit data (we have {a} to {b}).', alt: 'Height above the mean surface', pos: 'Below it', speed: 'One revolution', orbit: 'Orbit (this moment)',
    peri: 'lowest {lo} km, highest {hi} km', who: 'Operator', up: 'Launched', arrived: 'In lunar orbit since', state: 'State at the end of 2026', data: 'Orbit data',
    dataNote: 'JPL Horizons trajectory “{s}”, rows every {n} minutes, two-body motion between rows (error at most about {e} km, checked against the rows). Downloaded {d}.', untracked: 'Also in lunar orbit, not drawn', min: '{n} min', h: '{n} h',
    list: 'Tap a spacecraft or its name on the globe.', far: 'Zoom out to see the high orbits of ARTEMIS.', show: 'Show',
  },
  body: {
    facts: 'Key numbers', radius: 'Mean radius', shape: 'Shape (semi-axes)', gm: 'GM', density: 'Mean density', a: 'Mean distance from {p}', p: 'Orbital period', e: 'Eccentricity', i: 'Inclination', found: 'Discovered', days: '{n} days', h: '{n} h',
    names: 'Named features', nameCount: '{n} names approved by the IAU', map: 'Map', mapLic: 'public domain (NASA mission data, mosaic by USGS Astrogeology), {c}', light: 'Light comes from beside you, not from the real Sun.', tap: 'Tap a feature or its name to read about it.',
    origin: 'Name origin', type: 'Type', size: 'Diameter', pos: 'Position', posNote: 'planetocentric, east; the gazetteer also gives {w}° W', named: 'Name approved', gaz: 'Entry in the IAU gazetteer', back: 'Back to {b}', loading: 'Loading the map…', err: 'The map did not download. Check the connection.',
    src: 'Sources: JPL Solar System Dynamics (numbers, discovery), IAU/USGS Gazetteer of Planetary Nomenclature (names), USGS Astrogeology (map), IAU WGCCRE 2015 (shapes of Phobos and Deimos).', reset: 'Whole globe', point: 'Point on the surface',
  },
};
export type MoreText = typeof en;
const pl: MoreText = {
  pick: 'Wybierz księżyc', moon: 'Księżyc', ours: 'nasz Księżyc',
  craft: {
    tool: 'Sondy na orbicie', title: 'Sondy krążące teraz wokół Księżyca', none: 'Dla tej chwili nie mamy danych o orbitach (mamy od {a} do {b}).', alt: 'Wysokość nad średnią powierzchnią', pos: 'Pod sondą', speed: 'Jedno okrążenie', orbit: 'Orbita (w tej chwili)',
    peri: 'najniżej {lo} km, najwyżej {hi} km', who: 'Operator', up: 'Start', arrived: 'Na orbicie Księżyca od', state: 'Stan pod koniec 2026', data: 'Dane orbity',
    dataNote: 'Trajektoria JPL Horizons „{s}”, wiersz co {n} minut, między wierszami ruch dwóch ciał (błąd najwyżej ok. {e} km, sprawdzony na wierszach). Pobrano {d}.', untracked: 'Też na orbicie, bez rysunku', min: '{n} min', h: '{n} h',
    list: 'Dotknij sondy albo jej nazwy na globusie.', far: 'Oddal widok, aby zobaczyć wysokie orbity sond ARTEMIS.', show: 'Pokaż',
  },
  body: {
    facts: 'Najważniejsze liczby', radius: 'Średni promień', shape: 'Kształt (półosie)', gm: 'GM', density: 'Średnia gęstość', a: 'Średnia odległość od planety {p}', p: 'Okres obiegu', e: 'Mimośród', i: 'Nachylenie orbity', found: 'Odkrycie', days: '{n} dni', h: '{n} godz.',
    names: 'Nazwane formacje', nameCount: '{n} nazw zatwierdzonych przez IAU', map: 'Mapa', mapLic: 'domena publiczna (dane misji NASA, mozaika USGS Astrogeology), {c}', light: 'Światło pada z boku, nie z prawdziwego Słońca.', tap: 'Dotknij formacji albo jej nazwy, aby o niej przeczytać.',
    origin: 'Pochodzenie nazwy', type: 'Rodzaj', size: 'Średnica', pos: 'Położenie', posNote: 'planetocentryczne, długość wschodnia; gazeter podaje też {w}° W', named: 'Nazwa zatwierdzona', gaz: 'Wpis w gazeterze IAU', back: 'Wróć: {b}', loading: 'Wczytuję mapę…', err: 'Nie udało się pobrać mapy. Sprawdź połączenie.',
    src: 'Źródła: JPL Solar System Dynamics (liczby, odkrycie), IAU/USGS Gazetteer of Planetary Nomenclature (nazwy), USGS Astrogeology (mapa), IAU WGCCRE 2015 (kształt Fobosa i Deimosa).', reset: 'Cały globus', point: 'Punkt na powierzchni',
  },
};
const de: MoreText = {
  pick: 'Mond wählen', moon: 'Mond', ours: 'unser Mond',
  craft: {
    tool: 'Sonden im Orbit', title: 'Sonden, die jetzt den Mond umkreisen', none: 'Für diesen Zeitpunkt haben wir keine Bahndaten (wir haben {a} bis {b}).', alt: 'Höhe über der mittleren Oberfläche', pos: 'Darunter', speed: 'Ein Umlauf', orbit: 'Bahn (dieser Moment)',
    peri: 'tiefster Punkt {lo} km, höchster {hi} km', who: 'Betreiber', up: 'Start', arrived: 'Im Mondorbit seit', state: 'Stand Ende 2026', data: 'Bahndaten',
    dataNote: 'JPL-Horizons-Bahn „{s}“, alle {n} Minuten ein Wert, dazwischen Zweikörperbewegung (Fehler höchstens etwa {e} km, an den Werten geprüft). Abgerufen am {d}.', untracked: 'Ebenfalls im Mondorbit, nicht gezeichnet', min: '{n} min', h: '{n} h',
    list: 'Tippe auf eine Sonde oder ihren Namen auf dem Globus.', far: 'Zoome heraus, um die hohen Bahnen von ARTEMIS zu sehen.', show: 'Zeigen',
  },
  body: {
    facts: 'Wichtige Zahlen', radius: 'Mittlerer Radius', shape: 'Form (Halbachsen)', gm: 'GM', density: 'Mittlere Dichte', a: 'Mittlerer Abstand von {p}', p: 'Umlaufzeit', e: 'Exzentrizität', i: 'Bahnneigung', found: 'Entdeckt', days: '{n} Tage', h: '{n} h',
    names: 'Benannte Formationen', nameCount: '{n} von der IAU anerkannte Namen', map: 'Karte', mapLic: 'gemeinfrei (Daten von NASA-Missionen, Mosaik von USGS Astrogeology), {c}', light: 'Das Licht kommt von der Seite, nicht von der echten Sonne.', tap: 'Tippe auf eine Formation oder ihren Namen, um mehr zu lesen.',
    origin: 'Herkunft des Namens', type: 'Art', size: 'Durchmesser', pos: 'Position', posNote: 'planetozentrisch, Ost; das Gazetteer nennt auch {w}° W', named: 'Name anerkannt', gaz: 'Eintrag im IAU-Gazetteer', back: 'Zurück: {b}', loading: 'Karte wird geladen…', err: 'Die Karte wurde nicht geladen. Prüfe die Verbindung.',
    src: 'Quellen: JPL Solar System Dynamics (Zahlen, Entdeckung), IAU/USGS Gazetteer of Planetary Nomenclature (Namen), USGS Astrogeology (Karte), IAU WGCCRE 2015 (Form von Phobos und Deimos).', reset: 'Ganzer Globus', point: 'Punkt auf der Oberfläche',
  },
};
export const MORE: Record<Lang, MoreText> = { en, pl, de };
