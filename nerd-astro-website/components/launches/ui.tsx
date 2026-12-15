'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Launch, Status } from '@/lib/launches/data.mjs';
import type { Source } from '@/lib/launches/feed';
import { LOCALE, tx, typeName } from '@/lib/launches/i18n';
import { clockText, dateText, dtf, hasClock, mainVideo, shownStatus, tone } from '@/lib/launches/format';
import { useDetail } from '@/lib/launches/details';
import { excerpt, mark } from '@/lib/launches/search';
import { u, type Lang } from '@/lib/site';

export const PlayIcon = () => <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.6v10.8a.6.6 0 0 0 .9.5l8.6-5.4a.6.6 0 0 0 0-1L5.4 2.1a.6.6 0 0 0-.9.5z" /></svg>;

/** The pages of the section. */
export function SubNav({ lang }: { lang: Lang }) {
  const t = tx(lang).nav, at = usePathname() ?? '';
  const items = [['', t.next], ['archive/', t.archive], ['agencies/', t.agencies], ['trajectories/', t.trajectories]] as const;
  return (
    <nav className="lx-tabs" aria-label={tx(lang).head.next.title}>
      <div className="wrap">
        {items.map(([p, label]) => {
          const on = p ? at.includes(`/launches/${p.slice(0, -1)}`) : /\/launches\/?$/.test(at);
          const href = `/${lang}/launches/${p}`;
          // a plain link on the open page: it also clears the search kept in the address
          return on ? <a key={p} href={u(href)} aria-current="page">{label}</a> : <Link key={p} href={href}>{label}</Link>;
        })}
      </div>
    </nav>
  );
}

export function StatusBadge({ status, lang, live }: { status: Status | 'wait'; lang: Lang; live?: boolean }) {
  const t = tx(lang);
  if (live) return <span className="lx-st lx-st--live"><i aria-hidden="true" />{t.hero.live}</span>;
  return <span className={`lx-st lx-st--${tone(status)}`}><i aria-hidden="true" />{t.status[status]}</span>;
}

/** Where the data comes from and how fresh it is. */
export function SourceLine({ source, lang, now, hole }: { source: Source; lang: Lang; now: number; hole?: [number, number] | null }) {
  const t = tx(lang).src;
  const when = (ms: number, time = true) => dtf(lang, { day: 'numeric', month: 'long', year: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}) } as Intl.DateTimeFormatOptions, now > 0).format(ms);
  const bad = source.state === 'saved' || source.state === 'limited';
  return (
    <div className={`lx-src${bad ? ' lx-src--old' : ''}`}>
      <p role="status">
        <i aria-hidden="true" />
        {source.state === 'loading' ? t.loading : source.state === 'live' ? `${t.live}, ${t.updated} ${when(source.at)}.` : `${source.state === 'limited' ? t.limited : t.saved} ${when(source.at)}.`}
      </p>
      {hole && <p>{t.gap} {when(hole[0], false)} – {when(hole[1], false)}.</p>}
    </div>
  );
}

export function Credit({ lang }: { lang: Lang }) {
  const t = tx(lang).src;
  return <p className="lx-credit">{t.credit} <a href="https://thespacedevs.com/" target="_blank" rel="noopener">Launch Library 2, The Space Devs</a>. {t.credit2}</p>;
}

/** Day, month and time in one fixed column; a vague date stays vague. */
function When({ l, lang, local }: { l: Launch; lang: Lang; local: boolean }) {
  const exact = hasClock(l) || l.prec === 'day';
  const zone = local && hasClock(l);
  if (!exact) return <div className="lx-when lx-when--vague"><span>{dateText(l, lang, local)}</span></div>;
  const f = (o: Intl.DateTimeFormatOptions) => dtf(lang, o, zone).format(l.net * 1000);
  return (
    <time className="lx-when" dateTime={new Date(l.net * 1000).toISOString()}>
      <b>{f({ day: 'numeric' }).replace('.', '')}</b>
      <span>{f({ month: 'short', year: 'numeric' })}</span>
      <small>{hasClock(l) ? `${clockText(l, lang, zone)}${zone ? '' : ' UTC'}` : ''}</small>
    </time>
  );
}

const NONE = new Set<string>();
export const Marked = ({ text, found = NONE }: { text: string; found?: Set<string> }) => (
  <>{mark(text, found).map(([s, hit], i) => (hit ? <mark key={i}>{s}</mark> : s))}</>
);

/** One launch in a list. The title is a real link (opens in a new tab as a shared link); a click opens the details here. */
export function LaunchRow({ l: given, lang, now, open, found, version }: { l: Launch; lang: Lang; now: number; open: (id: string) => void; found?: Set<string>; version?: string }) {
  const row = useRef<HTMLLIElement>(null);
  const l = useDetail(given, version, row)!;
  const t = tx(lang);
  const v = mainVideo(l, now || l.net);
  const live = !!v?.live;
  const has = v || (l.videoCount ?? 0) > 0;
  const badge = live ? t.watch.live : !has ? t.watch.film : l.net > (now || l.net) ? t.watch.stream : t.watch.has;
  return (
    <li className="lx-row" ref={row}>
      <When l={l} lang={lang} local={now > 0} />
      <div className="lx-row__main">
        <h3>
          <Link href={`/${lang}/launches/archive/?launch=${l.id}`} prefetch={false}
            onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open(l.id); }}>
            <Marked text={l.mission || l.name} found={found} />
          </Link>
        </h3>
        <p className="lx-row__sub"><b><Marked text={l.rocket.name} found={found} /></b><span><Marked text={l.agency.name} found={found} /></span><span>{l.pad.place}</span></p>
        {l.loaded === false && <p className="lx-row__desc lx-row__desc--wait" aria-hidden="true" />}
        {l.desc && <p className="lx-row__desc" lang="en"><Marked text={excerpt(l.desc, found ?? NONE)} found={found} /></p>}
      </div>
      <div className="lx-row__side">
        <StatusBadge status={shownStatus(l, now || l.net)} lang={lang} live={live} />
        {l.type !== 'Unknown' && <span className="lx-type">{typeName(lang, l.type)}</span>}
        {(has || l.film) && <span className={`lx-has${live ? ' is-live' : ''}`}><PlayIcon />{badge}</span>}
      </div>
    </li>
  );
}

/** The open launch lives in the address (?launch=id), so it can be shared and the back button closes it. */
export function useOpenLaunch() {
  const [id, setId] = useState<string | null>(null);
  const pushed = useRef(false);
  useEffect(() => {
    const read = () => { setId(new URLSearchParams(location.search).get('launch')); pushed.current = false; };
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  const open = useCallback((x: string) => {
    const u = new URL(location.href);
    u.searchParams.set('launch', x);
    history.pushState(null, '', u);
    pushed.current = true;
    setId(x);
  }, []);
  const close = useCallback(() => {
    if (pushed.current) { history.back(); return; }
    const u = new URL(location.href);
    u.searchParams.delete('launch');
    history.replaceState(null, '', u);
    setId(null);
  }, []);
  return { id, open, close };
}

export const num = (lang: Lang, n: number) => n.toLocaleString(LOCALE[lang]);
