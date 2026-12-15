// Catalogue file format (written by scripts/fetch-orbit-data.mjs) and its decoded form.
import { json2satrec, type SatRec } from 'satellite.js';

export const CATS = ['station', 'starlink', 'constellation', 'nav', 'earth', 'science', 'active', 'inactive', 'rocket', 'debris'] as const;
export type Cat = (typeof CATS)[number];
export const CAT_COLOR: Record<Cat, string> = {
  station: '#ff7b54', starlink: '#6cb6ff', constellation: '#b392f0', nav: '#56d364', earth: '#39d3c5',
  science: '#ff8ac4', active: '#f0f6fc', inactive: '#e3b341', rocket: '#d9822b', debris: '#8b98a8',
};

/** Objects around the Earth that are in the satellite catalogue but not in this file, per type: [no orbit published, orbit not in the downloaded lists]. */
export type Missing = { pay: [number, number]; rocket: [number, number]; debris: [number, number] };

export type Raw = {
  v: number; generated: string; satcat: string; source: string; cats: string[]; owners: string[]; name: string; intl: string;
  id: number[]; cat: number[]; own: number[]; launch: (number | null)[]; rcs: number[];
  epoch: number[]; mm: number[]; ecc: number[]; inc: number[]; raan: number[]; argp: number[]; ma: number[]; bstar: number[];
  /** Since December 2026; older files do not have them. */
  status?: string; missing?: Missing;
};

/** Column-oriented catalogue: one index = one object. Numbers are exactly those of the source file. */
export type Catalog = {
  n: number; generated: number; satcat: number; owners: string[];
  name: string[]; intl: string[]; id: Int32Array; cat: Uint8Array; own: Int16Array;
  launch: Float64Array;  // ms, NaN = unknown
  rcs: Float32Array;     // radar cross-section in m², 0 = unknown
  epoch: Float64Array;   // microseconds since 2000-01-01 UTC
  mm: Float64Array; ecc: Float64Array; inc: Float64Array; raan: Float64Array; argp: Float64Array; ma: Float64Array; bstar: Float64Array;
  status?: string;       // one character per object, CelesTrak's operational status: + P B S X work, - does not, ? unknown
  missing?: Missing;
  same?: Int32Array;     // objects flying joined together: index of the first one, -1 = alone (see refine in groups.ts)
  rank?: Int32Array;     // place in the alphabetical order
};
export type CatalogInfo = { source: 'live' | 'snapshot' };

const Y2000 = Date.UTC(2000, 0, 1);
export const epochMs = (c: Catalog, i: number) => Y2000 + c.epoch[i] / 1000;

/** Works for a gzip file and for a server that already unpacked it on the way (Content-Encoding). */
export async function gunzip(buf: ArrayBuffer): Promise<string> {
  const b = new Uint8Array(buf);
  return b[0] === 0x1f && b[1] === 0x8b
    ? new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
    : new TextDecoder().decode(b);
}
export const unpack = async (buf: ArrayBuffer): Promise<Catalog> => decode(JSON.parse(await gunzip(buf)) as Raw);

export function decode(d: Raw): Catalog {
  if (d.v !== 1 || !Array.isArray(d.id) || d.id.length < 1) throw new Error('unknown catalogue format');
  const n = d.id.length;
  const scaled = (a: number[], k: number) => Float64Array.from(a, (x) => x / k);
  const sum = (a: number[]) => { let s = 0; return Float64Array.from(a, (x) => (s += x)); };
  const catMap = d.cats.map((c) => Math.max(0, CATS.indexOf(c as Cat)));
  return {
    n, generated: Date.parse(d.generated), satcat: Date.parse(d.satcat), owners: d.owners,
    name: d.name.split('\n'), intl: d.intl.split('\n'), id: Int32Array.from(sum(d.id)), cat: Uint8Array.from(d.cat, (x) => catMap[x]),
    own: Int16Array.from(d.own), launch: Float64Array.from(d.launch, (x) => (x === null ? NaN : x * 864e5)), rcs: Float32Array.from(d.rcs, (x) => x / 1e4),
    epoch: sum(d.epoch), mm: scaled(d.mm, 1e8), ecc: scaled(d.ecc, 1e8), inc: scaled(d.inc, 1e4), raan: scaled(d.raan, 1e4),
    argp: scaled(d.argp, 1e4), ma: scaled(d.ma, 1e4), bstar: Float64Array.from(d.bstar),
    status: typeof d.status === 'string' && d.status.length === n ? d.status : undefined, missing: d.missing,
  };
}

export function satrecOf(c: Catalog, i: number): SatRec {
  const us = c.epoch[i], sec = Math.floor(us / 1e6);
  const iso = new Date(Y2000 + sec * 1000).toISOString().slice(0, 19);
  return json2satrec({
    OBJECT_NAME: c.name[i], OBJECT_ID: c.intl[i], EPOCH: `${iso}.${String(us - sec * 1e6).padStart(6, '0')}`, MEAN_MOTION: c.mm[i], ECCENTRICITY: c.ecc[i],
    INCLINATION: c.inc[i], RA_OF_ASC_NODE: c.raan[i], ARG_OF_PERICENTER: c.argp[i], MEAN_ANOMALY: c.ma[i], EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: c.id[i], ELEMENT_SET_NO: 999, REV_AT_EPOCH: 0, BSTAR: c.bstar[i], MEAN_MOTION_DOT: 0, MEAN_MOTION_DDOT: 0,   // the model does not use the last two
  } as Parameters<typeof json2satrec>[0]);
}
