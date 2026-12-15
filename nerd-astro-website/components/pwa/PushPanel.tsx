'use client';
// "Notifications" settings: topics, language, optional rounded location for ISS passes.
// Talks to the push backend described in docs/push-api.md; with an empty public key it only says "coming soon".
import { useEffect, useState } from 'react';
import { LANGS, LANG_NAMES, u, type Lang } from '@/lib/site';
import { KEY, PWA_T, SW_SCOPE, SW_URL, TOPICS, appRegistration, b64urlToBytes, isIos, isStandalone, loadPushConfig, roundLoc, type Loc, type PushConfig, type PushPrefs, type Topic } from '@/lib/pwa';
import s from './pwa.module.css';

type Mode = 'loading' | 'unsupported' | 'ios-first' | 'soon' | 'ready';
const GROUPS: { id: 'launches' | 'sky' | 'iss' | 'curiosity'; topics: Topic[] }[] = [
  { id: 'launches', topics: ['launch-60', 'launch-10'] },
  { id: 'sky', topics: ['eclipse', 'meteor-shower', 'supermoon', 'conjunction'] },
  { id: 'iss', topics: ['iss'] },
  { id: 'curiosity', topics: ['curiosity'] },
];
const PREFS_URL = () => `${location.origin}${u('/__push-prefs')}`;

const readPrefs = (lang: Lang): PushPrefs => {
  try {
    const p = JSON.parse(localStorage.getItem(KEY.push) || 'null') as Partial<PushPrefs> | null;
    if (p) return { topics: (p.topics ?? []).filter((x): x is Topic => (TOPICS as readonly string[]).includes(x)), lang: p.lang && LANGS.includes(p.lang) ? p.lang : lang, loc: p.loc, sendLoc: !!p.sendLoc };
  } catch { /* nothing stored */ }
  return { topics: ['launch-60', 'eclipse', 'meteor-shower', 'supermoon'], lang, sendLoc: false };
};

export default function PushPanel({ lang }: { lang: Lang }) {
  const t = PWA_T[lang].push;
  const [mode, setMode] = useState<Mode>('loading');
  const [cfg, setCfg] = useState<PushConfig | null>(null);
  const [prefs, setPrefs] = useState<PushPrefs>({ topics: [], lang, sendLoc: false });
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setPrefs(readPrefs(lang));
    (async () => {
      const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
      if (isIos() && !isStandalone()) return setMode('ios-first');
      if (!supported) return setMode('unsupported');
      const c = await loadPushConfig();
      setCfg(c);
      const r = await appRegistration();
      setSub((await r?.pushManager.getSubscription()) ?? null);
      setMode(c?.publicKey ? 'ready' : 'soon');
      if (Notification.permission === 'denied') setMsg(t.denied);
    })().catch(() => setMode('unsupported'));
  }, [lang, t.denied]);

  const store = (p: PushPrefs) => { setPrefs(p); try { localStorage.setItem(KEY.push, JSON.stringify(p)); } catch { /* private mode */ } };
  const toggle = (x: Topic) => store({ ...prefs, topics: prefs.topics.includes(x) ? prefs.topics.filter((y) => y !== x) : [...prefs.topics, x] });
  const setLoc = (loc: Loc | undefined) => store({ ...prefs, loc });

  const locate = () => {
    if (!('geolocation' in navigator)) return setMsg(t.locErr);
    navigator.geolocation.getCurrentPosition((p) => { setLoc(roundLoc(p.coords.latitude, p.coords.longitude)); setMsg(''); }, () => setMsg(t.locErr), { enableHighAccuracy: false, maximumAge: 3_600_000, timeout: 15_000 });
  };

  // what is sent: ISS only with a location the user agreed to send
  const payload = () => {
    const iss = prefs.topics.includes('iss') && prefs.loc && prefs.sendLoc;
    return { topics: prefs.topics.filter((x) => x !== 'iss' || iss), lang: prefs.lang, ...(iss && prefs.loc ? { loc: roundLoc(prefs.loc.lat, prefs.loc.lon) } : {}) };
  };
  const post = async (path: string, body: unknown) => {
    const r = await fetch(`${cfg!.endpoint}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(String(r.status));
  };
  // the worker needs the choices when the push service renews the subscription (pushsubscriptionchange)
  const keepForWorker = async (on: boolean) => {
    try {
      const c = await caches.open('na-prefs');
      if (on) await c.put(PREFS_URL(), new Response(JSON.stringify({ ...payload(), publicKey: cfg!.publicKey, endpoint: new URL(cfg!.endpoint, location.href).href }), { headers: { 'Content-Type': 'application/json' } }));
      else await c.delete(PREFS_URL());
    } catch { /* not essential */ }
  };

  const run = async (f: () => Promise<string>) => {
    setBusy(true); setMsg(t.working);
    try { setMsg(await f()); } catch { setMsg(Notification.permission === 'denied' ? t.denied : t.err); } finally { setBusy(false); }
  };

  const on = () => run(async () => {
    if (!cfg?.publicKey) return t.soon;
    if ((await Notification.requestPermission()) !== 'granted') return t.denied;
    const r: ServiceWorkerRegistration = (await appRegistration()) ?? (await navigator.serviceWorker.register(SW_URL(), { scope: SW_SCOPE(), updateViaCache: 'none' }).then(() => navigator.serviceWorker.ready));
    const x = (await r.pushManager.getSubscription()) ?? (await Promise.race([r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(cfg.publicKey) }), new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 20_000))]));
    await post('/subscribe', { subscription: x.toJSON(), ...payload() });
    setSub(x); await keepForWorker(true);
    return t.active;
  });
  const save = () => run(async () => {
    await post('/topics', { endpoint: sub!.endpoint, ...payload() });
    await keepForWorker(true);
    return t.saved;
  });
  const off = () => run(async () => {
    const endpoint = sub!.endpoint;
    await post('/unsubscribe', { endpoint }).catch(() => {}); // the browser side is switched off even if the server is unreachable
    await sub!.unsubscribe().catch(() => false);
    setSub(null); await keepForWorker(false);
    return t.offDone;
  });

  if (mode === 'loading') return <div className={s.panel} aria-busy="true" />;
  const blocked = mode !== 'ready' && mode !== 'soon';
  const issNeedsLoc = prefs.topics.includes('iss') && !(prefs.loc && prefs.sendLoc);

  return (
    <div className={s.panel}>
      {mode === 'unsupported' && <p className={s.note}>{t.unsupported}</p>}
      {mode === 'ios-first' && <p className={s.note}>{t.iosFirst}</p>}
      {mode === 'soon' && <p className={s.note}>{t.soon}</p>}
      {sub && <p className={s.note}>{t.active}</p>}

      <fieldset className={s.fieldset} disabled={blocked || busy}>
        {GROUPS.map((g) => (
          <div key={g.id} style={{ display: 'grid', gap: 6, marginBottom: 6 }}>
            <b>{t.groups[g.id]}</b>
            {g.topics.map((x) => (
              <label key={x} className={s.check}><input type="checkbox" checked={prefs.topics.includes(x)} onChange={() => toggle(x)} /><span>{t.topics[x]}</span></label>
            ))}
            {g.id === 'curiosity' && <p className={s.small}>{t.curiosityNote}</p>}
            {g.id === 'iss' && prefs.topics.includes('iss') && (
              <div style={{ display: 'grid', gap: 8, paddingLeft: 28 }}>
                <p className={s.small}>{t.issNote}</p>
                <div className={s.row}>
                  <button type="button" className={s.ghost} onClick={locate}>{t.locBtn}</button>
                  <span className={s.small}>{t.locManual}</span>
                  <input className={s.num} type="number" step="0.1" min={-90} max={90} aria-label={t.lat} placeholder={t.lat} value={prefs.loc?.lat ?? ''} onChange={(e) => { const v = parseFloat(e.target.value); setLoc(Number.isFinite(v) ? roundLoc(Math.max(-90, Math.min(90, v)), prefs.loc?.lon ?? 0) : undefined); }} />
                  <input className={s.num} type="number" step="0.1" min={-180} max={180} aria-label={t.lon} placeholder={t.lon} value={prefs.loc?.lon ?? ''} onChange={(e) => { const v = parseFloat(e.target.value); setLoc(Number.isFinite(v) ? roundLoc(prefs.loc?.lat ?? 0, Math.max(-180, Math.min(180, v))) : undefined); }} />
                </div>
                {prefs.loc && <p className={s.small}>{t.locHave(prefs.loc)}</p>}
                <label className={s.check}><input type="checkbox" checked={prefs.sendLoc} onChange={() => store({ ...prefs, sendLoc: !prefs.sendLoc })} /><span>{t.locSend}</span></label>
                {issNeedsLoc && <p className={s.small}>{t.locNeeded}</p>}
              </div>
            )}
          </div>
        ))}
        <label className={s.row}>
          <span>{t.lang}</span>
          <select className={s.select} value={prefs.lang} onChange={(e) => store({ ...prefs, lang: e.target.value as Lang })}>
            {LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}
          </select>
        </label>
      </fieldset>

      <div className={s.row}>
        {!sub && <button type="button" className={s.primary} disabled={mode !== 'ready' || busy || prefs.topics.length === 0} onClick={on}>{t.on}</button>}
        {sub && <button type="button" className={s.primary} disabled={busy || mode !== 'ready'} onClick={save}>{t.save}</button>}
        {sub && <button type="button" className={s.ghost} disabled={busy || !cfg} onClick={off}>{t.off}</button>}
      </div>
      <p className={s.status} role="status" aria-live="polite">{msg}</p>
      <p className={s.small}>{t.privacy}</p>
    </div>
  );
}
