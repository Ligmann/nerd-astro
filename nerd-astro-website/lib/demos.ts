import type { Lang } from './site';

// Texts of the animated demos (illustrative examples, not live output).
export const DEMO: Record<Lang, {
  try: string; example: string;
  chat: { who: 'you' | 'ai' | 'tool'; text: string }[];
  pixel: { scan: string; hot: string; star: string; fixed: string };
  you: string;
  stretch: { raw: string; done: string; hint: string };
  planet: { frame: string; stack: string; sharp: string; keep: string; note: string };
  siril: {
    label: string; title: string; text: string; note: string; file: string;
    steps: Record<'background' | 'hotpixels' | 'cockpit' | 'clodeai', { log: string; extra?: string }>;
  };
}> = {
  en: {
    try: 'See it in action', example: 'Example session', you: 'You',
    chat: [
      { who: 'you', text: 'Evaluate the loaded stack and fix the background.' },
      { who: 'tool', text: 'statistics · background analysis · preview' },
      { who: 'ai', text: 'Background gradient 42 %, rising towards the lower right (city glow). Stars are round, FWHM 2.9 px. I will remove the gradient with an RBF model and protect the nebulae.' },
      { who: 'tool', text: 'nerd_background -method=rbf -mode=sub' },
      { who: 'ai', text: 'Done: gradient 0.3 %. The step is saved in the history, you can undo it any time.' },
    ],
    pixel: { scan: 'scanning…', hot: 'hot pixel', star: 'star · untouched', fixed: 'replaced with the neighbour median' },
    planet: { frame: 'Single video frame', stack: 'Stack of the best', sharp: 'Wavelets', keep: 'Keep the best', note: 'Drawn illustration, not a real photo.' },
    stretch: { raw: 'linear · raw stack', done: 'stretched', hint: 'Scroll: this is what a stretch does to a raw frame' },
    siril: {
      label: 'Inside Siril', title: 'Plugins at work, one window.',
      text: 'A short tour of what happens in Siril when the plugins get to work on a real stack. Pick a plugin below or let it play.',
      note: 'Illustration based on the author’s own M42 stack.', file: 'result_9000s.fit',
      steps: {
        background: { log: 'nerd_background: gradient 42.3 % → 0.3 % (rbf, sub, 161 samples)' },
        hotpixels: { log: 'nerd_hotpixels: 4 hot pixels replaced, 0 stars touched' },
        cockpit: { log: 'cockpit: zoom 240 %, navigator → Horsehead' },
        clodeai: { log: 'claude: evaluating stack…', extra: 'Background is flat now and the stars are round. Next: colour calibration with SPCC?' },
      },
    },
  },
  pl: {
    try: 'Zobacz w akcji', example: 'Przykładowa sesja', you: 'Ty',
    chat: [
      { who: 'you', text: 'Oceń załadowany stack i popraw tło.' },
      { who: 'tool', text: 'statystyki · analiza tła · podgląd' },
      { who: 'ai', text: 'Gradient tła 42 %, rośnie w prawy dolny róg (łuna miasta). Gwiazdy okrągłe, FWHM 2,9 px. Usunę gradient modelem RBF z ochroną mgławic.' },
      { who: 'tool', text: 'nerd_background -method=rbf -mode=sub' },
      { who: 'ai', text: 'Gotowe: gradient 0,3 %. Krok jest zapisany w historii, w każdej chwili możesz go cofnąć.' },
    ],
    pixel: { scan: 'skanowanie…', hot: 'hot pixel', star: 'gwiazda · nietknięta', fixed: 'zastąpiony medianą sąsiadów' },
    planet: { frame: 'Pojedyncza klatka', stack: 'Stack najlepszych', sharp: 'Falki', keep: 'Zostaw najlepsze', note: 'Rysowana ilustracja, nie prawdziwe zdjęcie.' },
    stretch: { raw: 'liniowy · surowy stack', done: 'rozciągnięty', hint: 'Przewiń: tak rozciąganie zmienia surową klatkę' },
    siril: {
      label: 'W środku Siril', title: 'Pluginy przy pracy, jedno okno.',
      text: 'Krótka wycieczka po tym, co dzieje się w Siril, gdy pluginy biorą się za prawdziwy stack. Wybierz plugin poniżej albo po prostu patrz.',
      note: 'Ilustracja na podstawie własnego stacka M42 autora.', file: 'result_9000s.fit',
      steps: {
        background: { log: 'nerd_background: gradient 42,3 % → 0,3 % (rbf, odejmowanie, 161 próbek)' },
        hotpixels: { log: 'nerd_hotpixels: zastąpiono 4 hot pixele, gwiazdy nietknięte' },
        cockpit: { log: 'cockpit: powiększenie 240 %, nawigator → Koński Łeb' },
        clodeai: { log: 'claude: oceniam stack…', extra: 'Tło jest już płaskie, gwiazdy okrągłe. Dalej kalibracja koloru SPCC?' },
      },
    },
  },
  de: {
    try: 'In Aktion sehen', example: 'Beispielsitzung', you: 'Du',
    chat: [
      { who: 'you', text: 'Bewerte den geladenen Stack und korrigiere den Hintergrund.' },
      { who: 'tool', text: 'Statistik · Hintergrundanalyse · Vorschau' },
      { who: 'ai', text: 'Hintergrundgradient 42 %, steigt nach rechts unten an (Stadtlicht). Sterne rund, FWHM 2,9 px. Ich entferne den Gradienten mit einem RBF-Modell und schütze die Nebel.' },
      { who: 'tool', text: 'nerd_background -method=rbf -mode=sub' },
      { who: 'ai', text: 'Fertig: Gradient 0,3 %. Der Schritt ist im Verlauf gespeichert und jederzeit rückgängig zu machen.' },
    ],
    pixel: { scan: 'Suche…', hot: 'Hotpixel', star: 'Stern · unberührt', fixed: 'durch Median der Nachbarn ersetzt' },
    planet: { frame: 'Einzelbild aus dem Video', stack: 'Stack der besten', sharp: 'Wavelets', keep: 'Die besten behalten', note: 'Gezeichnete Illustration, kein echtes Foto.' },
    stretch: { raw: 'linear · Roh-Stack', done: 'gestreckt', hint: 'Scrollen: Das macht eine Streckung mit einem Rohbild' },
    siril: {
      label: 'In Siril', title: 'Plugins bei der Arbeit, ein Fenster.',
      text: 'Ein kurzer Rundgang durch das, was in Siril passiert, wenn die Plugins einen echten Stack bearbeiten. Wähle unten ein Plugin oder schau einfach zu.',
      note: 'Illustration auf Basis des eigenen M42-Stacks des Autors.', file: 'result_9000s.fit',
      steps: {
        background: { log: 'nerd_background: Gradient 42,3 % → 0,3 % (RBF, Subtraktion, 161 Proben)' },
        hotpixels: { log: 'nerd_hotpixels: 4 Hotpixel ersetzt, 0 Sterne berührt' },
        cockpit: { log: 'cockpit: Zoom 240 %, Navigator → Pferdekopf' },
        clodeai: { log: 'claude: bewerte den Stack…', extra: 'Der Hintergrund ist jetzt flach, die Sterne sind rund. Als Nächstes Farbkalibrierung mit SPCC?' },
      },
    },
  },
};
