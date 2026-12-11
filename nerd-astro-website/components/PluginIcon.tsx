import type { Plugin } from '@/lib/plugins';

/** Small line icons for the plugin cards. */
export default function PluginIcon({ kind }: { kind: Plugin['icon'] }) {
  const common = { width: 28, height: 28, viewBox: '0 0 28 28', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6,
                   strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (kind) {
    case 'ai':
      return <svg {...common}><path d="M14 3l2.2 6.3L22.5 11l-6.3 2.2L14 19.5l-2.2-6.3L5.5 11l6.3-1.7z" /><path d="M21 18l1 2.6L24.6 21.5 22 22.5 21 25l-1-2.5-2.5-1 2.5-.9z" /></svg>;
    case 'cockpit':
      return <svg {...common}><rect x="3" y="5" width="22" height="16" rx="3" /><rect x="13" y="9" width="7" height="5" rx="1" /><path d="M9 24h10" /></svg>;
    case 'pixel':
      return <svg {...common}><rect x="4" y="4" width="20" height="20" rx="3" /><rect x="12" y="12" width="4" height="4" fill="currentColor" /><path d="M8 8h1M19 8h1M8 19h1M19 19h1" /></svg>;
    case 'gradient':
      return <svg {...common}><path d="M3 21c4-6 8-9 11-9s7 3 11 9" /><circle cx="19" cy="7" r="2.5" /><path d="M3 25h22" /></svg>;
    case 'planet':
      return <svg {...common}><circle cx="14" cy="14" r="7" /><path d="M7.6 12h12.8M7.4 15.5h13.2" /><path d="M5.5 18.5C2 21 2.3 23 5.6 22.4c3.4-.6 9.2-3.4 13.6-6.6 4.3-3.2 6.2-6 4.3-6.6-1-.3-2.6.1-4.6 1" /></svg>;
  }
}
