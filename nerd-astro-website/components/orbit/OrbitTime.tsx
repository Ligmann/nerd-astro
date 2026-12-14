'use client';
import { useEffect, useReducer } from 'react';
import type { Lang } from '@/lib/site';
import type { OrbitText } from '@/lib/orbit/text';
import type { Clock } from '@/lib/orbit/clock';

const STEPS = [1, 10, 60, 600, 3600];
const SPAN = 12 * 60;   // minutes to each side of now

/** Play, pause, speed in both directions, time shift and "back to now". */
export default function OrbitTime({ t, lang, clock }: { t: OrbitText; lang: Lang; clock: Clock }) {
  const [tick, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => { bump(); const i = setInterval(() => { if (!document.hidden) bump(); }, 250); return () => clearInterval(i); }, []);
  const ready = tick > 0, now = ready ? clock.now() : 0, sp = clock.live ? 1 : clock.speed;
  const shift = ready && !clock.live ? (now - Date.now()) / 60e3 : 0;
  const act = (f: () => void) => () => { f(); bump(); };
  const step = (d: 1 | -1) => () => {
    const a = Math.abs(sp), same = Math.sign(sp) === d;
    const next = same ? STEPS[Math.min(STEPS.length - 1, STEPS.findIndex((x) => x >= a) + 1)] : 10;
    clock.setSpeed(next * d); bump();
  };
  const fmt = (o: Intl.DateTimeFormatOptions) => (ready ? new Intl.DateTimeFormat(lang, { hourCycle: o.hour ? 'h23' : undefined, ...o }).format(now) : '');
  const sh = Math.abs(shift), label = sh < 1 ? '' : `${shift > 0 ? '+' : '−'}${sh >= 60 ? `${Math.floor(sh / 60)} ${t.time.h} ` : ''}${Math.floor(sh % 60)} min`;

  return (
    <div className="orb__time" role="group" aria-label={t.time.label}>
      <div className="orb__tbtns">
        <button type="button" aria-label={t.time.back} title={t.time.back} onClick={step(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 6v12l-8-6zM20 6v12l-8-6z" /></svg></button>
        <button type="button" className="orb__play" aria-label={sp === 0 ? t.time.play : t.time.pause} title={sp === 0 ? t.time.play : t.time.pause} onClick={act(() => clock.setSpeed(sp === 0 ? 1 : 0))}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{sp === 0 ? <path d="M7 5v14l12-7z" /> : <path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" />}</svg>
        </button>
        <button type="button" aria-label={t.time.forward} title={t.time.forward} onClick={step(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6v12l8-6zM13 6v12l8-6z" /></svg></button>
        <output className="orb__speed">{sp === 0 ? t.time.paused : `${sp < 0 ? '−' : ''}${new Intl.NumberFormat(lang).format(Math.abs(sp))}×`}</output>
      </div>
      <div className="orb__clock">
        <b>{fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit' })}</b>
        <span>{fmt({ day: 'numeric', month: 'short' })}<small>{fmt({ hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} {t.time.utc}</small></span>
      </div>
      <div className="orb__scrub">
        <input type="range" min={-SPAN} max={SPAN} step={1} value={Math.max(-SPAN, Math.min(SPAN, Math.round(shift)))} aria-label={t.time.scrub} aria-valuetext={label || t.time.live}
               style={{ ['--v' as string]: `${((Math.max(-SPAN, Math.min(SPAN, shift)) + SPAN) / (2 * SPAN)) * 100}%` }}
               onChange={(e) => { const keep = sp; clock.seek(Date.now() + Number(e.target.value) * 60e3); clock.setSpeed(clock.live ? 1 : keep); bump(); }} />
        <div aria-hidden="true"><span>−12 {t.time.h}</span><span>{label}</span><span>+12 {t.time.h}</span></div>
      </div>
      <button type="button" className={`orb__live${clock.live ? ' is-on' : ''}`} aria-pressed={clock.live} title={t.time.now} onClick={act(() => clock.goLive())}><i aria-hidden="true" />{clock.live ? t.time.live : t.time.now}</button>
    </div>
  );
}
