// All texts of the live orbit page, in English, Polish and German.
import type { Lang } from '../site';
import type { Cat } from './catalog';

const en = {
  meta: { title: 'Live Earth orbit', description: 'Satellites, space stations and tracked debris around the Earth, moving live in 3D. Search for any object, follow its orbit and see when it passes over you.' },
  kicker: 'Live, computed in your browser', title: 'Everything in orbit, right now',
  lead: 'Every dot is a real tracked object: space stations, Starlink, telescopes, dead satellites and debris. Find one, follow it and see when it crosses your sky.',
  facts: { objects: 'Objects shown', age: 'Data from', source: 'Source' },
  loading: 'Loading orbits…', earth: 'Interactive globe. Arrow keys rotate it, plus and minus zoom.',
  search: { label: 'Find an object', ph: 'Name or number, e.g. ISS', clear: 'Clear', none: 'Nothing found. Check the number, or try a shorter name.', near: 'Not in the current data (it may have re-entered). Closest numbers:', corrected: 'Showing results for', more: (n: string) => `${n} more. Type more to narrow it down.`, quick: 'Popular' },
  quick: { iss: 'ISS', hubble: 'Hubble', tiangong: 'Tiangong', gps: 'GPS', chandra: 'Chandra' },
  legend: { title: 'What is shown', all: 'All', none: 'None', clouds: 'Debris clouds', cloudsHint: 'Pieces of one event. Click to see only them and their list.', shadow: 'Dimmed dots are in the Earth’s shadow.', hide: 'Hide the list', show: 'Show the list' },
  cats: { station: 'Stations and crew ships', starlink: 'Starlink', constellation: 'Other constellations', nav: 'Navigation', earth: 'Weather and Earth', science: 'Science and telescopes', active: 'Other active satellites', inactive: 'Inactive satellites', rocket: 'Rocket bodies', debris: 'Debris' } as Record<Cat, string>,
  one: { station: 'Station or ship', starlink: 'Starlink', constellation: 'Constellation satellite', nav: 'Navigation satellite', earth: 'Weather or Earth satellite', science: 'Science satellite', active: 'Active satellite', inactive: 'Inactive satellite', rocket: 'Rocket body', debris: 'Debris' } as Record<Cat, string>,
  clouds: { fengyun: 'Fengyun-1C, missile test 2007', cosmos2251: 'Cosmos 2251, collision 2009', iridium33: 'Iridium 33, collision 2009', cosmos1408: 'Cosmos 1408, missile test 2021' },
  panel: { lat: 'Latitude', lon: 'Longitude', alt: 'Altitude', speed: 'Speed', period: 'Period', inc: 'Inclination', perigee: 'Lowest point', apogee: 'Highest point', owner: 'Owner', launch: 'Launched', norad: 'NORAD number', intl: 'Designator', rcs: 'Radar size', epoch: 'Age of elements', sun: 'In sunlight', shadow: 'In shadow', follow: 'Follow', share: 'Copy link', copied: 'Link copied', close: 'Close', track: 'Ground track', past: 'past', future: 'ahead', min: 'min', over: 'Over', lost: 'This orbit can no longer be computed for the chosen time. The object may have re-entered.', old: 'These elements are old, so the position may be well off.', passes: 'When can I see it?', empty: 'Pick a dot on the globe or search for an object.' },
  tools: { in: 'Zoom in', out: 'Zoom out', all: 'Show the whole Earth', full: 'Full screen', light: 'Light graphics mode', names: 'Show names' },
  time: { label: 'Time control', live: 'Live', now: 'Back to now', play: 'Play', pause: 'Pause', forward: 'Faster forward', back: 'Faster backward', scrub: 'Time shift', paused: 'Paused', utc: 'UTC', h: 'h' },
  err: { webgl: 'The 3D view needs WebGL, and this browser does not provide it. Search, object data and passes still work.', lost: 'The graphics card dropped the 3D view. Waiting for it to come back.', data: 'The orbits could not be loaded. Check your connection and try again.', retry: 'Try again', snapshot: 'Live data is not available right now. You are seeing the saved copy from', stale: 'The orbital elements have not been refreshed since' },
  passes: {
    title: 'Next passes over you', lead: 'Set your location and see when the selected object crosses your sky. The location stays in this page and is not sent or stored.',
    use: 'Use my location', busy: 'Locating…', or: 'or type coordinates', lat: 'Latitude', lon: 'Longitude', show: 'Show passes', change: 'Change location', object: 'Object',
    denied: 'Location access is blocked. Allow it in the browser or type the coordinates.', failed: 'Your position could not be found. Type the coordinates.', bad: 'Enter a latitude from −90 to 90 and a longitude from −180 to 180.',
    start: 'Rises', top: 'Highest', end: 'Sets', how: 'Visibility', dur: 'Duration', minutes: 'min',
    vis: { yes: 'Visible', part: 'Partly visible', shadow: 'In the Earth’s shadow', day: 'Daylight' },
    always: 'This object stays above your horizon for the next five days. Right now:', never: 'This object does not rise above your horizon in the next five days.', none: 'No pass higher than 10° in the next five days.', error: 'The passes of this object cannot be computed.', none0: 'Select an object on the globe first.',
    note: 'Passes higher than 10° in the next five days, in your device’s time zone. Visible means: the object is in sunlight and your sky is dark. How bright it gets depends on the object, and small satellites and debris are too faint for the naked eye. A manoeuvre or the age of the elements can shift the times.',
    dirs: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
  },
  about: {
    items: [
      ['Only tracked objects', 'The catalogue holds objects that radars and telescopes can follow: about 10 cm and larger in low orbits. Millions of smaller fragments are not here. Nearly 1,000 tracked objects, mostly military ones, have no public orbit. About 3,460 more are in the catalogue, but not in the data sets we download, for example the old satellite Vanguard 1.'],
      ['Dots are not to scale', 'Each dot is far larger than the real object. Distances and heights are to scale, which is why most of the traffic hugs the Earth.'],
      ['How exact it is', 'Positions come from public orbital elements and the SGP4 model. Fresh elements are usually good to a few kilometres, older ones to tens of kilometres or worse.'],
    ] as [string, string][],
    credits: 'Data and images',
    c: { elements: 'Orbital elements and satellite catalogue', earth: 'Earth by day (Blue Marble) and by night (Black Marble)', gibs: 'We acknowledge the use of imagery provided by services from NASA’s Global Imagery Browse Services (GIBS), part of NASA’s Earth Science Data and Information System (ESDIS).', stars: 'Star positions: Bright Star Catalogue, 5th edition (Hoffleit, Warren)' },
  },
  ago: { min: (n: string) => `${n} min ago`, h: (n: string) => `${n} h ago`, d: (n: string) => `${n} days ago`, ahead: 'newer than now', d1: '1 day ago' },
};
export type OrbitText = typeof en;

const pl: OrbitText = {
  meta: { title: 'Orbita Ziemi na żywo', description: 'Satelity, stacje kosmiczne i śledzone śmieci wokół Ziemi, w ruchu na żywo i w 3D. Wyszukaj dowolny obiekt, zobacz jego orbitę i sprawdź, kiedy przeleci nad Tobą.' },
  kicker: 'Na żywo, liczone w Twojej przeglądarce', title: 'Wszystko na orbicie, w\u00a0tej chwili',
  lead: 'Każda kropka to prawdziwy, śledzony obiekt: stacje kosmiczne, Starlinki, teleskopy, martwe satelity i śmieci. Znajdź jeden z nich, leć za nim i sprawdź, kiedy pojawi się na Twoim niebie.',
  facts: { objects: 'Pokazane obiekty', age: 'Dane z', source: 'Źródło' },
  loading: 'Wczytuję orbity…', earth: 'Interaktywny globus. Strzałki go obracają, plus i minus przybliżają i oddalają.',
  search: { label: 'Znajdź obiekt', ph: 'Nazwa lub numer, np. ISS', clear: 'Wyczyść', none: 'Nic nie znaleziono. Sprawdź numer albo wpisz krótszą nazwę.', near: 'Nie ma go w aktualnych danych (mógł już spłonąć w atmosferze). Najbliższe numery:', corrected: 'Wyniki dla', more: (n) => `Jeszcze ${n}. Wpisz więcej, żeby zawęzić.`, quick: 'Popularne' },
  quick: { iss: 'ISS', hubble: 'Hubble', tiangong: 'Tiangong', gps: 'GPS', chandra: 'Chandra' },
  legend: { title: 'Co widać', all: 'Wszystko', none: 'Nic', clouds: 'Chmury śmieci', cloudsHint: 'Odłamki z jednego zdarzenia. Kliknij, żeby zobaczyć tylko je i ich listę.', shadow: 'Przygaszone kropki są w cieniu Ziemi.', hide: 'Ukryj listę', show: 'Pokaż listę' },
  cats: { station: 'Stacje i statki', starlink: 'Starlink', constellation: 'Inne konstelacje', nav: 'Nawigacja', earth: 'Pogoda i Ziemia', science: 'Nauka i teleskopy', active: 'Inne aktywne satelity', inactive: 'Nieaktywne satelity', rocket: 'Człony rakiet', debris: 'Śmieci kosmiczne' },
  one: { station: 'Stacja lub statek', starlink: 'Starlink', constellation: 'Satelita z konstelacji', nav: 'Satelita nawigacyjny', earth: 'Satelita pogodowy lub obserwacyjny', science: 'Satelita naukowy', active: 'Aktywny satelita', inactive: 'Nieaktywny satelita', rocket: 'Człon rakiety', debris: 'Śmieć kosmiczny' },
  clouds: { fengyun: 'Fengyun-1C, test rakietowy 2007', cosmos2251: 'Kosmos 2251, zderzenie 2009', iridium33: 'Iridium 33, zderzenie 2009', cosmos1408: 'Kosmos 1408, test rakietowy 2021' },
  panel: { lat: 'Szerokość', lon: 'Długość', alt: 'Wysokość', speed: 'Prędkość', period: 'Okres obiegu', inc: 'Nachylenie', perigee: 'Najniżej', apogee: 'Najwyżej', owner: 'Właściciel', launch: 'Start', norad: 'Numer NORAD', intl: 'Oznaczenie', rcs: 'Rozmiar radarowy', epoch: 'Wiek elementów', sun: 'W słońcu', shadow: 'W cieniu', follow: 'Śledź', share: 'Kopiuj link', copied: 'Link skopiowany', close: 'Zamknij', track: 'Ślad na Ziemi', past: 'za nim', future: 'przed nim', min: 'min', over: 'Nad', lost: 'Dla wybranego czasu nie da się już policzyć tej orbity. Obiekt mógł spłonąć w atmosferze.', old: 'Te elementy są stare, więc pozycja może być mocno niedokładna.', passes: 'Kiedy go zobaczę?', empty: 'Wybierz kropkę na globusie albo wyszukaj obiekt.' },
  tools: { in: 'Przybliż', out: 'Oddal', all: 'Pokaż całą Ziemię', full: 'Pełny ekran', light: 'Lekki tryb grafiki', names: 'Pokaż nazwy' },
  time: { label: 'Sterowanie czasem', live: 'Na żywo', now: 'Wróć do teraz', play: 'Odtwarzaj', pause: 'Pauza', forward: 'Szybciej do przodu', back: 'Szybciej do tyłu', scrub: 'Przesunięcie czasu', paused: 'Pauza', utc: 'UTC', h: 'h' },
  err: { webgl: 'Widok 3D wymaga WebGL, a ta przeglądarka go nie udostępnia. Wyszukiwarka, dane obiektów i przeloty działają dalej.', lost: 'Karta graficzna przerwała widok 3D. Czekam, aż wróci.', data: 'Nie udało się wczytać orbit. Sprawdź połączenie i spróbuj ponownie.', retry: 'Spróbuj ponownie', snapshot: 'Aktualne dane są teraz niedostępne. Widzisz zapisaną kopię z', stale: 'Elementy orbit nie były odświeżane od' },
  passes: {
    title: 'Najbliższe przeloty nad Tobą', lead: 'Podaj lokalizację i zobacz, kiedy wybrany obiekt przeleci po Twoim niebie. Lokalizacja zostaje na tej stronie, nigdzie jej nie wysyłamy ani nie zapisujemy.',
    use: 'Użyj mojej lokalizacji', busy: 'Ustalam pozycję…', or: 'albo wpisz współrzędne', lat: 'Szerokość', lon: 'Długość', show: 'Pokaż przeloty', change: 'Zmień lokalizację', object: 'Obiekt',
    denied: 'Dostęp do lokalizacji jest zablokowany. Zezwól na niego w przeglądarce albo wpisz współrzędne.', failed: 'Nie udało się ustalić pozycji. Wpisz współrzędne.', bad: 'Wpisz szerokość od −90 do 90 i długość od −180 do 180.',
    start: 'Wschodzi', top: 'Najwyżej', end: 'Zachodzi', how: 'Widoczność', dur: 'Czas', minutes: 'min',
    vis: { yes: 'Widoczny', part: 'Częściowo widoczny', shadow: 'W cieniu Ziemi', day: 'Za jasno' },
    always: 'Ten obiekt przez najbliższe pięć dni nie schodzi pod Twój horyzont. W tej chwili:', never: 'Ten obiekt nie wzejdzie nad Twój horyzont przez najbliższe pięć dni.', none: 'Przez najbliższe pięć dni nie ma przelotu wyższego niż 10°.', error: 'Nie da się policzyć przelotów tego obiektu.', none0: 'Najpierw wybierz obiekt na globusie.',
    note: 'Przeloty wyższe niż 10° w ciągu pięciu dni, w strefie czasowej Twojego urządzenia. „Widoczny” znaczy: obiekt jest w słońcu, a Twoje niebo jest ciemne. Jasność zależy od obiektu, a małych satelitów i śmieci nie widać gołym okiem. Manewr albo stare elementy mogą przesunąć podane godziny.',
    dirs: ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
  },
  about: {
    items: [
      ['Tylko śledzone obiekty', 'W katalogu jest to, co da się śledzić radarem lub teleskopem: na niskich orbitach obiekty od około 10 cm. Milionów mniejszych odłamków tu nie ma. Prawie 1000 śledzonych obiektów, głównie wojskowych, nie ma publicznej orbity. Około 3460 kolejnych jest w katalogu, ale nie w zestawach danych, które pobieramy, na przykład stary satelita Vanguard 1.'],
      ['Kropki nie są w skali', 'Każda kropka jest o wiele większa niż prawdziwy obiekt. Odległości i wysokości są w skali, dlatego większość ruchu widać tuż nad Ziemią.'],
      ['Jaka jest dokładność', 'Pozycje liczy model SGP4 z publicznych elementów orbit. Świeże elementy dają zwykle błąd kilku kilometrów, starsze nawet kilkudziesięciu i więcej.'],
    ],
    credits: 'Dane i zdjęcia',
    c: { elements: 'Elementy orbit i katalog satelitów', earth: 'Ziemia w dzień (Blue Marble) i w nocy (Black Marble)', gibs: en.about.c.gibs, stars: 'Pozycje gwiazd: Bright Star Catalogue, wyd. 5 (Hoffleit, Warren)' },
  },
  ago: { min: (n) => `${n} min temu`, h: (n) => `${n} h temu`, d: (n) => `${n} dni temu`, ahead: 'nowsze niż teraz', d1: '1 dzień temu' },
};

const de: OrbitText = {
  meta: { title: 'Erdorbit live', description: 'Satelliten, Raumstationen und verfolgter Weltraumschrott rund um die Erde, live in 3D. Suche ein Objekt, folge seiner Bahn und sieh, wann es über dich hinwegfliegt.' },
  kicker: 'Live, in deinem Browser berechnet', title: 'Alles im Orbit, genau jetzt',
  lead: 'Jeder Punkt ist ein echtes, verfolgtes Objekt: Raumstationen, Starlink, Teleskope, tote Satelliten und Schrott. Such dir eins aus, folge ihm und sieh, wann es über deinen Himmel zieht.',
  facts: { objects: 'Gezeigte Objekte', age: 'Daten von', source: 'Quelle' },
  loading: 'Bahnen werden geladen…', earth: 'Interaktiver Globus. Pfeiltasten drehen ihn, Plus und Minus zoomen.',
  search: { label: 'Objekt finden', ph: 'Name oder Nummer, z. B. ISS', clear: 'Löschen', none: 'Nichts gefunden. Prüfe die Nummer oder gib einen kürzeren Namen ein.', near: 'Nicht in den aktuellen Daten (vielleicht schon verglüht). Nächste Nummern:', corrected: 'Ergebnisse für', more: (n) => `${n} weitere. Tippe mehr, um einzugrenzen.`, quick: 'Beliebt' },
  quick: { iss: 'ISS', hubble: 'Hubble', tiangong: 'Tiangong', gps: 'GPS', chandra: 'Chandra' },
  legend: { title: 'Was du siehst', all: 'Alle', none: 'Keine', clouds: 'Trümmerwolken', cloudsHint: 'Teile eines einzigen Ereignisses. Klick zeigt nur sie und ihre Liste.', shadow: 'Gedimmte Punkte sind im Erdschatten.', hide: 'Liste ausblenden', show: 'Liste zeigen' },
  cats: { station: 'Stationen und Raumschiffe', starlink: 'Starlink', constellation: 'Andere Konstellationen', nav: 'Navigation', earth: 'Wetter und Erde', science: 'Forschung und Teleskope', active: 'Andere aktive Satelliten', inactive: 'Inaktive Satelliten', rocket: 'Raketenstufen', debris: 'Trümmer' },
  one: { station: 'Station oder Raumschiff', starlink: 'Starlink', constellation: 'Konstellationssatellit', nav: 'Navigationssatellit', earth: 'Wetter- oder Erdsatellit', science: 'Forschungssatellit', active: 'Aktiver Satellit', inactive: 'Inaktiver Satellit', rocket: 'Raketenstufe', debris: 'Trümmerteil' },
  clouds: { fengyun: 'Fengyun-1C, Raketentest 2007', cosmos2251: 'Kosmos 2251, Kollision 2009', iridium33: 'Iridium 33, Kollision 2009', cosmos1408: 'Kosmos 1408, Raketentest 2021' },
  panel: { lat: 'Breite', lon: 'Länge', alt: 'Höhe', speed: 'Tempo', period: 'Umlaufzeit', inc: 'Bahnneigung', perigee: 'Tiefster Punkt', apogee: 'Höchster Punkt', owner: 'Eigentümer', launch: 'Gestartet', norad: 'NORAD-Nummer', intl: 'Bezeichnung', rcs: 'Radargröße', epoch: 'Alter der Bahndaten', sun: 'In der Sonne', shadow: 'Im Schatten', follow: 'Folgen', share: 'Link kopieren', copied: 'Link kopiert', close: 'Schließen', track: 'Bodenspur', past: 'zurück', future: 'voraus', min: 'min', over: 'Über', lost: 'Für diese Zeit lässt sich die Bahn nicht mehr berechnen. Das Objekt ist vielleicht verglüht.', old: 'Diese Bahndaten sind alt, die Position kann deutlich abweichen.', passes: 'Wann sehe ich es?', empty: 'Wähle einen Punkt auf dem Globus oder suche ein Objekt.' },
  tools: { in: 'Hineinzoomen', out: 'Herauszoomen', all: 'Ganze Erde zeigen', full: 'Vollbild', light: 'Leichter Grafikmodus', names: 'Namen zeigen' },
  time: { label: 'Zeitsteuerung', live: 'Live', now: 'Zurück zu jetzt', play: 'Abspielen', pause: 'Pause', forward: 'Schneller vorwärts', back: 'Schneller rückwärts', scrub: 'Zeitverschiebung', paused: 'Pause', utc: 'UTC', h: 'h' },
  err: { webgl: 'Die 3D-Ansicht braucht WebGL, und dieser Browser bietet es nicht an. Suche, Objektdaten und Überflüge funktionieren weiter.', lost: 'Die Grafikkarte hat die 3D-Ansicht unterbrochen. Warte, bis sie zurückkommt.', data: 'Die Bahnen konnten nicht geladen werden. Prüfe deine Verbindung und versuch es noch mal.', retry: 'Noch mal versuchen', snapshot: 'Aktuelle Daten sind gerade nicht verfügbar. Du siehst die gespeicherte Kopie vom', stale: 'Die Bahndaten wurden nicht aktualisiert seit' },
  passes: {
    title: 'Nächste Überflüge bei dir', lead: 'Gib deinen Standort an und sieh, wann das gewählte Objekt über deinen Himmel zieht. Der Standort bleibt auf dieser Seite, er wird weder gesendet noch gespeichert.',
    use: 'Meinen Standort verwenden', busy: 'Suche Standort…', or: 'oder Koordinaten eingeben', lat: 'Breite', lon: 'Länge', show: 'Überflüge zeigen', change: 'Standort ändern', object: 'Objekt',
    denied: 'Der Standortzugriff ist blockiert. Erlaube ihn im Browser oder gib die Koordinaten ein.', failed: 'Dein Standort wurde nicht gefunden. Gib die Koordinaten ein.', bad: 'Gib eine Breite von −90 bis 90 und eine Länge von −180 bis 180 ein.',
    start: 'Aufgang', top: 'Höchster Punkt', end: 'Untergang', how: 'Sichtbarkeit', dur: 'Dauer', minutes: 'min',
    vis: { yes: 'Sichtbar', part: 'Teilweise sichtbar', shadow: 'Im Erdschatten', day: 'Zu hell' },
    always: 'Dieses Objekt bleibt in den nächsten fünf Tagen über deinem Horizont. Gerade jetzt:', never: 'Dieses Objekt geht in den nächsten fünf Tagen nicht über deinem Horizont auf.', none: 'In den nächsten fünf Tagen gibt es keinen Überflug höher als 10°.', error: 'Die Überflüge dieses Objekts lassen sich nicht berechnen.', none0: 'Wähle zuerst ein Objekt auf dem Globus.',
    note: 'Überflüge höher als 10° in den nächsten fünf Tagen, in der Zeitzone deines Geräts. Sichtbar heißt: Das Objekt ist in der Sonne und dein Himmel ist dunkel. Wie hell es wird, hängt vom Objekt ab. Kleine Satelliten und Trümmer sieht man nicht mit bloßem Auge. Ein Manöver oder alte Bahndaten können die Zeiten verschieben.',
    dirs: ['N', 'NNO', 'NO', 'ONO', 'O', 'OSO', 'SO', 'SSO', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
  },
  about: {
    items: [
      ['Nur verfolgte Objekte', 'Der Katalog enthält, was Radar und Teleskope verfolgen können: in niedrigen Bahnen ab etwa 10 cm. Millionen kleinerer Splitter fehlen hier. Fast 1000 verfolgte Objekte, meist militärische, haben keine öffentlichen Bahndaten. Etwa 3460 weitere stehen im Katalog, aber nicht in den Datensätzen, die wir laden, zum Beispiel der alte Satellit Vanguard 1.'],
      ['Punkte sind nicht maßstäblich', 'Jeder Punkt ist viel größer als das echte Objekt. Abstände und Höhen stimmen, deshalb drängt sich der meiste Verkehr dicht über der Erde.'],
      ['Wie genau es ist', 'Die Positionen rechnet das SGP4-Modell aus öffentlichen Bahnelementen. Frische Daten sind meist auf wenige Kilometer genau, ältere nur auf einige zehn Kilometer oder schlechter.'],
    ],
    credits: 'Daten und Bilder',
    c: { elements: 'Bahnelemente und Satellitenkatalog', earth: 'Erde bei Tag (Blue Marble) und bei Nacht (Black Marble)', gibs: en.about.c.gibs, stars: 'Sternpositionen: Bright Star Catalogue, 5. Auflage (Hoffleit, Warren)' },
  },
  ago: { min: (n) => `vor ${n} min`, h: (n) => `vor ${n} h`, d: (n) => `vor ${n} Tagen`, ahead: 'neuer als jetzt', d1: 'vor 1 Tag' },
};

export const ORBIT_TEXT: Record<Lang, OrbitText> = { en, pl, de };
