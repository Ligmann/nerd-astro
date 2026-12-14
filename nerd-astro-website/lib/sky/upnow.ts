// What stands above the horizon at one moment, as a list: the alternative to the picture, also for screen readers.
import { NELM, type SkyEngine, type Target } from './engine';
import { SOLAR, altaz, apparent, solar } from './ephem';
import { dsoMag } from './data';
import { targetName, type Catalog } from './objects';
import type { Lang } from '../site';
import { clamp } from './vec';

export type UpRow = { t: Target; name: string; mag: number | null; alt: number; az: number; g: 'planet' | 'star' | 'dso' | 'con' };
export function upNow(e: SkyEngine, cat: Catalog, l: Lang, bortle: number): UpRow[] {
  const f = e.f, out: UpRow[] = [], sun = altaz(f, solar(f, 'Sun', false).dir, false).alt, lim = sun > 0 ? -2 : sun > -6 ? 1 : sun > -12 ? 3 : clamp(NELM[bortle], 3.5, 6.5), free = (h: { alt: number; az: number }) => h.alt > Math.max(0, e.ground(h.az));
  for (const n of SOLAR) { const s = solar(f, n, false), h = altaz(f, s.dir); if (free(h) && s.mag < (n === 'Pluto' ? -9 : 8.5) && (sun < -6 || s.mag < lim)) { const t: Target = { kind: 'solar', name: n }; out.push({ t, name: targetName(t, l), mag: s.mag, ...h, g: 'planet' }); } }
  for (const [i] of cat.core.names) { const m = cat.stars.mag[i]; if (m > Math.min(lim, 2.6)) continue; const h = altaz(f, apparent(f, e.starDir(i, cat.stars))); if (free(h)) { const t = e.starTarget(i); out.push({ t, name: targetName(t, l), mag: m, ...h, g: 'star' }); } }
  if (sun < -9) for (const o of cat.dso) { const m = dsoMag(o); if (m === null || m > lim + 2.8 || !(o.m || o.c)) continue; const h = altaz(f, apparent(f, o.dir)); if (h.alt > 15 && free(h)) { const t: Target = { kind: 'dso', o, dir: o.dir }; out.push({ t, name: targetName(t, l), mag: m, ...h, g: 'dso' }); } }
  for (const id of Object.keys(cat.core.lines)) { const t = cat.con(id) as Extract<Target, { kind: 'con' }>, h = altaz(f, apparent(f, t.dir)); if (sun < -6 && h.alt > 20) out.push({ t, name: targetName(t, l), mag: null, ...h, g: 'con' }); }
  return out.sort((a, b) => (a.mag ?? -a.alt) - (b.mag ?? -b.alt));
}
