'use client';
import { useEffect, useState } from 'react';
import './link.css';
import type { Launch } from '@/lib/launches/data.mjs';
import { missionsOf, type Row } from '@/lib/trajectory/match';
import { u, type Lang } from '@/lib/site';

const T = {
  en: { view: 'View trajectory', record: 'See the mission', near: 'This flight stayed in Earth orbit.', live: 'See it live in orbit', sub: 'This was a short flight to space without reaching an orbit.', none: 'There is no published trajectory data for this flight.' },
  pl: { view: 'Zobacz trajektorię', record: 'Zobacz misję', near: 'Ten lot pozostał na orbicie Ziemi.', live: 'Zobacz na żywo na orbicie', sub: 'Był to krótki lot w kosmos bez wejścia na orbitę.', none: 'Nie opublikowano danych o torze tego lotu.' },
  de: { view: 'Flugbahn ansehen', record: 'Mission ansehen', near: 'Dieser Flug blieb in der Erdumlaufbahn.', live: 'Live in der Umlaufbahn ansehen', sub: 'Das war ein kurzer Flug ins All, ohne eine Umlaufbahn zu erreichen.', none: 'Für diesen Flug gibt es keine veröffentlichten Bahndaten.' },
};
const DEEP = /helio|lunar|moon|mars|venus|asteroid|sun-earth|l[12]$/i, SHORT = /suborbital/i;
let rows: Promise<Row[]> | null = null, sats: Promise<number[]> | null = null;
/** Pairs [minutes since the launch before, catalogue number], see scripts/fetch-trajectories.mjs. */
async function satellite(net: number): Promise<number | null> {
  const list = await (sats ??= fetch(u('/data/trajectories/earth.json')).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).catch((e) => { sats = null; throw e; }));
  const want = Math.round(net / 60); let at = 0, best: [number, number] | null = null;
  for (let i = 0; i < list.length; i += 2) { at += list[i]; const d = Math.abs(at - want); if (d <= 4 && (!best || d < best[0])) best = [d, list[i + 1]]; if (at > want + 5) break; }
  return best?.[1] ?? null;
}

/** In the details of a launch: the way to its flight path, to the live orbit, or a plain word that there is none. Nothing for failed and future launches without a mission. */
export default function TrajectoryLink({ l, lang, now }: { l: Launch; lang: Lang; now: number }) {
  const [found, setFound] = useState<Row[] | null>(null), [sat, setSat] = useState<number | null>(null), t = T[lang];
  const orbit = typeof l.orbit === 'string' ? l.orbit : '', flown = l.net < now && l.status === 'success';
  useEffect(() => {
    let off = false; setFound(null); setSat(null);
    (rows ??= import('@/data/trajectory/launches.json').then((m) => m.default as unknown as Row[])).then((r) => {
      if (off) return; const hit = missionsOf(l, r); setFound(hit);
      if (!hit.length && flown && !SHORT.test(orbit) && !DEEP.test(orbit)) satellite(l.net).then((n) => !off && setSat(n)).catch(() => {});
    }).catch(() => { rows = null; });
    return () => { off = true; };
  }, [l.id, l.net, orbit, flown]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!found) return null;
  if (found.length) return <p className="tj-go">{found.length > 1 && <span>{t.view}:</span>}{found.map((r) => <a key={r[0]} href={u(`/${lang}/launches/trajectories/?m=${r[0]}`)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.6" /><path d="M4 18C1 12 8 4 15 4.5M20 6c3 6-4 14-11 13.5" /></svg>{found.length > 1 ? r[1] : r[4] ? t.view : t.record}</a>)}</p>;
  if (!flown || !orbit || orbit === 'Unknown') return null;
  return <p className="tj-go">{SHORT.test(orbit) ? t.sub : DEEP.test(orbit) ? t.none : t.near}{sat && <> <a href={u(`/${lang}/orbit/?sat=${sat}`)}>{t.live}</a></>}</p>;
}
