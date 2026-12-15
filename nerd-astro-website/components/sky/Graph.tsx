'use client';
import { compass, time } from '@/lib/sky/fmt';
import type { Curve, RTS } from '@/lib/sky/plan';
import type { SkyText } from '@/lib/sky/text';
import type { Lang } from '@/lib/site';

export const TW: [number, string][] = [[-18, 'var(--n4)'], [-12, 'var(--n3)'], [-6, 'var(--n2)'], [-0.83, 'var(--n1)'], [90, 'var(--n0)']];
export const shade = (sun: number) => TW.find(([a]) => sun < a)![1];
/** Colour bands of day, twilight and darkness as a CSS gradient. */
export function bands(c: Curve) { const n = c.sun.length - 1, out: string[] = []; let a = 0; for (let i = 1; i <= n; i++) if (i === n || shade(c.sun[i]) !== shade(c.sun[a])) { out.push(`${shade(c.sun[a])} ${(a / n * 100).toFixed(1)}% ${(i / n * 100).toFixed(1)}%`); a = i; } return `linear-gradient(90deg, ${out.join(', ')})`; }
/** Altitude over one night, from noon to noon. */
export default function Graph({ c, rts, now, tz, lang, t, moon = true }: { c: Curve; rts: RTS | null; now: number; tz: string; lang: Lang; t: SkyText; moon?: boolean }) {
  const W = 320, H = 96, n = c.alt.length - 1, x = (i: number) => i / n * W, y = (a: number) => H - Math.max(-3, a) / 90 * H, line = (v: number[]) => { let d = '', on = false; v.forEach((a, i) => { if (a < -3) { on = false; return; } d += `${on ? 'L' : 'M'}${x(i).toFixed(1)} ${y(a).toFixed(1)}`; on = true; }); return d; }, at = (now - c.t0) / c.step, h0 = c.t0, span = c.step * n;
  const hours: number[] = []; for (let q = Math.ceil(h0 / 36e5) * 36e5; q < h0 + span; q += 36e5) if (Number(time(q, tz, 'en').slice(0, 2)) % 6 === 0) hours.push(q);
  return (
    <figure className="sk-graph">
      <div className="sk-graph__box" style={{ backgroundImage: bands(c) }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={rts ? t.info.graph(time(rts.top, tz, lang), `${Math.round(rts.topAlt)}° ${compass(rts.topAz, lang)}`) : t.info.night}>
          {[30, 60].map((a) => <line key={a} x1="0" x2={W} y1={y(a)} y2={y(a)} className="g" />)}
          {moon && <path d={line(c.moon)} className="m" />}<path d={line(c.alt)} className="o" />
          {at >= 0 && at <= n && <line x1={x(at)} x2={x(at)} y1="0" y2={H} className="now" />}
        </svg>
        <i style={{ top: `${100 - 100 / 3}%` }}>30°</i><i style={{ top: `${100 - 200 / 3}%` }}>60°</i>
      </div>
      <div className="sk-graph__x" aria-hidden="true">{hours.map((q) => <span key={q} style={{ left: `${(q - h0) / span * 100}%` }}>{time(q, tz, lang)}</span>)}</div>
      <figcaption><span className="o">{t.info.legend.o}</span>{moon && <span className="m">{t.info.legend.m}</span>}</figcaption>
    </figure>
  );
}
