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
  guide?: { t: Text; items: List }[];   // everything the plugin can do, grouped like its window
  uses?: { t: Text; d: Text }[];        // typical sessions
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
      en: 'Lucky imaging without leaving Siril: load a video in Siril or add SER, AVI, MP4 or MOV files right in the window, even several at once. It grades every frame, keeps the sharpest, aligns them on the planet (or with a grid of alignment points on the Moon and the Sun), stacks them, fixes the RGB dispersion and sharpens with Registax-style wavelets, with a live preview and about 30 options.',
      pl: 'Lucky imaging bez wychodzenia z Siril: wczytaj nagranie w Siril albo dodaj pliki SER, AVI, MP4 czy MOV prosto w oknie, nawet kilka naraz. Ocenia każdą klatkę, zostawia najostrzejsze, wyrównuje je na planecie (albo siatką punktów na Księżycu i Słońcu), stackuje, poprawia dyspersję RGB i wyostrza falkami jak w Registaxie, z podglądem na żywo i ok. 30 opcjami.',
      de: 'Lucky Imaging, ohne Siril zu verlassen: Video in Siril laden oder SER-, AVI-, MP4- oder MOV-Dateien direkt im Fenster hinzufügen, auch mehrere auf einmal. Bewertet jedes Bild, behält die schärfsten, richtet sie auf dem Planeten aus (oder mit einem Raster von Ausrichtungspunkten auf Mond und Sonne), stackt sie, korrigiert die RGB-Dispersion und schärft mit Wavelets wie in Registax, mit Live-Vorschau und rund 30 Optionen.',
    },
    features: {
      en: [
        'Videos straight from disk: SER (8/16-bit, auto byte order), AVI, MP4, MOV, MKV or a folder of frames; several in one batch',
        'Frame range and every n-th frame, Bayer pattern auto or manual, dark video subtracted before demosaicing',
        'Sharpness grade (Laplacian, gradient or local contrast) with the sorted quality curve; rejects clipped frames and a planet cut by the edge',
        'Best N % or best N frames, or mark them in the Siril sequence',
        'Sub-pixel alignment on the disc, optional 3×3 / 5×5 / 8×8 alignment points',
        'Mean or sigma-clipped stack, quality weighting, brightness normalisation, 1.5× / 2× upsampling',
        'R and B re-aligned to G, black point; 6-layer wavelets with per-layer denoise and anti-ringing',
        'Saturation, gamma, colour denoise; FITS, 16-bit TIFF, PNG and a CSV quality log',
      ],
      pl: [
        'Nagrania prosto z dysku: SER (8/16 bit, kolejność bajtów sama), AVI, MP4, MOV, MKV albo folder klatek; kilka naraz wsadowo',
        'Zakres klatek i co n-ta klatka, wzór Bayera sam albo ręcznie, dark odejmowany przed debayeringiem',
        'Ocena ostrości (Laplasjan, gradient albo kontrast lokalny) z krzywą jakości; odrzuca prześwietlone klatki i planetę uciętą krawędzią',
        'Najlepsze N % albo N klatek, albo zaznaczenie ich w sekwencji Siril',
        'Wyrównanie na tarczy z dokładnością do ułamka piksela, opcjonalnie punkty wyrównania 3×3 / 5×5 / 8×8',
        'Stack średni albo z odrzucaniem sigma, ważenie jakością, wyrównanie jasności, powiększenie 1,5× / 2×',
        'R i B dosunięte do G, punkt czerni; falki w 6 warstwach z odszumianiem i ochroną przed ringingiem',
        'Nasycenie, gamma, odszumianie koloru; FITS, TIFF 16-bit, PNG i dziennik jakości CSV',
      ],
      de: [
        'Videos direkt von der Platte: SER (8/16 Bit, Bytereihenfolge automatisch), AVI, MP4, MOV, MKV oder ein Bildordner; mehrere als Stapel',
        'Bildbereich und jedes n-te Bild, Bayer-Muster automatisch oder manuell, Dark-Video vor dem Debayern abgezogen',
        'Schärfebewertung (Laplace, Gradient oder lokaler Kontrast) mit sortierter Qualitätskurve; verwirft überbelichtete Bilder und einen vom Rand abgeschnittenen Planeten',
        'Beste N % oder beste N Bilder, oder in der Siril-Sequenz markieren',
        'Subpixelgenaue Ausrichtung auf der Scheibe, optional 3×3 / 5×5 / 8×8 Ausrichtungspunkte',
        'Mittelwert- oder Sigma-Clipping-Stack, Qualitätsgewichtung, Helligkeitsangleich, 1,5× / 2× Hochskalierung',
        'R und B auf G ausgerichtet, Schwarzpunkt; Wavelets in 6 Ebenen mit Entrauschen und Anti-Ringing',
        'Sättigung, Gamma, Farbentrauschen; FITS, 16-Bit-TIFF, PNG und ein CSV-Qualitätsprotokoll',
      ],
    },
    how: {
      en: [
        'The video is read directly (Siril does not have to convert it); a dark is subtracted and colour frames are demosaiced.',
        'Every frame is graded around the planet, independent of brightness; the best are aligned to a reference built from the sharpest, globally or patch by patch.',
        'The stack is averaged (optionally with sigma clipping), R and B are moved onto G, and the wavelets bring back the detail.',
      ],
      pl: [
        'Nagranie jest czytane bezpośrednio (Siril nie musi go konwertować); dark jest odejmowany, klatki kolorowe debayerowane.',
        'Każda klatka jest oceniana wokół planety, niezależnie od jasności; najlepsze są wyrównywane do wzorca z najostrzejszych, całe albo fragmentami.',
        'Stack jest uśredniany (opcjonalnie z odrzucaniem sigma), R i B dosuwane do G, a falki wydobywają szczegóły.',
      ],
      de: [
        'Das Video wird direkt gelesen (Siril muss es nicht konvertieren); ein Dark wird abgezogen, Farbbilder werden debayert.',
        'Jedes Bild wird um den Planeten bewertet, unabhängig von der Helligkeit; die besten werden an einer Referenz aus den schärfsten ausgerichtet, global oder Feld für Feld.',
        'Der Stack wird gemittelt (optional mit Sigma-Clipping), R und B auf G geschoben, und die Wavelets holen die Details zurück.',
      ],
    },
    window: { en: 'Scripts → nerd_planets', pl: 'Scripts → nerd_planets', de: 'Scripts → nerd_planets' },
    console: [
      'pyscript nerd_planets.py -stack',
      'pyscript nerd_planets.py -stack -file=/path/jupiter.ser -file=/path/saturn.avi',
      'pyscript nerd_planets.py -stack -target=surface -aps=5 -method=sigma',
      'pyscript nerd_planets.py -sharpen -w=2.2,1.6,1.1 -dn=0.3,0.15',
    ],
    stats: [
      { v: '~30', l: { en: 'options, remembered between runs', pl: 'opcji, zapamiętywanych między uruchomieniami', de: 'Optionen, zwischen Starts gespeichert' } },
      { v: '5', l: { en: 'kinds of source: Siril sequence, SER, AVI/MP4/MOV, image folder, batch', pl: 'rodzajów źródła: sekwencja Siril, SER, AVI/MP4/MOV, folder klatek, wsadowo', de: 'Quellarten: Siril-Sequenz, SER, AVI/MP4/MOV, Bildordner, Stapel' } },
      { v: '6', l: { en: 'wavelet layers, each with its own denoise', pl: 'warstw falek, każda z własnym odszumianiem', de: 'Wavelet-Ebenen, jede mit eigenem Entrauschen' } },
    ],
    guide: [
      {
        t: { en: '1 · Source', pl: '1 · Źródło', de: '1 · Quelle' },
        items: {
          en: [
            'Use the video or sequence already loaded in Siril, or add files in the window: SER, AVI, MP4, MOV, MKV.',
            'Add a whole folder of frames (FITS, TIFF, PNG, JPG), e.g. exported from FireCapture or SharpCap.',
            'Queue several videos (Jupiter, Saturn, Mars from one night) and process them in one go with the same settings.',
            'Use only part of a long video: from frame, to frame, every n-th frame for a quick test.',
            'Colour cameras: the Bayer pattern is read from the file, or pick RGGB / BGGR / GRBG / GBRG if the colours look wrong.',
            'Subtract a dark (a video or FITS recorded with the telescope covered) to get rid of hot pixels and amp glow.',
          ],
          pl: [
            'Użyj nagrania albo sekwencji wczytanej już w Siril albo dodaj pliki w oknie: SER, AVI, MP4, MOV, MKV.',
            'Dodaj cały folder klatek (FITS, TIFF, PNG, JPG), np. wyeksportowanych z FireCapture albo SharpCap.',
            'Ustaw w kolejce kilka nagrań (Jowisz, Saturn, Mars z jednej nocy) i przerób je za jednym razem z tymi samymi ustawieniami.',
            'Weź tylko część długiego nagrania: od klatki, do klatki, co n-tą klatkę do szybkiej próby.',
            'Kamery kolorowe: wzór Bayera jest czytany z pliku, albo wybierz RGGB / BGGR / GRBG / GBRG, jeśli kolory wyglądają źle.',
            'Odejmij dark (nagranie albo FITS przy zasłoniętym teleskopie), żeby pozbyć się hot pixeli i poświaty wzmacniacza.',
          ],
          de: [
            'Das in Siril geladene Video oder die Sequenz verwenden, oder Dateien im Fenster hinzufügen: SER, AVI, MP4, MOV, MKV.',
            'Einen ganzen Bildordner hinzufügen (FITS, TIFF, PNG, JPG), z. B. aus FireCapture oder SharpCap exportiert.',
            'Mehrere Videos einreihen (Jupiter, Saturn, Mars aus einer Nacht) und in einem Durchgang mit denselben Einstellungen verarbeiten.',
            'Nur einen Teil eines langen Videos nutzen: von Bild, bis Bild, jedes n-te Bild für einen schnellen Test.',
            'Farbkameras: das Bayer-Muster wird aus der Datei gelesen, oder RGGB / BGGR / GRBG / GBRG wählen, wenn die Farben falsch aussehen.',
            'Ein Dark abziehen (Video oder FITS mit abgedecktem Teleskop), um Hotpixel und Verstärkerglühen loszuwerden.',
          ],
        },
      },
      {
        t: { en: '2 · Grade and select', pl: '2 · Ocena i wybór', de: '2 · Bewerten und auswählen' },
        items: {
          en: [
            'Grade every frame by sharpness: Laplacian (fine detail), gradient (steadier on noise) or local contrast (Moon).',
            'See the sorted quality curve and where the cut-off falls before stacking anything.',
            'Keep the best N % or exactly the best N frames.',
            'Throw away frames where the planet is cut by the edge, and overexposed frames.',
            'Mark the chosen frames in the Siril sequence and stack them with Siril itself if you prefer.',
          ],
          pl: [
            'Oceń ostrość każdej klatki: Laplasjan (drobne szczegóły), gradient (stabilniejszy przy szumie) albo kontrast lokalny (Księżyc).',
            'Zobacz posortowaną krzywą jakości i miejsce odcięcia, zanim cokolwiek zestackujesz.',
            'Zostaw najlepsze N % albo dokładnie N najlepszych klatek.',
            'Wyrzuć klatki, w których planeta jest ucięta krawędzią, i klatki prześwietlone.',
            'Zaznacz wybrane klatki w sekwencji Siril i zestackuj je samym Siril, jeśli wolisz.',
          ],
          de: [
            'Jedes Bild nach Schärfe bewerten: Laplace (feine Details), Gradient (stabiler bei Rauschen) oder lokaler Kontrast (Mond).',
            'Die sortierte Qualitätskurve und die Schnittgrenze sehen, bevor etwas gestackt wird.',
            'Die besten N % oder genau die besten N Bilder behalten.',
            'Bilder verwerfen, in denen der Planet vom Rand abgeschnitten ist, und überbelichtete Bilder.',
            'Die gewählten Bilder in der Siril-Sequenz markieren und auf Wunsch mit Siril selbst stacken.',
          ],
        },
      },
      {
        t: { en: '3 · Align and stack', pl: '3 · Wyrównanie i stack', de: '3 · Ausrichten und stacken' },
        items: {
          en: [
            'Planet mode follows the disc as it drifts across the frame; surface mode uses the whole frame (Moon, Sun).',
            'Alignment points (3×3, 5×5, 8×8) fix the local wobble of seeing on large targets.',
            'Plain mean, or sigma clipping that removes satellites, cosmic hits and hot pixels.',
            'Let sharper frames count more, and even out brightness changes from passing haze.',
            'Upsample 1.5× or 2× while stacking when the planet is small and you have many frames.',
            'Atmospheric dispersion: red and blue are moved onto green automatically, the shift is shown in pixels.',
          ],
          pl: [
            'Tryb planety śledzi tarczę, gdy dryfuje po kadrze; tryb powierzchni bierze całą klatkę (Księżyc, Słońce).',
            'Punkty wyrównania (3×3, 5×5, 8×8) poprawiają lokalne falowanie seeingu na dużych obiektach.',
            'Zwykła średnia albo odrzucanie sigma, które usuwa satelity, promienie kosmiczne i hot pixele.',
            'Ostrzejsze klatki mogą liczyć się bardziej, a zmiany jasności od przelotnej mgiełki są wyrównywane.',
            'Powiększenie 1,5× albo 2× przy stackowaniu, gdy planeta jest mała, a klatek dużo.',
            'Dyspersja atmosferyczna: czerwony i niebieski są same dosuwane do zielonego, przesunięcie widać w pikselach.',
          ],
          de: [
            'Der Planetenmodus folgt der Scheibe, wenn sie durchs Bild driftet; der Oberflächenmodus nutzt das ganze Bild (Mond, Sonne).',
            'Ausrichtungspunkte (3×3, 5×5, 8×8) korrigieren das lokale Wabern des Seeings bei großen Objekten.',
            'Einfacher Mittelwert oder Sigma-Clipping, das Satelliten, kosmische Treffer und Hotpixel entfernt.',
            'Schärfere Bilder zählen stärker, Helligkeitsschwankungen durch Dunst werden ausgeglichen.',
            'Beim Stacken 1,5× oder 2× hochskalieren, wenn der Planet klein ist und viele Bilder vorliegen.',
            'Atmosphärische Dispersion: Rot und Blau werden automatisch auf Grün geschoben, die Verschiebung wird in Pixeln angezeigt.',
          ],
        },
      },
      {
        t: { en: '4 · Wavelets and finish', pl: '4 · Falki i wykończenie', de: '4 · Wavelets und Feinschliff' },
        items: {
          en: [
            'Six wavelet sliders like Registax, from 1 px detail to 32 px structures, each with its own denoise.',
            'Presets: gentle, planet, strong for poor seeing, Moon / Sun, or off.',
            'Live preview while you move the sliders, and a compare switch to see the plain stack.',
            'Anti-ringing keeps the dark halo off the limb; you set how much overshoot is allowed.',
            'Saturation, gamma and colour-only denoise to finish the picture.',
            'Use only the wavelets on any image open in Siril, e.g. a stack from AutoStakkert!; Undo reverts it.',
          ],
          pl: [
            'Sześć suwaków falek jak w Registaxie, od szczegółów 1 px do struktur 32 px, każdy z własnym odszumianiem.',
            'Gotowe ustawienia: delikatnie, planeta, mocno przy słabym seeingu, Księżyc / Słońce albo wyłączone.',
            'Podgląd na żywo przy przesuwaniu suwaków i przełącznik porównania z samym stackiem.',
            'Ochrona przed ringingiem nie dopuszcza ciemnej obwódki na brzegu tarczy; sam ustawiasz, ile przestrzelenia wolno.',
            'Nasycenie, gamma i odszumianie samego koloru na koniec.',
            'Same falki na dowolnym obrazie otwartym w Siril, np. stacku z AutoStakkert!; Undo cofa zmianę.',
          ],
          de: [
            'Sechs Wavelet-Regler wie in Registax, von 1-px-Details bis 32-px-Strukturen, jeder mit eigenem Entrauschen.',
            'Voreinstellungen: sanft, Planet, stark bei schlechtem Seeing, Mond / Sonne oder aus.',
            'Live-Vorschau beim Bewegen der Regler und ein Vergleichsschalter für den reinen Stack.',
            'Anti-Ringing hält den dunklen Saum vom Rand fern; wie viel Überschwingen erlaubt ist, stellst du ein.',
            'Sättigung, Gamma und reines Farbentrauschen zum Abschluss.',
            'Nur die Wavelets auf ein beliebiges in Siril geöffnetes Bild anwenden, z. B. einen Stack aus AutoStakkert!; Undo macht es rückgängig.',
          ],
        },
      },
      {
        t: { en: '5 · Save', pl: '5 · Zapis', de: '5 · Speichern' },
        items: {
          en: [
            'Always two FITS files: the linear stack for further work and the finished image.',
            'Optional 16-bit TIFF for other programs and PNG ready to share.',
            'Optional CSV quality log: score of every frame, whether it was used, its position and shift.',
            'Any output folder, and the result opens in Siril straight away if you want.',
            'All options are remembered for the next session; one click restores the defaults.',
            'Everything also runs from the Siril console or a script, with the same options as flags.',
          ],
          pl: [
            'Zawsze dwa pliki FITS: liniowy stack do dalszej pracy i gotowy obraz.',
            'Opcjonalnie TIFF 16-bit do innych programów i PNG gotowy do pokazania.',
            'Opcjonalnie dziennik jakości CSV: ocena każdej klatki, czy była użyta, jej położenie i przesunięcie.',
            'Dowolny folder zapisu, a wynik może od razu otworzyć się w Siril.',
            'Wszystkie opcje są zapamiętywane na następny raz; jednym kliknięciem wracają domyślne.',
            'Wszystko działa też z konsoli Siril albo skryptu, z tymi samymi opcjami jako flagami.',
          ],
          de: [
            'Immer zwei FITS-Dateien: der lineare Stack zum Weiterarbeiten und das fertige Bild.',
            'Optional 16-Bit-TIFF für andere Programme und PNG zum Teilen.',
            'Optional ein CSV-Qualitätsprotokoll: Wertung jedes Bildes, ob es verwendet wurde, Position und Verschiebung.',
            'Beliebiger Ausgabeordner, und das Ergebnis öffnet sich auf Wunsch gleich in Siril.',
            'Alle Optionen werden für das nächste Mal gespeichert; ein Klick stellt die Standardwerte wieder her.',
            'Alles läuft auch über die Siril-Konsole oder ein Skript, mit denselben Optionen als Flags.',
          ],
        },
      },
      {
        t: { en: 'In the window', pl: 'W oknie', de: 'Im Fenster' },
        items: {
          en: [
            'Five tabs in the order of the work, or one button that does it all.',
            'Big preview of the result that updates as you change the wavelets.',
            'Progress bar with the time left; Stop interrupts any step.',
            'Short tips on every option, with values to start from.',
            'Polish or English, switched in the corner of the window.',
          ],
          pl: [
            'Pięć zakładek w kolejności pracy albo jeden przycisk, który robi wszystko.',
            'Duży podgląd wyniku, odświeżany przy zmianie falek.',
            'Pasek postępu z pozostałym czasem; Stop przerywa każdy krok.',
            'Krótkie podpowiedzi przy każdej opcji, z wartościami na start.',
            'Polski albo angielski, przełączany w rogu okna.',
          ],
          de: [
            'Fünf Reiter in der Reihenfolge der Arbeit, oder ein Knopf, der alles erledigt.',
            'Große Vorschau des Ergebnisses, die sich beim Ändern der Wavelets aktualisiert.',
            'Fortschrittsbalken mit Restzeit; Stopp unterbricht jeden Schritt.',
            'Kurze Tipps zu jeder Option, mit Startwerten.',
            'Polnisch oder Englisch, umschaltbar in der Fensterecke.',
          ],
        },
      },
    ],
    uses: [
      {
        t: { en: 'Jupiter from a colour camera', pl: 'Jowisz z kamery kolorowej', de: 'Jupiter mit einer Farbkamera' },
        d: {
          en: 'Add the SER, leave CFA on auto, keep the best 20–30 %, stack, choose the “Planet” preset and Process everything. Red and blue fringes disappear on their own.',
          pl: 'Dodaj SER, zostaw CFA na auto, zostaw najlepsze 20–30 %, zestackuj, wybierz ustawienie „Planeta” i kliknij Zrób wszystko. Czerwone i niebieskie obwódki znikną same.',
          de: 'SER hinzufügen, CFA auf auto lassen, die besten 20–30 % behalten, stacken, die Voreinstellung „Planet“ wählen und alles verarbeiten. Rote und blaue Säume verschwinden von selbst.',
        },
      },
      {
        t: { en: 'A whole planetary night', pl: 'Cała noc planet', de: 'Eine ganze Planetennacht' },
        d: {
          en: 'Add all the videos at once, set the options one time and press Process everything. Each video gets its own stack, final image and PNG in the output folder.',
          pl: 'Dodaj wszystkie nagrania naraz, ustaw opcje raz i kliknij Zrób wszystko. Każde nagranie dostaje własny stack, gotowy obraz i PNG w folderze zapisu.',
          de: 'Alle Videos auf einmal hinzufügen, die Optionen einmal einstellen und alles verarbeiten. Jedes Video bekommt seinen eigenen Stack, ein fertiges Bild und ein PNG im Ausgabeordner.',
        },
      },
      {
        t: { en: 'Moon or Sun close-up', pl: 'Zbliżenie Księżyca albo Słońca', de: 'Mond- oder Sonnen-Nahaufnahme' },
        d: {
          en: 'Target “surface”, measure “local contrast”, alignment points 5×5 and sigma clipping, then the “Moon / Sun” preset.',
          pl: 'Cel „powierzchnia”, miara „kontrast lokalny”, punkty wyrównania 5×5 i odrzucanie sigma, potem ustawienie „Księżyc / Słońce”.',
          de: 'Ziel „Oberfläche“, Maß „lokaler Kontrast“, Ausrichtungspunkte 5×5 und Sigma-Clipping, dann die Voreinstellung „Mond / Sonne“.',
        },
      },
      {
        t: { en: 'Only the sharpening', pl: 'Tylko wyostrzanie', de: 'Nur das Schärfen' },
        d: {
          en: 'Already stacked in AutoStakkert! or Siril? Open the image in Siril, set the wavelets in tab 4 and apply them to the image; Undo is always there.',
          pl: 'Masz już stack z AutoStakkert! albo Siril? Otwórz obraz w Siril, ustaw falki w zakładce 4 i zastosuj je do obrazu; Undo zawsze działa.',
          de: 'Schon in AutoStakkert! oder Siril gestackt? Bild in Siril öffnen, die Wavelets in Reiter 4 einstellen und auf das Bild anwenden; Undo geht immer.',
        },
      },
    ],
  },
];

export const pluginBySlug = (slug: string) => PLUGINS.find((p) => p.slug === slug);
