'use client';
import type { ReactNode } from 'react';

const ICON: Record<string, string> = {
  find: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.4 15.4 20 20', up: 'M3 18h18M6 14.5a6 6 0 0 1 12 0M12 3v3M4.6 7.6l1.8 1.6M19.4 7.6l-1.8 1.6', layers: 'M12 4 3.5 8.5 12 13l8.5-4.5ZM4 13l8 4.3 8-4.3', kit: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z', lists: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', close: 'M6 6l12 12M18 6 6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM15.5 8.5l-2 5-5 2 2-5Z', share: 'M9.5 14.5 14.5 9.5M10.5 6.5l1.6-1.6a4.2 4.2 0 0 1 6 6l-1.6 1.6M13.5 17.5l-1.6 1.6a4.2 4.2 0 0 1-6-6l1.6-1.6', play: 'M8 5.5v13l10.5-6.5Z', pause: 'M8.5 6v12M15.5 6v12', target: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z', zoom: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.4 15.4 20 20M10.5 8v5M8 10.5h5', star: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7l5.6-.7Z', pin: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11ZM12 7.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z', clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 7.5V12l3 2', cal: 'M5 6h14v14H5ZM5 10h14M9 3.5V7M15 3.5V7', down: 'M6 9l6 6 6-6', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', red: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z', camera: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4ZM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
};
export const Icon = ({ n, size = 20 }: { n: string; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={n === 'play' || n === 'red' ? 'sk-ic sk-ic--fill' : 'sk-ic'}><path d={ICON[n]} /></svg>;
export function Btn({ icon, label, on, text, className = '', ...p }: { icon?: string; label: string; on?: boolean; text?: boolean; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`sk-btn ${className}${on ? ' is-on' : ''}`} aria-label={text ? undefined : label} title={text ? undefined : label} aria-pressed={on} {...p}>{icon && <Icon n={icon} />}{text && <span>{label}</span>}</button>;
}
export function Head({ title, close, onClose, children }: { title: string; close: string; onClose: () => void; children?: ReactNode }) {
  return <header className="sk-head"><h2>{title}</h2>{children}<Btn icon="close" label={close} onClick={onClose} /></header>;
}
/** Buttons of which one is chosen. */
export function Seg<T extends string>({ label, value, items, onChange }: { label: string; value: T; items: [T, string][]; onChange: (v: T) => void }) {
  return <div className="sk-seg" role="group" aria-label={label}>{items.map(([v, s]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{s}</button>)}</div>;
}
export function Check({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) { return <label className="sk-check"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>; }
