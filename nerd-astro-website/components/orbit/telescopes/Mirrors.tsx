import type { Item } from '@/lib/orbit/telescopes';
import type { TelescopesText } from '@/lib/orbit/telescopes-text';
import { person, segments } from './Figure';

/** Diameter in metres (Gaia and Planck: the longer side). Values and sources: lib/orbit/telescopes.ts. */
const ROW: [key: string, d: number, h?: number][] = [['webb', 6.5], ['herschel', 3.5], ['hubble', 2.4], ['roman', 2.4], ['planck', 1.9, 1.5], ['gaia', 1.45, 0.5], ['kepler', 1.4], ['euclid', 1.2], ['spitzer', 0.85], ['pandora', 0.45], ['spherex', 0.2]];

export default function Mirrors({ items, t }: { items: Item[]; t: TelescopesText }) {
  return (
    <ul className="tel-mir" role="list">
      <li className="tel-mir__man" style={{ ['--d' as string]: 1.75 }}><svg viewBox="0 -1.75 0.48 1.75" aria-hidden="true">{person(0)}</svg><b>{t.mirrors.person}</b><small>{t.fig.note.match(/1[.,]75/)![0]} m</small></li>
      {ROW.map(([key, d, h = d]) => {
        const it = items.find((x) => x.key === key)!;
        return (
          <li key={key} style={{ ['--d' as string]: d }}>
            <svg viewBox={`${-d / 2} ${-h / 2} ${d} ${h}`} aria-hidden="true">
              {key === 'webb' ? segments(0, 0, 1.3).map((p) => <path key={p} className="f-g" d={p} />) : key === 'gaia' ? <rect className="f-g" x={-d / 2} y={-h / 2} width={d} height={h} rx="0.03" /> : <ellipse className="f-g" rx={d / 2} ry={h / 2} />}
              {(key === 'hubble' || key === 'roman') && <circle className="f-hole" r="0.3" />}
            </svg>
            <b>{it.name}</b><small>{it.mirror!.replace(/ ?\(.*\)/, '').split(', ')[0]}{it.group === 'ended' && <em>{t.mirrors.still}</em>}</small>
          </li>
        );
      })}
    </ul>
  );
}
