'use client';
import type { Job } from './sky.worker';
import type { Best, Ev, Night, PlanetNight, RTS } from './plan';

let w: Worker | null = null, n = 0; const wait = new Map<number, { ok: (x: unknown) => void; no: (e: Error) => void; p?: (x: number) => void }>();
type Ask<T> = T extends { id: number } ? Omit<T, 'id'> : never;
function ask<R>(j: Ask<Job>, p?: (x: number) => void): Promise<R> {
  if (!w) { w = new Worker(new URL('./sky.worker.ts', import.meta.url), { type: 'module' }); w.onmessage = (e) => { const q = wait.get(e.data.id); if (!q) return; if ('p' in e.data) { q.p?.(e.data.p); return; } wait.delete(e.data.id); if (e.data.err) q.no(new Error(e.data.err)); else q.ok(e.data.r); }; w.onerror = () => { wait.forEach((q) => q.no(new Error('worker'))); wait.clear(); w = null; }; }
  return new Promise<R>((ok, no) => { const id = ++n; wait.set(id, { ok: ok as (x: unknown) => void, no, p }); w!.postMessage({ ...j, id }); });
}
const year = new Map<string, Promise<Ev[]>>();
export const workEvents = (j: Omit<Extract<Job, { do: 'events' }>, 'id' | 'do'>, p?: (x: number) => void) => { const k = `${j.place.lat.toFixed(3)}/${j.place.lon.toFixed(3)}/${j.from}/${j.to}`; let r = year.get(k); if (!r) { r = ask<Ev[]>({ do: 'events', ...j }, p); year.set(k, r); r.catch(() => year.delete(k)); } return r; };
export const workBest = (j: Omit<Extract<Job, { do: 'best' }>, 'id' | 'do'>) => ask<Best[]>({ do: 'best', ...j });
export const workRts = (j: Omit<Extract<Job, { do: 'rts' }>, 'id' | 'do'>) => ask<RTS[]>({ do: 'rts', ...j });
export const workPlanets = (j: Omit<Extract<Job, { do: 'planets' }>, 'id' | 'do'>) => ask<PlanetNight[]>({ do: 'planets', ...j });
export const workNights = (j: Omit<Extract<Job, { do: 'nights' }>, 'id' | 'do'>) => ask<Night[]>({ do: 'nights', ...j });
