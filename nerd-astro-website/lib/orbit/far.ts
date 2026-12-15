// Craft farther away than the satellite catalogue reaches: near the Sun-Earth points L1 and L2, around the Moon, at other planets,
// on their way through the solar system and beyond it. Positions come from the files of the space probes page (public/data/trajectories/,
// made from NASA/JPL Horizons by scripts/fetch-trajectories.mjs before the build), so the browser asks no one else. Loaded only when the list is opened.
import { CATALOG } from '@/data/trajectory/catalog.mjs';
import { AU } from '../trajectory/path.mjs';
import { bodyAt, numbers, tdb, whereIs, type Mission, type World } from '../trajectory/data';

export const FAR_GROUPS = ['l1', 'l2', 'high', 'moon', 'planets', 'sun', 'out', 'retired', 'soon'] as const;
export type FarGroup = (typeof FAR_GROUPS)[number];
/** Groups whose craft are drawn on the globe: the farthest is about 1.6 million km away. */
export const NEAR_GROUPS: FarGroup[] = ['l1', 'l2', 'high'];

/** Key on the page "Station and telescopes" (lib/orbit/telescopes.ts) of a craft of the probes page. */
export const SCOPE_OF: Record<string, string> = { webb: 'webb', roman: 'roman', euclid: 'euclid', soho: 'soho', 'aditya-l1': 'aditya', gaia: 'gaia', tess: 'tess', spitzer: 'spitzer', kepler: 'kepler', herschel: 'herschel', planck: 'planck' };
/** Switched off, but still out there and still followed by Horizons. */
export const RETIRED = ['gaia', 'spitzer', 'kepler', 'herschel', 'planck', 'pioneer-10', 'pioneer-11'];
/** Craft that are not on the probes page: no published path. Texts: far-text.ts (EXTRA_TEXT). */
export type Extra = { id: string; name: string; by: string; group: FarGroup; launch?: string; planned?: string; rocket?: string; scope?: string; src: string };
export const EXTRA: Extra[] = [
  { id: 'srg', name: 'Spektr-RG', by: 'Roscosmos, DLR', group: 'l2', launch: '2019-07-13', rocket: 'Proton-M', scope: 'srg', src: 'https://russianspaceweb.com/spektr_rg.html' },
  // checked on 2026-12-15: not launched; planned for 2027 (Space.com, A. Jones, 19 January 2026)
  { id: 'xuntian', name: 'Xuntian (CSST)', by: 'CMSA', group: 'soon', planned: '2027', rocket: 'Long March 5B', src: 'https://www.space.com/astronomy/china-previews-how-powerful-its-new-xuntian-space-telescope-will-be-ahead-of-2027-launch-video' },
];

export type FarItem = { id: string; name: string; by: string; group: FarGroup; launch: number; rocket: string; planned?: string; m?: Mission; extra?: Extra; scope?: string; state: 'active' | 'unknown' | 'ended' | 'planned' };

/** Where a craft is in its own frame at time t (ms): one of the groups. */
export function groupOf(w: World, m: Mission, t: number): FarGroup {
  if (RETIRED.includes(m.id)) return 'retired';
  const stay = m.stays.find((s) => t >= s.from && t <= s.to);
  if (stay) return stay.body === 'moon' ? 'moon' : 'planets';
  const point = [...m.moments].reverse().find((e) => e.kind === 'point' && e.t <= t && !e.plan);
  if (point?.body === 'eml2') return 'moon';
  const x = whereIs(w, m, t);
  if (x && x.center === 'earth') {
    const r = Math.hypot(x.pos[0], x.pos[1], x.pos[2]);
    if (r < 1e6) return 'high';
    const s = bodyAt(w, 'sun', tdb(t), 'earth');
    return x.pos[0] * s[0] + x.pos[1] * s[1] + x.pos[2] * s[2] > 0 ? 'l1' : 'l2';
  }
  if (!x && point && (point.body === 'l1' || point.body === 'l2')) return point.body;
  const n = x ? numbers(w, m, t) : null;
  return n && n.sun > 40 * AU ? 'out' : m.dest === 'space' ? 'l2' : 'sun';
}

/** Every craft of the list at time t: working ones (also those that may still work), the retired ones that are still followed, the extras. */
export function farItems(w: World, t: number): FarItem[] {
  const out: FarItem[] = [];
  for (const c of CATALOG) {
    const m = w.by.get(c.id);
    if (!m || t < m.launch) continue;
    if (c.state === 'ended' && !RETIRED.includes(c.id)) continue;
    if (c.state === 'unknown' && !m.f.view && m.stays.some((s) => s.body === 'moon' && m.moments.some((e) => e.kind === 'land' && e.body === 'moon'))) {
      // landers on the Moon whose state is not confirmed are left to the Moon page; their relays stay
      if (!/queqiao/.test(c.id)) continue;
    }
    out.push({ id: c.id, name: c.name, by: c.by, group: groupOf(w, m, t), launch: m.launch, rocket: m.rocket, m, scope: SCOPE_OF[c.id], state: RETIRED.includes(c.id) ? 'ended' : c.state });
  }
  for (const e of EXTRA) out.push({ id: e.id, name: e.name, by: e.by, group: e.group, launch: e.launch ? Date.parse(`${e.launch}T12:00Z`) : NaN, rocket: e.rocket ?? '', planned: e.planned, extra: e, scope: e.scope, state: e.planned ? 'planned' : 'unknown' });
  return out;
}

/** km from the Earth and from the Sun at time t, null when nobody published the position. */
export function farNumbers(w: World, it: FarItem, t: number) {
  return it.m ? numbers(w, it.m, t) : null;
}

const E = 23.4392911 * Math.PI / 180, CE = Math.cos(E), SE = Math.sin(E);
/** Position seen from the centre of the Earth, km, in the equator frame of the globe (ecliptic J2000 turned by the obliquity). */
export function geoEquator(w: World, m: Mission, t: number): [number, number, number] | null {
  const x = whereIs(w, m, t);
  if (!x) return null;
  let p = x.pos;
  if (x.center === 'sun') { const e = bodyAt(w, 'earth', tdb(t), 'sun'); p = [p[0] - e[0], p[1] - e[1], p[2] - e[2]]; }
  return [p[0], p[1] * CE - p[2] * SE, p[1] * SE + p[2] * CE];
}
export function moonEquator(w: World, t: number): [number, number, number] {
  const p = bodyAt(w, 'moon', tdb(t), 'earth');
  return [p[0], p[1] * CE - p[2] * SE, p[1] * SE + p[2] * CE];
}
