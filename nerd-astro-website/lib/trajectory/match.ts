// Finds the launch of a mission in the launch archive and the other way round. Both lists come from different sources (Launch Library 2 and GCAT),
// so they are compared by launch time, rocket and mission name, never by position in the data.
import type { Launch } from '../launches/data.mjs';

/** id, name, launch time (ISO, minutes), rocket in GCAT, 1 = the page can draw its way */
export type Row = [id: string, name: string, launch: string, rocket: string, path: 0 | 1];
const words = (s: string) => new Set(s.toLowerCase().normalize('NFD').replace(/[̀-ͯ']/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^(the|and|of|no|mission|space|lunar|mars|moon|orbiter|lander|probe|demo|flight)$/.test(w)));
const FAMILY: [RegExp, string][] = [[/chang zheng|long march|^cz/i, 'cz'], [/falcon/i, 'falcon'], [/atlas/i, 'atlas'], [/delta/i, 'delta'], [/thor/i, 'delta'], [/titan/i, 'titan'], [/saturn/i, 'saturn'], [/shuttle|sts|discovery|atlantis/i, 'sts'], [/proton/i, 'proton'], [/soyuz|molniya|vostok|luna|8k7/i, 'r7'], [/ariane/i, 'ariane'], [/h-?ii|h-?2/i, 'h2'], [/^h-?3/i, 'h3'], [/pslv/i, 'pslv'], [/lvm|gslv/i, 'gslv'], [/electron/i, 'electron'], [/vulcan/i, 'vulcan'], [/sls|space launch system/i, 'sls'], [/new glenn/i, 'glenn'], [/vega/i, 'vega'], [/^m-?v|mu-?/i, 'mu'], [/n-?1/i, 'n1'], [/juno|jupiter/i, 'juno'], [/minotaur/i, 'minotaur'], [/athena/i, 'athena'], [/zenit/i, 'zenit'], [/pegasus/i, 'pegasus']];
const family = (s: string) => FAMILY.find(([r]) => r.test(s))?.[1] ?? s.toLowerCase();

/** Missions that flew with this launch. */
export function missionsOf(l: Pick<Launch, 'net' | 'mission' | 'name' | 'rocket'>, rows: Row[]): Row[] {
  const near = rows.filter((r) => Math.abs(Date.parse(`${r[2]}Z`) / 1000 - l.net) < 86400 * 1.2);
  if (!near.length) return [];
  const own = words(`${l.mission} ${l.name}`), rocket = family(l.rocket.name);
  return near.filter((r) => { const min = Math.abs(Date.parse(`${r[2]}Z`) / 1000 - l.net) / 60; return (min < 15 && family(r[3]) === rocket) || (family(r[3]) === rocket && [...words(r[1])].some((w) => own.has(w))); });
}
