// Texts of the Moon page with the globe, in English, Polish and German. {x} are filled in by the code.
import type { Lang } from '../site';

const en = {
  tabs: { label: 'Moon pages', items: [['/moon/', 'The Moon now'], ['/moon/events/', 'Calendar'], ['/moon/supermoon/', 'Supermoon'], ['/moon/eclipses/', 'Lunar eclipses'], ['/moon/full-moons/', 'Full Moon names'], ['/moon/observing/', 'What to watch']] as [string, string][] },
  meta: { title: 'The Moon: live globe and walks over its surface', description: 'See the Moon as it is lit right now, fly from crater to crater, walk over real terrain measured from orbit and find out when each place is best seen.' },
  title: 'The Moon, as it looks right now', lead: 'A globe built from NASA measurements, lit by the real Sun. Turn it, fly along a route or come down and walk among the mountains.',
  loading: 'Loading the Moon…', finer: 'Loading finer detail…',
  canvas: 'Interactive globe of the Moon. Arrow keys turn it, plus and minus zoom, square brackets tilt, Enter names the place in the middle.',
  canvasWalk: 'View from the surface of the Moon. W, A, S and D or the arrow keys move you, E goes up, Q goes down, Shift is faster, dragging looks around.',
  err: { webgl: 'This browser cannot show the 3D Moon (WebGL 2 is missing). The numbers, the search, the routes and the calendar still work.', lost: 'The graphics card dropped the picture. Waiting for it to come back.', walk: 'This piece of terrain could not be loaded. Check your connection and try again.', names: 'The list of names could not be loaded.' , close: 'Close' },
  tools: { in: 'Zoom in', out: 'Zoom out', near: 'Near side', far: 'Far side', names: 'Names', sky: 'Turn as in my sky', full: 'Full screen', tilt: 'Tilt the view', light: 'Study light' },
  studyOn: 'Study light: the Sun is placed beside you, not where it really is.', studyOff: 'Back to the real Sun',
  time: { label: 'Time', now: 'Now', live: 'Live', scrub: 'Shift the time by up to 15 days', play: 'Play', pause: 'Pause', back: 'One day back', fwd: 'One day forward', pick: 'Date and time' },
  side: { now: 'Moon now', walks: 'Guided walks', info: 'Place' },
  phases: ['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'],
  now: {
    lit: '{n}% lit', age: 'day {n} after the new Moon', dist: 'Distance', distTopo: 'from your place', distGeo: 'from the Earth’s centre', size: 'Apparent size', bigger: '{n}% larger than average', smaller: '{n}% smaller than average', average: 'average size',
    lib: 'Libration', libText: { e: 'the eastern edge is turned towards us', w: 'the western edge is turned towards us', n: 'the north is turned towards us', s: 'the south is turned towards us' }, libNone: 'almost straight at us', alt: 'In your sky', up: '{a}° high, {d}', down: 'below the horizon', rise: 'Rises', set: 'Sets', none: 'not in the next 3 days', next: 'Next phases', apsis: { near: 'Closest to the Earth', far: 'Farthest from the Earth' },
    place: 'Set your place to see when the Moon rises and how high it stands.', zone: 'Times in your device’s time zone ({z}).', events: 'All Moon events',
  },
  dirs: ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'],
  place: { title: 'Your place', set: 'Set your place', change: 'Change', use: 'Use my location', busy: 'Locating…', city: 'City', ph: 'Type a city', none: 'No such city in the list. Type the coordinates.', lat: 'Latitude', lon: 'Longitude', save: 'Save', remove: 'Remove', note: 'It stays on this device and is never sent anywhere.', denied: 'Your position is not available. Choose a city or type the coordinates.', bad: 'Latitude goes from −90 to 90, longitude from −180 to 180.', here: 'My location' },
  search: { label: 'Find a place on the Moon', ph: 'Crater, sea, landing…', clear: 'Clear', none: 'Nothing found. Try a shorter name.', fuzzy: 'No exact match. Did you mean:' },
  types: { AA: 'Crater', SF: 'Satellite crater', ME: 'Sea', OC: 'Ocean', SI: 'Bay', LC: 'Lake', PA: 'Marsh', MO: 'Mountain or range', VA: 'Valley', RI: 'Rille', RU: 'Scarp', DO: 'Wrinkle ridge', CA: 'Crater chain', PR: 'Cape', PL: 'Plain', ST: 'Landing site name', LF: 'Landing site feature', AL: 'Bright swirl' } as Record<string, string>,
  ages: { Copernican: 'Copernican, the youngest period', Eratosthenian: 'Eratosthenian', 'Upper Imbrian': 'Late Imbrian', 'Lower Imbrian': 'Early Imbrian', Nectarian: 'Nectarian', 'pre-Nectarian': 'Pre-Nectarian, the oldest period' } as Record<string, string>,
  info: {
    empty: 'Tap any crater, sea or mountain on the globe, or look it up by name.', origin: 'Name', originEn: '(in English, as the IAU gives it)', kind: 'Type', size: 'Diameter', length: 'Length', depth: 'Depth', depthNote: 'rim to floor, our measurement from LOLA heights', age: 'Age', height: 'Elevation', heightNote: 'above the mean radius of 1737.4 km', named: 'Name approved', pos: 'Position', sun: 'Sun there', sunUp: '{a}° high', sunLow: '{a}° high, long shadows', sunDown: 'night', letter: 'Craters with a letter are named after their larger neighbour.',
    see: 'See it yourself', best: 'Next sunrise there', bestSee: 'Good view from your place', noSee: 'On that night it does not stand high enough in a dark sky at your place.', evening: 'Next sunset there', lowSun: 'Relief stands out when the Sun is low, so a crater looks best shortly after sunrise or before sunset there.', plain: 'A dark plain shows up whenever it is lit, and best around the full Moon.', wake: 'Show that moment',
    zone: { near: '', edge: 'It lies near the edge of the disc, so we see it from the side.', libration: 'It is just beyond the edge. Only a favourable libration brings it into view.', far: 'It is on the far side and can never be seen from the Earth.' },
    gear: { eye: 'Visible to the naked eye', binoculars: 'Visible in 10× binoculars', small: 'Small telescope, about 70 mm', medium: 'Telescope of about 150 mm', large: 'Telescope of 250 mm or more, in steady air', none: 'Only from space', thin: 'Long but narrow: try a telescope of 100 mm or more under a low Sun', orbit: 'Too small for telescopes on the Earth' },
    gearNote: 'An estimate from the apparent size.', fly: 'Fly there', walk: 'Walk here', walkNear: 'Walk from here', share: 'Copy link', copied: 'Link copied', gaz: 'Entry in the IAU gazetteer', sources: 'Sources', close: 'Close',
    site: { date: 'Arrival (UTC)', who: 'Who', result: 'Result', pos: { seen: 'position found in pictures from orbit', calc: 'position calculated, not confirmed by pictures' }, archive: 'Launch in our archive' },
  },
  routes: {
    tonight: ['On the edge of night', 'Great craters where the Sun is low at the chosen time'], apollo: ['Apollo landings', 'All six places where people have walked'], seas: ['The seas', 'Plains of dark lava you can find with the naked eye'], sights: ['Mountains, valleys, oddities', 'A straight wall, volcanoes and a swirl nobody can explain'], far: ['The far side', 'What we never see from the Earth'], south: ['Towards the south pole', 'Eternal shadow, ice and new landings'],
  } as Record<string, [string, string]>,
  tour: { stops: '{n} stops', start: 'Start', prev: 'Previous', next: 'Next', end: 'End the walk', of: '{i} of {n}', dark: 'It is night here at this time.', wake: 'Go to the next sunrise here', study: 'Use study light', down: 'Come down and walk', full: 'The Moon is close to full: no long shadows facing us, so this walk shows rays and dark seas instead.', thin: 'The Moon is close to new and lost in the Sun’s glare. The walk shows what the thin crescent lights up.' },
  walk: { exit: 'Back to the globe', up: 'Higher', down: 'Lower', stick: 'Move', over: '{n} above the ground', level: 'elevation {n}', facing: 'facing {d}', earth: 'Find the Earth', noEarth: 'The Earth is below the horizon here.', sun: 'Sun {a}°', night: 'night', loading: 'Loading the terrain…', hint: 'Drag to look around. Move with the round pad, or with W, A, S and D.', note: 'Heights: measured from orbit, one point every {n} m. Not enlarged. The fine grain underfoot is drawn.', edge: '' },
  sites: { title: 'Everything that has landed or crashed', lead: 'All missions whose place is known, since 1959.', all: 'All', soft: 'Landed safely', people: 'With people', lost: 'Crashed or impacted', show: 'Show', mission: 'Mission', date: 'Date (UTC)', result: 'Result', place: 'Where', archive: 'Launch', note: 'Not listed: spacecraft whose place is unknown, rocket stages and discarded ascent stages. Source: NASA NSSDCA, list of 13 August 2025. According to our launch archive, no landing was attempted between then and 14 December 2026.' },
  about: {
    title: 'What is measured and what is not', items: [
      ['The surface', 'Colours come from the wide-angle camera of NASA’s Lunar Reconnaissance Orbiter, heights from its laser altimeter. The globe has one height every 7.6 km and finer slopes of about 1.3 km. The walks use one height every 60 to 1900 m, depending on the place.'],
      ['The light', 'The Sun stands where it really stands at the chosen moment. Mountains cast shadows computed from the same heights. The night side is brightened a little so that you can see earthshine.'],
      ['The positions', 'Computed in your browser and compared with NASA JPL Horizons and the US Naval Observatory: distance within 51 km, phases within 1.4 minutes, rising and setting within half a minute at sea level.'],
      ['What we do not know', 'Ages are given only where a published catalogue has them. Depths of craters are our own measurement and may differ from the literature by a few hundred metres.'],
    ] as [string, string][],
    sources: 'Data and sources',
  },
};
export type MoonText = typeof en;

const pl: MoonText = {
  tabs: { label: 'Strony o Księżycu', items: [['/moon/', 'Księżyc teraz'], ['/moon/events/', 'Kalendarz'], ['/moon/supermoon/', 'Superksiężyc'], ['/moon/eclipses/', 'Zaćmienia Księżyca'], ['/moon/full-moons/', 'Nazwy pełni'], ['/moon/observing/', 'Co obserwować']] },
  meta: { title: 'Księżyc: globus na żywo i spacery po powierzchni', description: 'Zobacz Księżyc w świetle, jakie pada na niego teraz, leć od krateru do krateru, spaceruj po prawdziwym terenie zmierzonym z orbity i sprawdź, kiedy najlepiej widać każde miejsce.' },
  title: 'Księżyc, dokładnie taki jak teraz', lead: 'Globus zbudowany z pomiarów NASA, oświetlony prawdziwym Słońcem. Obracaj go, leć wybraną trasą albo zejdź na dół i pospaceruj wśród gór.',
  loading: 'Wczytuję Księżyc…', finer: 'Wczytuję drobniejsze szczegóły…',
  canvas: 'Interaktywny globus Księżyca. Strzałki go obracają, plus i minus przybliżają, nawiasy kwadratowe pochylają widok, Enter podaje nazwę miejsca w środku.',
  canvasWalk: 'Widok z powierzchni Księżyca. Ruch: W, A, S, D albo strzałki, E w górę, Q w dół, Shift przyspiesza, przeciąganie obraca głowę.',
  err: { webgl: 'Ta przeglądarka nie pokaże Księżyca w 3D (brakuje WebGL 2). Liczby, wyszukiwarka, trasy i kalendarz działają dalej.', lost: 'Karta graficzna przerwała obraz. Czekam, aż wróci.', walk: 'Nie udało się wczytać tego terenu. Sprawdź połączenie i spróbuj ponownie.', names: 'Nie udało się wczytać listy nazw.', close: 'Zamknij' },
  tools: { in: 'Przybliż', out: 'Oddal', near: 'Widoczna strona', far: 'Niewidoczna strona', names: 'Nazwy', sky: 'Ustaw jak na moim niebie', full: 'Pełny ekran', tilt: 'Pochyl widok', light: 'Światło pomocnicze' },
  studyOn: 'Światło pomocnicze: Słońce świeci z boku, a nie stamtąd, gdzie jest naprawdę.', studyOff: 'Wróć do prawdziwego Słońca',
  time: { label: 'Czas', now: 'Teraz', live: 'Na żywo', scrub: 'Przesuń czas, do 15 dni w każdą stronę', play: 'Odtwarzaj', pause: 'Pauza', back: 'Dzień wstecz', fwd: 'Dzień naprzód', pick: 'Data i godzina' },
  side: { now: 'Teraz', walks: 'Trasy', info: 'Miejsce' },
  phases: ['Nów', 'Przybywający sierp', 'Pierwsza kwadra', 'Przybywający garb', 'Pełnia', 'Ubywający garb', 'Ostatnia kwadra', 'Ubywający sierp'],
  now: {
    lit: '{n}% tarczy w świetle', age: '{n}. dzień po nowiu', dist: 'Odległość', distTopo: 'od Twojego miejsca', distGeo: 'od środka Ziemi', size: 'Rozmiar na niebie', bigger: 'o {n}% większy niż średnio', smaller: 'o {n}% mniejszy niż średnio', average: 'średni rozmiar',
    lib: 'Libracja', libText: { e: 'wschodni brzeg odwrócony ku nam', w: 'zachodni brzeg odwrócony ku nam', n: 'północ odwrócona ku nam', s: 'południe odwrócone ku nam' }, libNone: 'prawie na wprost', alt: 'Na Twoim niebie', up: '{a}° nad horyzontem, {d}', down: 'pod horyzontem', rise: 'Wschód', set: 'Zachód', none: 'nie w ciągu 3 dni', next: 'Następne fazy', apsis: { near: 'Najbliżej Ziemi', far: 'Najdalej od Ziemi' },
    place: 'Podaj swoje miejsce, a zobaczysz, kiedy Księżyc wschodzi i jak wysoko stoi.', zone: 'Godziny w strefie czasowej Twojego urządzenia ({z}).', events: 'Wszystkie wydarzenia',
  },
  dirs: ['na północy', 'na północnym wschodzie', 'na wschodzie', 'na południowym wschodzie', 'na południu', 'na południowym zachodzie', 'na zachodzie', 'na północnym zachodzie'],
  place: { title: 'Twoje miejsce', set: 'Podaj swoje miejsce', change: 'Zmień', use: 'Użyj mojej lokalizacji', busy: 'Ustalam położenie…', city: 'Miasto', ph: 'Wpisz miasto', none: 'Nie ma takiego miasta na liście. Wpisz współrzędne.', lat: 'Szerokość', lon: 'Długość', save: 'Zapisz', remove: 'Usuń', note: 'Zostaje na tym urządzeniu i nigdzie go nie wysyłamy.', denied: 'Nie można ustalić położenia. Wybierz miasto albo wpisz współrzędne.', bad: 'Szerokość od −90 do 90, długość od −180 do 180.', here: 'Moje położenie' },
  search: { label: 'Znajdź miejsce na Księżycu', ph: 'Krater, morze, lądowanie…', clear: 'Wyczyść', none: 'Nic nie znaleziono. Wpisz krótszą nazwę.', fuzzy: 'Nie ma dokładnie takiej nazwy. Może chodzi o:' },
  types: { AA: 'Krater', SF: 'Krater satelitarny', ME: 'Morze', OC: 'Ocean', SI: 'Zatoka', LC: 'Jezioro', PA: 'Bagno', MO: 'Góra lub łańcuch gór', VA: 'Dolina', RI: 'Bruzda', RU: 'Skarpa', DO: 'Grzbiet', CA: 'Łańcuch kraterów', PR: 'Przylądek', PL: 'Równina', ST: 'Nazwa miejsca lądowania', LF: 'Obiekt w miejscu lądowania', AL: 'Jasny zawijas' },
  ages: { Copernican: 'kopernikański, najmłodszy okres', Eratosthenian: 'eratosteński', 'Upper Imbrian': 'późnoimbryjski', 'Lower Imbrian': 'wczesnoimbryjski', Nectarian: 'nektaryjski', 'pre-Nectarian': 'przednektaryjski, najstarszy okres' },
  info: {
    empty: 'Dotknij krateru, morza albo góry na globusie lub znajdź je po nazwie.', origin: 'Nazwa', originEn: '(po angielsku, tak jak podaje IAU)', kind: 'Rodzaj', size: 'Średnica', length: 'Długość', depth: 'Głębokość', depthNote: 'od krawędzi do dna, nasz pomiar z wysokości LOLA', age: 'Wiek', height: 'Wysokość', heightNote: 'względem średniego promienia 1737,4 km', named: 'Nazwa zatwierdzona', pos: 'Położenie', sun: 'Słońce w tym miejscu', sunUp: '{a}° nad horyzontem', sunLow: '{a}° nad horyzontem, długie cienie', sunDown: 'noc', letter: 'Kratery z literą noszą nazwę większego sąsiada.',
    see: 'Zobacz na własne oczy', best: 'Najbliższy wschód Słońca tam', bestSee: 'Dobrze widać od Ciebie', noSee: 'Tej nocy z Twojego miejsca Księżyc nie stanie dość wysoko na ciemnym niebie.', evening: 'Najbliższy zachód Słońca tam', lowSun: 'Rzeźbę terenu wydobywa niskie Słońce, dlatego krater wygląda najlepiej tuż po tamtejszym wschodzie albo przed zachodem.', plain: 'Ciemną równinę widać zawsze, gdy jest oświetlona, a najlepiej koło pełni.', wake: 'Pokaż ten moment',
    zone: { near: '', edge: 'Leży blisko brzegu tarczy, więc widzimy to miejsce z boku.', libration: 'Leży tuż za brzegiem tarczy. Widać je tylko przy sprzyjającej libracji.', far: 'Leży po niewidocznej stronie i z Ziemi nie widać go nigdy.' },
    gear: { eye: 'Widać gołym okiem', binoculars: 'Widać przez lornetkę 10×', small: 'Mały teleskop, około 70 mm', medium: 'Teleskop około 150 mm', large: 'Teleskop od 250 mm i spokojne powietrze', none: 'Tylko z kosmosu', thin: 'Długie, ale wąskie: spróbuj teleskopem od 100 mm przy niskim Słońcu', orbit: 'Za małe dla teleskopów na Ziemi' },
    gearNote: 'To szacunek z rozmiaru na niebie.', fly: 'Leć tam', walk: 'Spaceruj tutaj', walkNear: 'Spaceruj w okolicy', share: 'Kopiuj link', copied: 'Link skopiowany', gaz: 'Wpis w spisie nazw IAU', sources: 'Źródła', close: 'Zamknij',
    site: { date: 'Przybycie (UTC)', who: 'Kto', result: 'Wynik', pos: { seen: 'miejsce znalezione na zdjęciach z orbity', calc: 'miejsce obliczone, niepotwierdzone na zdjęciach' }, archive: 'Start w naszym archiwum' },
  },
  routes: {
    tonight: ['Na granicy nocy', 'Wielkie kratery, nad którymi w wybranej chwili Słońce stoi nisko'], apollo: ['Lądowania Apollo', 'Wszystkie sześć miejsc, po których chodzili ludzie'], seas: ['Morza', 'Równiny ciemnej lawy, które znajdziesz gołym okiem'], sights: ['Góry, doliny, osobliwości', 'Prosta ściana, wulkany i zawijas, którego nikt nie umie wyjaśnić'], far: ['Niewidoczna strona', 'To, czego nigdy nie widać z Ziemi'], south: ['W stronę bieguna południowego', 'Wieczny cień, lód i nowe lądowania'],
  },
  tour: { stops: 'przystanki: {n}', start: 'Start', prev: 'Wstecz', next: 'Dalej', end: 'Zakończ trasę', of: '{i} z {n}', dark: 'O tej porze panuje tu noc.', wake: 'Przejdź do najbliższego wschodu Słońca', study: 'Włącz światło pomocnicze', down: 'Zejdź na dół i spaceruj', full: 'Księżyc jest blisko pełni i po naszej stronie nie ma długich cieni, więc trasa pokazuje promienie i ciemne morza.', thin: 'Księżyc jest blisko nowiu i ginie w blasku Słońca. Trasa pokazuje to, co oświetla wąski sierp.' },
  walk: { exit: 'Wróć do globusa', up: 'Wyżej', down: 'Niżej', stick: 'Ruch', over: '{n} nad gruntem', level: 'wysokość {n}', facing: 'patrzysz {d}', earth: 'Znajdź Ziemię', noEarth: 'Ziemia jest tu pod horyzontem.', sun: 'Słońce {a}°', night: 'noc', loading: 'Wczytuję teren…', hint: 'Przeciągnij, żeby się rozejrzeć. Poruszasz się okrągłym padem albo klawiszami W, A, S i D.', note: 'Wysokości zmierzone z orbity, punkt co {n} m, bez przewyższenia. Drobne ziarno pod nogami jest dorysowane.', edge: '' },
  sites: { title: 'Wszystko, co wylądowało lub się rozbiło', lead: 'Wszystkie misje o znanym miejscu, od 1959 roku.', all: 'Wszystkie', soft: 'Udane lądowania', people: 'Z ludźmi', lost: 'Rozbicia i uderzenia', show: 'Pokaż', mission: 'Misja', date: 'Data (UTC)', result: 'Wynik', place: 'Gdzie', archive: 'Start', note: 'Nie ma tu sond o nieznanym miejscu upadku, stopni rakiet i odrzuconych stopni powrotnych. Źródło: NASA NSSDCA, lista z 13 sierpnia 2025. Według naszego archiwum startów do 14 grudnia 2026 nikt więcej nie próbował lądować.' },
  about: {
    title: 'Co jest zmierzone, a co nie', items: [
      ['Powierzchnia', 'Kolory pochodzą z szerokokątnej kamery sondy NASA Lunar Reconnaissance Orbiter, a wysokości z jej laserowego wysokościomierza. Globus ma jedną wysokość co 7,6 km i dokładniejsze nachylenia co około 1,3 km. Spacery mają jedną wysokość co 60 do 1900 m, zależnie od miejsca.'],
      ['Światło', 'Słońce stoi tam, gdzie naprawdę jest w wybranej chwili. Góry rzucają cienie policzone z tych samych wysokości. Nocna strona jest lekko rozjaśniona, żeby było widać światło popielate.'],
      ['Położenia', 'Liczone w Twojej przeglądarce i porównane z NASA JPL Horizons oraz US Naval Observatory: odległość z różnicą do 51 km, fazy do 1,4 minuty, wschody i zachody do pół minuty na poziomie morza.'],
      ['Czego nie wiemy', 'Wiek podajemy tylko tam, gdzie jest w opublikowanym katalogu. Głębokości kraterów to nasz własny pomiar, który może się różnić od literatury o kilkaset metrów.'],
    ],
    sources: 'Dane i źródła',
  },
};

const de: MoonText = {
  tabs: { label: 'Seiten zum Mond', items: [['/moon/', 'Der Mond jetzt'], ['/moon/events/', 'Kalender'], ['/moon/supermoon/', 'Supermond'], ['/moon/eclipses/', 'Mondfinsternisse'], ['/moon/full-moons/', 'Vollmondnamen'], ['/moon/observing/', 'Was es zu sehen gibt']] },
  meta: { title: 'Der Mond: Live-Globus und Spaziergänge auf der Oberfläche', description: 'Sieh den Mond im Licht dieses Augenblicks, flieg von Krater zu Krater, spaziere über echtes, aus der Umlaufbahn vermessenes Gelände und erfahre, wann jeder Ort am besten zu sehen ist.' },
  title: 'Der Mond, genau wie er jetzt aussieht', lead: 'Ein Globus aus Messdaten der NASA, beleuchtet von der echten Sonne. Dreh ihn, folge einer Route oder komm herunter und spaziere zwischen den Bergen.',
  loading: 'Der Mond wird geladen…', finer: 'Feinere Details werden geladen…',
  canvas: 'Interaktiver Mondglobus. Pfeiltasten drehen ihn, Plus und Minus zoomen, eckige Klammern neigen die Ansicht, Enter nennt den Ort in der Mitte.',
  canvasWalk: 'Blick von der Mondoberfläche. W, A, S, D oder die Pfeiltasten bewegen dich, E steigt, Q sinkt, Umschalt ist schneller, Ziehen dreht den Kopf.',
  err: { webgl: 'Dieser Browser kann den Mond nicht in 3D zeigen (WebGL 2 fehlt). Zahlen, Suche, Routen und Kalender funktionieren weiter.', lost: 'Die Grafikkarte hat das Bild abgebrochen. Warte, bis es zurückkommt.', walk: 'Dieses Gelände konnte nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.', names: 'Die Namensliste konnte nicht geladen werden.', close: 'Schließen' },
  tools: { in: 'Hineinzoomen', out: 'Herauszoomen', near: 'Vorderseite', far: 'Rückseite', names: 'Namen', sky: 'Wie an meinem Himmel drehen', full: 'Vollbild', tilt: 'Ansicht neigen', light: 'Hilfslicht' },
  studyOn: 'Hilfslicht: Die Sonne steht seitlich von dir, nicht dort, wo sie wirklich ist.', studyOff: 'Zurück zur echten Sonne',
  time: { label: 'Zeit', now: 'Jetzt', live: 'Live', scrub: 'Zeit um bis zu 15 Tage verschieben', play: 'Abspielen', pause: 'Pause', back: 'Einen Tag zurück', fwd: 'Einen Tag vor', pick: 'Datum und Uhrzeit' },
  side: { now: 'Jetzt', walks: 'Routen', info: 'Ort' },
  phases: ['Neumond', 'Zunehmende Sichel', 'Erstes Viertel', 'Zunehmender Mond', 'Vollmond', 'Abnehmender Mond', 'Letztes Viertel', 'Abnehmende Sichel'],
  now: {
    lit: 'zu {n} % beleuchtet', age: 'Tag {n} nach Neumond', dist: 'Entfernung', distTopo: 'von deinem Ort', distGeo: 'vom Erdmittelpunkt', size: 'Größe am Himmel', bigger: '{n} % größer als im Mittel', smaller: '{n} % kleiner als im Mittel', average: 'mittlere Größe',
    lib: 'Libration', libText: { e: 'der Ostrand ist uns zugewandt', w: 'der Westrand ist uns zugewandt', n: 'der Norden ist uns zugewandt', s: 'der Süden ist uns zugewandt' }, libNone: 'fast genau frontal', alt: 'An deinem Himmel', up: '{a}° hoch, {d}', down: 'unter dem Horizont', rise: 'Aufgang', set: 'Untergang', none: 'nicht in den nächsten 3 Tagen', next: 'Nächste Phasen', apsis: { near: 'Der Erde am nächsten', far: 'Am weitesten von der Erde' },
    place: 'Gib deinen Ort an und sieh, wann der Mond aufgeht und wie hoch er steht.', zone: 'Zeiten in der Zeitzone deines Geräts ({z}).', events: 'Alle Mondereignisse',
  },
  dirs: ['im Norden', 'im Nordosten', 'im Osten', 'im Südosten', 'im Süden', 'im Südwesten', 'im Westen', 'im Nordwesten'],
  place: { title: 'Dein Ort', set: 'Ort angeben', change: 'Ändern', use: 'Meinen Standort verwenden', busy: 'Standort wird bestimmt…', city: 'Stadt', ph: 'Stadt eingeben', none: 'Diese Stadt steht nicht in der Liste. Gib die Koordinaten ein.', lat: 'Breite', lon: 'Länge', save: 'Speichern', remove: 'Entfernen', note: 'Er bleibt auf diesem Gerät und wird nirgendwohin gesendet.', denied: 'Dein Standort ist nicht verfügbar. Wähle eine Stadt oder gib Koordinaten ein.', bad: 'Breite von −90 bis 90, Länge von −180 bis 180.', here: 'Mein Standort' },
  search: { label: 'Ort auf dem Mond finden', ph: 'Krater, Meer, Landung…', clear: 'Löschen', none: 'Nichts gefunden. Versuch einen kürzeren Namen.', fuzzy: 'Kein genauer Treffer. Meintest du:' },
  types: { AA: 'Krater', SF: 'Nebenkrater', ME: 'Meer', OC: 'Ozean', SI: 'Bucht', LC: 'See', PA: 'Sumpf', MO: 'Berg oder Gebirge', VA: 'Tal', RI: 'Rille', RU: 'Steilhang', DO: 'Meeresrücken', CA: 'Kraterkette', PR: 'Kap', PL: 'Ebene', ST: 'Name eines Landeplatzes', LF: 'Objekt an einem Landeplatz', AL: 'Heller Wirbel' },
  ages: { Copernican: 'Kopernikanisch, jüngstes Zeitalter', Eratosthenian: 'Eratosthenisch', 'Upper Imbrian': 'Spätimbrisch', 'Lower Imbrian': 'Frühimbrisch', Nectarian: 'Nektarisch', 'pre-Nectarian': 'Pränektarisch, ältestes Zeitalter' },
  info: {
    empty: 'Tippe auf einen Krater, ein Meer oder einen Berg auf dem Globus oder suche nach dem Namen.', origin: 'Name', originEn: '(auf Englisch, wie bei der IAU)', kind: 'Art', size: 'Durchmesser', length: 'Länge', depth: 'Tiefe', depthNote: 'vom Rand zum Boden, eigene Messung aus LOLA-Höhen', age: 'Alter', height: 'Höhe', heightNote: 'über dem mittleren Radius von 1737,4 km', named: 'Name anerkannt', pos: 'Position', sun: 'Sonne dort', sunUp: '{a}° hoch', sunLow: '{a}° hoch, lange Schatten', sunDown: 'Nacht', letter: 'Krater mit Buchstaben heißen nach ihrem größeren Nachbarn.',
    see: 'Selbst ansehen', best: 'Nächster Sonnenaufgang dort', bestSee: 'Von dir aus gut zu sehen', noSee: 'In dieser Nacht steht der Mond bei dir nicht hoch genug am dunklen Himmel.', evening: 'Nächster Sonnenuntergang dort', lowSun: 'Tiefe Sonne hebt das Relief hervor. Deshalb wirkt ein Krater am besten kurz nach dem dortigen Sonnenaufgang oder vor dem Untergang.', plain: 'Eine dunkle Ebene ist immer zu sehen, wenn sie beleuchtet ist, am besten um Vollmond.', wake: 'Diesen Moment zeigen',
    zone: { near: '', edge: 'Der Ort liegt nahe am Rand der Scheibe, wir sehen ihn von der Seite.', libration: 'Der Ort liegt knapp hinter dem Rand. Nur eine günstige Libration bringt ihn in Sicht.', far: 'Der Ort liegt auf der Rückseite und ist von der Erde aus nie zu sehen.' },
    gear: { eye: 'Mit bloßem Auge sichtbar', binoculars: 'Im Fernglas 10× sichtbar', small: 'Kleines Teleskop, etwa 70 mm', medium: 'Teleskop mit etwa 150 mm', large: 'Teleskop ab 250 mm bei ruhiger Luft', none: 'Nur aus dem All', thin: 'Lang, aber schmal: versuch es mit einem Teleskop ab 100 mm bei tiefer Sonne', orbit: 'Zu klein für Teleskope auf der Erde' },
    gearNote: 'Schätzung aus der Größe am Himmel.', fly: 'Hinfliegen', walk: 'Hier spazieren', walkNear: 'In der Nähe spazieren', share: 'Link kopieren', copied: 'Link kopiert', gaz: 'Eintrag im IAU-Namensverzeichnis', sources: 'Quellen', close: 'Schließen',
    site: { date: 'Ankunft (UTC)', who: 'Wer', result: 'Ergebnis', pos: { seen: 'Position auf Bildern aus der Umlaufbahn gefunden', calc: 'Position berechnet, nicht durch Bilder bestätigt' }, archive: 'Start in unserem Archiv' },
  },
  routes: {
    tonight: ['An der Grenze zur Nacht', 'Große Krater, über denen die Sonne gerade tief steht'], apollo: ['Apollo-Landungen', 'Alle sechs Orte, an denen Menschen gingen'], seas: ['Die Meere', 'Ebenen aus dunkler Lava, mit bloßem Auge zu finden'], sights: ['Berge, Täler, Kurioses', 'Eine gerade Wand, Vulkane und ein Wirbel, den niemand erklären kann'], far: ['Die Rückseite', 'Was wir von der Erde aus nie sehen'], south: ['Zum Südpol', 'Ewiger Schatten, Eis und neue Landungen'],
  },
  tour: { stops: '{n} Stationen', start: 'Start', prev: 'Zurück', next: 'Weiter', end: 'Route beenden', of: '{i} von {n}', dark: 'Hier ist zu dieser Zeit Nacht.', wake: 'Zum nächsten Sonnenaufgang hier', study: 'Hilfslicht einschalten', down: 'Herunterkommen und spazieren', full: 'Der Mond ist fast voll, auf unserer Seite gibt es keine langen Schatten. Die Route zeigt deshalb Strahlen und dunkle Meere.', thin: 'Der Mond steht nahe Neumond und verschwindet im Sonnenlicht. Die Route zeigt, was die schmale Sichel beleuchtet.' },
  walk: { exit: 'Zurück zum Globus', up: 'Höher', down: 'Tiefer', stick: 'Bewegen', over: '{n} über dem Boden', level: 'Höhe {n}', facing: 'Blick nach {d}', earth: 'Erde finden', noEarth: 'Die Erde steht hier unter dem Horizont.', sun: 'Sonne {a}°', night: 'Nacht', loading: 'Gelände wird geladen…', hint: 'Zieh, um dich umzusehen. Bewegen: mit dem runden Pad oder mit W, A, S und D.', note: 'Höhen aus der Umlaufbahn gemessen, ein Punkt alle {n} m, nicht überhöht. Die feine Körnung am Boden ist gezeichnet.', edge: '' },
  sites: { title: 'Alles, was gelandet oder zerschellt ist', lead: 'Alle Missionen mit bekanntem Ort seit 1959.', all: 'Alle', soft: 'Sicher gelandet', people: 'Mit Menschen', lost: 'Zerschellt oder eingeschlagen', show: 'Zeigen', mission: 'Mission', date: 'Datum (UTC)', result: 'Ergebnis', place: 'Wo', archive: 'Start', note: 'Nicht aufgeführt: Sonden mit unbekanntem Ort, Raketenstufen und abgeworfene Aufstiegsstufen. Quelle: NASA NSSDCA, Liste vom 13. August 2025. Laut unserem Startarchiv gab es bis zum 14. Dezember 2026 keinen weiteren Landeversuch.' },
  about: {
    title: 'Was gemessen ist und was nicht', items: [
      ['Die Oberfläche', 'Die Farben stammen von der Weitwinkelkamera der NASA-Sonde Lunar Reconnaissance Orbiter, die Höhen von ihrem Laser-Höhenmesser. Der Globus hat alle 7,6 km einen Höhenwert und feinere Neigungen von etwa 1,3 km. Die Spaziergänge haben je nach Ort alle 60 bis 1900 m einen Höhenwert.'],
      ['Das Licht', 'Die Sonne steht dort, wo sie im gewählten Moment wirklich steht. Berge werfen Schatten, die aus denselben Höhen berechnet sind. Die Nachtseite ist leicht aufgehellt, damit der Erdschein zu sehen ist.'],
      ['Die Positionen', 'In deinem Browser berechnet und mit NASA JPL Horizons und dem US Naval Observatory verglichen: Entfernung auf 51 km, Phasen auf 1,4 Minuten, Auf- und Untergang auf eine halbe Minute genau, bezogen auf Meereshöhe.'],
      ['Was wir nicht wissen', 'Ein Alter steht nur dort, wo ein veröffentlichter Katalog es angibt. Die Kratertiefen sind eigene Messungen und können um einige hundert Meter von der Literatur abweichen.'],
    ],
    sources: 'Daten und Quellen',
  },
};
export const MOON_TEXT: Record<Lang, MoonText> = { en, pl, de };
/** Compass words used after "facing". */
export const FACING: Record<Lang, string[]> = {
  en: ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], pl: ['na północ', 'na północny wschód', 'na wschód', 'na południowy wschód', 'na południe', 'na południowy zachód', 'na zachód', 'na północny zachód'],
  de: ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'],
};

export const SOURCES: { name: string; url: string; use: Record<Lang, string>; licence: string }[] = [
  { name: 'NASA SVS, CGI Moon Kit', url: 'https://svs.gsfc.nasa.gov/4720/', use: { en: 'Colours (LROC WAC) and elevation of the globe (LOLA), by Ernie Wright, NASA Scientific Visualization Studio', pl: 'Kolory (LROC WAC) i wysokości globusa (LOLA), Ernie Wright, NASA Scientific Visualization Studio', de: 'Farben (LROC WAC) und Höhen des Globus (LOLA), Ernie Wright, NASA Scientific Visualization Studio' }, licence: 'NASA, public domain' },
  { name: 'SLDEM2015', url: 'https://pgda.gsfc.nasa.gov/products/54', use: { en: 'Terrain of the walks, LOLA and Kaguya (Barker et al. 2016)', pl: 'Teren spacerów, LOLA i Kaguya (Barker i in. 2016)', de: 'Gelände der Spaziergänge, LOLA und Kaguya (Barker et al. 2016)' }, licence: 'NASA PDS, public domain' },
  { name: 'LOLA GDR', url: 'https://pds-geosciences.wustl.edu/missions/lro/lola.htm', use: { en: 'Terrain near the south pole', pl: 'Teren koło bieguna południowego', de: 'Gelände am Südpol' }, licence: 'NASA PDS, public domain' },
  { name: 'Gazetteer of Planetary Nomenclature', url: 'https://planetarynames.wr.usgs.gov/', use: { en: 'Names, positions, sizes and origins, IAU and USGS', pl: 'Nazwy, położenia, rozmiary i pochodzenie nazw, IAU i USGS', de: 'Namen, Positionen, Größen und Herkunft, IAU und USGS' }, licence: 'public domain' },
  { name: 'Lunar Impact Crater Database', url: 'https://www.lpi.usra.edu/scientific-databases/', use: { en: 'Periods in which craters formed, Losiak et al., LPI 2015', pl: 'Okresy powstania kraterów, Losiak i in., LPI 2015', de: 'Entstehungszeiten der Krater, Losiak et al., LPI 2015' }, licence: 'cited' },
  { name: 'NASA NSSDCA', url: 'https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_artifact_impacts.html', use: { en: 'Landing and impact sites', pl: 'Miejsca lądowań i uderzeń', de: 'Lande- und Einschlagorte' }, licence: 'NASA, public domain' },
  { name: 'Astronomy Engine', url: 'https://github.com/cosinekitty/astronomy', use: { en: 'Positions of the Moon, Sun and planets, Don Cross', pl: 'Położenia Księżyca, Słońca i planet, Don Cross', de: 'Positionen von Mond, Sonne und Planeten, Don Cross' }, licence: 'MIT' },
  { name: 'JPL Horizons', url: 'https://ssd.jpl.nasa.gov/horizons/', use: { en: 'Check of distance, phase, libration and height', pl: 'Kontrola odległości, fazy, libracji i wysokości', de: 'Prüfung von Entfernung, Phase, Libration und Höhe' }, licence: 'NASA JPL' },
  { name: 'US Naval Observatory', url: 'https://aa.usno.navy.mil/data/', use: { en: 'Check of phases, rising and setting', pl: 'Kontrola faz, wschodów i zachodów', de: 'Prüfung von Phasen, Auf- und Untergang' }, licence: 'public domain' },
  { name: 'Natural Earth', url: 'https://www.naturalearthdata.com/', use: { en: 'List of cities', pl: 'Lista miast', de: 'Städteliste' }, licence: 'public domain' },
];
