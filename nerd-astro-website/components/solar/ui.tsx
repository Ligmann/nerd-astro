'use client';
// Small parts shared by the pages of the solar system section.
import { useEffect, useState, type RefObject } from 'react';
import type { Space } from '@/lib/trajectory/engine';
import type { Text } from '@/lib/trajectory/text';

const Tool = ({ label, d, run }: { label: string; d: string; run: () => void }) => <button type="button" title={label} aria-label={label} onClick={run}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg></button>;
export function Tools({ map, frame, t, flat }: { map: RefObject<Space<never> | null>; frame: RefObject<HTMLDivElement | null>; t: Text['tools']; flat?: boolean }) {
  const [full, setFull] = useState(false), [can, setCan] = useState(false);
  useEffect(() => { setCan(!!document.fullscreenEnabled); const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  return (
    <div className="tj-tools">
      <Tool label={t.in} d="M12 5v14M5 12h14" run={() => map.current?.zoom(1.6, undefined, undefined, true)} /><Tool label={t.out} d="M5 12h14" run={() => map.current?.zoom(1 / 1.6, undefined, undefined, true)} />
      <Tool label={t.fit} d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" run={() => map.current?.fit()} />{!flat && <Tool label={t.tilt} d="M3 12c0-2.8 4-5 9-5s9 2.2 9 5-4 5-9 5-9-2.2-9-5zM12 3v18" run={() => map.current?.tilt()} />}
      {can && !flat && <Tool label={full ? t.exit : t.full} d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7'} run={() => { if (document.fullscreenElement) document.exitFullscreen(); else frame.current?.requestFullscreen().catch(() => {}); }} />}
    </div>
  );
}
/** Areas under buttons: the drawing keeps names away from them. */
export function useTaken(map: RefObject<Space<never> | null>, stage: RefObject<HTMLDivElement | null>, deps: unknown[]) {
  useEffect(() => {
    const s = map.current, box = stage.current; if (!s || !box) return;
    const f = () => { const o = box.getBoundingClientRect(); s.taken = [...box.querySelectorAll('.tj-tools, .tj-scale, .tj-note, .so-over')].map((e) => e.getBoundingClientRect()).filter((b) => b.width).map((b) => ({ x: b.left - o.left - 4, y: b.top - o.top - 4, w: b.width + 8, h: b.height + 8 })); s.set({} as never, false); };
    const id = requestAnimationFrame(f), ro = new ResizeObserver(f); ro.observe(box); return () => { cancelAnimationFrame(id); ro.disconnect(); };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}
export function Copy({ label, done }: { label: string; done: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className="tj-btn" onClick={() => { navigator.clipboard?.writeText(location.href).then(() => { setOk(true); setTimeout(() => setOk(false), 1800); }).catch(() => {}); }}><span role="status">{ok ? done : label}</span></button>;
}
export const Cross = () => <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>;
/** On a phone the open tab may lie outside the bar. */
export function useTabs() { useEffect(() => { for (const e of document.querySelectorAll<HTMLElement>('.so-tabs [aria-current], .tj-head [aria-current]')) { const b = e.parentElement!; b.scrollLeft = e.offsetLeft - b.offsetLeft - (b.clientWidth - e.offsetWidth) / 2; } }, []); }
