'use client';
import { useEffect, useState } from 'react';
/** Date kept in the address after # (#d=2027-08-12), so that a reload or a link shows the same night. */
export function useHash(key: string): [string, (v: string) => void] {
  const [v, set] = useState('');
  useEffect(() => { const f = () => set(new URLSearchParams(location.hash.slice(1)).get(key) ?? ''); f(); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, [key]);
  return [v, (x) => { const h = new URLSearchParams(location.hash.slice(1)); if (x) h.set(key, x); else h.delete(key); history.replaceState(null, '', `${location.pathname}${h.size ? `#${h}` : ''}`); set(x); }];
}
