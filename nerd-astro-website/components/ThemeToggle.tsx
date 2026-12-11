'use client';

/**
 * Light / dark theme switch. The inline script in the layout sets data-theme before the first paint
 * (stored choice, otherwise the system setting); this button flips it and remembers the choice.
 */
export default function ThemeToggle({ label }: { label: string }) {
  const flip = () => {
    const d = document.documentElement;
    const next = d.dataset.theme === 'dark' ? 'light' : 'dark';
    d.dataset.theme = next;
    try { localStorage.setItem('na-theme', next); } catch { /* private mode */ }
  };
  return (
    <button type="button" className="theme" onClick={flip} title={label} aria-label={label}>
      <svg className="t-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" /></svg>
      <svg className="t-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
    </button>
  );
}
