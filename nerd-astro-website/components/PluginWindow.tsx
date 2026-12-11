import type { Plugin } from '@/lib/plugins';
import type { Lang } from '@/lib/site';
import Planet from './Planet';

/**
 * Stylised mock of the plugin's real Qt window, built from the labels and defaults in its source.
 * The plugins speak English and Polish, so German pages show the English UI.
 */
export default function PluginWindow({ p, lang, img, before, chat }: {
  p: Plugin; lang: Lang; img: string; before: string; chat: { you: string; tool: string; ai: string };
}) {
  const pl = lang === 'pl';
  const t = (en: string, plText: string) => (pl ? plText : en);
  const title = {
    clodeai: t('✦ Claude for Siril', '✦ Claude dla Siril'),
    cockpit: '✦ Nerd Astro Cockpit',
    hotpixels: t('✦ Hot pixel removal', '✦ Usuwanie hot pixeli'),
    background: t('✦ Gradient removal', '✦ Usuwanie gradientu'),
    planets: t('✦ Planetary processing', '✦ Obróbka planet'),
  }[p.slug];

  return (
    <div className={`qwin qwin--${p.slug}`} aria-hidden="true">
      <div className="qwin__bar"><span className="code__dots"><i /><i /><i /></span><span>{p.file}</span></div>
      <div className="qwin__body">
        <div className="qwin__head"><b>{title}</b><span className="qsel">{pl ? 'Polski' : 'English'} ▾</span></div>

        {p.slug === 'clodeai' && (
          <>
            <div className="qtabs">
              <span className="is-on">{t('Evaluate', 'Ocena')}</span><span>{t('Goal 🎯', 'Cel 🎯')}</span>
              <span>{t('⭐ Best result', '⭐ Najlepszy rezultat')}</span><span>{t('Learn', 'Nauka')}</span>
            </div>
            <div className="qchat">
              <p className="qmsg qmsg--you">{chat.you}</p>
              <p className="qmsg qmsg--tool">⚙ {chat.tool}</p>
              <p className="qmsg qmsg--think">{t('Claude is thinking...', 'Claude myśli...')}</p>
              <p className="qmsg qmsg--ai">{chat.ai}</p>
            </div>
            <div className="qrow"><span className="qinput">{t('Ask Claude…', 'Napisz do Claude…')}<i className="qcaret" /></span><span className="qbtn qbtn--main">{t('Send', 'Wyślij')}</span></div>
            <label className="qcheck"><i className="is-on" />{t('Ask before every Siril command / Python code', 'Pytaj przed każdą komendą Siril / kodem Python')}</label>
          </>
        )}

        {p.slug === 'cockpit' && (
          <>
            <div className="qnav" style={{ backgroundImage: `url(${img})` }}><span className="qnav__rect" /></div>
            <div className="qseg">{[t('Fit', 'Dopasuj'), '25%', '50%', '100%', '200%', '400%'].map((z, i) => <span key={z} className={i === 3 ? 'is-on' : undefined}>{z}</span>)}</div>
            <div className="qseg">{[t('Linear', 'Liniowy'), 'Autostretch', 'Asinh', 'Log', 'Histeq'].map((z, i) => <span key={z} className={i === 1 ? 'is-on' : undefined}>{z}</span>)}</div>
            <div className="qtabs qtabs--line">
              <span className="is-on">{t('Commands', 'Komendy')}</span><span>{t('Folders', 'Katalogi')}</span><span>{t('Plugins', 'Pluginy')}</span><span>{t('Shortcuts', 'Skróty')}</span>
            </div>
            <div className="qrow"><span className="qinput qinput--type">rmgreen<i className="qcaret" /></span><span className="qbtn">{t('Run', 'Uruchom')}</span></div>
          </>
        )}

        {p.slug === 'hotpixels' && (
          <>
            <fieldset className="qbox"><legend>{t('What to process', 'Co przetwarzać')}</legend>
              <label className="qradio"><i className="is-on" />{t('Current image', 'Aktualny obraz')}</label>
              <label className="qradio"><i />{t('Whole sequence (→ new hp_…)', 'Cała sekwencja (→ nowa hp_…)')}</label>
            </fieldset>
            <div className="qrow qrow--kv"><span>{t('Sensitivity k (σ):', 'Czułość k (σ):')}</span><span className="qspin">5.0</span><span>{t('Isolation:', 'Izolacja:')}</span><span className="qspin">0.5</span></div>
            <div className="qrow"><span className="qbtn">{t('Detect (preview)', 'Wykryj (podgląd)')}</span><span className="qbtn qbtn--main">{t('Remove hot pixels', 'Usuń hot pixele')}</span></div>
            <p className="qcap">{t('Strongest detected pixels: before → after', 'Najsilniejsze wykryte piksele: przed → po')}</p>
            <div className="qhp">
              {[0, 1, 2, 3].map((n) => (
                <div key={n} className="qhp__pair" style={{ ['--d' as string]: `${n * 0.25}s` }}>
                  <span className="qhp__tile qhp__tile--hot" /><span className="qhp__arrow">→</span><span className="qhp__tile" />
                </div>
              ))}
            </div>
          </>
        )}

        {p.slug === 'planets' && (
          <div className="qpl">
            <div className="qpl__side">
              <p className="qcap">{t('1 · Grade the frames', '1 · Oceń klatki')}</p>
              <svg className="qpl__chart" viewBox="0 0 100 40" preserveAspectRatio="none">
                <path d="M0 40 L0 6 C10 8 18 10 25 14 C40 20 60 28 100 33 L100 40 Z" className="qpl__area" />
                <path d="M0 40 L0 6 C10 8 18 10 25 14 L25 40 Z" className="qpl__kept" />
                <path d="M25 2 V40" className="qpl__cut" />
              </svg>
              <div className="qrow qrow--kv"><span>{t('Keep the best:', 'Zostaw najlepsze:')}</span><span className="qspin">25 %</span></div>
              <span className="qbtn qbtn--main">{t('Align and stack', 'Wyrównaj i zestackuj')}</span>
              <p className="qcap">{t('3 · Sharpen (wavelets)', '3 · Wyostrz (falki)')}</p>
              {[2.2, 1.6, 1.1, 1.0].map((g, i) => (
                <div key={i} className="qslider"><span>{i + 1}</span><i style={{ ['--v' as string]: `${((g - 0.5) / 7.5) * 100 * 2.2}%` }} /><b>{g.toFixed(2)}</b></div>
              ))}
            </div>
            <div className="qpl__view"><Planet className="qpl__planet" sharp blur={0.3} /></div>
          </div>
        )}
        {p.slug === 'background' && (
          <>
            <div className="qtri">
              <figure><span style={{ backgroundImage: `url(${before})` }} /><figcaption>{t('BEFORE', 'PRZED')}</figcaption></figure>
              <figure><span className="qtri__model" /><figcaption>{t('BACKGROUND MODEL', 'MODEL TŁA')}</figcaption></figure>
              <figure><span style={{ backgroundImage: `url(${img})` }} /><figcaption>{t('AFTER', 'PO')}</figcaption></figure>
            </div>
            <div className="qrow qrow--kv"><span>{t('Method:', 'Metoda:')}</span><span className="qsel">{t('RBF (flexible)', 'RBF (elastyczny)')} ▾</span><span>{t('Grid:', 'Siatka:')}</span><span className="qspin">16</span></div>
            <div className="qrow qrow--kv"><span>{t('Correction:', 'Korekcja:')}</span><span className="qsel">{t('Subtraction (light pollution, Moon)', 'Odejmowanie (światło, Księżyc)')} ▾</span></div>
            <div className="qrow"><span className="qbtn">{t('Analyse (preview)', 'Analizuj (podgląd)')}</span><span className="qbtn qbtn--main">{t('Remove gradient', 'Usuń gradient')}</span></div>
          </>
        )}
      </div>
    </div>
  );
}
