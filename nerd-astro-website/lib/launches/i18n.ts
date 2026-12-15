import type { Lang } from '../site';
import type { Status } from './data.mjs';

// Interface texts of the rocket launches section. Mission descriptions stay in English, as the source gives them.
const en = {
  nav: { next: 'Upcoming', archive: 'Archive', agencies: 'Agencies and rockets', trajectories: 'Solar System' },
  meta: {
    next: ['Rocket launches', 'Next rocket launches with a countdown, live streams and what each rocket carries. Times in your time zone.'],
    archive: ['Launch archive', 'Every rocket launch since Sputnik in 1957 with search, payloads, results and recordings.'],
    agencies: ['Agencies and rockets', 'Space agencies and companies that launch rockets, their vehicles and launch counts since 1957.'],
  },
  head: {
    next: { title: 'Rocket launches', lead: 'What flies next, what it carries and where to watch it. All times are in your time zone.' },
    archive: { title: 'Launch archive', lead: 'Every launch since Sputnik in October 1957. Search by mission, payload, rocket, company, topic or date.' },
    agencies: { title: 'Who launches rockets', lead: 'Agencies and companies that have launched since 1957 or have a launch on the schedule, with all their rockets.' },
  },
  hero: {
    next: 'Next launch', now: 'Launching now', live: 'Live', passed: 'Planned time has passed, waiting for the result', noClock: 'The exact time is not set yet.',
    d: 'days', h: 'hours', m: 'minutes', s: 'seconds', scale: 'Simplified drawing, side boosters may be missing. Height and width to scale, person 1.8 m.',
    none: 'No launch is scheduled in the saved data.', details: 'Details',
  },
  upcoming: { eye: 'Schedule', title: 'Upcoming launches', more: 'Show more launches', text: 'Dates move often. A launch without a time has no confirmed hour yet.' },
  recent: { eye: 'Just flown', title: 'Latest launches', all: 'Open the archive' },
  heat: { eye: 'Since 1957', title: 'Every launch, year by year', text: 'One row is one decade, one square one year with its number of launches. Pick a year or a decade to open it.', weeks: 'The last years, week by week', weeksText: 'One square is one week.', less: 'Fewer', more: 'More', week: 'Week', failures: 'failed' },
  f: {
    time: 'Time', yourTime: 'your time', window: 'Window', rocket: 'Rocket', agency: 'Launched by', pad: 'Launch site', orbit: 'Target orbit', type: 'Mission type', payload: 'Payload', craft: 'Spacecraft', crew: 'Crew', program: 'Programme',
    result: 'Result', maker: 'Manufacturer', height: 'Height', reason: 'What went wrong', links: 'More about the mission', status: 'Status', booster: 'Booster', reused: 'Flown before',
  },
  about: 'About the mission', original: '', noDesc: 'The source has no description of this mission.', loading: 'Loading…',
  watch: { live: 'Watch live', stream: 'Open the stream', replay: 'Watch the recording', summary: 'Watch the summary', none: 'We know of no recording and have found no reliable archive film.', noneYet: 'No stream has been announced yet.',
    privacy: (x: string) => `The player connects to ${x} only after you press play.`, yt: 'Open on YouTube', ia: 'Open on Internet Archive', ext: 'Open the video page', official: 'Official broadcast', other: 'Independent broadcast', recap: 'Summary', other_videos: 'Recordings and films', has: 'Recording',
    film: 'Archive film', filmPlay: 'Watch the archive film', filmFail: 'The list of archive films could not be loaded.', licence: 'Rights',
    films: { launch: 'launch footage', mission: 'film about the mission', newsreel: 'newsreel', documentary: 'documentary', press: 'press material', memorial: 'memorial service' } },
  share: 'Copy link', copied: 'Link copied', close: 'Close', notFound: 'This launch is not in the archive.',
  src: {
    live: 'Live data', updated: 'updated', saved: 'The launch service is not answering. Showing data saved on', limited: 'The hourly limit of the launch service is used up. Showing data saved on', loading: 'Checking for changes…',
    credit: 'Launch data:', credit2: 'Descriptions, dates and video links come from this source and may contain errors.', gap: 'Not covered yet: launches between', until: (d: string) => `These counts cover launches up to ${d}.`,
  },
  search: {
    label: 'Search launches', ph: 'Apollo 11, Hubble, July 1969…', clear: 'Clear', try: 'Try', chips: ['Apollo 11', 'Sputnik', 'telescope', 'Voyager', 'James Webb', '16 July 1969'],
    year: 'Year', agency: 'Agency or company', type: 'Mission type', outcome: 'Result', rocket: 'Rocket', any: 'All', video: 'With video', when: 'Period', past: 'Flown', soon: 'Scheduled', all: 'All',
    sort: 'Sort', newest: 'Newest first', oldest: 'Oldest first', best: 'Best match', reset: 'Clear filters', more: 'Show more', loose: 'No launch matches every word. These are the closest ones.', none: 'Nothing found', noneText: 'Try fewer words or clear a filter.',
    soonHits: 'Also on the schedule:', failed: 'The archive did not load. Check your connection and try again.', partial: 'Descriptions did not load, so only names are searched.', reading: 'Searching the descriptions as well…', retry: 'Try again', filters: 'Filters', showing: 'Showing', of: 'of',
  },
  ag: {
    lineup: 'Rockets side by side', lineupText: 'The most flown version of each rocket family since 1957, drawn to one scale. Simplified, side boosters may be missing. Pick one to see its launches.', eye: 'To scale', eye2: 'Directory', list: 'Agencies and companies', ok: 'successful', planned: 'scheduled', vehicles: 'Rockets', moreRockets: 'More rockets', founded: 'founded', all: 'All launches', site: 'Website',
    noFlights: 'No launch yet', now: 'Flying now', nowText: 'With a launch in the last three years or one on the schedule.', past: 'From history', pastText: 'No launch in the last three years and none on the schedule.', kinds: { government: 'Government', commercial: 'Company', private: 'Private', multinational: 'International', educational: 'Academic', unknown: 'Other' } as Record<string, string>, sortNote: 'Success counts every launch with a known result. Partial failures are not counted as successful.',
  },
  status: { go: 'Go for launch', tbd: 'Date not set', tbc: 'To be confirmed', hold: 'On hold', flight: 'In flight', deployed: 'Payload deployed', success: 'Success', partial: 'Partial failure', failure: 'Failure', wait: 'Awaiting result' } as Record<Status | 'wait', string>,
  q: (n: number, y: number) => `Q${n} ${y}`, half: (n: number, y: number) => `${n === 1 ? 'First' : 'Second'} half of ${y}`, week: 'Week of',
  decade: (d: number) => `${d}s`, decadeShort: (d: number) => `${d}s`,
  miles: { title: 'Milestones', all: 'since 1957', show: 'Show the launch' },
  launches: { one: 'launch', few: 'launches', many: 'launches', other: 'launches' } as Record<string, string>,
};
type T = typeof en;

const pl: T = {
  nav: { next: 'Nadchodzące', archive: 'Archiwum', agencies: 'Agencje i rakiety', trajectories: 'Układ Słoneczny' },
  meta: {
    next: ['Starty rakiet', 'Najbliższe starty rakiet z odliczaniem, transmisjami na żywo i opisem ładunku. Godziny w Twojej strefie czasowej.'],
    archive: ['Archiwum startów', 'Wszystkie starty rakiet od Sputnika w 1957 roku z wyszukiwarką, ładunkami, wynikami i nagraniami.'],
    agencies: ['Agencje i rakiety', 'Agencje kosmiczne i firmy, które wynoszą rakiety, ich pojazdy i liczba startów od 1957 roku.'],
  },
  head: {
    next: { title: 'Starty rakiet', lead: 'Co leci następne, co wynosi i gdzie to obejrzeć. Wszystkie godziny są w Twojej strefie czasowej.' },
    archive: { title: 'Archiwum startów', lead: 'Wszystkie starty od Sputnika w październiku 1957. Szukaj po misji, ładunku, rakiecie, firmie, temacie albo dacie.' },
    agencies: { title: 'Kto wysyła rakiety', lead: 'Agencje i firmy, które startowały od 1957 roku lub mają start w planach, oraz wszystkie ich rakiety.' },
  },
  hero: {
    next: 'Najbliższy start', now: 'Start trwa', live: 'Na żywo', passed: 'Planowana godzina minęła, czekamy na wynik', noClock: 'Dokładna godzina nie jest jeszcze ustalona.',
    d: 'dni', h: 'godz.', m: 'min', s: 'sek.', scale: 'Uproszczony rysunek, może nie mieć bocznych rakiet pomocniczych. Wysokość i szerokość w skali, człowiek ma 1,8 m.',
    none: 'W zapisanych danych nie ma zaplanowanego startu.', details: 'Szczegóły',
  },
  upcoming: { eye: 'Harmonogram', title: 'Nadchodzące starty', more: 'Pokaż więcej startów', text: 'Terminy często się zmieniają. Start bez godziny nie ma jej jeszcze potwierdzonej.' },
  recent: { eye: 'Właśnie poleciały', title: 'Ostatnie starty', all: 'Otwórz archiwum' },
  heat: { eye: 'Od 1957 roku', title: 'Każdy start, rok po roku', text: 'Jeden wiersz to dekada, jeden kwadrat to rok z liczbą startów. Wybierz rok albo dekadę, żeby zobaczyć starty.', weeks: 'Ostatnie lata, tydzień po tygodniu', weeksText: 'Jeden kwadrat to jeden tydzień.', less: 'Mniej', more: 'Więcej', week: 'Tydzień', failures: 'nieudane' },
  f: {
    time: 'Czas', yourTime: 'Twój czas', window: 'Okno startowe', rocket: 'Rakieta', agency: 'Kto wysyła', pad: 'Miejsce startu', orbit: 'Orbita docelowa', type: 'Rodzaj misji', payload: 'Ładunek', craft: 'Statek', crew: 'Załoga', program: 'Program',
    result: 'Wynik', maker: 'Producent', height: 'Wysokość', reason: 'Co poszło nie tak', links: 'Więcej o misji', status: 'Status', booster: 'Pierwszy stopień', reused: 'Leciał już wcześniej',
  },
  about: 'O misji', original: 'Oryginalny opis po angielsku', noDesc: 'Źródło nie ma opisu tej misji.', loading: 'Wczytywanie…',
  watch: { live: 'Oglądaj na żywo', stream: 'Otwórz transmisję', replay: 'Obejrzyj nagranie', summary: 'Obejrzyj skrót', none: 'Nie znamy nagrania i nie znaleźliśmy pewnego filmu archiwalnego.', noneYet: 'Nie zapowiedziano jeszcze transmisji.',
    privacy: (x) => `Odtwarzacz łączy się z ${x} dopiero po kliknięciu.`, yt: 'Otwórz na YouTube', ia: 'Otwórz w Internet Archive', ext: 'Otwórz stronę z filmem', official: 'Oficjalna transmisja', other: 'Niezależna transmisja', recap: 'Skrót', other_videos: 'Nagrania i filmy', has: 'Nagranie',
    film: 'Film archiwalny', filmPlay: 'Obejrzyj film archiwalny', filmFail: 'Nie udało się wczytać listy filmów archiwalnych.', licence: 'Prawa',
    films: { launch: 'zdjęcia ze startu', mission: 'film o misji', newsreel: 'kronika filmowa', documentary: 'dokument', press: 'materiał prasowy', memorial: 'uroczystość żałobna' } },
  share: 'Kopiuj link', copied: 'Skopiowano link', close: 'Zamknij', notFound: 'Tego startu nie ma w archiwum.',
  src: {
    live: 'Dane na żywo', updated: 'aktualizacja', saved: 'Serwis z danymi nie odpowiada. Pokazujemy dane zapisane', limited: 'Godzinny limit zapytań do serwisu z danymi jest wyczerpany. Pokazujemy dane zapisane', loading: 'Sprawdzamy zmiany…',
    credit: 'Dane o startach:', credit2: 'Opisy, terminy i linki do filmów pochodzą z tego źródła i mogą zawierać błędy.', gap: 'Jeszcze bez danych: starty między', until: (d) => `Liczby obejmują starty do ${d}.`,
  },
  search: {
    label: 'Szukaj startów', ph: 'Apollo 11, Hubble, lipiec 1969…', clear: 'Wyczyść', try: 'Sprawdź', chips: ['Apollo 11', 'Sputnik', 'teleskop', 'Voyager', 'James Webb', '16 lipca 1969'],
    year: 'Rok', agency: 'Agencja lub firma', type: 'Rodzaj misji', outcome: 'Wynik', rocket: 'Rakieta', any: 'Wszystkie', video: 'Z filmem', when: 'Okres', past: 'Odbyte', soon: 'Planowane', all: 'Wszystkie',
    sort: 'Kolejność', newest: 'Od najnowszych', oldest: 'Od najstarszych', best: 'Najlepiej pasujące', reset: 'Wyczyść filtry', more: 'Pokaż więcej', loose: 'Żaden start nie pasuje do wszystkich słów. To najbliższe wyniki.', none: 'Nic nie znaleziono', noneText: 'Wpisz mniej słów albo usuń filtr.',
    soonHits: 'Także w planach:', failed: 'Nie udało się wczytać archiwum. Sprawdź połączenie i spróbuj ponownie.', partial: 'Opisy się nie wczytały, więc szukamy tylko w nazwach.', reading: 'Przeszukujemy jeszcze opisy…', retry: 'Spróbuj ponownie', filters: 'Filtry', showing: 'Widać', of: 'z',
  },
  ag: {
    lineup: 'Rakiety obok siebie', lineupText: 'Najczęściej używana wersja każdej rodziny rakiet od 1957 roku, narysowana w jednej skali. Rysunki są uproszczone i mogą nie mieć bocznych rakiet pomocniczych. Wybierz jedną, żeby zobaczyć jej starty.', eye: 'W skali', eye2: 'Spis', list: 'Agencje i firmy', ok: 'udanych', planned: 'w planach', vehicles: 'Rakiety', moreRockets: 'Więcej rakiet', founded: 'rok założenia', all: 'Wszystkie starty', site: 'Strona',
    noFlights: 'Jeszcze bez startu', now: 'Latają teraz', nowText: 'Start w ostatnich trzech latach albo w planach.', past: 'Z historii', pastText: 'Bez startu w ostatnich trzech latach i bez startu w planach.', kinds: { government: 'Rządowa', commercial: 'Firma', private: 'Prywatna', multinational: 'Międzynarodowa', educational: 'Akademicka', unknown: 'Inna' }, sortNote: 'Odsetek liczymy ze startów o znanym wyniku. Częściowe niepowodzenie nie liczy się jako udane.',
  },
  status: { go: 'Gotowy do startu', tbd: 'Termin nieustalony', tbc: 'Do potwierdzenia', hold: 'Wstrzymany', flight: 'W locie', deployed: 'Ładunek wypuszczony', success: 'Udany', partial: 'Częściowo nieudany', failure: 'Nieudany', wait: 'Czekamy na wynik' },
  q: (n, y) => `${['I', 'II', 'III', 'IV'][n - 1]} kwartał ${y}`, half: (n, y) => `${n === 1 ? 'I' : 'II'} połowa ${y}`, week: 'Tydzień od',
  decade: (d) => `Lata ${d}–${d + 9}`, decadeShort: (d) => (d < 2000 ? `Lata ${d - 1900}.` : `${d}–${String(d + 9).slice(2)}`),
  miles: { title: 'Przełomowe starty', all: 'od 1957 roku', show: 'Pokaż start' },
  launches: { one: 'start', few: 'starty', many: 'startów', other: 'startu' },
};

const de: T = {
  nav: { next: 'Demnächst', archive: 'Archiv', agencies: 'Agenturen und Raketen', trajectories: 'Sonnensystem' },
  meta: {
    next: ['Raketenstarts', 'Die nächsten Raketenstarts mit Countdown, Livestreams und Nutzlast. Zeiten in deiner Zeitzone.'],
    archive: ['Startarchiv', 'Alle Raketenstarts seit Sputnik 1957 mit Suche, Nutzlasten, Ergebnissen und Aufzeichnungen.'],
    agencies: ['Agenturen und Raketen', 'Raumfahrtagenturen und Firmen mit eigenen Starts, ihre Raketen und Startzahlen seit 1957.'],
  },
  head: {
    next: { title: 'Raketenstarts', lead: 'Was als Nächstes fliegt, was an Bord ist und wo du zusehen kannst. Alle Zeiten in deiner Zeitzone.' },
    archive: { title: 'Startarchiv', lead: 'Alle Starts seit Sputnik im Oktober 1957. Suche nach Mission, Nutzlast, Rakete, Firma, Thema oder Datum.' },
    agencies: { title: 'Wer Raketen startet', lead: 'Agenturen und Firmen mit einem Start seit 1957 oder einem geplanten Start, und alle ihre Raketen.' },
  },
  hero: {
    next: 'Nächster Start', now: 'Start läuft', live: 'Live', passed: 'Die geplante Zeit ist vorbei, das Ergebnis steht aus', noClock: 'Die genaue Uhrzeit steht noch nicht fest.',
    d: 'Tage', h: 'Std.', m: 'Min.', s: 'Sek.', scale: 'Vereinfachte Zeichnung, seitliche Booster können fehlen. Höhe und Breite maßstäblich, Person 1,8 m.',
    none: 'In den gespeicherten Daten ist kein Start geplant.', details: 'Details',
  },
  upcoming: { eye: 'Zeitplan', title: 'Kommende Starts', more: 'Mehr Starts anzeigen', text: 'Termine ändern sich oft. Ein Start ohne Uhrzeit hat noch keine bestätigte Zeit.' },
  recent: { eye: 'Gerade geflogen', title: 'Letzte Starts', all: 'Archiv öffnen' },
  heat: { eye: 'Seit 1957', title: 'Jeder Start, Jahr für Jahr', text: 'Eine Zeile ist ein Jahrzehnt, ein Quadrat ein Jahr mit der Zahl der Starts. Wähle ein Jahr oder ein Jahrzehnt, um es zu öffnen.', weeks: 'Die letzten Jahre, Woche für Woche', weeksText: 'Ein Quadrat ist eine Woche.', less: 'Weniger', more: 'Mehr', week: 'Woche', failures: 'fehlgeschlagen' },
  f: {
    time: 'Zeit', yourTime: 'deine Zeit', window: 'Startfenster', rocket: 'Rakete', agency: 'Gestartet von', pad: 'Startplatz', orbit: 'Zielorbit', type: 'Missionsart', payload: 'Nutzlast', craft: 'Raumschiff', crew: 'Besatzung', program: 'Programm',
    result: 'Ergebnis', maker: 'Hersteller', height: 'Höhe', reason: 'Was schiefging', links: 'Mehr zur Mission', status: 'Status', booster: 'Erststufe', reused: 'Schon einmal geflogen',
  },
  about: 'Über die Mission', original: 'Originalbeschreibung auf Englisch', noDesc: 'Die Quelle hat keine Beschreibung dieser Mission.', loading: 'Wird geladen…',
  watch: { live: 'Live ansehen', stream: 'Stream öffnen', replay: 'Aufzeichnung ansehen', summary: 'Zusammenfassung ansehen', none: 'Wir kennen keine Aufzeichnung und haben keinen verlässlichen Archivfilm gefunden.', noneYet: 'Noch kein Stream angekündigt.',
    privacy: (x) => `Der Player verbindet sich erst nach dem Klick mit ${x}.`, yt: 'Auf YouTube öffnen', ia: 'Im Internet Archive öffnen', ext: 'Videoseite öffnen', official: 'Offizielle Übertragung', other: 'Unabhängige Übertragung', recap: 'Zusammenfassung', other_videos: 'Aufzeichnungen und Filme', has: 'Aufzeichnung',
    film: 'Archivfilm', filmPlay: 'Archivfilm ansehen', filmFail: 'Die Liste der Archivfilme konnte nicht geladen werden.', licence: 'Rechte',
    films: { launch: 'Startaufnahmen', mission: 'Film über die Mission', newsreel: 'Wochenschau', documentary: 'Dokumentarfilm', press: 'Pressematerial', memorial: 'Trauerfeier' } },
  share: 'Link kopieren', copied: 'Link kopiert', close: 'Schließen', notFound: 'Dieser Start ist nicht im Archiv.',
  src: {
    live: 'Live-Daten', updated: 'aktualisiert', saved: 'Der Datendienst antwortet nicht. Gezeigt werden Daten vom', limited: 'Das Stundenlimit des Datendienstes ist aufgebraucht. Gezeigt werden Daten vom', loading: 'Änderungen werden geprüft…',
    credit: 'Startdaten:', credit2: 'Beschreibungen, Termine und Videolinks stammen aus dieser Quelle und können Fehler enthalten.', gap: 'Noch ohne Daten: Starts zwischen', until: (d) => `Die Zahlen umfassen Starts bis ${d}.`,
  },
  search: {
    label: 'Starts suchen', ph: 'Apollo 11, Hubble, Juli 1969…', clear: 'Leeren', try: 'Probiere', chips: ['Apollo 11', 'Sputnik', 'Teleskop', 'Voyager', 'James Webb', '16. Juli 1969'],
    year: 'Jahr', agency: 'Agentur oder Firma', type: 'Missionsart', outcome: 'Ergebnis', rocket: 'Rakete', any: 'Alle', video: 'Mit Video', when: 'Zeitraum', past: 'Geflogen', soon: 'Geplant', all: 'Alle',
    sort: 'Sortierung', newest: 'Neueste zuerst', oldest: 'Älteste zuerst', best: 'Beste Treffer', reset: 'Filter löschen', more: 'Mehr anzeigen', loose: 'Kein Start passt zu allen Wörtern. Das sind die nächsten Treffer.', none: 'Nichts gefunden', noneText: 'Versuche weniger Wörter oder entferne einen Filter.',
    soonHits: 'Auch geplant:', failed: 'Das Archiv wurde nicht geladen. Prüfe die Verbindung und versuche es erneut.', partial: 'Die Beschreibungen wurden nicht geladen, gesucht wird nur in Namen.', reading: 'Die Beschreibungen werden noch durchsucht…', retry: 'Erneut versuchen', filters: 'Filter', showing: 'Angezeigt', of: 'von',
  },
  ag: {
    lineup: 'Raketen im Vergleich', lineupText: 'Die am häufigsten gestartete Version jeder Raketenfamilie seit 1957 in einem Maßstab. Vereinfacht, seitliche Booster können fehlen. Wähle eine, um ihre Starts zu sehen.', eye: 'Maßstäblich', eye2: 'Verzeichnis', list: 'Agenturen und Firmen', ok: 'erfolgreich', planned: 'geplant', vehicles: 'Raketen', moreRockets: 'Weitere Raketen', founded: 'gegründet', all: 'Alle Starts', site: 'Website',
    noFlights: 'Noch kein Start', now: 'Heute aktiv', nowText: 'Mit einem Start in den letzten drei Jahren oder einem geplanten Start.', past: 'Aus der Geschichte', pastText: 'Kein Start in den letzten drei Jahren und keiner geplant.', kinds: { government: 'Staatlich', commercial: 'Firma', private: 'Privat', multinational: 'International', educational: 'Akademisch', unknown: 'Andere' }, sortNote: 'Gezählt werden Starts mit bekanntem Ergebnis. Teilweise Fehlschläge gelten nicht als erfolgreich.',
  },
  status: { go: 'Startbereit', tbd: 'Termin offen', tbc: 'Noch unbestätigt', hold: 'Angehalten', flight: 'Im Flug', deployed: 'Nutzlast ausgesetzt', success: 'Erfolgreich', partial: 'Teilweise fehlgeschlagen', failure: 'Fehlgeschlagen', wait: 'Ergebnis steht aus' },
  q: (n, y) => `${n}. Quartal ${y}`, half: (n, y) => `${n}. Halbjahr ${y}`, week: 'Woche ab',
  decade: (d) => `${d}er Jahre`, decadeShort: (d) => `${d}er`,
  miles: { title: 'Meilensteine', all: 'seit 1957', show: 'Start anzeigen' },
  launches: { one: 'Start', few: 'Starts', many: 'Starts', other: 'Starts' },
};

const ALL = { en, pl, de };
export const tx = (lang: Lang): T => ALL[lang];

/** 1 start, 2 starty, 5 startów */
export const nLaunches = (lang: Lang, n: number) => `${n.toLocaleString(LOCALE[lang])} ${ALL[lang].launches[new Intl.PluralRules(lang).select(n)]}`;
export const LOCALE: Record<Lang, string> = { en: 'en-GB', pl: 'pl-PL', de: 'de-DE' };

// Mission types and orbits of Launch Library 2: [Polish, German]. Anything new from the API is shown in English.
const TYPES: Record<string, [string, string]> = {
  Communications: ['Łączność', 'Kommunikation'], 'Earth Science': ['Obserwacja Ziemi', 'Erdbeobachtung'], 'Government/Top Secret': ['Rządowa lub tajna', 'Staatlich oder geheim'],
  'Test Flight': ['Lot testowy', 'Testflug'], Resupply: ['Zaopatrzenie stacji', 'Versorgungsflug'], 'Human Exploration': ['Lot załogowy', 'Bemannter Flug'], 'Dedicated Rideshare': ['Wspólny lot wielu satelitów', 'Mitfluggelegenheit'],
  Navigation: ['Nawigacja', 'Navigation'], Suborbital: ['Lot suborbitalny', 'Suborbitaler Flug'], Technology: ['Technologia', 'Technologie'], Tourism: ['Turystyka', 'Tourismus'], Astrophysics: ['Astrofizyka', 'Astrophysik'],
  'Robotic Exploration': ['Sonda badawcza', 'Robotische Erkundung'], 'Lunar Exploration': ['Badanie Księżyca', 'Monderkundung'], Heliophysics: ['Badanie Słońca', 'Sonnenforschung'], 'Planetary Science': ['Badanie planet', 'Planetenforschung'],
  Biology: ['Biologia', 'Biologie'], 'Materials Science': ['Materiałoznawstwo', 'Materialforschung'], 'Space Situational Awareness': ['Śledzenie obiektów w kosmosie', 'Weltraumüberwachung'], 'Mission Extension': ['Przedłużanie misji satelitów', 'Missionsverlängerung'],
  'In-Orbit Servicing': ['Serwis na orbicie', 'Wartung im Orbit'], Unknown: ['Nieznany', 'Unbekannt'],
};
const ORBITS: Record<string, [string, string]> = {
  'Low Earth Orbit': ['Niska orbita okołoziemska', 'Niedrige Erdumlaufbahn'], 'Sun-Synchronous Orbit': ['Orbita heliosynchroniczna', 'Sonnensynchroner Orbit'], 'Geostationary Transfer Orbit': ['Orbita transferowa do geostacjonarnej', 'Geostationärer Transferorbit'],
  Suborbital: ['Lot suborbitalny', 'Suborbital'], 'Polar Orbit': ['Orbita polarna', 'Polarer Orbit'], 'Medium Earth Orbit': ['Średnia orbita okołoziemska', 'Mittlere Erdumlaufbahn'], 'Geostationary Orbit': ['Orbita geostacjonarna', 'Geostationärer Orbit'],
  'Heliocentric N/A': ['Orbita wokół Słońca', 'Sonnenumlaufbahn'], 'Lunar Orbit': ['Orbita Księżyca', 'Mondorbit'], 'Elliptical Orbit': ['Orbita eliptyczna', 'Elliptischer Orbit'], 'Geosynchronous Orbit': ['Orbita geosynchroniczna', 'Geosynchroner Orbit'],
  'Geosynchronous Transfer Orbit': ['Orbita transferowa do geosynchronicznej', 'Geosynchroner Transferorbit'], 'Sun-Earth L2': ['Punkt L2 Słońce–Ziemia', 'Sonne-Erde-L2'], 'Sun-Earth L1': ['Punkt L1 Słońce–Ziemia', 'Sonne-Erde-L1'], 'High Earth Orbit': ['Wysoka orbita okołoziemska', 'Hohe Erdumlaufbahn'],
  'Trans Lunar Injection': ['Trajektoria ku Księżycowi', 'Transferbahn zum Mond'], 'Mars Orbit': ['Orbita Marsa', 'Marsorbit'], 'Venus Orbit': ['Orbita Wenus', 'Venusorbit'], 'Lunar flyby': ['Przelot obok Księżyca', 'Mondvorbeiflug'], 'Heliocentric Orbit': ['Orbita wokół Słońca', 'Sonnenumlaufbahn'],
  Asteroid: ['Planetoida', 'Asteroid'], 'Heliocentric L1': ['Punkt L1 Słońce–Ziemia', 'Sonne-Erde-L1'], 'Supersynchronous Transfer Orbit': ['Orbita transferowa supersynchroniczna', 'Supersynchroner Transferorbit'],
  Unknown: ['Nieznana', 'Unbekannt'],
};
const pick = (map: Record<string, [string, string]>) => (lang: Lang, name: string) => (lang === 'en' ? name.replace(' N/A', ' orbit') : map[name]?.[lang === 'pl' ? 0 : 1] ?? name);
export const typeName = pick(TYPES);
export const orbitName = pick(ORBITS);
/** Every translation of a mission type, so that the search understands all three languages. */
export const typeWords = (name: string) => [name, ...(TYPES[name] ?? [])].join(' ');
