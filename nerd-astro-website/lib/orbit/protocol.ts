import type { Catalog, CatalogInfo } from './catalog';
import type { Observer, PassResult } from './astro';

export type ToWorker =
  | { type: 'init'; live: string; snapshot: string }
  | { type: 'key'; gen: number; t: number; pos?: Float32Array; vel?: Float32Array }
  | { type: 'passes'; seq: number; index: number; from: number; observer: Observer };
export type FromWorker =
  | { type: 'catalog'; catalog: Catalog; info: CatalogInfo }
  | { type: 'failed'; message: string }
  /** Scene units: Earth radii and Earth radii per second. Objects without a valid position sit at 0,0,0 (inside the Earth). */
  | { type: 'key'; gen: number; t: number; pos: Float32Array; vel: Float32Array; ms: number; bad: number }
  | { type: 'passes'; seq: number; result: PassResult };
