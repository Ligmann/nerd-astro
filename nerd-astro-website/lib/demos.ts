import type { Lang } from './site';

// Texts of the animated demos (illustrative examples, not live output).
export const DEMO: Record<Lang, {
  try: string; example: string;
  chat: { who: 'you' | 'ai' | 'tool'; text: string }[];
  pixel: { scan: string; hot: string; star: string; fixed: string };
  you: string;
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
  },
};
