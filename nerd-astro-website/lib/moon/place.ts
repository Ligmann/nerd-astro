'use client';
// The visitor's place: kept only in this browser (localStorage), shared by the pages of the Moon section.
import { useSyncExternalStore } from 'react';
import type { Site } from './astro';

const KEY = 'na-moon-place', EVENT = 'na-moon-place';
let raw: string | null | undefined, value: Site | null = null;
function read(): Site | null {
  let s: string | null = null;
  try { s = localStorage.getItem(KEY); } catch { /* storage switched off */ return value; }
  if (s === raw) return value;
  raw = s; value = null;
  try { const p = s && JSON.parse(s); if (p && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180) value = { lat: +p.lat, lon: +p.lon, name: typeof p.name === 'string' ? p.name.slice(0, 60) : undefined }; } catch { /* broken value */ }
  return value;
}
export function savePlace(p: Site | null) {
  value = p;
  try { if (p) localStorage.setItem(KEY, (raw = JSON.stringify(p))); else { localStorage.removeItem(KEY); raw = null; } } catch { /* stays for this page only */ }
  window.dispatchEvent(new Event(EVENT));
}
const listen = (f: () => void) => { window.addEventListener(EVENT, f); window.addEventListener('storage', f); return () => { window.removeEventListener(EVENT, f); window.removeEventListener('storage', f); }; };
export const usePlace = () => useSyncExternalStore(listen, read, () => null);
