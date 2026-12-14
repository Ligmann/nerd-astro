'use client';
import { useState } from 'react';
import Link from 'next/link';
import { coord, day } from '@/lib/moon/format';
import { RESULT, SITES, type LandSite, type Result } from '@/lib/moon/sites';
import { MOON_TEXT } from '@/lib/moon/text';
import type { Lang } from '@/lib/site';

const GROUP: Record<'all' | 'soft' | 'people' | 'lost', Result[] | null> = { all: null, soft: ['crew', 'rover', 'sample', 'soft', 'tipped'], people: ['crew'], lost: ['lost', 'crash', 'impact'] };
export default function Landings({ lang, archive, onShow }: { lang: Lang; archive: Record<string, string>; onShow: (s: LandSite) => void }) {
  const x = MOON_TEXT[lang].sites, [g, setG] = useState<keyof typeof GROUP>('all');
  const rows = [...SITES].sort((a, b) => b.date.localeCompare(a.date)).filter((s) => !GROUP[g] || GROUP[g]!.includes(s.result));
  return (
    <section className="section">
      <div className="wrap wrap--wide">
        <h2 className="h2">{x.title}</h2>
        <p className="lead">{x.lead}</p>
        <div className="mn-chips" role="group" aria-label={x.result}>{(Object.keys(GROUP) as (keyof typeof GROUP)[]).map((k) => <button key={k} type="button" aria-pressed={g === k} onClick={() => setG(k)}>{x[k]} <small>{k === 'all' ? SITES.length : SITES.filter((s) => GROUP[k]!.includes(s.result)).length}</small></button>)}</div>
        <div className="mn-table" tabIndex={0} role="region" aria-label={x.title}>
          <table>
            <thead><tr><th scope="col">{x.mission}</th><th scope="col">{x.date}</th><th scope="col">{x.result}</th><th scope="col">{x.place}</th><th scope="col"><span className="sr-only">{x.show}</span></th></tr></thead>
            <tbody>{rows.map((s) => <tr key={s.id}>
              <th scope="row">{s.name}<small>{s.who}</small></th><td>{day(lang, Date.parse(`${s.date}T12:00:00`))}</td><td><i className={`mn-dot is-${s.result}`} />{RESULT[lang][s.result]}</td><td>{coord(lang, s.lat, s.lon)}</td>
              <td className="mn-table__act"><button type="button" className="mn-btn" aria-label={`${x.show}: ${s.name}`} onClick={() => onShow(s)}>{x.show}</button>{archive[s.id] && <Link className="mn-btn" href={`/${lang}/launches/archive/${archive[s.id]}`} prefetch={false} aria-label={`${x.archive}: ${s.name}`}>{x.archive}</Link>}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="mn-small">{x.note}</p>
      </div>
    </section>
  );
}
