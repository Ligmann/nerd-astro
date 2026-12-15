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
  /** search results and link previews: a title (without " · Nerd Astro") when name + tagline is too long, a description of at most 200 characters */
  meta?: { title?: Partial<Text>; description?: Text };
}

export const PLUGINS: Plugin[] = [
  {
    slug: 'clodeai',
    meta: { description: {
      en: 'Claude works inside your running Siril: it runs commands, measures stars, background and noise, checks frames and can supervise a whole stacking session. With a Claude.ai plan or an API key.',
      pl: 'Claude pracuje w działającym Siril: uruchamia komendy, mierzy gwiazdy, tło i szum, ocenia klatki i może nadzorować całe stackowanie. Działa z subskrypcją Claude.ai albo z kluczem API.',
      de: 'Claude arbeitet in deinem laufenden Siril: führt Befehle aus, misst Sterne, Hintergrund und Rauschen, bewertet Frames und überwacht ganze Stacking-Sessions. Mit Claude.ai-Abo oder API-Schlüssel.',
    } },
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
    meta: { title: { de: 'Cockpit: Ein UX-Overlay für bequemeres Arbeiten in Siril' }, description: {
      en: 'A floating panel next to Siril: drag to pan a zoomed image, one-click zoom and display modes, a searchable command palette, recent folders and a shortcut cheat sheet.',
      pl: 'Pływający panel obok Siril: przesuwanie powiększonego obrazu przeciąganiem, powiększenie i tryby podglądu jednym kliknięciem, wyszukiwarka komend, ostatnie katalogi i ściąga skrótów.',
      de: 'Ein schwebendes Panel neben Siril: vergrößerte Bilder per Ziehen verschieben, Zoom und Anzeigemodi mit einem Klick, durchsuchbare Befehlspalette, letzte Ordner und Übersicht der Tastenkürzel.',
    } },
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
    meta: { description: {
      en: 'Finds isolated hot (and optionally dead) pixels and replaces them with the median of their neighbours. On raw Bayer frames it compares only pixels of the same colour. One image or a whole sequence.',
      pl: 'Wykrywa odizolowane gorące (i opcjonalnie martwe) piksele i zastępuje je medianą sąsiadów. Na surowych klatkach Bayera porównuje tylko piksele tego samego koloru. Jeden obraz albo cała sekwencja.',
      de: 'Findet isolierte heiße (und optional tote) Pixel und ersetzt sie durch den Median der Nachbarn. Bei Bayer-Rohbildern vergleicht es nur Pixel derselben Farbe. Für ein Bild oder eine ganze Sequenz.',
    } },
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
    meta: { title: { en: 'Gradient: removes light pollution and protects nebulae', de: 'Gradient: entfernt Lichtverschmutzung und schützt Nebel' }, description: {
      en: 'Models the background (city glow, the Moon, vignetting) from a grid of samples, skips stars and nebulae and removes it by subtraction or division. See before, model and after first.',
      pl: 'Modeluje tło (łunę miasta, Księżyc, winietowanie) z siatki próbek, pomija gwiazdy i mgławice i usuwa je odejmowaniem albo dzieleniem. Najpierw widzisz obraz przed, model tła i obraz po.',
      de: 'Modelliert den Hintergrund (Stadtlicht, Mond, Vignettierung) aus Stichproben, lässt Sterne und Nebel aus und entfernt ihn per Subtraktion oder Division. Vorher, Modell und Nachher siehst du zuerst.',
    } },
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
      en: 'Lucky imaging without leaving Siril. Add your planetary videos, keep the sharpest frames, stack them and bring out the detail with wavelets.',
      pl: 'Lucky imaging bez wychodzenia z Siril. Dodajesz nagrania planet, zostają najostrzejsze klatki, plugin je stackuje i wydobywa szczegóły falkami.',
      de: 'Lucky Imaging, ohne Siril zu verlassen. Planetenvideos hinzufügen, die schärfsten Bilder behalten, stacken und die Details mit Wavelets herausholen.',
    },
    features: {
      en: [
        'SER, AVI, MP4, MOV or a folder of frames, several videos in one go',
        'Planets, and the Moon or the Sun with alignment points',
        'Wavelets like Registax with a live preview',
        'FITS, TIFF and PNG, about 30 options remembered between sessions',
      ],
      pl: [
        'SER, AVI, MP4, MOV albo folder klatek, kilka nagrań za jednym razem',
        'Planety, a także Księżyc i Słońce z punktami wyrównania',
        'Falki jak w Registaxie, z podglądem na żywo',
        'FITS, TIFF i PNG, ok. 30 opcji zapamiętywanych między sesjami',
      ],
      de: [
        'SER, AVI, MP4, MOV oder ein Bildordner, mehrere Videos auf einmal',
        'Planeten, dazu Mond und Sonne mit Ausrichtungspunkten',
        'Wavelets wie in Registax, mit Live-Vorschau',
        'FITS, TIFF und PNG, rund 30 Optionen, zwischen Sitzungen gespeichert',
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
  },
];

export const pluginBySlug = (slug: string) => PLUGINS.find((p) => p.slug === slug);
