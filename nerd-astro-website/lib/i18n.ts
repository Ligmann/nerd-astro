import type { Lang } from './site';

// All interface texts of the site, in English, Polish and German.
const en = {
  meta: {
    title: 'Nerd Astro · free plugins that upgrade Siril',
    description:
      'Open-source plugins for Siril: an AI assistant, a UX overlay, star-safe hot pixel removal and gradient removal. macOS, Windows and Linux.',
  },
  nav: { plugins: 'Plugins', install: 'Install', contribute: 'Contribute', github: 'GitHub', menu: 'Menu', lang: 'Language' },
  hero: {
    kicker: 'Open source · for Siril 1.4+',
    title1: 'Siril,',
    title2: 'upgraded.',
    lead:
      'Free plugins made by an astrophotographer for astrophotographers: an AI assistant that works inside Siril, a friendlier interface and tools that do one thing really well.',
    download: 'Download all plugins',
    github: 'Star on GitHub',
    badges: ['Free & GPL-3.0', 'macOS · Windows · Linux', 'English · Polski'],
    photo: 'M42, Running Man, Flame and Horsehead. Gradient removed with nerd-astro-background.',
  },
  plugins: {
    label: 'The plugins',
    title: 'Four plugins. One calmer night of processing.',
    more: 'Details',
    download: 'Download .py',
  },
  compare: {
    label: 'Real data, real result',
    title: 'Light pollution gone in one click.',
    text:
      'The same stack, the same stretch. Left: as it came out of stacking, washed out by a gradient. Right: after nerd-astro-background, with the nebulae protected. Drag the slider.',
    before: 'Before',
    after: 'After',
    stat: 'background gradient 42.3 % → 0.3 %',
  },
  why: {
    label: 'Why',
    title: 'Made for what Siril users actually complain about',
    items: [
      { t: 'Panning a zoomed image is hidden', d: 'Cockpit gives you a navigator: drag the rectangle, wheel to zoom.' },
      { t: '“A toolbox, not an interface”', d: 'Search every Siril command with its help, run it with Enter. Or just ask Claude.' },
      { t: 'Steep learning curve', d: 'Learning mode: Claude explains each step on your own data before doing it.' },
      { t: 'Full disk after a session', d: 'clodeAI deletes the temporary sequences it created as soon as a task ends.' },
      { t: 'Hot pixels vs. sharp stars', d: 'Detection that compares neighbours, so stars are never “repaired”.' },
      { t: 'Nothing is reproducible', d: 'Every step is saved with a history and a script that repeats it on another image.' },
    ],
  },
  install: {
    label: 'Install',
    title: 'Three steps, no terminal magic',
    steps: [
      { t: 'Download', d: 'Get the ZIP with all plugins and unpack it anywhere.' },
      { t: 'Run the installer', d: 'macOS / Linux: sh install.sh · Windows: double-click install.bat.' },
      { t: 'Reload in Siril', d: 'Scripts → Reload scripts. The plugins appear in the Scripts menu.' },
    ],
    req: 'Requires Siril 1.4 or newer with Python support. Siril installs the Python packages by itself on first start.',
    zip: 'Download ZIP',
    repo: 'or clone the repository',
  },
  contribute: {
    label: 'Contribute',
    title: 'Got an idea? Let’s build it together.',
    text:
      'Nerd Astro is open source and grows with the community. Propose a new plugin, suggest an improvement to an existing one or report a bug. The form opens a ready-made issue on GitHub (a free account is needed); nothing is sent anywhere else.',
    points: [
      'Pull requests welcome: fixes, new plugins, translations, tests on Windows and Linux',
      'Each plugin is a single Python file using the official sirilpy API',
      'Show your results, it is the best motivation',
    ],
    repo: 'Open the repository',
  },
  form: {
    type: 'What is it about?',
    types: { idea: 'New plugin idea', improve: 'Improve a plugin', bug: 'Something does not work' },
    plugin: 'Which plugin?',
    title: 'Short title',
    titlePh: { idea: 'e.g. Automatic star reduction', improve: 'e.g. Remember the navigator position', bug: 'e.g. Cockpit does not open on Windows' },
    desc: 'Describe it',
    descPh: {
      idea: 'What problem does it solve and how should it work?',
      improve: 'What should change and why?',
      bug: 'What happened and what did you expect? Siril version, OS, log…',
    },
    gear: 'Your equipment (optional)',
    gearPh: 'e.g. IMX585 OSC, 80 mm refractor, Bortle 6',
    submit: 'Continue on GitHub',
    copy: 'Copy text',
    copied: 'Copied',
    note: 'Opens GitHub in a new tab with everything filled in. You can still edit it there.',
    required: 'Please add a title and a description.',
  },
  footer: {
    tagline: 'Free plugins for Siril, made with love for dark skies.',
    license: 'GPL-3.0-or-later',
    notAffiliated: 'Not affiliated with the Siril team. Siril is a trademark of its authors.',
    source: 'Source code',
    issues: 'Ideas & issues',
  },
  page: {
    back: 'All plugins',
    features: 'What it does',
    how: 'How it works',
    usage: 'Use it',
    window: 'Window',
    console: 'Siril console',
    download: 'Download',
    single: 'Just this plugin',
    all: 'All plugins (ZIP)',
    readme: 'Full documentation on GitHub',
    other: 'Other plugins',
    copy: 'Copy',
    copied: 'Copied',
    file: 'File',
  },
  redirect: { choose: 'Choose your language' },
};

export type Dict = typeof en;

const pl: Dict = {
  meta: {
    title: 'Nerd Astro · darmowe pluginy, które ulepszają Siril',
    description:
      'Pluginy open source do Siril: asystent AI, nakładka UX, usuwanie hot pixeli bez ruszania gwiazd i usuwanie gradientu. macOS, Windows i Linux.',
  },
  nav: { plugins: 'Pluginy', install: 'Instalacja', contribute: 'Współpraca', github: 'GitHub', menu: 'Menu', lang: 'Język' },
  hero: {
    kicker: 'Open source · do Siril 1.4+',
    title1: 'Siril,',
    title2: 'na wyższym poziomie.',
    lead:
      'Darmowe pluginy od astrofotografa dla astrofotografów: asystent AI, który pracuje w Siril, przyjaźniejszy interfejs i narzędzia, które robią jedną rzecz naprawdę dobrze.',
    download: 'Pobierz wszystkie pluginy',
    github: 'Daj gwiazdkę na GitHubie',
    badges: ['Za darmo, GPL-3.0', 'macOS · Windows · Linux', 'English · Polski'],
    photo: 'M42, Running Man, Płomień i Koński Łeb. Gradient usunięty przez nerd-astro-background.',
  },
  plugins: {
    label: 'Pluginy',
    title: 'Cztery pluginy. Spokojniejsza noc przy obróbce.',
    more: 'Szczegóły',
    download: 'Pobierz .py',
  },
  compare: {
    label: 'Prawdziwe dane, prawdziwy efekt',
    title: 'Łuna miasta znika jednym kliknięciem.',
    text:
      'Ten sam stack, to samo rozciągnięcie. Po lewej: prosto ze stackowania, zalane gradientem. Po prawej: po nerd-astro-background, z ochroną mgławic. Przeciągnij suwak.',
    before: 'Przed',
    after: 'Po',
    stat: 'gradient tła 42,3 % → 0,3 %',
  },
  why: {
    label: 'Dlaczego',
    title: 'Zrobione pod to, na co naprawdę narzekają użytkownicy Siril',
    items: [
      { t: 'Przesuwanie powiększonego obrazu jest ukryte', d: 'Cockpit daje nawigator: przeciągasz prostokąt, kółkiem powiększasz.' },
      { t: '„Skrzynka z narzędziami, a nie interfejs”', d: 'Wyszukiwarka wszystkich komend Siril z opisem, uruchamianie Enterem. Albo po prostu zapytaj Claude.' },
      { t: 'Stroma krzywa uczenia', d: 'Tryb nauki: Claude tłumaczy każdy krok na Twoich danych, zanim go wykona.' },
      { t: 'Pełny dysk po sesji', d: 'clodeAI usuwa utworzone przez siebie sekwencje tymczasowe, gdy tylko skończy zadanie.' },
      { t: 'Hot pixele kontra ostre gwiazdy', d: 'Wykrywanie porównuje sąsiadów, więc gwiazdy nigdy nie są „naprawiane”.' },
      { t: 'Nic nie da się powtórzyć', d: 'Każdy krok jest zapisany razem z historią i skryptem, który powtórzy go na innym zdjęciu.' },
    ],
  },
  install: {
    label: 'Instalacja',
    title: 'Trzy kroki, bez magii w terminalu',
    steps: [
      { t: 'Pobierz', d: 'Ściągnij ZIP ze wszystkimi pluginami i rozpakuj go gdziekolwiek.' },
      { t: 'Uruchom instalator', d: 'macOS / Linux: sh install.sh · Windows: dwuklik na install.bat.' },
      { t: 'Przeładuj w Siril', d: 'Scripts → Reload scripts. Pluginy pojawią się w menu Scripts.' },
    ],
    req: 'Wymaga Siril 1.4 lub nowszego z obsługą Pythona. Pakiety Pythona Siril doinstaluje sam przy pierwszym uruchomieniu.',
    zip: 'Pobierz ZIP',
    repo: 'albo sklonuj repozytorium',
  },
  contribute: {
    label: 'Współpraca',
    title: 'Masz pomysł? Zbudujmy to razem.',
    text:
      'Nerd Astro jest open source i rośnie razem ze społecznością. Zaproponuj nowy plugin, ulepszenie istniejącego albo zgłoś błąd. Formularz otwiera gotowe zgłoszenie na GitHubie (potrzebne darmowe konto); nic nie jest wysyłane nigdzie indziej.',
    points: [
      'Pull requesty mile widziane: poprawki, nowe pluginy, tłumaczenia, testy na Windows i Linux',
      'Każdy plugin to jeden plik Pythona korzystający z oficjalnego API sirilpy',
      'Pokaż swoje zdjęcia, to najlepsza motywacja',
    ],
    repo: 'Otwórz repozytorium',
  },
  form: {
    type: 'Czego dotyczy?',
    types: { idea: 'Pomysł na nowy plugin', improve: 'Ulepszenie pluginu', bug: 'Coś nie działa' },
    plugin: 'Który plugin?',
    title: 'Krótki tytuł',
    titlePh: { idea: 'np. Automatyczna redukcja gwiazd', improve: 'np. Zapamiętuj pozycję nawigatora', bug: 'np. Cockpit nie otwiera się na Windows' },
    desc: 'Opisz to',
    descPh: {
      idea: 'Jaki problem rozwiązuje i jak powinien działać?',
      improve: 'Co powinno się zmienić i dlaczego?',
      bug: 'Co się stało, a czego się spodziewałeś? Wersja Siril, system, log…',
    },
    gear: 'Twój sprzęt (opcjonalnie)',
    gearPh: 'np. IMX585 OSC, refraktor 80 mm, Bortle 6',
    submit: 'Dokończ na GitHubie',
    copy: 'Kopiuj tekst',
    copied: 'Skopiowano',
    note: 'Otworzy GitHuba w nowej karcie z wypełnionymi polami. Tam możesz jeszcze wszystko poprawić.',
    required: 'Dodaj tytuł i opis.',
  },
  footer: {
    tagline: 'Darmowe pluginy do Siril, zrobione z miłości do ciemnego nieba.',
    license: 'GPL-3.0-or-later',
    notAffiliated: 'Projekt niezwiązany z zespołem Siril. Siril to znak należący do jego autorów.',
    source: 'Kod źródłowy',
    issues: 'Pomysły i zgłoszenia',
  },
  page: {
    back: 'Wszystkie pluginy',
    features: 'Co robi',
    how: 'Jak działa',
    usage: 'Jak używać',
    window: 'Okno',
    console: 'Konsola Siril',
    download: 'Pobierz',
    single: 'Tylko ten plugin',
    all: 'Wszystkie pluginy (ZIP)',
    readme: 'Pełna dokumentacja na GitHubie',
    other: 'Pozostałe pluginy',
    copy: 'Kopiuj',
    copied: 'Skopiowano',
    file: 'Plik',
  },
  redirect: { choose: 'Wybierz język' },
};

const de: Dict = {
  meta: {
    title: 'Nerd Astro · kostenlose Plugins, die Siril verbessern',
    description:
      'Open-Source-Plugins für Siril: ein KI-Assistent, ein UX-Overlay, sternschonende Hotpixel-Entfernung und Gradientenentfernung. macOS, Windows und Linux.',
  },
  nav: { plugins: 'Plugins', install: 'Installation', contribute: 'Mitmachen', github: 'GitHub', menu: 'Menü', lang: 'Sprache' },
  hero: {
    kicker: 'Open Source · für Siril 1.4+',
    title1: 'Siril,',
    title2: 'aufgerüstet.',
    lead:
      'Kostenlose Plugins von einem Astrofotografen für Astrofotografen: ein KI-Assistent, der direkt in Siril arbeitet, eine freundlichere Oberfläche und Werkzeuge, die eine Aufgabe richtig gut erledigen.',
    download: 'Alle Plugins herunterladen',
    github: 'Stern auf GitHub geben',
    badges: ['Kostenlos, GPL-3.0', 'macOS · Windows · Linux', 'Oberfläche: English · Polski'],
    photo: 'M42, Running Man, Flammen- und Pferdekopfnebel. Gradient entfernt mit nerd-astro-background.',
  },
  plugins: {
    label: 'Die Plugins',
    title: 'Vier Plugins. Eine entspanntere Nacht am Rechner.',
    more: 'Details',
    download: '.py herunterladen',
  },
  compare: {
    label: 'Echte Daten, echtes Ergebnis',
    title: 'Lichtverschmutzung weg mit einem Klick.',
    text:
      'Derselbe Stack, dieselbe Streckung. Links: direkt aus dem Stacking, vom Gradienten verwaschen. Rechts: nach nerd-astro-background, mit geschützten Nebeln. Zieh den Regler.',
    before: 'Vorher',
    after: 'Nachher',
    stat: 'Hintergrundgradient 42,3 % → 0,3 %',
  },
  why: {
    label: 'Warum',
    title: 'Gemacht für das, worüber Siril-Nutzer wirklich klagen',
    items: [
      { t: 'Verschieben eines vergrößerten Bildes ist versteckt', d: 'Cockpit bietet einen Navigator: Rechteck ziehen, mit dem Mausrad zoomen.' },
      { t: '„Ein Werkzeugkasten, keine Oberfläche“', d: 'Alle Siril-Befehle mit Hilfetext durchsuchen und mit Enter starten. Oder einfach Claude fragen.' },
      { t: 'Steile Lernkurve', d: 'Lernmodus: Claude erklärt jeden Schritt an deinen eigenen Daten, bevor er ihn ausführt.' },
      { t: 'Volle Festplatte nach einer Sitzung', d: 'clodeAI löscht die selbst erzeugten temporären Sequenzen, sobald eine Aufgabe fertig ist.' },
      { t: 'Hotpixel gegen scharfe Sterne', d: 'Die Erkennung vergleicht Nachbarpixel, Sterne werden also nie „repariert“.' },
      { t: 'Nichts ist reproduzierbar', d: 'Jeder Schritt wird mit Verlauf und einem Skript gespeichert, das ihn an einem anderen Bild wiederholt.' },
    ],
  },
  install: {
    label: 'Installation',
    title: 'Drei Schritte, ohne Terminal-Zauberei',
    steps: [
      { t: 'Herunterladen', d: 'Das ZIP mit allen Plugins laden und irgendwo entpacken.' },
      { t: 'Installer starten', d: 'macOS / Linux: sh install.sh · Windows: Doppelklick auf install.bat.' },
      { t: 'In Siril neu laden', d: 'Scripts → Reload scripts. Die Plugins erscheinen im Menü Scripts.' },
    ],
    req: 'Benötigt Siril 1.4 oder neuer mit Python-Unterstützung. Die Python-Pakete installiert Siril beim ersten Start selbst.',
    zip: 'ZIP herunterladen',
    repo: 'oder das Repository klonen',
  },
  contribute: {
    label: 'Mitmachen',
    title: 'Eine Idee? Lass sie uns gemeinsam bauen.',
    text:
      'Nerd Astro ist Open Source und wächst mit der Community. Schlag ein neues Plugin oder eine Verbesserung vor oder melde einen Fehler. Das Formular öffnet ein fertiges Issue auf GitHub (kostenloses Konto nötig); sonst wird nichts gesendet.',
    points: [
      'Pull Requests willkommen: Korrekturen, neue Plugins, Übersetzungen, Tests unter Windows und Linux',
      'Jedes Plugin ist eine einzelne Python-Datei mit der offiziellen sirilpy-API',
      'Zeig deine Ergebnisse, das ist die beste Motivation',
    ],
    repo: 'Repository öffnen',
  },
  form: {
    type: 'Worum geht es?',
    types: { idea: 'Idee für ein neues Plugin', improve: 'Plugin verbessern', bug: 'Etwas funktioniert nicht' },
    plugin: 'Welches Plugin?',
    title: 'Kurzer Titel',
    titlePh: { idea: 'z. B. Automatische Sternreduktion', improve: 'z. B. Navigator-Position merken', bug: 'z. B. Cockpit startet nicht unter Windows' },
    desc: 'Beschreibung',
    descPh: {
      idea: 'Welches Problem löst es und wie soll es funktionieren?',
      improve: 'Was soll sich ändern und warum?',
      bug: 'Was ist passiert, was hast du erwartet? Siril-Version, System, Log…',
    },
    gear: 'Deine Ausrüstung (optional)',
    gearPh: 'z. B. IMX585 OSC, 80-mm-Refraktor, Bortle 6',
    submit: 'Weiter auf GitHub',
    copy: 'Text kopieren',
    copied: 'Kopiert',
    note: 'Öffnet GitHub in einem neuen Tab mit allen Feldern ausgefüllt. Dort kannst du noch alles ändern.',
    required: 'Bitte Titel und Beschreibung angeben.',
  },
  footer: {
    tagline: 'Kostenlose Plugins für Siril, mit Liebe zum dunklen Himmel gemacht.',
    license: 'GPL-3.0-or-later',
    notAffiliated: 'Nicht mit dem Siril-Team verbunden. Siril ist eine Marke seiner Autoren.',
    source: 'Quellcode',
    issues: 'Ideen & Issues',
  },
  page: {
    back: 'Alle Plugins',
    features: 'Was es kann',
    how: 'So funktioniert es',
    usage: 'Verwendung',
    window: 'Fenster',
    console: 'Siril-Konsole',
    download: 'Download',
    single: 'Nur dieses Plugin',
    all: 'Alle Plugins (ZIP)',
    readme: 'Vollständige Dokumentation auf GitHub',
    other: 'Weitere Plugins',
    copy: 'Kopieren',
    copied: 'Kopiert',
    file: 'Datei',
  },
  redirect: { choose: 'Sprache wählen' },
};

export const DICTS: Record<Lang, Dict> = { en, pl, de };
export const dict = (lang: Lang) => DICTS[lang];
