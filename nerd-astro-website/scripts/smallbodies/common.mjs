// Shared by the scripts for small bodies: saved answers, one request at a time, Kepler orbits, whole numbers in few bytes.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

export const ROOT = new URL('../..', import.meta.url), CACHE = new URL('.cache/smallbodies/', ROOT), OUT = new URL('public/data/smallbodies/', ROOT);
mkdirSync(CACHE, { recursive: true }); mkdirSync(OUT, { recursive: true });
export const OFFLINE = process.argv.includes('--offline');
const sleep = (x) => new Promise((r) => setTimeout(r, x));
export const JD0 = 2433282.5;                                  // 1950-01-01, the files count minutes TDB from there
export const jd = (s) => Date.parse(s.length === 10 ? `${s}T00:00Z` : s) / 864e5 + 2440587.5;
export const dayOf = (x) => new Date((x - 2440587.5) * 864e5).toISOString();
let asked = 0, failed = 0;
export const requests = () => asked;
/** GET with the answer kept in .cache. days: how long it stays valid (0 = for good). One request at a time, a pause after each; gives up after three refusals in a row. */
export async function get(url, { days = 0, parse = JSON.parse, ok = [200] } = {}) {
  const file = new URL(`${createHash('sha1').update(url).digest('hex').slice(0, 20)}.txt`, CACHE);
  if (existsSync(file) && (OFFLINE || !days || Date.now() - statSync(file).mtimeMs < days * 864e5)) return parse(readFileSync(file, 'utf8'));
  if (OFFLINE) throw new Error(`not saved yet: ${url}`);
  for (let k = 0; ; k++) {
    let text = '', status = 0;
    try { const r = await fetch(url, { signal: AbortSignal.timeout(180_000) }); status = r.status; text = await r.text(); } catch (e) { text = e.message; }
    asked++; await sleep(400);
    if (ok.includes(status)) { const out = parse(text); writeFileSync(file, text); failed = 0; return out; }
    if (status === 400 || status === 404) throw new Error(`HTTP ${status} ${text.slice(0, 120)}`);
    if (k >= 2) { if (++failed >= 3) { console.error('the source refuses, stopping'); process.exit(1); } throw new Error(`HTTP ${status} ${text.slice(0, 120)}`); }
    console.warn(`  HTTP ${status}, waiting`); await sleep(8000 * (k + 1));
  }
}
export const api = (name, q) => `https://ssd-api.jpl.nasa.gov/${name}.api?${new URLSearchParams(q)}`;

/** Rows of a Horizons table (numbers as text). extra: request values over the defaults. */
export async function horizons(q, days = 0) {
  const all = { format: 'text', OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", CSV_FORMAT: "'YES'", TIME_TYPE: "'TDB'", REF_PLANE: "'ECLIPTIC'", REF_SYSTEM: "'ICRF'", ...q };
  return get(`https://ssd.jpl.nasa.gov/api/horizons.api?${new URLSearchParams(all)}`, { days, parse: (t) => {
    const a = t.indexOf('$$SOE'), b = t.indexOf('$$EOE');
    if (a < 0) { const e = new Error((/No ephemeris for target[^\n]*/.exec(t)?.[0] ?? t.slice(-700)).trim()); if (/busy|try again/i.test(t)) throw e; return { error: e.message, text: t }; }
    const rows = t.slice(a + 5, b).trim().split('\n').map((l) => l.split(',').map((c) => c.trim())); rows.head = t.slice(0, a);
    return rows;
  } });
}
export const list = (jds) => ({ TLIST: jds.map((x) => `'${x.toFixed(6)}'`).join(' '), TLIST_TYPE: "'JD'" });

const R = Math.PI / 180, K = 0.01720209894999; // sqrt(GM of the Sun), AU^1.5 / day
/** Position (AU) on an orbit { q, e, i, o, w, tp } (degrees, days) at the same kind of day. */
export function kepler(el, t) {
  const { q, e } = el, dt = t - el.tp; let x, y;
  if (Math.abs(e - 1) < 1e-4) { const A = 1.5 * K * dt / Math.sqrt(2 * q ** 3), B = Math.cbrt(A + Math.sqrt(A * A + 1)), s = B - 1 / B; x = q * (1 - s * s); y = 2 * q * s; } else if (e < 1) {
    const a = q / (1 - e), T = 2 * Math.PI; let M = (K * dt / a ** 1.5) % T; if (M > Math.PI) M -= T; if (M < -Math.PI) M += T;
    let E = e > 0.7 ? Math.sign(M) * Math.min(Math.PI, Math.cbrt(6 * Math.abs(M))) || 0 : M; if (e > 0.7 && Math.abs(M) > 0.6) E = Math.sign(M) * Math.PI * 0.9;
    for (let k = 0; k < 40; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= Math.max(-0.7, Math.min(0.7, d)); if (Math.abs(d) < 1e-13) break; }
    x = a * (Math.cos(E) - e); y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  } else {
    const a = q / (e - 1), M = K * dt / a ** 1.5; let H = Math.asinh(M / e);
    for (let k = 0; k < 60; k++) { const d = (e * Math.sinh(H) - H - M) / (e * Math.cosh(H) - 1); H -= Math.max(-1, Math.min(1, d)); if (Math.abs(d) < 1e-13) break; }
    x = a * (e - Math.cosh(H)); y = a * Math.sqrt(e * e - 1) * Math.sinh(H);
  }
  const ci = Math.cos(el.i * R), si = Math.sin(el.i * R), co = Math.cos(el.o * R), so = Math.sin(el.o * R), cw = Math.cos(el.w * R), sw = Math.sin(el.w * R);
  return [x * (co * cw - so * sw * ci) - y * (co * sw + so * cw * ci), x * (so * cw + co * sw * ci) - y * (so * sw - co * cw * ci), x * sw * si + y * cw * si];
}
export const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Between two sets of elements: both orbits are followed and mixed. */
export function blend(a, b, t) { const s = (t - a.t) / (b.t - a.t), f = s * s * (3 - 2 * s), p = kepler(a, t), q = kepler(b, t); return p.map((v, i) => v + (q[i] - v) * f); }

export function save(name, data) { const z = name.endsWith('.gz') ? gzipSync(data, { level: 9 }) : data; writeFileSync(new URL(`${name}.new`, OUT), z); renameSync(new URL(`${name}.new`, OUT), new URL(name, OUT)); return z.length; }
