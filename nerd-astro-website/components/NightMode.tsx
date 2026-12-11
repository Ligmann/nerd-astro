'use client';
import { useEffect, useState } from 'react';

/**
 * Red light mode, like an astronomer's red torch: keeps your eyes dark-adapted at the telescope.
 * The choice is stored; a tiny inline script in the layout applies it before the first paint.
 */
export default function NightMode({ label }: { label: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(document.documentElement.dataset.night === '1'); }, []);
  const flip = () => {
    const v = !on;
    setOn(v);
    if (v) document.documentElement.dataset.night = '1'; else delete document.documentElement.dataset.night;
    try { localStorage.setItem('na-night', v ? '1' : '0'); } catch { /* private mode */ }
  };
  return (
    <button type="button" className={`night${on ? ' is-on' : ''}`} onClick={flip} aria-pressed={on} title={label} aria-label={label}>
      <span className="night__dot" aria-hidden="true" />
      <span className="night__txt">{label}</span>
    </button>
  );
}

