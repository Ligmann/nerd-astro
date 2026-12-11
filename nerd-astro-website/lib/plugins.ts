import type { Lang } from './site';

type Text = Record<Lang, string>;
type List = Record<Lang, string[]>;

export interface Plugin {
  slug: string;
  dir: string;          // folder in the repository
  file: string;         // script name installed into Siril
  name: string;
  icon: 'ai' | 'cockpit' | 'pixel' | 'gradient' | 'planet';
  accent: string;       // CSS colour
  tagline: Text;
  summary: Text;
  features: List;
  how: List;
  window: Text;
  console: string[];
  stats: { v: string; l: Text }[];
}

export const PLUGINS: Plugin[] = [
  {
    slug: 'clodeai',
    dir: 'nerd-astro-clodeAI',
    file: 'claude.py',
    name: 'clodeAI',
    icon: 'ai',
    accent: '#ff7a59',
    tagline: {
      en: 'An AI assistant that works inside Siril',
      pl: 'Asystent AI, który pracuje w Siril',
      de: 'Ein KI-Assistent, der direkt in Siril arbeitet',
    },
    summary: {
      en: 'Claude gets full access to your running Siril: it runs commands, measures stars, background and noise, looks at the image and evaluates sequence frames. Ask in plain words, or let it supervise a whole stacking session. Works with a Claude.ai subscription through Claude Code, or with an API key.',
      pl: 'Claude dostaje pełny dostęp do działającego Siril: uruchamia komendy, mierzy gwiazdy, tło i szum, ogląda obraz i ocenia klatki sekwencji. Pytasz zwykłymi słowami albo pozwalasz mu nadzorować całe stackowanie. Działa z subskrypcją Claude.ai przez Claude Code albo z kluczem API.',
      de: 'Claude erhält vollen Zugriff auf dein laufendes Siril: führt Befehle aus, misst Sterne, Hintergrund und Rauschen, sieht sich das Bild an und bewertet Sequenz-Frames. Frag in normalen Worten oder lass ihn eine ganze Stacking-Session überwachen. Funktioniert mit einem Claude.ai-Abo über Claude Code oder mit einem API-Schlüssel.',
    },
    features: {
      en: [
        'Evaluate an image or sequence: SNR, gradients, FWHM, roundness, tilt, colour, clipping',
        'Supervise stacking from raw frames to the final stack, rejecting weak frames',
        'Goal mode: give a picture you like and it works round by round towards that look',
        'Best result mode: scores the image 0–100 and keeps improving until nothing helps',
        'Learning mode: explains every tool on your own data before using it',
        'Type while it works, see progress and time left for long jobs',
        'Every step saved with before/after view, history and a replayable script',
        'Cleans up its temporary sequences when a task ends, so your disk stays free',
      ],
      pl: [
        'Ocena zdjęcia lub sekwencji: SNR, gradienty, FWHM, okrągłość, tilt, kolor, obcięcia',
        'Nadzór nad stackowaniem od surowych klatek do stacka, z odrzucaniem słabych klatek',
        'Tryb celu: pokazujesz zdjęcie, które Ci się podoba, a Claude runda po rundzie dąży do tego efektu',
        'Tryb najlepszego rezultatu: ocenia obraz 0–100 i poprawia, dopóki coś to daje',
        'Tryb nauki: tłumaczy każde narzędzie na Twoich danych, zanim go użyje',
        'Pisanie w trakcie pracy, postęp i pozostały czas długich operacji',
        'Każdy krok zapisany z podglądem przed/po, historią i skryptem do powtórzenia',
        'Po zakończeniu zadania usuwa swoje sekwencje tymczasowe, więc dysk się nie zapycha',
      ],
      de: [
        'Bild oder Sequenz bewerten: SNR, Gradienten, FWHM, Rundheit, Verkippung, Farbe, Clipping',
        'Stacking von den Rohbildern bis zum Ergebnis überwachen, schwache Frames aussortieren',
        'Zielmodus: Zeig ein Bild, das dir gefällt, und er arbeitet sich Runde für Runde dorthin',
        'Bestes-Ergebnis-Modus: bewertet das Bild mit 0–100 und verbessert, solange es etwas bringt',
        'Lernmodus: erklärt jedes Werkzeug an deinen eigenen Daten, bevor er es nutzt',
        'Schreiben während der Arbeit, Fortschritt und Restzeit bei langen Aufgaben',
        'Jeder Schritt mit Vorher/Nachher, Verlauf und wiederholbarem Skript gespeichert',
        'Räumt nach jeder Aufgabe seine temporären Sequenzen auf, damit die Platte frei bleibt',
      ],
    },
    how: {
      en: [
        'The plugin exposes Siril as tools (commands, statistics, star and background analysis, image preview, Python) to Claude.',
        'With Claude Code the tools travel over a local, token-protected MCP bridge on 127.0.0.1; with an API key it talks to the Anthropic API directly.',
        'Claude reads every command’s log, checks the result and continues step by step; you can stop it or add notes at any time.',
      ],
      pl: [
        'Plugin udostępnia Claude Siril jako narzędzia: komendy, statystyki, analizę gwiazd i tła, podgląd obrazu, Python.',
        'Z Claude Code narzędzia idą przez lokalny, chroniony tokenem most MCP na 127.0.0.1; z kluczem API plugin rozmawia bezpośrednio z API Anthropic.',
        'Claude czyta log każdej komendy, sprawdza wynik i idzie krok po kroku; w każdej chwili możesz go zatrzymać albo coś dopisać.',
      ],
      de: [
        'Das Plugin stellt Claude Siril als Werkzeuge bereit: Befehle, Statistiken, Stern- und Hintergrundanalyse, Bildvorschau, Python.',
        'Mit Claude Code laufen die Werkzeuge über eine lokale, per Token geschützte MCP-Brücke auf 127.0.0.1; mit API-Schlüssel spricht es direkt mit der Anthropic-API.',
        'Claude liest das Log jedes Befehls, prüft das Ergebnis und geht Schritt für Schritt vor; du kannst jederzeit stoppen oder etwas ergänzen.',
      ],
    },
    window: { en: 'Scripts → claude', pl: 'Scripts → claude', de: 'Scripts → claude' },
    console: [
      'pyscript claude.py evaluate the loaded stack and suggest the next steps',
      'pyscript claude.py -best',
      'pyscript claude.py -learn how does registration work?',
      'pyscript claude.py -cleanup on',
      'pyscript claude.py -lang=pl',
    ],
    stats: [
      { v: '4', l: { en: 'work modes: evaluate, goal, best result, learning', pl: 'tryby pracy: ocena, cel, najlepszy rezultat, nauka', de: 'Arbeitsmodi: Bewertung, Ziel, bestes Ergebnis, Lernen' } },
      { v: '2', l: { en: 'ways to connect: Claude.ai subscription or API key', pl: 'sposoby połączenia: subskrypcja Claude.ai albo klucz API', de: 'Verbindungswege: Claude.ai-Abo oder API-Schlüssel' } },
      { v: 'auto', l: { en: 'clean-up of its temporary files', pl: 'sprzątanie własnych plików tymczasowych', de: 'Aufräumen der eigenen temporären Dateien' } },
    ],
  },
  {
    slug: 'cockpit',
    dir: 'nerd-astro-cockpit',
    file: 'nerd_cockpit.py',
    name: 'Cockpit',
    icon: 'cockpit',
    accent: '#6fd3ff',
    tagline: {
      en: 'A UX overlay that makes Siril nicer to drive',
      pl: 'Nakładka UX, z którą Siril obsługuje się przyjemniej',
      de: 'Ein UX-Overlay, mit dem sich Siril angenehmer bedienen lässt',
    },
    summary: {
      en: 'A floating panel next to Siril that fixes the most common annoyances: a navigator to pan a zoomed image by dragging, one-click zoom and display modes, a searchable command palette, recent folders and a shortcut cheat sheet.',
      pl: 'Pływający panel obok Siril, który usuwa najczęstsze bolączki: nawigator do przesuwania powiększonego obrazu przeciąganiem, powiększenia i tryby podglądu jednym kliknięciem, wyszukiwarka komend, ostatnie katalogi i ściąga skrótów.',
      de: 'Ein schwebendes Panel neben Siril, das die häufigsten Ärgernisse behebt: ein Navigator zum Verschieben eines vergrößerten Bildes per Ziehen, Zoom und Anzeigemodi mit einem Klick, eine durchsuchbare Befehlspalette, letzte Ordner und ein Spickzettel für Tastenkürzel.',
    },
    features: {
      en: [
        'Navigator: drag the view rectangle on the thumbnail to pan, wheel to zoom',
        'Zoom presets: fit, 25, 50, 100, 200, 400 %',
        'Display mode in one click: linear, autostretch, asinh, log, histeq, linked channels',
        'Command palette: search all Siril commands with their help, run with Enter',
        'Recent working directories and a launcher for the other Nerd Astro plugins',
        'Always on top, so it never hides behind Siril',
      ],
      pl: [
        'Nawigator: przeciągasz prostokąt widoku na miniaturze, kółkiem powiększasz',
        'Gotowe powiększenia: dopasuj, 25, 50, 100, 200, 400 %',
        'Tryb podglądu jednym kliknięciem: liniowy, autostretch, asinh, log, histeq, łączenie kanałów',
        'Paleta komend: wyszukiwarka wszystkich komend Siril z opisem, uruchamianie Enterem',
        'Ostatnie katalogi robocze i szybkie uruchamianie pozostałych pluginów Nerd Astro',
        'Zawsze na wierzchu, więc nie chowa się za Siril',
      ],
      de: [
        'Navigator: Ansichtsrechteck auf der Miniatur ziehen, mit dem Mausrad zoomen',
        'Zoomstufen: Einpassen, 25, 50, 100, 200, 400 %',
        'Anzeigemodus mit einem Klick: linear, Autostretch, Asinh, Log, Histeq, verknüpfte Kanäle',
        'Befehlspalette: alle Siril-Befehle mit Hilfetext durchsuchen, mit Enter starten',
        'Letzte Arbeitsordner und Starter für die anderen Nerd-Astro-Plugins',
        'Immer im Vordergrund, verschwindet nie hinter Siril',
      ],
    },
    how: {
      en: [
        'Siril lets scripts read and set the view offset and zoom. Cockpit measures the size of Siril’s image area once (fit → read → restore) and maps the thumbnail to it.',
        'Dragging the rectangle centres Siril’s view on that point in real time.',
        'Python cannot change mouse handling inside Siril’s own window, so the hand tool lives in the navigator.',
      ],
      pl: [
        'Siril pozwala skryptom odczytać i ustawić przesunięcie oraz powiększenie widoku. Cockpit raz mierzy rozmiar obszaru obrazu w Siril (dopasuj → odczyt → przywrócenie) i mapuje na niego miniaturę.',
        'Przeciąganie prostokąta na bieżąco ustawia widok Siril na środku tego miejsca.',
        'Python nie może zmienić obsługi myszy w samym oknie Siril, dlatego „łapka” działa w nawigatorze.',
      ],
      de: [
        'Siril erlaubt Skripten, Verschiebung und Zoom der Ansicht zu lesen und zu setzen. Cockpit misst einmal die Größe des Bildbereichs (Einpassen → Lesen → Wiederherstellen) und bildet die Miniatur darauf ab.',
        'Das Ziehen des Rechtecks zentriert die Siril-Ansicht in Echtzeit auf diesen Punkt.',
        'Python kann die Mausbedienung im Siril-Fenster selbst nicht ändern, deshalb sitzt das Hand-Werkzeug im Navigator.',
      ],
    },
    window: { en: 'Scripts → nerd_cockpit', pl: 'Scripts → nerd_cockpit', de: 'Scripts → nerd_cockpit' },
    console: ['pyscript nerd_cockpit.py', 'pyscript nerd_cockpit.py -selftest', 'pyscript nerd_cockpit.py -lang=pl'],
    stats: [
      { v: '6', l: { en: 'zoom presets, from fit to 400 %', pl: 'gotowych powiększeń, od dopasowania do 400 %', de: 'Zoomstufen, von Einpassen bis 400 %' } },
      { v: '6', l: { en: 'display modes in one click', pl: 'trybów podglądu jednym kliknięciem', de: 'Anzeigemodi mit einem Klick' } },
      { v: '1', l: { en: 'panel that stays on top of Siril', pl: 'panel, który zostaje nad oknem Siril', de: 'Panel, das über Siril bleibt' } },
    ],
  },
  {
    slug: 'hotpixels',
    dir: 'nerd-astro-hotpixels',
    file: 'nerd_hotpixels.py',
    name: 'Hot pixels',
    icon: 'pixel',
    accent: '#ff5f8f',
    tagline: {
      en: 'Hot pixel removal that never touches your stars',
      pl: 'Usuwanie hot pixeli, które nie rusza gwiazd',
      de: 'Hotpixel-Entfernung, die deine Sterne nie anrührt',
    },
    summary: {
      en: 'Finds single, isolated hot (and optionally dead) pixels and replaces them with the median of their neighbours. On raw Bayer frames it compares only pixels of the same colour. Works on one image or on a whole sequence.',
      pl: 'Wykrywa pojedyncze, odizolowane gorące (i opcjonalnie martwe) piksele i zastępuje je medianą sąsiadów. Na surowych klatkach z matrycą Bayera porównuje tylko piksele tego samego koloru. Działa na jednym obrazie albo całej sekwencji.',
      de: 'Findet einzelne, isolierte heiße (und optional tote) Pixel und ersetzt sie durch den Median ihrer Nachbarn. Bei Bayer-Rohbildern werden nur Pixel derselben Farbe verglichen. Funktioniert für ein Bild oder eine ganze Sequenz.',
    },
    features: {
      en: [
        '99–99.9 % of hot pixels found in tests, 0 stars touched',
        'CFA aware: works best on raw frames before debayering',
        'Preview with before/after tiles of the strongest pixels and red markers in Siril',
        'Whole sequence mode with progress and time left (new hp_ sequence)',
        'Undo in Siril, step recorded in the processing history',
      ],
      pl: [
        'W testach 99–99,9 % hot pixeli wykrytych, 0 dotkniętych gwiazd',
        'Rozumie CFA: najlepiej działa na surowych klatkach przed debayeringiem',
        'Podgląd z kafelkami przed/po najsilniejszych pikseli i czerwonymi znacznikami w Siril',
        'Tryb całej sekwencji z postępem i pozostałym czasem (nowa sekwencja hp_)',
        'Undo w Siril, krok zapisany w historii obróbki',
      ],
      de: [
        'In Tests 99–99,9 % der Hotpixel gefunden, 0 Sterne berührt',
        'CFA-fähig: am besten auf Rohbildern vor dem Debayering',
        'Vorschau mit Vorher/Nachher-Kacheln der stärksten Pixel und roten Markierungen in Siril',
        'Sequenzmodus mit Fortschritt und Restzeit (neue hp_-Sequenz)',
        'Rückgängig in Siril, Schritt im Bearbeitungsverlauf gespeichert',
      ],
    },
    how: {
      en: [
        'A pixel is hot only if it is brighter than the local median by k × noise,',
        'clearly brighter than its brightest neighbour,',
        'and its neighbours are not raised. A star always lifts its neighbours; a hot pixel does not.',
      ],
      pl: [
        'Piksel jest gorący tylko wtedy, gdy jest jaśniejszy od lokalnej mediany o k × szum,',
        'wyraźnie jaśniejszy od swojego najjaśniejszego sąsiada,',
        'a jego sąsiedzi nie są rozjaśnieni. Gwiazda zawsze podnosi sąsiednie piksele, hot pixel nie.',
      ],
      de: [
        'Ein Pixel gilt nur dann als heiß, wenn er um k × Rauschen heller als der lokale Median ist,',
        'deutlich heller als sein hellster Nachbar,',
        'und seine Nachbarn nicht angehoben sind. Ein Stern hebt immer seine Nachbarn an, ein Hotpixel nicht.',
      ],
    },
    window: { en: 'Scripts → nerd_hotpixels', pl: 'Scripts → nerd_hotpixels', de: 'Scripts → nerd_hotpixels' },
    console: ['pyscript nerd_hotpixels.py -run', 'pyscript nerd_hotpixels.py -run -sigma=6 -iso=0.5 -cold -cfa=auto', 'pyscript nerd_hotpixels.py -seq'],
    stats: [
      { v: '99 %+', l: { en: 'of hot pixels found in tests', pl: 'hot pixeli wykrytych w testach', de: 'der Hotpixel in Tests gefunden' } },
      { v: '0', l: { en: 'stars touched', pl: 'dotkniętych gwiazd', de: 'berührte Sterne' } },
      { v: 'CFA', l: { en: 'aware: works on raw Bayer frames', pl: 'działa na surowych klatkach Bayera', de: 'fähig: arbeitet auf Bayer-Rohbildern' } },
    ],
  },
  {
    slug: 'background',
    dir: 'nerd-astro-background',
    file: 'nerd_background.py',
    name: 'Gradient',
    icon: 'gradient',
    accent: '#b38bff',
    tagline: {
      en: 'Gradient and light-pollution removal that protects nebulae',
      pl: 'Usuwanie gradientu i łuny, które chroni mgławice',
      de: 'Gradienten- und Lichtverschmutzungsentfernung, die Nebel schützt',
    },
    summary: {
      en: 'Models the background (city glow, the Moon, vignetting) from a grid of samples, rejects stars and nebulae, and removes it by subtraction or division. Preview the before, the model and the after before touching your image.',
      pl: 'Modeluje tło (łunę miasta, Księżyc, winietowanie) z siatki próbek, odrzuca gwiazdy i mgławice, a potem usuwa je odejmowaniem albo dzieleniem. Zanim cokolwiek zmienisz, widzisz obraz przed, model tła i obraz po.',
      de: 'Modelliert den Hintergrund (Stadtlicht, Mond, Vignettierung) aus einem Raster von Stichproben, verwirft Sterne und Nebel und entfernt ihn per Subtraktion oder Division. Vorher, Modell und Nachher siehst du, bevor dein Bild verändert wird.',
    },
    features: {
      en: [
        'RBF (flexible) or polynomial model, subtraction or division',
        'Automatic rejection of stars, nebulae and galaxies, plus manual exclusions from a Siril selection',
        'Shows the samples in Siril: green used, red rejected',
        'Background colour neutralisation',
        'Gradient % before and after, whole-sequence mode (nbg_ sequence)',
      ],
      pl: [
        'Model RBF (elastyczny) albo wielomian, odejmowanie albo dzielenie',
        'Automatyczne odrzucanie gwiazd, mgławic i galaktyk oraz ręczne wykluczenia zaznaczeniem w Siril',
        'Pokazuje próbki w Siril: zielone użyte, czerwone odrzucone',
        'Neutralizacja koloru tła',
        'Gradient w % przed i po, tryb całej sekwencji (sekwencja nbg_)',
      ],
      de: [
        'RBF-Modell (flexibel) oder Polynom, Subtraktion oder Division',
        'Automatisches Verwerfen von Sternen, Nebeln und Galaxien sowie manuelle Ausschlüsse per Siril-Auswahl',
        'Zeigt die Stichproben in Siril: grün verwendet, rot verworfen',
        'Neutralisierung der Hintergrundfarbe',
        'Gradient in % vorher und nachher, Sequenzmodus (nbg_-Sequenz)',
      ],
    },
    how: {
      en: [
        'The image is split into a grid; in every cell stars are clipped and the median is the background sample.',
        'The model is fitted several times; samples much brighter than the model (nebulae, galaxies) are dropped.',
        'The final model is subtracted (light pollution) or divided out (vignetting), keeping the background level.',
      ],
      pl: [
        'Obraz jest dzielony na siatkę; w każdym polu gwiazdy są odcinane, a mediana to próbka tła.',
        'Model jest dopasowywany kilka razy; próbki dużo jaśniejsze od modelu (mgławice, galaktyki) wypadają.',
        'Gotowy model jest odejmowany (łuna) albo dzielony (winietowanie), z zachowaniem poziomu tła.',
      ],
      de: [
        'Das Bild wird in ein Raster geteilt; in jeder Zelle werden Sterne abgeschnitten, der Median ist die Hintergrundprobe.',
        'Das Modell wird mehrmals angepasst; Proben, die viel heller als das Modell sind (Nebel, Galaxien), fallen heraus.',
        'Das fertige Modell wird subtrahiert (Lichtverschmutzung) oder herausdividiert (Vignettierung), der Hintergrundpegel bleibt erhalten.',
      ],
    },
    window: { en: 'Scripts → nerd_background', pl: 'Scripts → nerd_background', de: 'Scripts → nerd_background' },
    console: [
      'pyscript nerd_background.py -run',
      'pyscript nerd_background.py -run -method=rbf -smooth=0.5 -grid=16 -tol=2 -mode=sub -neutral',
      'pyscript nerd_background.py -seq',
    ],
    stats: [
      { v: '0.3 %', l: { en: 'gradient left on the sample stack (from 42.3 %)', pl: 'gradientu zostało na przykładowym stacku (z 42,3 %)', de: 'Gradient übrig im Beispiel-Stack (von 42,3 %)' } },
      { v: '2', l: { en: 'models: flexible RBF or polynomial', pl: 'modele: elastyczny RBF albo wielomian', de: 'Modelle: flexibles RBF oder Polynom' } },
      { v: '2', l: { en: 'modes: subtraction (glow) or division (vignetting)', pl: 'tryby: odejmowanie (łuna) albo dzielenie (winieta)', de: 'Modi: Subtraktion (Licht) oder Division (Vignette)' } },
    ],
  },
  {
    slug: 'planets',
    dir: 'nerd-astro-planets',
    file: 'nerd_planets.py',
    name: 'Planets',
    icon: 'planet',
    accent: '#ffb35c',
    tagline: {
      en: 'Planetary video to a sharp image, inside Siril',
      pl: 'Z nagrania planety ostre zdjęcie, w samym Siril',
      de: 'Vom Planetenvideo zum scharfen Bild, direkt in Siril',
    },
    summary: {
      en: 'Lucky imaging without leaving Siril: grades every frame of a SER or AVI video, keeps the sharpest ones, aligns them on the planet with sub-pixel precision, stacks them, fixes the RGB dispersion and sharpens with Registax-style wavelets, with a live preview.',
      pl: 'Lucky imaging bez wychodzenia z Siril: ocenia każdą klatkę nagrania SER albo AVI, zostawia najostrzejsze, wyrównuje je na planecie z dokładnością do ułamka piksela, stackuje, poprawia dyspersję RGB i wyostrza falkami jak w Registaxie, z podglądem na żywo.',
      de: 'Lucky Imaging, ohne Siril zu verlassen: bewertet jedes Bild eines SER- oder AVI-Videos, behält die schärfsten, richtet sie subpixelgenau auf dem Planeten aus, stackt sie, korrigiert die RGB-Dispersion und schärft mit Wavelets wie in Registax, mit Live-Vorschau.',
    },
    features: {
      en: [
        'Sharpness grade for every frame, with the sorted quality curve and the cut-off',
        'Keep the best N %, or mark them in the Siril sequence and stack them with Siril',
        'Alignment on the planet’s disc, then sub-pixel phase correlation',
        'Red and blue re-aligned to green (atmospheric dispersion)',
        '6-layer à trous wavelets with per-layer denoise, on luminance, with anti-ringing at the limb',
        'Planet mode (follows the disc) or surface mode for the Moon and the Sun',
      ],
      pl: [
        'Ocena ostrości każdej klatki, z posortowaną krzywą jakości i odcięciem',
        'Zostaw najlepsze N % albo zaznacz je w sekwencji Siril i zestackuj samym Siril',
        'Wyrównanie na tarczy planety, potem korelacja fazowa z dokładnością do ułamka piksela',
        'Czerwony i niebieski dosunięte do zielonego (dyspersja atmosferyczna)',
        'Falki à trous w 6 warstwach z odszumianiem każdej, na luminancji, z ochroną przed ringingiem na brzegu tarczy',
        'Tryb planety (śledzi tarczę) albo powierzchni dla Księżyca i Słońca',
      ],
      de: [
        'Schärfebewertung für jedes Bild, mit sortierter Qualitätskurve und Schnittgrenze',
        'Die besten N % behalten oder in der Siril-Sequenz markieren und mit Siril stacken',
        'Ausrichtung auf die Planetenscheibe, dann subpixelgenaue Phasenkorrelation',
        'Rot und Blau werden auf Grün ausgerichtet (atmosphärische Dispersion)',
        'À-trous-Wavelets in 6 Ebenen mit Entrauschen je Ebene, auf der Luminanz, mit Anti-Ringing am Rand',
        'Planetenmodus (folgt der Scheibe) oder Oberflächenmodus für Mond und Sonne',
      ],
    },
    how: {
      en: [
        'Every frame is graded by the Laplacian energy around the planet, independent of brightness.',
        'The best frames are centred on the disc and aligned to a reference built from the sharpest ones.',
        'The stack is averaged, R and B are moved onto G, and the wavelets bring back the detail.',
      ],
      pl: [
        'Każda klatka dostaje ocenę z energii Laplasjanu wokół planety, niezależnie od jasności.',
        'Najlepsze klatki są centrowane na tarczy i wyrównywane do wzorca z najostrzejszych.',
        'Stack jest uśredniany, R i B dosuwane do G, a falki wydobywają szczegóły.',
      ],
      de: [
        'Jedes Bild wird nach der Laplace-Energie um den Planeten bewertet, unabhängig von der Helligkeit.',
        'Die besten Bilder werden auf die Scheibe zentriert und an einer Referenz aus den schärfsten ausgerichtet.',
        'Der Stack wird gemittelt, R und B auf G geschoben, und die Wavelets holen die Details zurück.',
      ],
    },
    window: { en: 'Scripts → nerd_planets', pl: 'Scripts → nerd_planets', de: 'Scripts → nerd_planets' },
    console: [
      'pyscript nerd_planets.py -stack',
      'pyscript nerd_planets.py -stack -best=15 -target=planet -cfa=auto',
      'pyscript nerd_planets.py -sharpen -w=2.2,1.6,1.1 -dn=0.3,0.15',
    ],
    stats: [
      { v: '2.3×', l: { en: 'lower error than the best single frame (synthetic test)', pl: 'mniejszy błąd niż najlepsza pojedyncza klatka (test syntetyczny)', de: 'kleinerer Fehler als das beste Einzelbild (synthetischer Test)' } },
      { v: '6', l: { en: 'wavelet layers, each with its own denoise', pl: 'warstw falek, każda z własnym odszumianiem', de: 'Wavelet-Ebenen, jede mit eigenem Entrauschen' } },
      { v: '±1 px', l: { en: 'RGB dispersion found and corrected in the test', pl: 'dyspersji RGB wykryte i poprawione w teście', de: 'RGB-Dispersion im Test erkannt und korrigiert' } },
    ],
  },
];

export const pluginBySlug = (slug: string) => PLUGINS.find((p) => p.slug === slug);
