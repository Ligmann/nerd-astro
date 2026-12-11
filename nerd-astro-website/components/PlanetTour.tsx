'use client';
import { useState } from 'react';
import type { Lang } from '@/lib/site';
import Planet from './Planet';

/**
 * Click-through of the planets plugin's five tabs. The window on the right is a mock of the real
 * Qt window (labels and defaults from nerd_planets.py); German pages show the English UI, like the plugin.
 */
type Tr = { en: string; pl: string; de: string };

const TABS: { name: Tr; say: Tr }[] = [
  {
    name: { en: 'Source', pl: 'Źródło', de: 'Quelle' },
    say: {
      en: 'Drop in videos straight from disk, several at once. A dark takes the hot pixels out before anything else.',
      pl: 'Dodajesz nagrania prosto z dysku, kilka naraz. Dark zdejmuje hot pixele, zanim cokolwiek się zacznie.',
      de: 'Videos direkt von der Platte, mehrere auf einmal. Ein Dark entfernt die Hotpixel, bevor es losgeht.',
    },
  },
  {
    name: { en: 'Grade', pl: 'Ocena', de: 'Bewerten' },
    say: {
      en: 'Every frame gets a sharpness score. You see the curve and decide how many moments of good seeing to keep.',
      pl: 'Każda klatka dostaje ocenę ostrości. Widzisz krzywą i decydujesz, ile chwil dobrego seeingu zostawić.',
      de: 'Jedes Bild bekommt eine Schärfewertung. Du siehst die Kurve und entscheidest, wie viele gute Momente bleiben.',
    },
  },
  {
    name: { en: 'Stack', pl: 'Stack', de: 'Stack' },
    say: {
      en: 'The best frames are aligned on the planet and averaged. Red and blue are moved back onto green.',
      pl: 'Najlepsze klatki są wyrównane na planecie i uśrednione. Czerwony i niebieski wracają na zielony.',
      de: 'Die besten Bilder werden auf dem Planeten ausgerichtet und gemittelt. Rot und Blau rücken zurück auf Grün.',
    },
  },
  {
    name: { en: 'Wavelets', pl: 'Falki', de: 'Wavelets' },
    say: {
      en: 'Six sliders like Registax, with a live preview. No dark ring at the edge of the disc.',
      pl: 'Sześć suwaków jak w Registaxie, z podglądem na żywo. Bez ciemnej obwódki na brzegu tarczy.',
      de: 'Sechs Regler wie in Registax, mit Live-Vorschau. Kein dunkler Ring am Scheibenrand.',
    },
  },
  {
    name: { en: 'Save', pl: 'Zapis', de: 'Speichern' },
    say: {
      en: 'Linear stack and finished image as FITS, plus TIFF, PNG and a log of every frame if you want them.',
      pl: 'Liniowy stack i gotowy obraz w FITS, a jeśli chcesz, także TIFF, PNG i dziennik każdej klatki.',
      de: 'Linearer Stack und fertiges Bild als FITS, auf Wunsch dazu TIFF, PNG und ein Protokoll jedes Bildes.',
    },
  },
];

const RECIPES: { name: Tr; steps: Tr[] }[] = [
  {
    name: { en: 'Jupiter, colour camera', pl: 'Jowisz, kamera kolorowa', de: 'Jupiter, Farbkamera' },
    steps: [
      { en: '+ Video', pl: '+ Nagranie', de: '+ Video' },
      { en: 'CFA auto', pl: 'CFA auto', de: 'CFA auto' },
      { en: 'best 25 %', pl: 'najlepsze 25 %', de: 'beste 25 %' },
      { en: 'Planet preset', pl: 'falki „Planeta”', de: 'Preset „Planet“' },
    ],
  },
  {
    name: { en: 'A whole night', pl: 'Cała noc', de: 'Eine ganze Nacht' },
    steps: [
      { en: '+ Video × 4', pl: '+ Nagranie × 4', de: '+ Video × 4' },
      { en: 'set once', pl: 'ustaw raz', de: 'einmal einstellen' },
      { en: '▶ Process everything', pl: '▶ Zrób wszystko', de: '▶ Alles verarbeiten' },
    ],
  },
  {
    name: { en: 'Moon or Sun', pl: 'Księżyc albo Słońce', de: 'Mond oder Sonne' },
    steps: [
      { en: 'surface', pl: 'powierzchnia', de: 'Oberfläche' },
      { en: 'points 5×5', pl: 'punkty 5×5', de: 'Punkte 5×5' },
      { en: 'sigma', pl: 'sigma', de: 'Sigma' },
      { en: 'Moon / Sun preset', pl: 'falki „Księżyc”', de: 'Preset „Mond“' },
    ],
  },
  {
    name: { en: 'Just sharpen', pl: 'Tylko wyostrzyć', de: 'Nur schärfen' },
    steps: [
      { en: 'open a stack', pl: 'otwórz stack', de: 'Stack öffnen' },
      { en: 'tab 4', pl: 'zakładka 4', de: 'Reiter 4' },
      { en: 'Apply to the image', pl: 'Zastosuj do obrazu', de: 'Auf das Bild anwenden' },
    ],
  },
];

export default function PlanetTour({ lang, title, recipes }: { lang: Lang; title: string; recipes: string }) {
  const [tab, setTab] = useState(0);
  const pl = lang === 'pl';
  const u = (en: string, plText: string) => (pl ? plText : en);   // the plugin UI is EN / PL
  const box = (on: boolean) => <i className={on ? 'is-on' : ''} />;

  const views = [
    <>
      <div className="qcheck qradio">{box(false)}{u('Sequence loaded in Siril', 'Sekwencja wczytana w Siril')}</div>
      <div className="qcheck qradio">{box(true)}{u('Video files added here', 'Pliki nagrań dodane tutaj')}</div>
      <ul className="tour__files">
        <li className="is-on">jupiter_2026-11-02_2214.ser</li><li>saturn_2026-11-02_2251.avi</li><li>mars_2026-11-03_0107.mp4</li>
      </ul>
      <div className="qrow"><span className="qbtn">{u('+ Video…', '+ Nagranie…')}</span><span className="qbtn">{u('+ Folder…', '+ Folder…')}</span><span className="qbtn">{u('Remove', 'Usuń')}</span></div>
      <div className="qrow qrow--kv"><span>{u('From frame', 'Od klatki')}</span><span className="qspin">0</span><span>{u('to', 'do')}</span><span className="qspin">{u('end', 'koniec')}</span><span>CFA</span><span className="qsel">auto ▾</span></div>
      <div className="qrow qrow--kv"><span>Dark</span><span className="qinput">dark_gain300.ser</span></div>
    </>,
    <>
      <div className="qrow qrow--kv"><span>{u('Target', 'Cel')}</span><span className="qsel">{u('Planet (follow the disc)', 'Planeta (śledź tarczę)')} ▾</span></div>
      <div className="qrow qrow--kv"><span>{u('Measure', 'Miara')}</span><span className="qsel">{u('Laplacian', 'Laplasjan')} ▾</span></div>
      <div className="qcheck">{box(true)}{u('Reject a planet cut by the edge', 'Odrzuć planetę uciętą krawędzią')}</div>
      <svg className="tour__chart" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 40 L0 5 C8 7 16 10 25 14 C42 21 62 28 100 33 L100 40 Z" className="qpl__area" />
        <path d="M0 40 L0 5 C8 7 16 10 25 14 L25 40 Z" className="qpl__kept" />
        <path d="M25 1 V40" className="qpl__cut" />
      </svg>
      <div className="qrow qrow--kv"><span className="qsel">{u('best %', 'najlepsze %')} ▾</span><span className="qspin">25 %</span><span className="tour__muted">{u('300 of 1200 frames', '300 z 1200 klatek')}</span></div>
    </>,
    <>
      <div className="qrow qrow--kv"><span>{u('Alignment points', 'Punkty wyrównania')}</span><span className="qsel">{u('off (global)', 'wyłączone (globalne)')} ▾</span></div>
      <div className="qrow qrow--kv"><span>{u('Upsample', 'Powiększenie')}</span><span className="qsel">1× ▾</span></div>
      <div className="qrow qrow--kv"><span>{u('Method', 'Metoda')}</span><span className="qsel">{u('sigma-clipped mean', 'średnia z odrzucaniem sigma')} ▾</span><span className="qspin">2.5 σ</span></div>
      <div className="qcheck">{box(true)}{u('Normalise brightness', 'Wyrównaj jasność')}</div>
      <div className="qcheck">{box(true)}{u('Align R and B to G', 'Wyrównaj R i B do G')}</div>
      <p className="tour__log">{u('✓ Stacked 300 of 1200 frames · RGB shift R +0.0,−1.0 B +0.0,+1.0 px', '✓ Zestackowano 300 z 1200 klatek · przesunięcie RGB R +0.0,−1.0 B +0.0,+1.0 px')}</p>
    </>,
    <>
      <div className="qrow qrow--kv"><span className="qsel">{u('Planet (default)', 'Planeta (domyślnie)')} ▾</span><span className="qsel">{u('on luminance', 'na luminancji')} ▾</span></div>
      {[2.2, 1.6, 1.1, 1.0, 1.0, 1.0].map((g, i) => (
        <div key={i} className="qslider"><span>{i + 1}</span><i style={{ ['--v' as string]: `${((g - 0.5) / 7.5) * 100}%` }} /><b>{g.toFixed(2)}</b></div>
      ))}
      <div className="qcheck">{box(true)}{u('Anti-ringing at the limb', 'Ochrona przed ringingiem na brzegu')}</div>
    </>,
    <>
      <div className="qrow qrow--kv"><span>{u('Folder', 'Folder')}</span><span className="qinput">~/Astro/2026-11-02/planets</span></div>
      <div className="qcheck">{box(true)}PNG</div>
      <div className="qcheck">{box(false)}TIFF 16-bit</div>
      <div className="qcheck">{box(true)}{u('Quality log (CSV)', 'Dziennik jakości (CSV)')}</div>
      <ul className="tour__files tour__files--out">
        <li>jupiter_…_stack.fit</li><li className="is-on">jupiter_…_final.fit</li><li>jupiter_…_final.png</li><li>jupiter_…_quality.csv</li>
      </ul>
    </>,
  ];

  return (
    <div className="tour">
      <div className="head reveal"><p className="label">{title}</p></div>
      <div className="tour__grid reveal">
        <div className="tour__tabs" role="tablist" aria-label={title}>
          {TABS.map((tb, i) => (
            <button key={i} type="button" role="tab" id={`tour-t${i}`} aria-selected={tab === i} aria-controls="tour-panel"
              className={`tour__tab${tab === i ? ' is-on' : ''}`} onClick={() => setTab(i)}>
              <span className="tour__n">{i + 1}</span>
              <span className="tour__name">{tb.name[lang]}</span>
              <span className="tour__say">{tb.say[lang]}</span>
            </button>
          ))}
        </div>
        <p className="tour__say--m" aria-live="polite">{TABS[tab].say[lang]}</p>

        <div className="qwin qwin--planets tour__win" id="tour-panel" role="tabpanel" aria-labelledby={`tour-t${tab}`}>
          <div className="qwin__bar"><span className="code__dots"><i /><i /><i /></span><span>nerd_planets.py</span></div>
          <div className="qwin__body">
            <div className="qtabs">
              {[u('1 Source', '1 Źródło'), u('2 Grade', '2 Ocena'), '3 Stack', u('4 Wavelets', '4 Falki'), u('5 Save', '5 Zapis')].map((n, i) => (
                <span key={n} className={tab === i ? 'is-on' : ''}>{n}</span>
              ))}
            </div>
            <div className="tour__split">
              <div className="tour__controls" key={tab}>{views[tab]}</div>
              <div className="tour__view"><Planet className="tour__planet" sharp={tab >= 3} blur={tab >= 3 ? 0.3 : tab === 2 ? 1.2 : 2.6} /></div>
            </div>
            <div className="qrow"><span className="qbtn qbtn--main">{u('▶ Process everything (1 → 5)', '▶ Zrób wszystko (1 → 5)')}</span><span className="qbtn">Stop</span></div>
          </div>
        </div>
      </div>

      <div className="head reveal tour__rhead"><p className="label">{recipes}</p></div>
      <ul className="recipes reveal">
        {RECIPES.map((r) => (
          <li key={r.name.en}>
            <b>{r.name[lang]}</b>
            <span className="recipes__steps">
              {r.steps.map((s, i) => (
                <span key={i} className="recipes__step">{i > 0 && <i aria-hidden="true">→</i>}<span className="recipes__chip">{s[lang]}</span></span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
