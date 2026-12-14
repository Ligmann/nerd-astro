'use client';
import { useEffect, useRef, useState } from 'react';
import type { Launch } from '@/lib/launches/data.mjs';
import { orbitName, tx, typeName } from '@/lib/launches/i18n';
import { clockText, countryName, dateText, hasClock, shownStatus, zoneText } from '@/lib/launches/format';
import { u, type Lang } from '@/lib/site';
import TrajectoryLink from '../trajectory/TrajectoryLink';
import Player from './Player';
import { StatusBadge, num } from './ui';

/** Everything known about one launch, in a native dialog (focus stays inside, Escape closes). */
export default function LaunchDialog({ l, lang, now, close }: { l: Launch | null; lang: Lang; now: number; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = tx(lang);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (l && !d.open) d.showModal();
    if (!l && d.open) d.close();
    document.documentElement.style.overflow = l ? 'hidden' : '';
    setCopied(false);
    return () => { document.documentElement.style.overflow = ''; };
  }, [l]);
  useEffect(() => { ref.current?.scrollTo(0, 0); }, [l?.id]);

  const share = async () => {
    if (!l) return;
    const link = `${location.origin}${u(`/${lang}/launches/archive/?launch=${l.id}`)}`;
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { window.prompt(t.share, link); }
  };

  const rows: [string, React.ReactNode][] = !l ? [] : [
    [t.f.time, <>{dateText(l, lang, true)}{hasClock(l) && <>, {clockText(l, lang, true)} <small>{zoneText(lang, true, l.net)}</small><br /><small>{dateText(l, lang, false) !== dateText(l, lang, true) && `${dateText(l, lang, false)}, `}{clockText(l, lang, false)} UTC</small></>}</>],
    [t.f.rocket, <><a href={u(`/${lang}/launches/archive/?rocket=${encodeURIComponent(l.rocket.name)}`)}>{l.rocket.name}</a>{l.rocket.length > 0 && <small> · {t.f.height.toLowerCase()} {num(lang, l.rocket.length)} m</small>}</>],
    [t.f.agency, <><a href={u(`/${lang}/launches/archive/?agency=${l.agency.id}`)}>{l.agency.name}</a>{l.agency.countries.length > 0 && l.agency.countries.length < 4 && <small> · {l.agency.countries.map((c) => countryName(lang, c)).join(', ')}</small>}</>],
    [t.f.pad, <>{l.pad.name}<br /><small>{l.pad.place}</small></>],
    [t.f.type, typeName(lang, l.type)],
    [t.f.orbit, l.orbit && orbitName(lang, l.orbit)],
    [t.f.payload, l.payloads.length > 0 && l.payloads.map((p) => `${p.amount > 1 ? `${p.amount} × ` : ''}${p.name}${p.by ? ` (${p.by})` : ''}`).join(', ')],
    [t.f.craft, l.craft.join(', ')],
    [t.f.crew, l.crew.join(', ')],
    [t.f.booster, l.reused && t.f.reused],
    [t.f.program, l.programs.join(', ')],
  ];

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- Escape is handled by the dialog itself
    <dialog ref={ref} className="lx-dlg" aria-labelledby="lx-dlg-t" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === ref.current) close(); }}>
      {l && (
        <div className="lx-dlg__in">
          <header>
            <StatusBadge status={shownStatus(l, now)} lang={lang} live={l.live || l.videos.some((v) => v.live)} />
            <div>
              <button type="button" className="lx-btn" onClick={share} aria-live="polite">{copied ? t.copied : t.share}</button>
              <button type="button" className="lx-btn lx-btn--x" onClick={close} aria-label={t.close}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg></button>
            </div>
          </header>
          <h2 id="lx-dlg-t">{l.mission || l.name}</h2>
          <p className="lx-dlg__sub">{l.rocket.name} · {l.agency.name}</p>
          {l.loaded === false ? <p className="lx-novid">{t.loading}</p> : <Player key={l.id} l={l} lang={lang} now={now} />}
          <TrajectoryLink l={l} lang={lang} now={now} />
          {l.fail && <div className="lx-fail"><b>{t.f.reason}</b><p lang="en">{l.fail}</p></div>}
          <section>
            <h3>{t.about}{t.original && l.desc && <small>{t.original}</small>}</h3>
            {l.desc ? <p className="lx-dlg__desc" lang="en">{l.desc}</p> : <p className="muted">{l.loaded === false ? t.loading : t.noDesc}</p>}
          </section>
          <dl>{rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {l.links.length > 0 && <p className="lx-dlg__links"><b>{t.f.links}</b>{l.links.map((x) => <a key={x} href={x} target="_blank" rel="noopener">{new URL(x).hostname.replace('www.', '')} ↗</a>)}</p>}
        </div>
      )}
    </dialog>
  );
}
