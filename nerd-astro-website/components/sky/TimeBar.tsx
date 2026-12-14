'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SkyEngine, Snapshot } from '@/lib/sky/engine';
import { day, fromIso, isoLocal, offset, time, toLocal, fromLocal } from '@/lib/sky/fmt';
import { curve, night, noonBefore, type Where } from '@/lib/sky/plan';
import type { SkyText } from '@/lib/sky/text';
import type { Lang } from '@/lib/site';
import { bands } from './Graph';
import { Btn } from './ui';

const D = 864e5, RATES = [1, 60, 600, 3600, 86400];
/** Time: the ribbon of one night (noon to noon) can be dragged; everything else is behind the clock. */
export default function TimeBar({ e, s, where, lang, t }: { e: SkyEngine; s: Snapshot; where: Where | null; lang: Lang; t: SkyText }) {
  const x = t.time, tz = e.place.tz, noon = noonBefore(s.ms, e.place.lon), [open, setOpen] = useState(false), pop = useRef<HTMLDivElement>(null), was = useRef<number | null>(null);
  const n = useMemo(() => night(e.place, noon + 36e5), [e.place, noon]), c = useMemo(() => curve(e.place, where ?? { kind: 'solar', name: 'Moon' }, noon, 73, D / 72), [e.place, where, noon]);
  useEffect(() => { if (!open) return; const f = (v: KeyboardEvent | PointerEvent) => { if (v instanceof KeyboardEvent ? v.key === 'Escape' : !pop.current?.contains(v.target as Node)) setOpen(false); }; addEventListener('keydown', f); addEventListener('pointerdown', f); return () => { removeEventListener('keydown', f); removeEventListener('pointerdown', f); }; }, [open]);
  const iso = isoLocal(s.ms, tz), at = (s.ms - noon) / D, [draft, setDraft] = useState(iso); useEffect(() => { if (!open) setDraft(iso); }, [open, iso.date, iso.time]); // eslint-disable-line react-hooks/exhaustive-deps
  const apply = (d: string, h: string) => { setDraft({ date: d, time: h }); const v = fromIso(d, h, tz); if (v !== null) e.setTime(v, s.live ? 1 : s.rate); };
  const move = (ms: number) => e.setTime(ms, s.live ? 1 : s.rate), month = (k: number) => { const l = toLocal(s.ms, tz), m = l.mo + k; move(fromLocal({ ...l, y: l.y + Math.floor((m - 1) / 12), mo: ((m - 1) % 12 + 12) % 12 + 1, d: Math.min(l.d, 28) }, tz)); };
  const paused = !s.live && s.rate === 0, rate = s.live ? 1 : s.rate, speed = (r: number) => ({ 1: x.real, 60: `1 ${x.min}/s`, 600: `10 ${x.min}/s`, 3600: `1 ${x.hour}/s`, 86400: `1 ${x.day}/s` }[Math.abs(r)] ?? `${r}×`);
  const line = c.alt.map((a, i) => `${(i / 72 * 100).toFixed(1)},${(100 - Math.max(-8, a) / 90 * 92).toFixed(1)}`).join(' ');
  const jumps: [string, number | null][] = [[x.sunset, n.set], [x.dusk, n.astro?.[0] ?? null], [x.midnight, n.start + D / 2], [x.dawn, n.astro?.[1] ?? null], [x.sunrise, n.rise]];
  const h = toLocal(noon, tz), ticks: number[] = []; for (let q = fromLocal({ ...h, h: 0, mi: 0, s: 0 }, tz); q < noon + D; q += 3 * 36e5) if (q > noon + 36e5 && q < noon + D - 36e5) ticks.push(q);
  return (
    <div className="sk-time" ref={pop}>
      <button type="button" className="sk-clock" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${x.set}: ${day(s.ms, tz, lang)}, ${time(s.ms, tz, lang)}`}><b>{time(s.ms, tz, lang)}</b><span>{day(s.ms, tz, lang, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span></button>
      <Btn icon={paused ? 'play' : 'pause'} label={paused ? x.play : x.pause} onClick={() => (paused ? e.setRate(1) : e.setRate(0))} />
      <div className="sk-ribbon" style={{ backgroundImage: bands(c) }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points={line} className={where ? 'o' : 'm'} /></svg>
        {ticks.map((q) => <i key={q} style={{ left: `${(q - noon) / D * 100}%` }}>{time(q, tz, lang).slice(0, 2)}</i>)}
        <b style={{ left: `${at * 100}%` }} aria-hidden="true" />
        <input type="range" min={0} max={1440} step={1} value={Math.round(at * 1440)} aria-label={x.set} aria-valuetext={`${day(s.ms, tz, lang)}, ${time(s.ms, tz, lang)}`} onPointerDown={() => { was.current = s.live ? 1 : s.rate; }} onPointerUp={() => { if (was.current !== null) e.setRate(was.current); was.current = null; }} onChange={(v) => e.setTime(noon + Math.min(1439.9, Number(v.target.value)) * 6e4, was.current === null ? (s.live ? 1 : s.rate) : 0)} />
      </div>
      {s.live ? <span className="sk-live"><i />{x.live}</span> : <button type="button" className="sk-do sk-nowb" onClick={() => e.now()}>{x.now}</button>}
      {open && <div className="sk-pop" role="group" aria-label={x.set}>
        <div className="sk-pop__dt"><input type="date" value={draft.date} min="0001-01-01" max="9999-12-31" aria-label={t.date} onChange={(v) => apply(v.target.value, draft.time)} /><input type="time" value={draft.time} aria-label={x.set} onChange={(v) => apply(draft.date, v.target.value)} /></div>
        <p className="sk-dim">{x.zone} {e.place.name} ({offset(s.ms, tz)})</p>
        <div className="sk-steps">{([[x.hour, 36e5], [x.day, D], [x.sid, 86164090.5], [x.month, 0]] as [string, number][]).map(([l, d]) => <div key={l}><Btn icon="minus" label={`${l} ${x.minus}`} onClick={() => (d ? move(s.ms - d) : month(-1))} /><span>{l}</span><Btn icon="plus" label={`${l} ${x.plus}`} onClick={() => (d ? move(s.ms + d) : month(1))} /></div>)}</div>
        <p className="sk-lab">{x.speed}</p>
        <div className="sk-speeds"><Btn icon="left" label={x.back} on={rate < 0} onClick={() => e.setRate(-(Math.abs(rate) || 60))} />{RATES.map((r) => <button key={r} type="button" aria-pressed={Math.abs(rate) === r} onClick={() => e.setRate(rate < 0 ? -r : r)}>{speed(r)}</button>)}<Btn icon="right" label={x.fwd} on={rate > 0} onClick={() => e.setRate(Math.abs(rate) || 60)} /></div>
        <p className="sk-lab">{x.jump}</p>
        <div className="sk-jumps">{jumps.filter((j): j is [string, number] => j[1] !== null).map(([l, v]) => <button key={l} type="button" onClick={() => move(v)}><span>{l}</span><b>{time(v, tz, lang)}</b></button>)}</div>
        {Math.abs(s.ms - Date.now()) > 1000 * 365.25 * D && <p className="sk-note">{x.past}</p>}
      </div>}
    </div>
  );
}
