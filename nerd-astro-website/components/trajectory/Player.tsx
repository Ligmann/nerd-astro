'use client';
import { useRef } from 'react';
import { clock, day } from '@/lib/trajectory/format';
import type { Text } from '@/lib/trajectory/text';
import type { Lang } from '@/lib/site';

const H = 36e5, D = 24 * H;
/** The only texts the player needs, so other pages can bring their own. */
export type Words = Pick<Text, 'time' | 'unit'>;
/** Speeds in flight time per second of watching. */
export const SPEEDS = [H, 6 * H, D, 5 * D, 15 * D, 30 * D, 91 * D, 182 * D, 365 * D, 730 * D];
export function speedName(t: Words, s: number): string {
  const u = t.unit, [n, one, many] = s < D ? [s / H, u.h, u.hs] : s < 30 * D ? [s / D, u.d, u.ds] : s < 365 * D ? [Math.round(s / (30.3 * D)), u.mo, u.mos] : [s / (365 * D), u.y, u.ys];
  return t.time.per(n === 1 ? `1 ${one}` : `${n} ${many}`);
}
const I = {
  play: <path className="is-full" d="M7 4.5v15l12-7.5z" />, pause: <path d="M8 5v14M16 5v14" strokeWidth="3" />, back: <path className="is-full" d="M17 4.5v15L5 12z" />,
  start: <path d="M6 5v14M18 6l-8 6 8 6z" />, end: <path d="M18 5v14M6 6l8 6-8 6z" />, prev: <path d="M19 6l-7 6 7 6M11 6l-7 6 7 6" />, next: <path d="M5 6l7 6-7 6M13 6l7 6-7 6" />, stepBack: <path d="M15 5l-7 7 7 7" />, stepOn: <path d="M9 5l7 7-7 7" />,
};
const Icon = ({ k }: { k: keyof typeof I }) => <svg viewBox="0 0 24 24" aria-hidden="true">{I[k]}</svg>;

export interface PlayerProps {
  lang: Lang; t: Words; time: number; range: [number, number]; dir: -1 | 0 | 1; speed: number; live: boolean; film: boolean;
  ticks: { t: number; plan?: boolean }[]; caption: string; big?: boolean;
  play: (dir: -1 | 0 | 1) => void; seek: (t: number) => void; step: (n: number) => void; jump: (n: -1 | 1) => void; setSpeed: (s: number) => void; now: () => void; startFilm: () => void;
}
/** Date, time line with events and the buttons of the film. */
export default function Player(p: PlayerProps) {
  const { lang, t, time, range } = p, [a, b] = range, T = t.time, at = Math.max(0, Math.min(1, (time - a) / (b - a || 1))), drag = useRef(0);
  const Button = ({ k, label, run, cls }: { k: keyof typeof I; label: string; run: () => void; cls?: string }) => <button type="button" className={cls} title={label} aria-label={label} onClick={run}><Icon k={k} /></button>;
  return (
    <div className="tj-player" role="group" aria-label={T.label}>
      <div className="tj-player__top">
        <p className="tj-date"><b>{day(lang, time)}</b><span>{clock(lang, time)} UTC</span></p>
        <p className="tj-cap">{p.caption}</p>
        <button type="button" className={`tj-now${p.live ? ' is-on' : ''}`} aria-pressed={p.live} onClick={p.now}><i aria-hidden="true" />{p.live ? T.live : T.now}</button>
      </div>
      <div className="tj-line" style={{ '--at': `${at * 100}%` } as React.CSSProperties}>
        <div className="tj-line__ticks" aria-hidden="true">{p.ticks.map((x, i) => <i key={i} className={x.plan ? 'is-plan' : undefined} style={{ left: `${(x.t - a) / (b - a || 1) * 100}%` }} />)}</div>
        <input type="range" min={0} max={100000} step={1} value={Math.round(at * 1e5)} aria-label={T.scrub} aria-valuetext={day(lang, time)}
          onChange={(e) => { const v = Number(e.target.value); cancelAnimationFrame(drag.current); drag.current = requestAnimationFrame(() => p.seek(a + (b - a) * v / 1e5)); }}
          onKeyDown={(e) => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) e.preventDefault(); }} />
      </div>
      <div className="tj-player__row">
        <div className="tj-btns">
          <Button k="start" label={T.start} run={() => p.seek(a)} />
          <Button k="prev" label={T.prev} run={() => p.jump(-1)} />
          <Button k="stepBack" label={T.stepBack} run={() => p.step(-1)} cls="tj-step" />
          <Button k={p.dir < 0 ? 'pause' : 'back'} label={p.dir < 0 ? T.pause : T.back} run={() => p.play(p.dir < 0 ? 0 : -1)} />
          <Button k={p.dir > 0 ? 'pause' : 'play'} label={p.dir > 0 ? T.pause : T.play} run={() => p.play(p.dir > 0 ? 0 : 1)} cls="tj-play" />
          <Button k="stepOn" label={T.stepOn} run={() => p.step(1)} cls="tj-step" />
          <Button k="next" label={T.next} run={() => p.jump(1)} />
          <Button k="end" label={T.end} run={() => p.seek(b)} />
        </div>
        <label className="tj-speed"><span className="sr-only">{T.speed}</span>
          <select value={p.speed} onChange={(e) => p.setSpeed(Number(e.target.value))}>{SPEEDS.map((s) => <option key={s} value={s}>{speedName(t, s)}</option>)}</select>
        </label>
        {!p.film && <button type="button" className="tj-btn tj-btn--film" onClick={p.startFilm}><Icon k="play" />{T.history}</button>}
      </div>
    </div>
  );
}
