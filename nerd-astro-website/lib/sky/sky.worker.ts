// Long calculations of the planner and the calendar, so that the page never stops.
import { bestOf, events, night, planetsOf, riseSet, type Cand, type Where } from './plan';
import type { Place } from './ephem';

export type Job = { id: number } & ({ do: 'events'; place: Place; from: number; to: number } | { do: 'best'; place: Place; t: number; list: Cand[]; ground: number[]; nelm: number; limit: number; photo: boolean } | { do: 'rts'; place: Place; t: number; list: Where[] } | { do: 'planets'; place: Place; t: number } | { do: 'nights'; place: Place; from: number; n: number });
const post = postMessage as (x: unknown) => void;
onmessage = (e: MessageEvent<Job>) => {
  const j = e.data;
  try {
    const r = j.do === 'events' ? events(j.place, j.from, j.to, (p) => post({ id: j.id, p })) : j.do === 'best' ? bestOf(j.place, j.t, j.list, { ground: (az) => j.ground[Math.round(az) % 360], nelm: j.nelm, limit: j.limit, photo: j.photo }) : j.do === 'planets' ? planetsOf(j.place, j.t) : j.do === 'nights' ? Array.from({ length: j.n }, (_, i) => night(j.place, j.from + i * 864e5)) : j.list.map((w) => riseSet(j.place, w, j.t));
    post({ id: j.id, r });
  } catch (x) { post({ id: j.id, err: String(x) }); }
};
