'use client';
// Registers the app's service worker and shows three small things when they apply:
// "new version" after a deploy, the install button (Android / desktop) and the Add to Home Screen hint (iPhone Safari).
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { Lang } from '@/lib/site';
import { KEY, PWA_T, SW_SCOPE, SW_URL, isIosSafari, isStandalone } from '@/lib/pwa';
import s from './pwa.module.css';

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

/** True when the new worker belongs to another build than this page (the page HTML names its build id). */
const stale = (w: ServiceWorker) => new Promise<boolean>((res) => {
  const ch = new MessageChannel(), t = setTimeout(() => res(false), 3000);
  ch.port1.onmessage = (e) => { clearTimeout(t); const b = String(e.data || ''); res(!!b && b !== 'dev' && !Array.from(document.scripts).some((x) => x.text.includes(b))); };
  w.postMessage('BUILD', [ch.port2]);
});

const remembered = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const remember = (k: string) => { try { localStorage.setItem(k, '1'); } catch { /* private mode */ } };

// full-window apps keep their bottom toolbars clear: the iPhone hint waits for an ordinary page
const APP_PAGE = /\/(sky|moon|orbit|map|solar-system)(\/|$)/;

export default function PwaClient({ lang }: { lang: Lang }) {
  const path = usePathname() ?? '';
  const t = PWA_T[lang];
  const [update, setUpdate] = useState(false);
  const [bip, setBip] = useState<BIP | null>(null);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    let gone = false;
    navigator.serviceWorker.register(SW_URL(), { scope: SW_SCOPE(), updateViaCache: 'none' }).then((r) => {
      // a worker that replaces an active one = a deploy happened while this page was open
      r.addEventListener('updatefound', () => {
        const w = r.installing, had = !!r.active;
        w?.addEventListener('statechange', () => { if (w.state === 'activated' && had) void stale(w).then((x) => { if (x && !gone) setUpdate(true); }); });
      });
      const check = () => { if (document.visibilityState === 'visible') r.update().catch(() => {}); };
      document.addEventListener('visibilitychange', check);
    }).catch(() => { /* the site works without it, only not offline */ });
    return () => { gone = true; };
  }, []);

  useEffect(() => {
    if (isStandalone()) return;
    const onBip = (e: Event) => { e.preventDefault(); if (!remembered(KEY.install)) setBip(e as BIP); };
    const onInstalled = () => { setBip(null); remember(KEY.install); };
    window.addEventListener('beforeinstallprompt', onBip);
    window.addEventListener('appinstalled', onInstalled);
    if (isIosSafari() && !remembered(KEY.iosHint)) setIos(true);
    return () => { window.removeEventListener('beforeinstallprompt', onBip); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  const install = async () => {
    if (!bip) return;
    await bip.prompt().catch(() => {});
    const c = await bip.userChoice.catch(() => null);
    if (c?.outcome === 'accepted') remember(KEY.install);
    setBip(null);
  };

  const showIos = ios && !APP_PAGE.test(path);
  if (!update && !bip && !showIos) return null;
  return (
    <div className={s.stack} role="region" aria-label="Nerd Astro app">
      {update && (
        <div className={s.toast} role="status">
          <span>{t.update}</span>
          <button type="button" className={s.primary} onClick={() => location.reload()}>{t.updateBtn}</button>
          <button type="button" className={s.x} aria-label={t.updateClose} title={t.updateClose} onClick={() => setUpdate(false)}>×</button>
        </div>
      )}
      {bip && (
        <div className={s.toast}>
          <button type="button" className={s.primary} onClick={install}>{t.install}</button>
          <button type="button" className={s.x} aria-label={t.installClose} title={t.installClose} onClick={() => { remember(KEY.install); setBip(null); }}>×</button>
        </div>
      )}
      {showIos && !bip && (
        <div className={s.toast}>
          <span className={s.share} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
          </span>
          <span>{t.iosHint}</span>
          <button type="button" className={s.x} aria-label={t.iosHintClose} title={t.iosHintClose} onClick={() => { remember(KEY.iosHint); setIos(false); }}>×</button>
        </div>
      )}
    </div>
  );
}
