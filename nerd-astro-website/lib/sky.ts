/** Small astronomy helpers for the HUD: real numbers, computed in the browser. */

const J2000 = Date.UTC(2000, 0, 1, 12, 0, 0);
const DAY = 86400000;

/** Local sidereal time in hours (0-24) for a longitude in degrees east. */
export function lst(date: Date, lonDeg: number): number {
  const d = (date.getTime() - J2000) / DAY;
  const gmst = 18.697374558 + 24.06570982441908 * d;
  return (((gmst + lonDeg / 15) % 24) + 24) % 24;
}

/** Moon: age in days and illuminated fraction (0-1). */
export function moon(date: Date): { age: number; lit: number } {
  const P = 29.530588853;
  const ref = Date.UTC(2000, 0, 6, 18, 14, 0); // a known new moon
  const age = ((((date.getTime() - ref) / DAY) % P) + P) % P;
  return { age, lit: (1 - Math.cos((2 * Math.PI * age) / P)) / 2 };
}

const pad = (n: number, w = 2) => String(Math.floor(n)).padStart(w, '0');

/** 5.587 -> "05h 35m 13s" */
export function fmtRA(h: number): string {
  const x = ((h % 24) + 24) % 24;
  const m = (x % 1) * 60;
  return `${pad(x)}h ${pad(m)}m ${pad((m % 1) * 60)}s`;
}

/** -5.39 -> "−05° 23′ 24″" */
export function fmtDec(d: number): string {
  const s = d < 0 ? '−' : '+';
  const a = Math.abs(d);
  const m = (a % 1) * 60;
  return `${s}${pad(a)}° ${pad(m)}′ ${pad((m % 1) * 60)}″`;
}

/** 7.25 -> "07:15:00" */
export function fmtClock(h: number): string {
  const m = (h % 1) * 60;
  return `${pad(h)}:${pad(m)}:${pad((m % 1) * 60)}`;
}
