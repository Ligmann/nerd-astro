// Spacecraft at small bodies, from the catalogue of the trajectories page. Runs while the site is built, the result is a small list for the page.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOG } from '@/data/trajectory/catalog.mjs';

/** b: id of the small body, m: mission, k: what happened, t: date as in the source, km: distance, p: planned */
export interface Visit { b: string; m: string; n: string; k: string; t: string; km?: number; p?: 1 }
const ID: Record<string, string> = { mathilde: '253', eros: '433', braille: '9969', borrelly: '19p', annefrank: '5535', wild2: '81p', tempel1: '9p', gaspra: '951', ida: '243', itokawa: '25143', steins: '2867', lutetia: '21', cg: '67p', hartley2: '103p', arrokoth: '486958', vesta: '4', ceres: '1', ryugu: '162173', torifune: '98943', bennu: '101955', apophis: '99942', dinkinesh: '152830', donaldjohanson: '52246', eurybates: '3548', polymele: '15094', leucus: '11351', orus: '21900', patroclus: '617', halley: '1p', gz: '21p', gs: '26p', toutatis: '4179', kamooalewa: '469219', didymos: '65803', psyche: '16', pluto: '134340' };
export function visits(): Visit[] {
  const ix = JSON.parse(readFileSync(join(process.cwd(), 'public/data/trajectories/index.json'), 'utf8')) as { flights: Record<string, { small?: [string, string][]; passes?: { body: string; t: string; km: number }[] }> }, out: Visit[] = [];
  for (const c of CATALOG) {
    const had = new Set<string>();
    for (const e of c.events) { const b = ID[e.body ?? '']; if (!b || !e.t) continue; had.add(b); const plan = e.kind.startsWith('plan-'); out.push({ b, m: c.id, n: c.name, k: e.kind.replace('plan-', ''), t: e.t, ...(e.km ? { km: e.km } : {}), ...(plan ? { p: 1 as const } : {}) }); }
    for (const p of ix.flights[c.id]?.passes ?? []) if (p.body === 'pluto' && !had.has('134340')) { had.add('134340'); out.push({ b: '134340', m: c.id, n: c.name, k: 'flyby', t: p.t, km: p.km }); }
    for (const [s, t] of ix.flights[c.id]?.small ?? []) if (ID[s] && !had.has(ID[s])) out.push({ b: ID[s], m: c.id, n: c.name, k: 'flyby', t, ...(t > '2026-12-14' ? { p: 1 as const } : {}) });
  }
  return out.sort((a, b) => a.t.localeCompare(b.t));
}
