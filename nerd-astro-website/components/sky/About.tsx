import { SKY, SOURCES } from '@/lib/sky/text';
import type { Lang } from '@/lib/site';

/** How to use the map, how exact it is and where the data come from. Static text. */
export default function About({ lang }: { lang: Lang }) {
  const a = SKY[lang].about, pub = { en: {} as Record<string, string>, pl: { 'public data': 'dane publiczne', 'cited data': 'dane cytowane', 'public domain': 'domena publiczna' } as Record<string, string>, de: { 'public data': 'öffentliche Daten', 'cited data': 'zitierte Daten', 'public domain': 'gemeinfrei' } as Record<string, string> }[lang];
  return (
    <section className="sk-about" id="sky-about"><div className="sk-about__in">
      <h2>{a.title}</h2>
      <div className="sk-about__cols">
        <div><h3>{a.how}</h3><ul>{a.howT.map((x) => <li key={x}>{x}</li>)}</ul><p>{a.offline}</p><p>{a.priv}</p></div>
        <div><h3>{a.keys}</h3><dl className="sk-keys">{a.keyT.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl></div>
        <div><h3>{a.acc}</h3><p>{a.accT}</p></div>
      </div>
      <h3>{a.src}</h3>
      <ul className="sk-src">{SOURCES.map(([n, by, lic, url]) => <li key={n}><a href={url} target="_blank" rel="noopener">{n}</a>{by && <span>{by}</span>}<small>{pub[lic] ?? lic}</small></li>)}</ul>
    </div></section>
  );
}
