// Small vector and matrix helpers. A matrix is an array of 9 numbers, row after row.
export type V = [number, number, number];
export type M3 = number[];
export const RAD = Math.PI / 180;
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mul = (m: M3, v: V): V => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
/** Transposed matrix times vector: the way back for a rotation. */
export const mulT = (m: M3, v: V): V => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
export const mm = (a: M3, b: M3): M3 => { const o: M3 = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[j + 3] + a[i * 3 + 2] * b[j + 6]); return o; };
export const transpose = (m: M3): M3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
/** Angle in radians; exact for small angles too. */
export const angle = (a: V, b: V) => Math.atan2(len(cross(a, b)), dot(a, b));
export const sph = (lon: number, lat: number): V => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
export const lonlat = (v: V): [number, number] => [((Math.atan2(v[1], v[0]) / RAD) % 360 + 360) % 360, Math.atan2(v[2], Math.hypot(v[0], v[1])) / RAD];
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const wrap180 = (a: number) => ((a + 180) % 360 + 360) % 360 - 180;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Two unit vectors across u: east and north on the sky (equatorial frame). */
export const eastNorth = (u: V): [V, V] => { const e = norm(Math.abs(u[2]) > 0.999999 ? [0, 1, 0] : [-u[1], u[0], 0]); return [e, cross(u, e)]; };
