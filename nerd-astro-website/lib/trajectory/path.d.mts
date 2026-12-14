export const AU: number;
export const LIGHT: number;
export function tdb(ms: number): number;
export function utc(min: number): number;
export class Writer { bytes: number[]; int(n: number): void }
export class Reader { constructor(bytes: Uint8Array); b: Uint8Array; i: number; int(): number }
export interface Unit { p: number; v: number }
export const UNIT: { sun: Unit; earth: Unit };
export const ROUGH: { sun: Unit; earth: Unit };
/** Times in minutes TDB since 1950, km and km/s, ecliptic J2000. */
export interface Path { t: Float64Array; p: Float64Array; v: Float64Array }
export interface Grid { t0: number; step: number; p: Float64Array }
/** [a km, e, i, node, argument of the closest point (degrees)] */
export type Elements = [number, number, number, number, number];
export type Vec = number[];
export function writePath(w: Writer, path: Path, unit: Unit): void;
export function readPath(r: Reader, unit: Unit): Path;
export function seek(t: Float64Array, x: number): number;
export function between(path: Path, i: number, j: number, x: number, out: Vec, vel?: Vec): Vec;
export function at(path: Path, x: number, out?: Vec, vel?: Vec): Vec | null;
export const BODY_UNIT: { sun: number; earth: number };
export function writeGrid(w: Writer, grid: Grid, unit: number): void;
export function readGrid(r: Reader, unit: number): Grid;
export function gridAt(g: Grid, x: number, out?: Vec): Vec;
export function onOrbit(el: Elements, E: number, out?: Vec): Vec;
export function kepler(M: number, e: number): number;
