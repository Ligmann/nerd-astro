import type { Lang } from '@/lib/site';
import type { Crew as CrewData } from '@/lib/orbit/paths';
import type { TelescopesText } from '@/lib/orbit/telescopes-text';

const MAX_AGE = 14 * 864e5;      // older lists are not shown: a crew change may have happened

/** People and ships at the Space Station, as of the last download by the server. */
export default function Crew({ t, lang, d }: { t: TelescopesText; lang: Lang; d?: CrewData }) {
  if (!d || Date.now() - d.at > MAX_AGE) return null;
  const day = (ms: number, year = false) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) }).format(ms);
  return (
    <div className="tel-crew">
      <section>
        <h3>{t.crew.title}: {d.crew.length}</h3>
        <ul>{d.crew.map(([name, agency]) => <li key={name}><b>{name}</b><span>{agency === 'RFSA' ? 'Roscosmos' : agency}</span></li>)}</ul>
      </section>
      <section>
        <h3>{t.crew.docked}: {d.docked.length}</h3>
        <ul>{d.docked.map(([ship, since]) => <li key={ship}><b>{ship.replace(/ \(.*\)/, '')}</b><span>{t.crew.since} {day(since)}</span></li>)}</ul>
      </section>
      <p className="tel-note">{t.crew.asOf} {day(d.at, true)}. {t.facts2.src}: Launch Library 2</p>
    </div>
  );
}
