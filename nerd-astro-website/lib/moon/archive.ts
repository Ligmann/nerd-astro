import { launches, meta } from '../launches/server';
import { SITES } from './sites';

/** Build time: links from landing sites to the launch archive, only for launches the archive really has. */
export function archiveLinks(): Record<string, string> {
  const from = meta().from.slice(0, 10), out: Record<string, string> = {}, all = launches();
  const clean = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'");
  for (const s of SITES) {
    if (s.up < from) continue;
    const t = Date.parse(s.up) / 1000, near = all.filter((l) => Math.abs(l.net - t) < 3 * 86400);
    const hit = near.find((l) => clean(l.name).includes(clean(s.find)));
    if (hit) out[s.id] = `?launch=${hit.id}`;
  }
  return out;
}
