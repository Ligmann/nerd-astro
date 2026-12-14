'use client';
// The clock shared by the maps of the planets and of the small bodies: time, film, steps, keyboard. The drawing (engine.ts) runs it, React only follows.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Space, SpaceState } from '../trajectory/engine';

export interface Clock {
  t: number; live: boolean; dir: -1 | 0 | 1; speed: number;
  stop: () => void; goTo: (t: number, refit?: boolean) => void; seek: (t: number) => void; play: (d: -1 | 0 | 1) => void; toNow: () => void; step: (n: number) => void; jump: (n: -1 | 1) => void; setSpeed: (s: number) => void; setT: (t: number) => void; setLive: (v: boolean) => void;
}
interface Options { map: RefObject<Space<never> | null>; range: [number, number]; limits: [number, number]; marks: { t: number }[]; speed: number; /** a click on the line or a mark outside of the range */ onSeek?: (t: number) => void; root: string }
export function useClock({ map, range, limits, marks, speed: s0, root }: Options): Clock {
  const [t, setT] = useState(0), [live, setLive] = useState(true), [dir, setDir] = useState<-1 | 0 | 1>(0), [speed, setSpeed0] = useState(s0), ref = useRef({ range, limits, marks, speed, dir }); ref.current = { range, limits, marks, speed, dir };
  const m = () => map.current as unknown as Space<SpaceState> | null;
  const stop = useCallback(() => { setDir(0); const s = m(); if (s) { s.speed = 0; s.refresh(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const goTo = useCallback((v: number, refit = false) => { const [a, b] = ref.current.limits, x = Math.max(a, Math.min(b, v)); setLive(false); setT(x); const s = m(); if (s) { s.live = false; s.set({ t: x }, refit); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const seek = useCallback((v: number) => { stop(); const [a, b] = ref.current.range; goTo(Math.max(a, Math.min(b, v))); }, [goTo, stop]);
  const play = useCallback((d: -1 | 0 | 1) => {
    const s = m(); if (!s) return; setDir(d); if (!d) { s.speed = 0; s.refresh(); return; } const [a, b] = ref.current.range; let from = s.s.t; if (d > 0 && from >= b - 1) from = a; if (d < 0 && from <= a + 1) from = b;
    setLive(false); s.live = false; s.range = [a, b]; s.set({ t: from }, false); s.speed = d * ref.current.speed; setT(from);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const toNow = useCallback(() => { stop(); const n = Date.now(); setLive(true); setT(n); const s = m(); if (s) { s.live = true; s.set({ t: n }, false); } }, [stop]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = useCallback((n: number) => { stop(); goTo((m()?.s.t ?? 0) + n * Math.max(36e5, ref.current.speed / 5)); }, [goTo, stop]); // eslint-disable-line react-hooks/exhaustive-deps
  const jump = useCallback((n: -1 | 1) => { const at = m()?.s.t ?? 0, l = ref.current.marks, hit = n > 0 ? l.find((q) => q.t > at + 6e4) : [...l].reverse().find((q) => q.t < at - 6e4); if (hit) { stop(); goTo(hit.t); } }, [goTo, stop]); // eslint-disable-line react-hooks/exhaustive-deps
  const setSpeed = useCallback((v: number) => { setSpeed0(v); const s = m(); if (s && ref.current.dir) s.speed = ref.current.dir * v; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const s = m(); if (s) s.range = range; }, [range]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, line = el instanceof HTMLInputElement && el.type === 'range', s = m();
      if (e.ctrlKey || e.metaKey || e.altKey || !s || (!line && el.matches('input, textarea, select, [contenteditable]')) || document.querySelector('dialog[open], .nav--open')) return;
      const k = e.key, inside = !!el.closest(root), { range: [a, b], dir: d } = ref.current;
      if (k === ' ') { if (el.matches('button, a, summary')) return; play(d ? 0 : 1); } else if (k === 'ArrowLeft' || k === 'ArrowRight') { const n = k === 'ArrowLeft' ? -1 : 1; if (e.shiftKey) jump(n); else step(n); } else if ((k === 'Home' || k === 'End') && inside) seek(k === 'Home' ? a : b); else if (k === 'j' || k === 'J') play(d < 0 ? 0 : -1); else if (k === '+' || k === '=') s.zoom(1.5, undefined, undefined, true); else if (k === '-') s.zoom(1 / 1.5, undefined, undefined, true); else if (k === '0') s.fit(); else if (k === 't' || k === 'T') s.tilt(); else if (k.length === 1 && 'wasd'.includes(k.toLowerCase())) { const q = { w: [0, 60], s: [0, -60], a: [60, 0], d: [-60, 0] }[k.toLowerCase() as 'w']!; s.pan(q[0], q[1]); } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [jump, play, root, seek, step]); // eslint-disable-line react-hooks/exhaustive-deps
  return { t, live, dir, speed, stop, goTo, seek, play, toNow, step, jump, setSpeed, setT, setLive };
}
/** Ends the film in React when the drawing ended it. */
export const follow = (c: Pick<Clock, 'setT' | 'stop'>) => (t: number, ended: boolean) => { c.setT(t); if (ended) c.stop(); };
