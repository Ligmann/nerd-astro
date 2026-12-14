/// <reference lib="webworker" />
// Downloads the catalogue and computes all positions (SGP4/SDP4) outside the main thread.
import type { SatRec } from 'satellite.js';
import { satrecOf, unpack, type Catalog } from './catalog';
import { refine } from './groups';
import { RE, findPasses, stateAt } from './astro';
import type { FromWorker, ToWorker } from './protocol';

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const send = (m: FromWorker, transfer: Transferable[] = []) => ctx.postMessage(m, transfer);
let recs: (SatRec | null)[] = [];

async function load(url: string): Promise<Catalog> {
  const r = await fetch(url, { cache: 'no-cache' });     // asks the server if the file changed; unchanged = 304 without a body
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return unpack(await r.arrayBuffer());
}

async function init(live: string, snapshot: string) {
  let c: Catalog | null = null, source: 'live' | 'snapshot' = 'live';
  if (live) try { c = await load(live); } catch { c = null; }
  if (!c) { source = 'snapshot'; c = await load(snapshot); }
  const cat = refine(c), order = new Intl.Collator('en', { numeric: true });
  cat.rank = new Int32Array(cat.n);
  Array.from(cat.name.keys()).sort((a, b) => order.compare(cat.name[a], cat.name[b]) || a - b).forEach((i, r) => { cat.rank![i] = r; });
  recs = Array.from({ length: cat.n }, (_, i) => { try { return satrecOf(cat, i); } catch { return null; } });
  send({ type: 'catalog', catalog: cat, info: { source } });
}

function key(gen: number, t: number, pos: Float32Array, vel: Float32Array) {
  const t0 = performance.now();
  let bad = 0;
  for (let i = 0, j = 0; i < recs.length; i++, j += 3) {
    const r = recs[i], s = r && stateAt(r, t);
    if (!s) { pos[j] = pos[j + 1] = pos[j + 2] = vel[j] = vel[j + 1] = vel[j + 2] = 0; bad++; continue; }
    pos[j] = s.position.x / RE; pos[j + 1] = s.position.y / RE; pos[j + 2] = s.position.z / RE;
    vel[j] = s.velocity.x / RE; vel[j + 1] = s.velocity.y / RE; vel[j + 2] = s.velocity.z / RE;
  }
  send({ type: 'key', gen, t, pos, vel, ms: performance.now() - t0, bad }, [pos.buffer, vel.buffer]);
}

ctx.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data, n = recs.length * 3;
  if (m.type === 'init') init(m.live, m.snapshot).catch((x: Error) => send({ type: 'failed', message: x.message }));
  else if (m.type === 'key') key(m.gen, m.t, m.pos ?? new Float32Array(n), m.vel ?? new Float32Array(n));
  else {
    const r = recs[m.index];
    send({ type: 'passes', seq: m.seq, result: r ? findPasses(r, m.from, m.observer) : { kind: 'error' } });
  }
};
